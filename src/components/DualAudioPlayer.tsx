import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Volume2, Sliders, ShieldCheck, Repeat } from 'lucide-react';
import { DecodedAudio, getAudioContext } from '../dsp/audioDecoder';

interface DualAudioPlayerProps {
  audioA: DecodedAudio;
  audioB: DecodedAudio;
  timeOffsetSec: number;
  onTimeUpdate: (timeA: number, timeB: number) => void;
}

export const DualAudioPlayer: React.FC<DualAudioPlayerProps> = ({
  audioA,
  audioB,
  timeOffsetSec,
  onTimeUpdate,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSynced, setIsSynced] = useState(true);
  const [crossfade, setCrossfade] = useState(50); // 0 = 100% Track A, 100 = 100% Track B
  const [phaseInvert, setPhaseInvert] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  // Web Audio Nodes refs
  const sourceNodeARef = useRef<AudioBufferSourceNode | null>(null);
  const sourceNodeBRef = useRef<AudioBufferSourceNode | null>(null);
  const gainNodeARef = useRef<GainNode | null>(null);
  const gainNodeBRef = useRef<GainNode | null>(null);
  const startTimeRef = useRef<number>(0);
  const pauseOffsetRef = useRef<number>(0);
  const animFrameRef = useRef<number | null>(null);

  const maxDuration = Math.max(audioA.duration, audioB.duration);

  // Stop playback on unmount
  useEffect(() => {
    return () => {
      stopPlayback();
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [audioA, audioB]);

  // Adjust gains when crossfader or phase invert changes
  useEffect(() => {
    if (gainNodeARef.current && gainNodeBRef.current) {
      const volA = Math.cos((crossfade / 100) * 0.5 * Math.PI);
      const volB = Math.sin((crossfade / 100) * 0.5 * Math.PI) * (phaseInvert ? -1 : 1);
      gainNodeARef.current.gain.value = volA;
      gainNodeBRef.current.gain.value = volB;
    }
  }, [crossfade, phaseInvert]);

  const startPlayback = (fromOffset: number = pauseOffsetRef.current) => {
    stopPlayback();
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') ctx.resume();

    // Gain Nodes
    const gainA = ctx.createGain();
    const gainB = ctx.createGain();
    const volA = Math.cos((crossfade / 100) * 0.5 * Math.PI);
    const volB = Math.sin((crossfade / 100) * 0.5 * Math.PI) * (phaseInvert ? -1 : 1);
    gainA.gain.value = volA;
    gainB.gain.value = volB;

    gainA.connect(ctx.destination);
    gainB.connect(ctx.destination);

    gainNodeARef.current = gainA;
    gainNodeBRef.current = gainB;

    // Track A Source
    const srcA = ctx.createBufferSource();
    srcA.buffer = audioA.rawBuffer;
    srcA.connect(gainA);
    srcA.loop = isLooping;

    // Track B Source
    const srcB = ctx.createBufferSource();
    srcB.buffer = audioB.rawBuffer;
    srcB.connect(gainB);
    srcB.loop = isLooping;

    sourceNodeARef.current = srcA;
    sourceNodeBRef.current = srcB;

    const startTime = ctx.currentTime;
    startTimeRef.current = startTime;
    pauseOffsetRef.current = fromOffset;

    // Calculate start positions
    const offsetA = fromOffset;
    const offsetB = isSynced ? Math.max(0, fromOffset + timeOffsetSec) : fromOffset;

    if (offsetA < audioA.duration) {
      srcA.start(0, offsetA);
    }
    if (offsetB < audioB.duration) {
      srcB.start(0, offsetB);
    }

    setIsPlaying(true);

    // Animation frame for scrubber update
    const updateLoop = () => {
      if (!sourceNodeARef.current && !sourceNodeBRef.current) return;
      const elapsed = ctx.currentTime - startTimeRef.current + pauseOffsetRef.current;
      if (elapsed > maxDuration && !isLooping) {
        stopPlayback();
        pauseOffsetRef.current = 0;
        setCurrentTime(0);
        onTimeUpdate(0, 0);
        return;
      }

      const tA = Math.min(audioA.duration, Math.max(0, elapsed));
      const tB = isSynced
        ? Math.min(audioB.duration, Math.max(0, elapsed + timeOffsetSec))
        : Math.min(audioB.duration, Math.max(0, elapsed));

      setCurrentTime(elapsed);
      onTimeUpdate(tA, tB);
      animFrameRef.current = requestAnimationFrame(updateLoop);
    };
    animFrameRef.current = requestAnimationFrame(updateLoop);
  };

  const stopPlayback = () => {
    if (sourceNodeARef.current) {
      try {
        sourceNodeARef.current.stop();
        sourceNodeARef.current.disconnect();
      } catch {}
      sourceNodeARef.current = null;
    }
    if (sourceNodeBRef.current) {
      try {
        sourceNodeBRef.current.stop();
        sourceNodeBRef.current.disconnect();
      } catch {}
      sourceNodeBRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    setIsPlaying(false);
  };

  const togglePlay = () => {
    if (isPlaying) {
      const ctx = getAudioContext();
      pauseOffsetRef.current = ctx.currentTime - startTimeRef.current + pauseOffsetRef.current;
      stopPlayback();
    } else {
      startPlayback(pauseOffsetRef.current);
    }
  };

  const handleReset = () => {
    stopPlayback();
    pauseOffsetRef.current = 0;
    setCurrentTime(0);
    onTimeUpdate(0, isSynced ? Math.max(0, timeOffsetSec) : 0);
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    pauseOffsetRef.current = val;
    setCurrentTime(val);
    const tA = Math.min(audioA.duration, Math.max(0, val));
    const tB = isSynced
      ? Math.min(audioB.duration, Math.max(0, val + timeOffsetSec))
      : Math.min(audioB.duration, Math.max(0, val));
    onTimeUpdate(tA, tB);

    if (isPlaying) {
      startPlayback(val);
    }
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.floor((sec % 1) * 10);
    return `${m}:${s < 10 ? '0' : ''}${s}.${ms}`;
  };

  return (
    <div className="bg-zinc-900/90 rounded-xl border border-zinc-800 p-5 shadow-lg space-y-4">
      {/* Top Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Play/Pause & Reset */}
        <div className="flex items-center space-x-3">
          <button
            onClick={togglePlay}
            className="w-12 h-12 rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 flex items-center justify-center font-bold shadow-md transition-transform active:scale-95"
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 ml-0.5 fill-current" />}
          </button>

          <button
            onClick={handleReset}
            className="w-9 h-9 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 flex items-center justify-center transition-colors"
            title="Reset to Beginning"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            onClick={() => setIsLooping(!isLooping)}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
              isLooping
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-400'
            }`}
            title="Toggle Loop"
          >
            <Repeat className="w-4 h-4" />
          </button>

          <div className="font-mono text-sm text-zinc-200 pl-2">
            <span className="text-emerald-400 font-semibold">{formatTime(currentTime)}</span>
            <span className="text-zinc-500"> / {formatTime(maxDuration)}</span>
          </div>
        </div>

        {/* Sync Mode & Phase Invert Toggles */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => {
              setIsSynced(!isSynced);
              if (isPlaying) startPlayback(currentTime);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 border transition-all ${
              isSynced
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 shadow-sm'
                : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${isSynced ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'}`} />
            <span>Synced Lock ({timeOffsetSec >= 0 ? `+${timeOffsetSec.toFixed(2)}s` : `${timeOffsetSec.toFixed(2)}s`})</span>
          </button>

          <button
            onClick={() => setPhaseInvert(!phaseInvert)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 border transition-all ${
              phaseInvert
                ? 'bg-purple-500/20 border-purple-500/50 text-purple-300 ring-1 ring-purple-500/30'
                : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-zinc-200'
            }`}
            title="Phase Invert Track B: If both tracks are the same studio master, blending 50/50 will cancel sound out to near silence!"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Phase Invert (Cancellation Test)</span>
          </button>
        </div>
      </div>

      {/* Scrubbing Bar */}
      <div>
        <input
          type="range"
          min="0"
          max={maxDuration || 1}
          step="0.05"
          value={currentTime}
          onChange={handleScrub}
          className="w-full h-2 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
        />
      </div>

      {/* Crossfader Section */}
      <div className="bg-zinc-950/80 p-3.5 rounded-lg border border-zinc-850 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center space-x-2 text-xs text-zinc-400 shrink-0">
          <Sliders className="w-4 h-4 text-emerald-400" />
          <span className="font-medium text-zinc-300">A/B Crossfader:</span>
        </div>

        <div className="flex-1 w-full flex items-center space-x-3 max-w-md">
          <span
            className={`text-xs font-semibold cursor-pointer transition-colors ${
              crossfade === 0 ? 'text-emerald-400 underline' : 'text-zinc-400 hover:text-zinc-200'
            }`}
            onClick={() => setCrossfade(0)}
          >
            Solo Track A
          </span>

          <input
            type="range"
            min="0"
            max="100"
            value={crossfade}
            onChange={(e) => setCrossfade(parseInt(e.target.value))}
            className="flex-1 h-2 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-400"
          />

          <span
            className={`text-xs font-semibold cursor-pointer transition-colors ${
              crossfade === 100 ? 'text-cyan-400 underline' : 'text-zinc-400 hover:text-zinc-200'
            }`}
            onClick={() => setCrossfade(100)}
          >
            Solo Track B
          </span>
        </div>

        <div className="text-xs text-zinc-400 font-mono shrink-0">
          {crossfade === 50 ? (
            <span className="text-emerald-400 font-semibold">50% Blend (Stereo Matrix)</span>
          ) : crossfade < 50 ? (
            <span>Track A: {100 - crossfade}%</span>
          ) : (
            <span>Track B: {crossfade}%</span>
          )}
        </div>
      </div>
    </div>
  );
};
