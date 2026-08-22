import React, { useRef } from 'react';
import { UploadCloud, FileAudio, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { DecodedAudio, decodeAudioFile } from '../dsp/audioDecoder';

interface AudioDropzoneProps {
  label: string;
  badge: 'Track A' | 'Track B';
  badgeColor: 'emerald' | 'cyan';
  audio: DecodedAudio | null;
  isLoading: boolean;
  onAudioLoaded: (audio: DecodedAudio) => void;
  onError: (errorMsg: string) => void;
  onClear: () => void;
}

export const AudioDropzone: React.FC<AudioDropzoneProps> = ({
  label,
  badge,
  badgeColor,
  audio,
  isLoading,
  onAudioLoaded,
  onError,
  onClear,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    try {
      const decoded = await decodeAudioFile(file);
      onAudioLoaded(decoded);
    } catch (err: unknown) {
      console.error(err);
      onError(
        err instanceof Error
          ? err.message
          : 'Failed to decode audio file. Make sure it is a valid MP3, WAV, AAC, M4A, OGG, or FLAC.'
      );
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const colorClasses =
    badgeColor === 'emerald'
      ? {
          badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
          borderActive: 'border-emerald-500/40 hover:border-emerald-400',
          accent: 'text-emerald-400',
        }
      : {
          badge: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30',
          borderActive: 'border-cyan-500/40 hover:border-cyan-400',
          accent: 'text-cyan-400',
        };

  return (
    <div className="flex-1 flex flex-col bg-zinc-900/60 rounded-xl border border-zinc-800 p-5 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center space-x-2">
          <span
            className={`px-2.5 py-0.5 rounded text-xs font-semibold uppercase tracking-wider border ${colorClasses.badge}`}
          >
            {badge}
          </span>
          <h3 className="text-sm font-medium text-zinc-200">{label}</h3>
        </div>
        {audio && (
          <button
            onClick={onClear}
            className="text-xs text-zinc-400 hover:text-rose-400 transition-colors flex items-center space-x-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Replace</span>
          </button>
        )}
      </div>

      {/* Main Container */}
      {!audio ? (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onClick={() => fileInputRef.current?.click()}
          className={`flex-1 min-h-[160px] border-2 border-dashed border-zinc-700/80 rounded-lg flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-all hover:bg-zinc-850 ${colorClasses.borderActive}`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.aac,.m4a,.flac,.opus,.wma"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                handleFile(e.target.files[0]);
              }
            }}
          />

          {isLoading ? (
            <div className="flex flex-col items-center space-y-3">
              <div className="w-8 h-8 border-2 border-zinc-700 border-t-emerald-400 rounded-full animate-spin" />
              <p className="text-xs text-zinc-300">Decoding & extracting acoustic features...</p>
            </div>
          ) : (
            <div className="flex flex-col items-center space-y-2.5">
              <div className="w-12 h-12 rounded-full bg-zinc-800/80 flex items-center justify-center text-zinc-400 group-hover:text-zinc-200">
                <UploadCloud className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-medium text-zinc-200">
                  Drop audio file here, or <span className="text-emerald-400 underline">browse</span>
                </p>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  MP3, WAV, AAC, M4A, OGG, FLAC (ignores filename & ID3 tags)
                </p>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-between bg-zinc-950/70 rounded-lg p-4 border border-zinc-800/80">
          <div className="flex items-start space-x-3">
            <div
              className={`w-10 h-10 rounded-lg bg-zinc-900 flex items-center justify-center shrink-0 ${colorClasses.accent}`}
            >
              <FileAudio className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-semibold text-zinc-100 truncate" title={audio.fileName}>
                {audio.fileName}
              </h4>
              <div className="flex items-center space-x-2 text-xs text-zinc-400 mt-1">
                <span>{formatDuration(audio.duration)}</span>
                <span>•</span>
                <span>{formatBytes(audio.fileSize)}</span>
                <span>•</span>
                <span className="uppercase">{audio.originalSampleRate / 1000} kHz</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-zinc-850 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="bg-zinc-900/60 p-2 rounded border border-zinc-800">
              <span className="text-zinc-500 block text-[10px] uppercase">Duration</span>
              <span className="text-zinc-200 font-mono font-medium">{audio.duration.toFixed(1)}s</span>
            </div>
            <div className="bg-zinc-900/60 p-2 rounded border border-zinc-800">
              <span className="text-zinc-500 block text-[10px] uppercase">Channels</span>
              <span className="text-zinc-200 font-mono font-medium">
                {audio.numberOfChannels === 1 ? 'Mono' : 'Stereo'}
              </span>
            </div>
            <div className="bg-zinc-900/60 p-2 rounded border border-zinc-800">
              <span className="text-zinc-500 block text-[10px] uppercase">DSP Status</span>
              <span className="text-emerald-400 font-medium flex items-center justify-center space-x-1">
                <CheckCircle2 className="w-3 h-3" />
                <span>Ready</span>
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
