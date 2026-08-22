/**
 * Acoustic Fingerprinting via Peak Landmark Constellation Hashing
 * Inspired by Shazam's algorithm and Dejavu audio recognition.
 * Highly robust against compression, bitrate changes, background noise, and time offsets.
 */

import { computeSTFT } from './fft';

export interface SpectralPeak {
  frameIdx: number;
  timeSec: number;
  freqBin: number;
  freqHz: number;
  magnitude: number;
}

export interface LandmarkHash {
  hash: number; // 32-bit integer representing (f1, f2, deltaFrame)
  anchorTime: number; // in seconds
  anchorFrame: number;
}

export interface LandmarkFingerprint {
  hashes: Map<number, number[]>; // hash -> array of frame indexes where it occurred
  allPeaks: SpectralPeak[];
  totalHashes: number;
  durationSec: number;
  sampleRate: number;
}

export interface LandmarkMatchResult {
  matchedHashesCount: number;
  dominantOffsetSec: number;
  dominantOffsetFrames: number;
  peakBinCount: number;
  coherenceScore: number; // 0 to 1
  offsetHistogram: { offsetSec: number; count: number }[];
  matchedSegments: { startA: number; endA: number; startB: number; endB: number }[];
}

// Frequency band ranges (Hz) for balanced peak selection
const FREQ_BANDS = [
  { min: 40, max: 280 },    // Sub-bass & Bass
  { min: 280, max: 800 },   // Low Mids
  { min: 800, max: 1800 },  // Mids / Vocals
  { min: 1800, max: 3500 }, // High Mids
  { min: 3500, max: 5500 }, // Treble / Brilliance
];

/**
 * Extracts constellation of prominent spectral peaks.
 */
export function extractSpectralPeaks(
  samples: Float32Array,
  sampleRate: number = 11025,
  fftSize: number = 1024,
  hopSize: number = 256
): { peaks: SpectralPeak[]; stftFrames: Float32Array[] } {
  const stftFrames = computeSTFT(samples, fftSize, hopSize);
  const numFrames = stftFrames.length;
  const numBins = fftSize / 2;
  const binResolution = sampleRate / fftSize;

  const peaks: SpectralPeak[] = [];

  // Map frequency bands to bin indexes
  const bandBins = FREQ_BANDS.map(b => ({
    minBin: Math.max(1, Math.floor(b.min / binResolution)),
    maxBin: Math.min(numBins - 1, Math.ceil(b.max / binResolution)),
  }));

  // Window for local maximum check
  const timeWindow = 3; // +/- 3 frames

  for (let f = timeWindow; f < numFrames - timeWindow; f++) {
    const currentFrame = stftFrames[f];
    const timeSec = (f * hopSize) / sampleRate;

    for (const band of bandBins) {
      let maxMag = 0;
      let maxBin = -1;

      for (let b = band.minBin; b <= band.maxBin; b++) {
        const mag = currentFrame[b];
        if (mag > maxMag) {
          maxMag = mag;
          maxBin = b;
        }
      }

      // Check if this peak is local maximum across time neighborhood
      if (maxBin > 0 && maxMag > 0.05) {
        let isLocalMax = true;
        for (let dt = -timeWindow; dt <= timeWindow; dt++) {
          if (dt === 0) continue;
          const neighborMag = stftFrames[f + dt][maxBin];
          if (neighborMag >= maxMag) {
            isLocalMax = false;
            break;
          }
        }

        if (isLocalMax) {
          peaks.push({
            frameIdx: f,
            timeSec,
            freqBin: maxBin,
            freqHz: maxBin * binResolution,
            magnitude: maxMag,
          });
        }
      }
    }
  }

  return { peaks, stftFrames };
}

/**
 * Creates landmark combinatorial hashes from spectral peaks.
 */
export function generateLandmarkFingerprint(
  samples: Float32Array,
  sampleRate: number = 11025,
  fftSize: number = 1024,
  hopSize: number = 256
): LandmarkFingerprint {
  const { peaks } = extractSpectralPeaks(samples, sampleRate, fftSize, hopSize);
  const hashes = new Map<number, number[]>();
  let totalHashes = 0;

  const targetZoneFrames = 30; // ~0.7 seconds ahead
  const minTargetOffset = 2;   // at least 2 frames ahead

  // Sort peaks by frame index
  peaks.sort((a, b) => a.frameIdx - b.frameIdx);

  for (let i = 0; i < peaks.length; i++) {
    const anchor = peaks[i];
    let pairsCount = 0;

    for (let j = i + 1; j < peaks.length && pairsCount < 5; j++) {
      const target = peaks[j];
      const deltaFrame = target.frameIdx - anchor.frameIdx;

      if (deltaFrame < minTargetOffset) continue;
      if (deltaFrame > targetZoneFrames) break;

      // Pack (f1, f2, deltaFrame) into a 32-bit integer
      // f1 (9 bits 0-511), f2 (9 bits 0-511), deltaFrame (7 bits 0-127)
      const f1 = anchor.freqBin & 0x1ff;
      const f2 = target.freqBin & 0x1ff;
      const df = deltaFrame & 0x7f;
      const hash = (f1 << 16) | (f2 << 7) | df;

      const existing = hashes.get(hash);
      if (existing) {
        existing.push(anchor.frameIdx);
      } else {
        hashes.set(hash, [anchor.frameIdx]);
      }

      totalHashes++;
      pairsCount++;
    }
  }

  const durationSec = samples.length / sampleRate;

  return {
    hashes,
    allPeaks: peaks,
    totalHashes,
    durationSec,
    sampleRate,
  };
}

