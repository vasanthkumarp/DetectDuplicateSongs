import React from 'react';
import { DEMO_PRESETS, DemoPair, generateDemoPair } from '../dsp/synthesizer';
import { DecodedAudio } from '../dsp/audioDecoder';
import { Play, Sparkles, Music2, CheckCircle2, ShieldAlert, ArrowRight } from 'lucide-react';

interface DemoPresetPickerProps {
  onLoadPreset: (audioA: DecodedAudio, audioB: DecodedAudio, preset: DemoPair) => void;
  isLoading: boolean;
}

export const DemoPresetPicker: React.FC<DemoPresetPickerProps> = ({
  onLoadPreset,
  isLoading,
}) => {
  const handleSelect = (preset: DemoPair) => {
    const { audioA, audioB } = generateDemoPair(preset.id);
    onLoadPreset(audioA, audioB, preset);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-6 shadow-sm">
        <div className="flex items-center space-x-3 mb-2">
          <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400">
            <Music2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-zinc-100">
              Pre-Synthesized Demo Audio Pairs
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Test instant in-browser acoustic fingerprinting and duplicate song detection without needing audio files on your device.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {DEMO_PRESETS.map((preset) => {
          const isIdentical = preset.expectedVerdict === 'IDENTICAL_MASTER';
          const isTrimmed = preset.expectedVerdict === 'SAME_SONG_MODIFIED';

          return (
            <div
              key={preset.id}
              className="bg-zinc-900/70 border border-zinc-800 hover:border-zinc-700 rounded-xl p-5 flex flex-col justify-between space-y-4 transition-all shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider bg-zinc-800 text-zinc-300">
                    {preset.category}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                      isIdentical
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : isTrimmed
                        ? 'bg-teal-500/15 text-teal-400 border border-teal-500/30'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {isIdentical ? 'Exact Match' : isTrimmed ? 'Trimmed Cut' : 'Distinct Songs'}
                  </span>
                </div>

                <h3 className="text-sm font-bold text-zinc-100 mb-1">{preset.title}</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">{preset.description}</p>

                <div className="mt-4 pt-3 border-t border-zinc-800/80 space-y-1.5 text-[11px] font-mono text-zinc-400">
                  <div className="truncate">
                    <span className="text-emerald-400 font-bold">Track A:</span> {preset.fileAName}
                  </div>
                  <div className="truncate">
                    <span className="text-cyan-400 font-bold">Track B:</span> {preset.fileBName}
                  </div>
                </div>
              </div>

              <button
                onClick={() => handleSelect(preset)}
                disabled={isLoading}
                className="w-full py-2 px-3 rounded-lg bg-zinc-800 hover:bg-emerald-500 hover:text-zinc-950 text-zinc-200 font-semibold text-xs transition-colors flex items-center justify-center space-x-1.5 shadow"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Load & Compare This Pair</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
