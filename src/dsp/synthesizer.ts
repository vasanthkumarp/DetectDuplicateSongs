/**
 * Procedural Audio Synthesizer for Demo Audio Generation.
 * Synthesizes musical themes directly into Float32Array / AudioBuffer for instant testing.
 */

import { DecodedAudio, getAudioContext } from './audioDecoder';

export interface DemoPair {
  id: string;
  title: string;
  category: string;
  description: string;
  fileAName: string;
  fileBName: string;
  expectedVerdict: 'IDENTICAL_MASTER' | 'SAME_SONG_MODIFIED' | 'DIFFERENT_SONGS';
}

export const DEMO_PRESETS: DemoPair[] = [
  {
    id: 'movie_theme_offset',
    title: 'Romantic Film Theme (Offset & Low-Bitrate Simulation)',
    category: 'Duplicate Detection',
    description: 'Same movie song, but File B has 3.2s intro silence, EQ compression, and completely mismatched filenames.',
    fileAName: 'Aashiqui2_TumHiHo_OriginalMaster_320kbps.wav',
    fileBName: 'Track_07_WhatsApp_Audio_2021_corrupt_tags.mp3',
    expectedVerdict: 'IDENTICAL_MASTER',
  },
  {
    id: 'action_soundtrack_trim',
    title: 'Cinematic Action Theme (Intro Trimmed & Boosted)',
    category: 'Trimmed Duplicate',
    description: 'Same energetic film theme, but File B starts 2.0s later with different EQ profile.',
    fileAName: 'MissionImpossible_FilmScore_StudioFLAC.flac',
    fileBName: 'chase_scene_audio_rip_unknown.aac',
    expectedVerdict: 'SAME_SONG_MODIFIED',
  },
  {
    id: 'different_songs',
    title: 'Completely Different Film Songs',
    category: 'Negative Control',
    description: 'A romantic piano ballad compared with an upbeat electronic dance track.',
    fileAName: 'Romantic_Piano_Melody_In_C.mp3',
    fileBName: 'Upbeat_Club_Electro_Drop.mp3',
    expectedVerdict: 'DIFFERENT_SONGS',
  },
];

// Helper to calculate frequency of MIDI note
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Synthesizes a Romantic Film Theme with chord progression and melodic lead.
 */
export function synthesizeRomanticTheme(
  durationSec: number = 18,
  sampleRate: number = 22050,
  options: {
    offsetSec?: number;
    lowPassFilter?: boolean;
    volumeMultiplier?: number;
  } = {}
): Float32Array {
  const totalSamples = Math.floor(durationSec * sampleRate);
  const buffer = new Float32Array(totalSamples);
  const startSample = Math.floor((options.offsetSec || 0) * sampleRate);
  const vol = options.volumeMultiplier ?? 1.0;

  // Chord progression: Am (57, 60, 64) -> F (53, 57, 60) -> C (48, 52, 55) -> G (55, 59, 62)
  const chords = [
    [57, 60, 64, 69], // Am
    [53, 57, 60, 65], // F
    [48, 52, 55, 60], // C
    [55, 59, 62, 67], // G
  ];

  // Lead melody notes (MIDI) and beat durations (seconds)
  const melody = [
    { note: 69, dur: 0.8 }, // A4
    { note: 72, dur: 0.8 }, // C5
    { note: 71, dur: 0.4 }, // B4
    { note: 69, dur: 1.2 }, // A4
    { note: 65, dur: 0.8 }, // F4
    { note: 67, dur: 0.8 }, // G4
    { note: 69, dur: 1.6 }, // A4
    { note: 64, dur: 0.8 }, // E4
    { note: 67, dur: 0.8 }, // G4
    { note: 65, dur: 0.4 }, // F4
    { note: 64, dur: 1.2 }, // E4
    { note: 62, dur: 0.8 }, // D4
    { note: 60, dur: 0.8 }, // C4
    { note: 59, dur: 1.6 }, // B3
  ];

  const bpm = 80;
  const beatSec = 60 / bpm;
  const chordDurSec = beatSec * 4; // 4 beats per chord

  for (let i = startSample; i < totalSamples; i++) {
    const t = (i - startSample) / sampleRate;
    let sampleVal = 0;

    // 1. Chords (Pads)
    const chordIdx = Math.floor(t / chordDurSec) % chords.length;
    const currentChord = chords[chordIdx];
    for (const note of currentChord) {
      const f = midiToFreq(note);
      // Soft saw wave with vibrato
      const vibrato = 1 + 0.003 * Math.sin(2 * Math.PI * 5 * t);
      const phase = 2 * Math.PI * f * vibrato * t;
      const padWave = Math.sin(phase) * 0.5 + Math.sin(phase * 2) * 0.25;
      sampleVal += padWave * 0.12;
    }

    // 2. Bassline
    const bassNote = currentChord[0] - 24;
    const bassFreq = midiToFreq(bassNote);
    sampleVal += Math.sin(2 * Math.PI * bassFreq * t) * 0.25;

    // 3. Lead melody
    let melTime = t % 12; // loop 12s phrase
    let accumTime = 0;
    for (const mel of melody) {
      if (melTime >= accumTime && melTime < accumTime + mel.dur) {
        const noteProgress = (melTime - accumTime) / mel.dur;
        const envelope = Math.sin(Math.PI * Math.min(1, noteProgress * 1.5)) * Math.exp(-noteProgress * 0.5);
        const melFreq = midiToFreq(mel.note);
        const melWave =
          Math.sin(2 * Math.PI * melFreq * t) +
          0.3 * Math.sin(4 * Math.PI * melFreq * t) +
          0.15 * Math.sin(6 * Math.PI * melFreq * t);
        sampleVal += melWave * envelope * 0.35;
        break;
      }
      accumTime += mel.dur;
    }

    // 4. Subtle percussion / heartbeat kick on beats
    const beatPhase = (t % beatSec) / beatSec;
    if (beatPhase < 0.15) {
      const kickFreq = 120 * Math.exp(-beatPhase * 30) + 40;
      sampleVal += Math.sin(2 * Math.PI * kickFreq * beatPhase) * (1 - beatPhase / 0.15) * 0.3;
    }

    buffer[i] = sampleVal * vol;
  }

  // Apply optional low-pass / compression simulation
  if (options.lowPassFilter) {
    let prev = 0;
    const alpha = 0.35; // simple 1-pole IIR lowpass
    for (let i = 0; i < totalSamples; i++) {
      buffer[i] = alpha * buffer[i] + (1 - alpha) * prev;
      prev = buffer[i];
    }
  }

  return buffer;
}

