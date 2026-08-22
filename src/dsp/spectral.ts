/**
 * Spectral energy envelopes, RMS loudness curves, and waveform rendering data.
 */

export interface AudioEnvelope {
  rmsCurve: Float32Array;
  spectralFlux: Float32Array;
  durationSec: number;
  sampleRate: number;
  timePerPoint: number;
}

/**
 * Computes root-mean-square energy envelope of the audio signal.
 */
export function computeAudioEnvelope(
  samples: Float32Array,
  sampleRate: number = 11025,
  windowMs: number = 50 // 50ms window
): AudioEnvelope {
  const windowSize = Math.floor((sampleRate * windowMs) / 1000);
  const hopSize = Math.floor(windowSize / 2);
  const numPoints = Math.max(1, Math.floor((samples.length - windowSize) / hopSize));

  const rmsCurve = new Float32Array(numPoints);
  const spectralFlux = new Float32Array(numPoints);
  const timePerPoint = hopSize / sampleRate;

  let maxRms = 0;

  for (let i = 0; i < numPoints; i++) {
    const offset = i * hopSize;
    let sumSq = 0;
    for (let j = 0; j < windowSize; j++) {
      const s = samples[offset + j] || 0;
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / windowSize);
    rmsCurve[i] = rms;
    if (rms > maxRms) maxRms = rms;

    // Approximate flux as delta RMS
    if (i > 0) {
      spectralFlux[i] = Math.max(0, rms - rmsCurve[i - 1]);
    }
  }

  // Normalize RMS curve
  if (maxRms > 0.001) {
    for (let i = 0; i < numPoints; i++) {
      rmsCurve[i] /= maxRms;
    }
  }

  return {
    rmsCurve,
    spectralFlux,
    durationSec: samples.length / sampleRate,
    sampleRate,
    timePerPoint,
  };
}

/**
 * Computes Normalized Cross-Correlation between two RMS envelopes at an offset.
 */
export function compareEnvelopesAtOffset(
  envA: AudioEnvelope,
  envB: AudioEnvelope,
  offsetSec: number
): number {
  const tpp = envA.timePerPoint;
  const lagPoints = Math.round(offsetSec / tpp);

  const startA = Math.max(0, -lagPoints);
  const endA = Math.min(envA.rmsCurve.length, envB.rmsCurve.length - lagPoints);

  if (endA - startA < 20) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = startA; i < endA; i++) {
    const vA = envA.rmsCurve[i];
    const vB = envB.rmsCurve[i + lagPoints];
    dot += vA * vB;
    normA += vA * vA;
    normB += vB * vB;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 1e-6 ? Math.max(0, Math.min(1.0, dot / denom)) : 0;
}

/**
 * Generates downsampled waveform peaks for fast 60fps canvas rendering.
 */
export function generateWaveformPeaks(
  samples: Float32Array,
  targetWidthPx: number = 800
): { min: Float32Array; max: Float32Array } {
  const min = new Float32Array(targetWidthPx);
  const max = new Float32Array(targetWidthPx);
  const step = samples.length / targetWidthPx;

  for (let i = 0; i < targetWidthPx; i++) {
    const start = Math.floor(i * step);
    const end = Math.floor((i + 1) * step);
    let minVal = 1.0;
    let maxVal = -1.0;

    for (let j = start; j < end; j++) {
      const val = samples[j];
      if (val < minVal) minVal = val;
      if (val > maxVal) maxVal = val;
    }

    min[i] = minVal === 1.0 ? 0 : minVal;
    max[i] = maxVal === -1.0 ? 0 : maxVal;
  }

  return { min, max };
}
