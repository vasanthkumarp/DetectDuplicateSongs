/**
 * Multi-algorithm Audio Song Matcher Engine.
 * Fuses Peak Landmark Constellation Hashing, 12-Pitch Chromagram Dynamic Analysis,
 * and Spectral Envelope Cross-Correlation.
 */

import { DecodedAudio } from './audioDecoder';
import {
  generateLandmarkFingerprint,
  compareLandmarkFingerprints,
  LandmarkFingerprint,
  LandmarkMatchResult,
} from './fingerprint';
import {
  extractChromagram,
  compareChromagrams,
  ChromaFeatures,
  ChromaMatchResult,
} from './chroma';
import {
  computeAudioEnvelope,
  compareEnvelopesAtOffset,
  AudioEnvelope,
} from './spectral';

export type MatchVerdictType =
  | 'IDENTICAL_MASTER'
  | 'SAME_SONG_MODIFIED'
  | 'POSSIBLE_COVER_OR_REMIX'
  | 'DIFFERENT_SONGS';

export interface ComparisonReport {
  fileA: {
    name: string;
    size: number;
    duration: number;
    sampleRate: number;
    originalSampleRate: number;
    channels: number;
    format: string;
  };
  fileB: {
    name: string;
    size: number;
    duration: number;
    sampleRate: number;
    originalSampleRate: number;
    channels: number;
    format: string;
  };
  overallMatchScore: number; // 0 to 100
  verdict: MatchVerdictType;
  verdictTitle: string;
  verdictDescription: string;
  timeOffsetSec: number; // seconds File B is shifted relative to File A
  overlapDurationSec: number;
  qualityRecommendation: {
    preferredFile: 'A' | 'B' | 'EQUAL';
    reason: string;
  };
  metrics: {
    landmarkCoherence: number; // 0 to 100
    matchedLandmarkHashes: number;
    chromaHarmonicSimilarity: number; // 0 to 100
    pitchProfileCorrelation: number; // 0 to 100
    spectralEnvelopeMatch: number; // 0 to 100
    durationDifferenceSec: number;
  };
  landmarksA: LandmarkFingerprint;
  landmarksB: LandmarkFingerprint;
  landmarkMatch: LandmarkMatchResult;
  chromaA: ChromaFeatures;
  chromaB: ChromaFeatures;
  chromaMatch: ChromaMatchResult;
  envelopeA: AudioEnvelope;
  envelopeB: AudioEnvelope;
}