/**
 * Compares two landmark fingerprints and returns alignment offset and match confidence.
 */
export function compareLandmarkFingerprints(
  fpA: LandmarkFingerprint,
  fpB: LandmarkFingerprint,
  hopSize: number = 256
): LandmarkMatchResult {
  const timePerFrame = hopSize / fpA.sampleRate;
  const offsetCounts = new Map<number, number>();
  let matchedHashesCount = 0;

  // For all hashes in fpA, check if present in fpB
  fpA.hashes.forEach((framesA, hash) => {
    const framesB = fpB.hashes.get(hash);
    if (framesB) {
      matchedHashesCount += framesA.length * framesB.length;
      for (const fA of framesA) {
        for (const fB of framesB) {
          const deltaFrame = fB - fA;
          offsetCounts.set(deltaFrame, (offsetCounts.get(deltaFrame) || 0) + 1);
        }
      }
    }
  });

  if (offsetCounts.size === 0 || matchedHashesCount === 0) {
    return {
      matchedHashesCount: 0,
      dominantOffsetSec: 0,
      dominantOffsetFrames: 0,
      peakBinCount: 0,
      coherenceScore: 0,
      offsetHistogram: [],
      matchedSegments: [],
    };
  }

  // Find dominant offset peak
  let maxCount = 0;
  let dominantDeltaFrame = 0;
  let totalOffsetPairs = 0;

  offsetCounts.forEach((count, deltaFrame) => {
    totalOffsetPairs += count;
    if (count > maxCount) {
      maxCount = count;
      dominantDeltaFrame = deltaFrame;
    }
  });

  // Calculate local neighborhood around peak (smoothing over +/- 1 frame)
  let peakNeighborhoodSum = maxCount;
  peakNeighborhoodSum += offsetCounts.get(dominantDeltaFrame - 1) || 0;
  peakNeighborhoodSum += offsetCounts.get(dominantDeltaFrame + 1) || 0;

  // Background average noise
  const avgNoise = (totalOffsetPairs - peakNeighborhoodSum) / Math.max(1, offsetCounts.size - 3);
  const signalToNoise = (peakNeighborhoodSum + 1) / (avgNoise + 1);

  // Normalization for coherence:
  // Expected matches for same song scale with min(fpA.totalHashes, fpB.totalHashes)
  const minHashes = Math.min(fpA.totalHashes, fpB.totalHashes);
  const relativeMatchRatio = minHashes > 0 ? peakNeighborhoodSum / minHashes : 0;

  // Non-linear confidence mapping:
  // A peak of > 15-20 clustered hashes with high SNR is strong indicator
  let coherenceScore = 0;
  if (peakNeighborhoodSum >= 12 && signalToNoise > 3.0) {
    // Logarithmic curve to map match ratio and SNR to 0-1
    const snrFactor = Math.min(1, Math.log10(signalToNoise + 1) / 1.5);
    const ratioFactor = Math.min(1, relativeMatchRatio * 4.0);
    const countBonus = Math.min(1, peakNeighborhoodSum / 40);
    coherenceScore = Math.min(1.0, 0.4 * snrFactor + 0.3 * ratioFactor + 0.3 * countBonus);
  } else if (peakNeighborhoodSum >= 6 && signalToNoise > 2.0) {
    coherenceScore = Math.min(0.5, (peakNeighborhoodSum / 20) * 0.5);
  } else {
    coherenceScore = Math.max(0, Math.min(0.2, peakNeighborhoodSum / 50));
  }

  // Build top histogram bins for visualization
  const sortedOffsets = Array.from(offsetCounts.entries())
    .map(([df, count]) => ({
      offsetSec: parseFloat((df * timePerFrame).toFixed(3)),
      count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 15);

  const dominantOffsetSec = parseFloat((dominantDeltaFrame * timePerFrame).toFixed(3));

  // Determine matched segments
  const matchedSegments: { startA: number; endA: number; startB: number; endB: number }[] = [];
  if (coherenceScore > 0.4) {
    // If offset > 0, B starts later than A
    const startA = Math.max(0, -dominantOffsetSec);
    const startB = Math.max(0, dominantOffsetSec);
    const overlapDuration = Math.min(fpA.durationSec - startA, fpB.durationSec - startB);
    if (overlapDuration > 0) {
      matchedSegments.push({
        startA,
        endA: startA + overlapDuration,
        startB,
        endB: startB + overlapDuration,
      });
    }
  }

  return {
    matchedHashesCount,
    dominantOffsetSec,
    dominantOffsetFrames: dominantDeltaFrame,
    peakBinCount: peakNeighborhoodSum,
    coherenceScore: Math.min(1.0, Math.max(0.0, coherenceScore)),
    offsetHistogram: sortedOffsets,
    matchedSegments,
  };
}
