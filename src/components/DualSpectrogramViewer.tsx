import React, { useEffect, useRef, useState } from 'react';
import { DecodedAudio } from '../dsp/audioDecoder';
import { ComparisonReport } from '../dsp/matcher';
import { generateWaveformPeaks } from '../dsp/spectral';
import { Eye, Activity, ZoomIn } from 'lucide-react';

interface DualSpectrogramViewerProps {
  audioA: DecodedAudio;
  audioB: DecodedAudio;
  report: ComparisonReport | null;
  currentTimeA: number;
  currentTimeB: number;
  onSeekA: (timeSec: number) => void;
  onSeekB: (timeSec: number) => void;
}

export const DualSpectrogramViewer: React.FC<DualSpectrogramViewerProps> = ({
  audioA,
  audioB,
  report,
  currentTimeA,
  currentTimeB,
  onSeekA,
  onSeekB,
}) => {
  const canvasRefA = useRef<HTMLCanvasElement>(null);
  const canvasRefB = useRef<HTMLCanvasElement>(null);
  const [viewMode, setViewMode] = useState<'spectrogram' | 'waveform'>('spectrogram');
  const [showPeaks, setShowPeaks] = useState<boolean>(true);

  // Render Track A Canvas
  useEffect(() => {
    const canvas = canvasRefA.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    if (viewMode === 'spectrogram' && report?.landmarksA?.stftFrames) {
      // Draw Spectrogram
      drawSpectrogram(ctx, report.landmarksA.stftFrames, width, height, 'emerald');
    } else {
      // Draw Waveform
      drawWaveform(ctx, audioA.channelData, width, height, '#10b981', '#064e3b');
    }

    // Draw Landmark Peaks Overlay
    if (showPeaks && report?.landmarksA?.allPeaks) {
      drawPeaks(ctx, report.landmarksA.allPeaks, audioA.duration, width, height, '#34d399');
    }

    // Draw Matched Segment Highlight
    if (report?.landmarkMatch?.matchedSegments?.[0]) {
      const seg = report.landmarkMatch.matchedSegments[0];
      const x1 = (seg.startA / audioA.duration) * width;
      const x2 = (seg.endA / audioA.duration) * width;
      ctx.fillStyle = 'rgba(16, 185, 129, 0.15)';
      ctx.fillRect(x1, 0, x2 - x1, height);
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x1, 0, x2 - x1, height);
    }

    // Draw Playback Head
    const playX = (currentTimeA / audioA.duration) * width;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playX, 0);
    ctx.lineTo(playX, height);
    ctx.stroke();
  }, [audioA, report, currentTimeA, viewMode, showPeaks]);

  // Render Track B Canvas
  useEffect(() => {
    const canvas = canvasRefB.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    if (viewMode === 'spectrogram' && report?.landmarksB?.stftFrames) {
      drawSpectrogram(ctx, report.landmarksB.stftFrames, width, height, 'cyan');
    } else {
      drawWaveform(ctx, audioB.channelData, width, height, '#06b6d4', '#164e63');
    }

    if (showPeaks && report?.landmarksB?.allPeaks) {
      drawPeaks(ctx, report.landmarksB.allPeaks, audioB.duration, width, height, '#22d3ee');
    }

    // Draw Matched Segment Highlight
    if (report?.landmarkMatch?.matchedSegments?.[0]) {
      const seg = report.landmarkMatch.matchedSegments[0];
      const x1 = (seg.startB / audioB.duration) * width;
      const x2 = (seg.endB / audioB.duration) * width;
      ctx.fillStyle = 'rgba(6, 182, 212, 0.15)';
      ctx.fillRect(x1, 0, x2 - x1, height);
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x1, 0, x2 - x1, height);
    }

    // Draw Playback Head
    const playX = (currentTimeB / audioB.duration) * width;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playX, 0);
    ctx.lineTo(playX, height);
    ctx.stroke();
  }, [audioB, report, currentTimeB, viewMode, showPeaks]);

  // Helper: Spectrogram rendering
  const drawSpectrogram = (
    ctx: CanvasRenderingContext2D,
    frames: Float32Array[],
    width: number,
    height: number,
    palette: 'emerald' | 'cyan'
  ) => {
    const numFrames = frames.length;
    if (numFrames === 0) return;
    const numBins = Math.min(128, frames[0].length); // show lower 128 bins (up to ~3kHz)

    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;

    for (let x = 0; x < width; x++) {
      const frameIdx = Math.min(numFrames - 1, Math.floor((x / width) * numFrames));
      const frame = frames[frameIdx];

      for (let y = 0; y < height; y++) {
        // High frequencies at top, low frequencies at bottom
        const binIdx = Math.floor(((height - 1 - y) / height) * numBins);
        const rawMag = frame[binIdx] || 0;
        const normMag = Math.min(1, Math.log1p(rawMag * 12) / 3.0);

        const pIdx = (y * width + x) * 4;

        if (palette === 'emerald') {
          // Dark zinc to vibrant emerald/amber
          data[pIdx] = Math.floor(normMag * 30 + (normMag > 0.7 ? (normMag - 0.7) * 400 : 0));
          data[pIdx + 1] = Math.floor(normMag * 220);
          data[pIdx + 2] = Math.floor(normMag * 140);
          data[pIdx + 3] = 255;
        } else {
          // Dark zinc to cyan/blue
          data[pIdx] = Math.floor(normMag * 20);
          data[pIdx + 1] = Math.floor(normMag * 210);
          data[pIdx + 2] = Math.floor(normMag * 245);
          data[pIdx + 3] = 255;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  };

  // Helper: Waveform rendering
  const drawWaveform = (
    ctx: CanvasRenderingContext2D,
    samples: Float32Array,
    width: number,
    height: number,
    color: string,
    bgColor: string
  ) => {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, width, height);

    const peaks = generateWaveformPeaks(samples, width);
    const midY = height / 2;

    ctx.fillStyle = bgColor;
    for (let x = 0; x < width; x++) {
      const minY = midY + peaks.min[x] * midY * 0.9;
      const maxY = midY + peaks.max[x] * midY * 0.9;
      ctx.fillRect(x, minY, 1, Math.max(1, maxY - minY));
    }

    ctx.fillStyle = color;
    for (let x = 0; x < width; x += 2) {
      const minY = midY + peaks.min[x] * midY * 0.85;
      const maxY = midY + peaks.max[x] * midY * 0.85;
      ctx.fillRect(x, minY, 1.5, Math.max(1, maxY - minY));
    }
  };

  // Helper: Peaks dots
  const drawPeaks = (
    ctx: CanvasRenderingContext2D,
    peaks: Array<{ timeSec: number; freqBin: number }>,
    duration: number,
    width: number,
    height: number,
    color: string
  ) => {
    ctx.fillStyle = color;
    for (const p of peaks) {
      const x = (p.timeSec / duration) * width;
      const y = height - (Math.min(128, p.freqBin) / 128) * height;
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, 2 * Math.PI);
      ctx.fill();
    }
  };

  const handleCanvasClickA = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const progress = Math.max(0, Math.min(1, clickX / rect.width));
    onSeekA(progress * audioA.duration);
  };

  const handleCanvasClickB = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const progress = Math.max(0, Math.min(1, clickX / rect.width));
    onSeekB(progress * audioB.duration);
  };

  return (
    <div className="bg-zinc-900/80 rounded-xl border border-zinc-800 p-4 shadow-sm">
      {/* Controls Bar */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center space-x-2">
          <Activity className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-zinc-100">Dual Acoustic Alignment & Spectrograms</h3>
        </div>

        <div className="flex items-center space-x-2">
          <div className="flex bg-zinc-950 p-0.5 rounded-lg border border-zinc-800">
            <button
              onClick={() => setViewMode('spectrogram')}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                viewMode === 'spectrogram'
                  ? 'bg-zinc-800 text-zinc-100 font-medium'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Spectrogram
            </button>
            <button
              onClick={() => setViewMode('waveform')}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                viewMode === 'waveform'
                  ? 'bg-zinc-800 text-zinc-100 font-medium'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Waveform
            </button>
          </div>

          <button
            onClick={() => setShowPeaks(!showPeaks)}
            className={`px-2.5 py-1 text-xs rounded-lg border flex items-center space-x-1.5 transition-colors ${
              showPeaks
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 font-medium'
                : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Landmark Constellation</span>
          </button>
        </div>
      </div>

      {/* Visualizers Container */}
      <div className="space-y-3">
        {/* Track A */}
        <div>
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
            <span className="font-medium text-emerald-400 flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>Track A: {audioA.fileName}</span>
            </span>
            <span className="font-mono text-zinc-500">{audioA.duration.toFixed(1)}s</span>
          </div>
          <div className="relative rounded-lg overflow-hidden border border-zinc-800 bg-zinc-950">
            <canvas
              ref={canvasRefA}
              width={800}
              height={100}
              className="w-full h-24 cursor-pointer block"
              onClick={handleCanvasClickA}
            />
          </div>
        </div>

        {/* Time Offset Indicator between tracks */}
        {report && (
          <div className="flex items-center justify-center py-0.5">
            <div className="px-3 py-1 rounded-full text-[11px] font-mono font-medium bg-zinc-950 border border-zinc-800 text-zinc-300 flex items-center space-x-2">
              <span className="text-zinc-500">Detected Alignment Offset:</span>
              <span
                className={`font-semibold ${
                  Math.abs(report.timeOffsetSec) < 0.1 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {report.timeOffsetSec >= 0 ? `+${report.timeOffsetSec.toFixed(2)}s` : `${report.timeOffsetSec.toFixed(2)}s`}
              </span>
              <span className="text-zinc-500">
                ({(report.timeOffsetSec * 1000).toFixed(0)} ms lag)
              </span>
            </div>
          </div>
        )}

        {/* Track B */}
        <div>
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
            <span className="font-medium text-cyan-400 flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-cyan-400" />
              <span>Track B: {audioB.fileName}</span>
            </span>
            <span className="font-mono text-zinc-500">{audioB.duration.toFixed(1)}s</span>
          </div>
          <div className="relative rounded-lg overflow-hidden border border-zinc-800 bg-zinc-950">
            <canvas
              ref={canvasRefB}
              width={800}
              height={100}
              className="w-full h-24 cursor-pointer block"
              onClick={handleCanvasClickB}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
