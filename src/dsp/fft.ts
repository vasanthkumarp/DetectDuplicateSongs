/**
 * Fast Fourier Transform (FFT) implementation and Windowing functions.
 * Optimized for real-time audio spectral analysis and fingerprinting in the browser.
 */

export interface FFTResult {
  real: Float32Array;
  imag: Float32Array;
  magnitudes: Float32Array;
}

/**
 * Precomputed Hanning Window
 */
export function createHanningWindow(size: number): Float32Array {
  const win = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
  }
  return win;
}

/**
 * In-place Radix-2 Cooley-Tukey FFT.
 * `size` must be a power of 2.
 */
export function computeFFT(real: Float32Array, imag: Float32Array, size: number): void {
  // Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < size - 1; i++) {
    if (i < j) {
      const tempR = real[i];
      real[i] = real[j];
      real[j] = tempR;

      const tempI = imag[i];
      imag[i] = imag[j];
      imag[j] = tempI;
    }
    let k = size >> 1;
    while (k <= j) {
      j -= k;
      k >>= 1;
    }
    j += k;
  }

  // Cooley-Tukey computation
  for (let len = 2; len <= size; len <<= 1) {
    const halfLen = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wStepR = Math.cos(angle);
    const wStepI = Math.sin(angle);

    for (let i = 0; i < size; i += len) {
      let wR = 1.0;
      let wI = 0.0;

      for (let k = 0; k < halfLen; k++) {
        const pos = i + k;
        const matchPos = pos + halfLen;

        const uR = real[pos];
        const uI = imag[pos];

        const tR = wR * real[matchPos] - wI * imag[matchPos];
        const tI = wR * imag[matchPos] + wI * real[matchPos];

        real[pos] = uR + tR;
        imag[pos] = uI + tI;
        real[matchPos] = uR - tR;
        imag[matchPos] = uI - tI;

        const nextWR = wR * wStepR - wI * wStepI;
        const nextWI = wR * wStepI + wI * wStepR;
        wR = nextWR;
        wI = nextWI;
      }
    }
  }
}

/**
 * Computes Short-Time Fourier Transform (STFT) for an audio buffer.
 * Returns array of magnitude frames (size = fftSize / 2).
 */
export function computeSTFT(
  samples: Float32Array,
  fftSize: number = 2048,
  hopSize: number = 512
): Float32Array[] {
  const window = createHanningWindow(fftSize);
  const numFrames = Math.max(1, Math.floor((samples.length - fftSize) / hopSize) + 1);
  const numBins = fftSize / 2;
  const frames: Float32Array[] = [];

  const real = new Float32Array(fftSize);
  const imag = new Float32Array(fftSize);

  for (let f = 0; f < numFrames; f++) {
    const offset = f * hopSize;
    for (let i = 0; i < fftSize; i++) {
      const idx = offset + i;
      real[i] = idx < samples.length ? samples[idx] * window[i] : 0;
      imag[i] = 0;
    }

    computeFFT(real, imag, fftSize);

    const magnitudes = new Float32Array(numBins);
    for (let i = 0; i < numBins; i++) {
      const mag = Math.sqrt(real[i] * real[i] + imag[i] * imag[i]);
      magnitudes[i] = mag;
    }

    frames.push(magnitudes);
  }

  return frames;
}
