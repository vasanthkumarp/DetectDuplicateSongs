/**
 * Audio decoding and pre-processing utilities using Web Audio API.
 * Supports MP3, WAV, AAC, M4A, OGG, FLAC.
 */

export interface DecodedAudio {
  originalSampleRate: number;
  sampleRate: number;
  duration: number;
  numberOfChannels: number;
  channelData: Float32Array; // mono downmixed and downsampled
  rawBuffer: AudioBuffer;
  fileName: string;
  fileSize: number;
  fileType: string;
}

let sharedAudioCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedAudioCtx = new AudioContextClass();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

/**
 * Decodes an ArrayBuffer or File into audio buffer and downsamples to target sample rate (e.g. 11025Hz mono).
 */
export async function decodeAudioFile(
  file: File,
  targetSampleRate: number = 11025,
  maxDurationSeconds: number = 240 // Limit to first 4 minutes for speed if large
): Promise<DecodedAudio> {
  const arrayBuffer = await file.arrayBuffer();
  return decodeAudioArrayBuffer(arrayBuffer, file.name, file.size, file.type, targetSampleRate, maxDurationSeconds);
}

export async function decodeAudioArrayBuffer(
  arrayBuffer: ArrayBuffer,
  fileName: string = 'audio.wav',
  fileSize: number = 0,
  fileType: string = 'audio/wav',
  targetSampleRate: number = 11025,
  maxDurationSeconds: number = 240
): Promise<DecodedAudio> {
  const ctx = getAudioContext();
  // Clone array buffer because decodeAudioData detaches the buffer in some browsers
  const bufferCopy = arrayBuffer.slice(0);
  const audioBuffer = await ctx.decodeAudioData(bufferCopy);

  const duration = Math.min(audioBuffer.duration, maxDurationSeconds);
  const origRate = audioBuffer.sampleRate;
  const numChannels = audioBuffer.numberOfChannels;

  // Extract and downmix to mono
  const origLength = Math.floor(duration * origRate);
  const monoOriginal = new Float32Array(origLength);

  for (let c = 0; c < numChannels; c++) {
    const channelData = audioBuffer.getChannelData(c);
    const weight = 1 / numChannels;
    for (let i = 0; i < origLength; i++) {
      monoOriginal[i] += (channelData[i] || 0) * weight;
    }
  }

  // Resample to targetSampleRate using linear interpolation
  const targetLength = Math.floor(duration * targetSampleRate);
  const resampledMono = new Float32Array(targetLength);
  const ratio = origRate / targetSampleRate;

  for (let i = 0; i < targetLength; i++) {
    const origIndex = i * ratio;
    const idx0 = Math.floor(origIndex);
    const idx1 = Math.min(idx0 + 1, origLength - 1);
    const frac = origIndex - idx0;
    resampledMono[i] = monoOriginal[idx0] * (1 - frac) + monoOriginal[idx1] * frac;
  }

  // Peak normalization
  let maxAbs = 0;
  for (let i = 0; i < targetLength; i++) {
    const abs = Math.abs(resampledMono[i]);
    if (abs > maxAbs) maxAbs = abs;
  }
  if (maxAbs > 0.001) {
    const normFactor = 0.95 / maxAbs;
    for (let i = 0; i < targetLength; i++) {
      resampledMono[i] *= normFactor;
    }
  }

  return {
    originalSampleRate: origRate,
    sampleRate: targetSampleRate,
    duration,
    numberOfChannels: numChannels,
    channelData: resampledMono,
    rawBuffer: audioBuffer,
    fileName,
    fileSize: fileSize || arrayBuffer.byteLength,
    fileType: fileType || 'audio/mpeg',
  };
}

/**
 * Creates an AudioBuffer from mono Float32Array for web audio playback.
 */
export function createAudioBufferFromChannelData(
  channelData: Float32Array,
  sampleRate: number
): AudioBuffer {
  const ctx = getAudioContext();
  const buffer = ctx.createBuffer(1, channelData.length, sampleRate);
  buffer.copyToChannel(channelData, 0);
  return buffer;
}