/**
 * Synthesizes an Upbeat Action / Cinematic Percussive Theme.
 */
export function synthesizeActionTheme(
  durationSec: number = 16,
  sampleRate: number = 22050,
  options: { offsetSec?: number; bassBoost?: boolean } = {}
): Float32Array {
  const totalSamples = Math.floor(durationSec * sampleRate);
  const buffer = new Float32Array(totalSamples);
  const startSample = Math.floor((options.offsetSec || 0) * sampleRate);
  const bpm = 128;
  const beatSec = 60 / bpm;

  const riffNotes = [36, 36, 39, 36, 41, 36, 42, 41]; // C1 minor rock riff

  for (let i = startSample; i < totalSamples; i++) {
    const t = (i - startSample) / sampleRate;
    let sampleVal = 0;

    // Riff bass
    const sixteenth = Math.floor(t / (beatSec / 4)) % riffNotes.length;
    const note = riffNotes[sixteenth];
    const freq = midiToFreq(note);
    const subTime = t % (beatSec / 4);
    const env = Math.exp(-subTime * 12);
    const saw = (2 * ((freq * t) % 1) - 1);
    sampleVal += saw * env * (options.bassBoost ? 0.5 : 0.35);

    // Kick drum on 1, 2, 3, 4
    const beatPos = (t % beatSec) / beatSec;
    if (beatPos < 0.12) {
      const kickFreq = 140 * Math.exp(-beatPos * 35) + 45;
      sampleVal += Math.sin(2 * Math.PI * kickFreq * beatPos) * 0.45;
    }

    // Snare drum on 2 and 4
    const measurePos = (t % (beatSec * 2)) / (beatSec * 2);
    if (measurePos > 0.5 && measurePos < 0.65) {
      const snarePhase = (measurePos - 0.5) / 0.15;
      const noise = (Math.random() * 2 - 1) * (1 - snarePhase);
      const tone = Math.sin(2 * Math.PI * 220 * (measurePos - 0.5)) * (1 - snarePhase);
      sampleVal += (noise * 0.3 + tone * 0.2);
    }

    buffer[i] = sampleVal;
  }

  return buffer;
}

/**
 * Synthesizes an Electronic Upbeat Club Track (Distinct melody for negative test).
 */