export function compareAudioFiles(
  audioA: DecodedAudio,
  audioB: DecodedAudio
): ComparisonReport {
  // 1. Landmark Constellation Fingerprint
  const landmarksA = generateLandmarkFingerprint(audioA.channelData, audioA.sampleRate);
  const landmarksB = generateLandmarkFingerprint(audioB.channelData, audioB.sampleRate);
  const landmarkMatch = compareLandmarkFingerprints(landmarksA, landmarksB);

  // Determine alignment offset (prefer landmark offset if coherent, otherwise chroma offset)
  let bestOffset = landmarkMatch.dominantOffsetSec;

  // 2. Harmonic Chromagram Analysis
  const chromaA = extractChromagram(audioA.channelData, audioA.sampleRate);
  const chromaB = extractChromagram(audioB.channelData, audioB.sampleRate);
  const chromaMatch = compareChromagrams(
    chromaA,
    chromaB,
    landmarkMatch.coherenceScore > 0.3 ? bestOffset : undefined
  );

  if (landmarkMatch.coherenceScore < 0.25 && chromaMatch.similarity > 0.65) {
    bestOffset = chromaMatch.bestShiftOffsetSec;
  }

  // 3. Spectral RMS Envelope Cross-Correlation
  const envelopeA = computeAudioEnvelope(audioA.channelData, audioA.sampleRate);
  const envelopeB = computeAudioEnvelope(audioB.channelData, audioB.sampleRate);
  const envelopeMatch = compareEnvelopesAtOffset(envelopeA, envelopeB, bestOffset);

  // 4. Multi-Factor Scoring
  const landmarkScore = landmarkMatch.coherenceScore * 100;
  const chromaScore = chromaMatch.similarity * 100;
  const envelopeScore = envelopeMatch * 100;
  const pitchProfileScore = chromaMatch.pitchProfileCorrelation * 100;

  // Calculate composite score
  let compositeScore = 0;
  if (landmarkScore > 35) {
    // Strong landmark match is gold standard for identical recording
    compositeScore = 0.55 * landmarkScore + 0.30 * chromaScore + 0.15 * envelopeScore;
  } else if (chromaScore > 65) {
    // Harmonic match (covers, acoustic versions, severe re-encoding)
    compositeScore = 0.20 * landmarkScore + 0.55 * chromaScore + 0.25 * pitchProfileScore;
  } else {
    // Unmatched
    compositeScore = Math.max(0, 0.3 * landmarkScore + 0.5 * chromaScore + 0.2 * envelopeScore);
  }

  // Cap and scale composite score
  compositeScore = Math.min(100, Math.max(0, Math.round(compositeScore * 10) / 10));

  // Determine Verdict
  let verdict: MatchVerdictType = 'DIFFERENT_SONGS';
  let verdictTitle = 'Different Songs';
  let verdictDescription =
    'No acoustic or harmonic alignment found. The two audio files contain distinct musical compositions.';

  if (compositeScore >= 88 && (landmarkScore >= 60 || chromaScore >= 85)) {
    verdict = 'IDENTICAL_MASTER';
    verdictTitle = 'Exact Song Match (Identical Master)';
    verdictDescription =
      Math.abs(bestOffset) < 0.2
        ? 'Both files contain the exact same song recording with matching acoustic landmarks and harmonics.'
        : `Both files contain the exact same song, but File B is time-shifted by ${bestOffset > 0 ? '+' : ''}${bestOffset.toFixed(2)}s (e.g. intro trimmed or leading silence).`;
  } else if (compositeScore >= 70 || (chromaScore >= 80 && landmarkScore >= 25)) {
    verdict = 'SAME_SONG_MODIFIED';
    verdictTitle = 'Same Song (Re-encoded / Trimmed / Modified)';
    verdictDescription =
      'High harmonic and spectral correlation detected. Likely the same original song with different bitrate compression, EQ mastering, or edit length.';
  } else if (compositeScore >= 52 || chromaScore >= 68) {
    verdict = 'POSSIBLE_COVER_OR_REMIX';
    verdictTitle = 'Possible Cover / Remix / Alternate Mix';
    verdictDescription =
      'Shares identical chord progression and melodic pitch profile, but exhibits acoustic arrangement or tempo divergence.';
  }

  // Determine overlap duration
  const startA = Math.max(0, -bestOffset);
  const startB = Math.max(0, bestOffset);
  const overlapDurationSec = Math.max(0, Math.min(audioA.duration - startA, audioB.duration - startB));

  // Quality recommendation (which file should the user keep?)
  let preferredFile: 'A' | 'B' | 'EQUAL' = 'EQUAL';
  let reason = 'Both files have comparable quality and duration.';

  if (verdict === 'IDENTICAL_MASTER' || verdict === 'SAME_SONG_MODIFIED') {
    const rateA = audioA.originalSampleRate;
    const rateB = audioB.originalSampleRate;
    const sizeA = audioA.fileSize;
    const sizeB = audioB.fileSize;
    const durA = audioA.duration;
    const durB = audioB.duration;

    if (sizeB > sizeA * 1.3 && rateB >= rateA) {
      preferredFile = 'B';
      reason = `File B has higher bitrate/file size (${(sizeB / 1024 / 1024).toFixed(2)} MB vs ${(sizeA / 1024 / 1024).toFixed(2)} MB).`;
    } else if (sizeA > sizeB * 1.3 && rateA >= rateB) {
      preferredFile = 'A';
      reason = `File A has higher bitrate/file size (${(sizeA / 1024 / 1024).toFixed(2)} MB vs ${(sizeB / 1024 / 1024).toFixed(2)} MB).`;
    } else if (durA > durB + 3) {
      preferredFile = 'A';
      reason = `File A is longer (${durA.toFixed(1)}s vs ${durB.toFixed(1)}s), preserving full intro/outro.`;
    } else if (durB > durA + 3) {
      preferredFile = 'B';
      reason = `File B is longer (${durB.toFixed(1)}s vs ${durA.toFixed(1)}s), preserving full intro/outro.`;
    }
  }

  return {
    fileA: {
      name: audioA.fileName,
      size: audioA.fileSize,
      duration: audioA.duration,
      sampleRate: audioA.sampleRate,
      originalSampleRate: audioA.originalSampleRate,
      channels: audioA.numberOfChannels,
      format: audioA.fileType,
    },
    fileB: {
      name: audioB.fileName,
      size: audioB.fileSize,
      duration: audioB.duration,
      sampleRate: audioB.sampleRate,
      originalSampleRate: audioB.originalSampleRate,
      channels: audioB.numberOfChannels,
      format: audioB.fileType,
    },
    overallMatchScore: compositeScore,
    verdict,
    verdictTitle,
    verdictDescription,
    timeOffsetSec: bestOffset,
    overlapDurationSec,
    qualityRecommendation: {
      preferredFile,
      reason,
    },
    metrics: {
      landmarkCoherence: Math.round(landmarkScore * 10) / 10,
      matchedLandmarkHashes: landmarkMatch.matchedHashesCount,
      chromaHarmonicSimilarity: Math.round(chromaScore * 10) / 10,
      pitchProfileCorrelation: Math.round(pitchProfileScore * 10) / 10,
      spectralEnvelopeMatch: Math.round(envelopeScore * 10) / 10,
      durationDifferenceSec: Math.abs(audioA.duration - audioB.duration),
    },
    landmarksA,
    landmarksB,
    landmarkMatch,
    chromaA,
    chromaB,
    chromaMatch,
    envelopeA,
    envelopeB,
  };
}
