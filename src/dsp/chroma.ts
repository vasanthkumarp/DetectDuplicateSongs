/**
 * Chromagram / Pitch Class Profile (PCP) Extraction & Harmonic Matching.
 * Maps spectral frequency bins into 12 semitones [C, C#, D, D#, E, F, F#, G, G#, A, A#, B].
 * Invariant to timbre, audio compression, recording level, and minor tempo differences.
 */

import { computeSTFT } from './fft';

export const PITCH_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export interface ChromaFeatures {
  chromaMatrix: Float32Array[]; // [numFrames][12]
  numFrames: number;
  timePerFrame: number;
  durationSec: number;
  meanChroma: Float32Array; // 12-dimensional overall pitch profile
}

export interface ChromaMatchResult {
  similarity: number; // 0.0 to 1.0 (harmonic chord & melody match)
  bestShiftOffsetSec: number;
  pitchProfileCorrelation: number;
  crossCorrelationCurve: { offsetSec: number; correlation: number }[];
}

/**
 * Computes frequency to pitch class (0 to 11) mapping with weights.
 */
function freqToChromaClass(freqHz: number): { pitchClass: number; weight: number } | null {
  if (freqHz < 55 || freqHz > 4200) return null; // Musical range A1 to C8

  // MIDI note formula: 69 + 12 * log2(freq / 440)
  const midi = 69 + 12 * (Math.log(freqHz / 440) / Math.LN2);
  const pitchClass = Math.floor(Math.round(midi)) % 12;
  const normalizedPitch = (pitchClass + 12) % 12;

  // Weight by human auditory sensitivity in mid-range (A-weighting approximation)
  const weight = Math.min(1.0, Math.max(0.2, Math.log10(freqHz / 40)));

  return { pitchClass: normalizedPitch, weight };
}

/**
 * Extracts 12-pitch Chromagram from audio buffer.
 */
export function extractChromagram(
  samples: Float32Array,
  sampleRate: number = 11025,
  fftSize: number = 2048,
  hopSize: number = 512
): ChromaFeatures {
  const stftFrames = computeSTFT(samples, fftSize, hopSize);
  const numFrames = stftFrames.length;
  const numBins = fftSize / 2;
  const binResolution = sampleRate / fftSize;
  const timePerFrame = hopSize / sampleRate;

  // Pre-calculate bin to pitch class map
  const binToChroma: ({ pitchClass: number; weight: number } | null)[] = [];
  for (let b = 0; b < numBins; b++) {
    const freq = b * binResolution;
    binToChroma.push(freqToChromaClass(freq));
  }

  const chromaMatrix: Float32Array[] = [];
  const meanChroma = new Float32Array(12);

  for (let f = 0; f < numFrames; f++) {
    const frame = stftFrames[f];
    const chroma = new Float32Array(12);

    for (let b = 1; b < numBins; b++) {
      const mapping = binToChroma[b];
      if (mapping) {
        // Use log-magnitude for perceptual loudness
        const mag = Math.log1p(frame[b] * 10);
        chroma[mapping.pitchClass] += mag * mapping.weight;
      }
    }

    // L2 Normalize frame chroma vector
    let norm = 0;
    for (let i = 0; i < 12; i++) {
      norm += chroma[i] * chroma[i];
    }
    norm = Math.sqrt(norm);
    if (norm > 1e-6) {
      for (let i = 0; i < 12; i++) {
        chroma[i] /= norm;
        meanChroma[i] += chroma[i];
      }
    }

    chromaMatrix.push(chroma);
  }

  // Normalize mean chroma
  let meanNorm = 0;
  for (let i = 0; i < 12; i++) {
    meanChroma[i] /= Math.max(1, numFrames);
    meanNorm += meanChroma[i] * meanChroma[i];
  }
  meanNorm = Math.sqrt(meanNorm);
  if (meanNorm > 1e-6) {
    for (let i = 0; i < 12; i++) meanChroma[i] /= meanNorm;
  }

  return {
    chromaMatrix,
    numFrames,
    timePerFrame,
    durationSec: samples.length / sampleRate,
    meanChroma,
  };
}