export function synthesizeElectroTrack(
  durationSec: number = 16,
  sampleRate: number = 22050
): Float32Array {
  const totalSamples = Math.floor(durationSec * sampleRate);
  const buffer = new Float32Array(totalSamples);
  const bpm = 124;
  const beatSec = 60 / bpm;
  const melodyNotes = [72, 75, 79, 82, 84, 79, 75, 72]; // Pentatonic EDM lead

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    let sampleVal = 0;

    // Arp lead
    const step = Math.floor(t / (beatSec / 4)) % melodyNotes.length;
    const freq = midiToFreq(melodyNotes[step]);
    const stepTime = t % (beatSec / 4);
    const env = Math.exp(-stepTime * 10);
    const square = Math.sin(2 * Math.PI * freq * t) > 0 ? 0.3 : -0.3;
    sampleVal += square * env * 0.35;

    // Offbeat hi-hat
    const hatPhase = ((t + beatSec / 2) % beatSec) / beatSec;
    if (hatPhase < 0.1) {
      const hatNoise = (Math.random() * 2 - 1) * (1 - hatPhase / 0.1);
      sampleVal += hatNoise * 0.2;
    }

    buffer[i] = sampleVal;
  }

  return buffer;
}

/**
 * Converts synthetic Float32Array into a full DecodedAudio object ready for comparison.
 */
export function createDecodedAudioFromFloat32(
  data: Float32Array,
  fileName: string,
  sampleRate: number = 22050
): DecodedAudio {
  const ctx = getAudioContext();
  const buffer = ctx.createBuffer(1, data.length, sampleRate);
  buffer.copyToChannel(data, 0);

  // Normalize
  let max = 0;
  for (let i = 0; i < data.length; i++) {
    const a = Math.abs(data[i]);
    if (a > max) max = a;
  }
  const norm = new Float32Array(data.length);
  const factor = max > 0.001 ? 0.9 / max : 1;
  for (let i = 0; i < data.length; i++) {
    norm[i] = data[i] * factor;
  }

  return {
    originalSampleRate: sampleRate,
    sampleRate: 11025, // analysis target rate
    duration: data.length / sampleRate,
    numberOfChannels: 1,
    channelData: resampleFloat32(norm, sampleRate, 11025),
    rawBuffer: buffer,
    fileName,
    fileSize: data.length * 2, // simulated size
    fileType: 'audio/wav',
  };
}

function resampleFloat32(source: Float32Array, srcRate: number, targetRate: number): Float32Array {
  const targetLength = Math.floor((source.length * targetRate) / srcRate);
  const target = new Float32Array(targetLength);
  const ratio = srcRate / targetRate;
  for (let i = 0; i < targetLength; i++) {
    const origIdx = i * ratio;
    const idx0 = Math.floor(origIdx);
    const idx1 = Math.min(idx0 + 1, source.length - 1);
    const frac = origIdx - idx0;
    target[i] = source[idx0] * (1 - frac) + source[idx1] * frac;
  }
  return target;
}

/**
 * Generates a pre-configured demo pair.
 */
export function generateDemoPair(presetId: string): { audioA: DecodedAudio; audioB: DecodedAudio } {
  const sampleRate = 22050;
  const duration = 16;

  if (presetId === 'movie_theme_offset') {
    // Romantic theme original vs same song with 3.2s silence and simulated 64kbps lowpass
    const dataA = synthesizeRomanticTheme(duration, sampleRate, { offsetSec: 0 });
    const dataB = synthesizeRomanticTheme(duration, sampleRate, {
      offsetSec: 3.2,
      lowPassFilter: true,
      volumeMultiplier: 0.85,
    });
    return {
      audioA: createDecodedAudioFromFloat32(dataA, 'Aashiqui2_TumHiHo_OriginalMaster_320kbps.wav', sampleRate),
      audioB: createDecodedAudioFromFloat32(dataB, 'Track_07_WhatsApp_Audio_2021_corrupt_tags.mp3', sampleRate),
    };
  }

  if (presetId === 'action_soundtrack_trim') {
    // Action theme vs same theme trimmed + bass boost
    const dataA = synthesizeActionTheme(duration, sampleRate, { offsetSec: 0 });
    const dataB = synthesizeActionTheme(duration, sampleRate, { offsetSec: 2.0, bassBoost: true });
    return {
      audioA: createDecodedAudioFromFloat32(dataA, 'MissionImpossible_FilmScore_StudioFLAC.flac', sampleRate),
      audioB: createDecodedAudioFromFloat32(dataB, 'chase_scene_audio_rip_unknown.aac', sampleRate),
    };
  }

  // Different songs
  const dataA = synthesizeRomanticTheme(duration, sampleRate);
  const dataB = synthesizeElectroTrack(duration, sampleRate);
  return {
    audioA: createDecodedAudioFromFloat32(dataA, 'Romantic_Piano_Melody_In_C.mp3', sampleRate),
    audioB: createDecodedAudioFromFloat32(dataB, 'Upbeat_Club_Electro_Drop.mp3', sampleRate),
  };
}