/**
 * Computes Cosine similarity between two 12-dim vectors.
 */
export function cosineSimilarity12(vecA: Float32Array, vecB: Float32Array): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < 12; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 1e-6 ? Math.max(0, dot / denom) : 0;
}

/**
 * Compares two Chromagrams, evaluating harmonic chord progression similarity across time shifts.
 */
export function compareChromagrams(
  chromaA: ChromaFeatures,
  chromaB: ChromaFeatures,
  targetOffsetSec?: number
): ChromaMatchResult {
  const tpf = chromaA.timePerFrame;

  // Mean global pitch profile correlation
  const pitchProfileCorrelation = cosineSimilarity12(chromaA.meanChroma, chromaB.meanChroma);

  // Search range: +/- 30 seconds or full duration
  const maxLagSec = Math.min(30, Math.max(chromaA.durationSec, chromaB.durationSec) * 0.5);
  const maxLagFrames = Math.floor(maxLagSec / tpf);

  const crossCorrelationCurve: { offsetSec: number; correlation: number }[] = [];
  let bestCorr = 0;
  let bestOffsetFrames = 0;

  // Sample step for speed
  const frameStep = 2;
  const sampleFrameCount = 300; // evaluate across up to ~300 frames (~15-30s sample)

  // Evaluate correlation curve
  for (let lag = -maxLagFrames; lag <= maxLagFrames; lag += frameStep) {
    let sumSim = 0;
    let validFrames = 0;

    const startA = Math.max(0, -lag);
    const endA = Math.min(chromaA.numFrames, chromaB.numFrames - lag);

    for (let fA = startA; fA < endA && validFrames < sampleFrameCount; fA += frameStep) {
      const fB = fA + lag;
      if (fB >= 0 && fB < chromaB.numFrames) {
        sumSim += cosineSimilarity12(chromaA.chromaMatrix[fA], chromaB.chromaMatrix[fB]);
        validFrames++;
      }
    }

    const avgCorr = validFrames > 15 ? sumSim / validFrames : 0;
    const offsetSec = parseFloat((lag * tpf).toFixed(2));

    if (avgCorr > bestCorr) {
      bestCorr = avgCorr;
      bestOffsetFrames = lag;
    }

    if (lag % (frameStep * 4) === 0) {
      crossCorrelationCurve.push({ offsetSec, correlation: parseFloat(avgCorr.toFixed(4)) });
    }
  }

  // If a targetOffsetSec was provided from landmark fingerprint, evaluate specifically at that offset
  let finalSimilarity = bestCorr;
  if (targetOffsetSec !== undefined) {
    const targetLagFrames = Math.round(targetOffsetSec / tpf);
    let sumSim = 0;
    let validFrames = 0;
    const startA = Math.max(0, -targetLagFrames);
    const endA = Math.min(chromaA.numFrames, chromaB.numFrames - targetLagFrames);

    for (let fA = startA; fA < endA; fA += 2) {
      const fB = fA + targetLagFrames;
      if (fB >= 0 && fB < chromaB.numFrames) {
        sumSim += cosineSimilarity12(chromaA.chromaMatrix[fA], chromaB.chromaMatrix[fB]);
        validFrames++;
      }
    }
    if (validFrames > 20) {
      finalSimilarity = sumSim / validFrames;
    }
  }

  return {
    similarity: Math.min(1.0, Math.max(0.0, finalSimilarity)),
    bestShiftOffsetSec: parseFloat((bestOffsetFrames * tpf).toFixed(3)),
    pitchProfileCorrelation: Math.min(1.0, Math.max(0.0, pitchProfileCorrelation)),
    crossCorrelationCurve,
  };
}
