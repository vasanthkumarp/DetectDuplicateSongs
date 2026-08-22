import React from 'react';
import { ComparisonReport } from '../dsp/matcher';
import { PITCH_NAMES } from '../dsp/chroma';
import {
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  Award,
  Layers,
  BarChart2,
  Music,
  ArrowRight,
  Fingerprint,
} from 'lucide-react';

interface ComparisonResultViewProps {
  report: ComparisonReport;
}

export const ComparisonResultView: React.FC<ComparisonResultViewProps> = ({ report }) => {
  const getVerdictStyle = (verdict: string) => {
    switch (verdict) {
      case 'IDENTICAL_MASTER':
        return {
          bg: 'bg-emerald-950/40 border-emerald-500/40',
          badge: 'bg-emerald-500 text-zinc-950 font-bold',
          scoreText: 'text-emerald-400',
          icon: <CheckCircle2 className="w-6 h-6 text-emerald-400" />,
        };
      case 'SAME_SONG_MODIFIED':
        return {
          bg: 'bg-teal-950/40 border-teal-500/40',
          badge: 'bg-teal-400 text-zinc-950 font-bold',
          scoreText: 'text-teal-400',
          icon: <CheckCircle2 className="w-6 h-6 text-teal-400" />,
        };
      case 'POSSIBLE_COVER_OR_REMIX':
        return {
          bg: 'bg-amber-950/40 border-amber-500/40',
          badge: 'bg-amber-400 text-zinc-950 font-bold',
          scoreText: 'text-amber-400',
          icon: <AlertCircle className="w-6 h-6 text-amber-400" />,
        };
      default:
        return {
          bg: 'bg-zinc-900/60 border-zinc-800',
          badge: 'bg-zinc-700 text-zinc-200 font-bold',
          scoreText: 'text-zinc-400',
          icon: <AlertCircle className="w-6 h-6 text-zinc-400" />,
        };
    }
  };

  const style = getVerdictStyle(report.verdict);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  };

  return (
    <div className="space-y-6">
      {/* Primary Verdict Card */}
      <div className={`rounded-xl border p-6 shadow-xl ${style.bg}`}>
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start space-x-4">
            <div className="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 shrink-0">
              {style.icon}
            </div>
            <div>
              <div className="flex items-center space-x-2.5 mb-1">
                <span className={`px-2.5 py-0.5 rounded text-xs uppercase tracking-wider ${style.badge}`}>
                  {report.verdict.replace(/_/g, ' ')}
                </span>
                <span className="text-xs text-zinc-400 font-mono">
                  {report.metrics.durationDifferenceSec.toFixed(1)}s length delta
                </span>
              </div>
              <h2 className="text-xl font-bold text-zinc-100">{report.verdictTitle}</h2>
              <p className="text-sm text-zinc-300 mt-1 max-w-2xl leading-relaxed">
                {report.verdictDescription}
              </p>
            </div>
          </div>

          {/* Large Confidence Circle Score */}
          <div className="flex flex-col items-center justify-center p-4 bg-zinc-900/90 rounded-xl border border-zinc-800 min-w-[130px] shrink-0 self-center md:self-auto">
            <span className="text-[10px] text-zinc-400 uppercase tracking-wider font-semibold">
              Confidence
            </span>
            <span className={`text-3xl font-extrabold font-mono tracking-tight ${style.scoreText}`}>
              {report.overallMatchScore}%
            </span>
            <span className="text-[11px] text-zinc-400 mt-0.5">Acoustic Score</span>
          </div>
        </div>

        {/* Quality Recommendation Callout */}
        {(report.verdict === 'IDENTICAL_MASTER' || report.verdict === 'SAME_SONG_MODIFIED') && (
          <div className="mt-5 pt-4 border-t border-zinc-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-zinc-900/60 p-3.5 rounded-lg">
            <div className="flex items-center space-x-2 text-xs">
              <Award className="w-4 h-4 text-emerald-400 shrink-0" />
              <div>
                <span className="text-zinc-200 font-semibold">Recommended File to Keep: </span>
                <span className="text-emerald-400 font-medium">
                  {report.qualityRecommendation.preferredFile === 'A'
                    ? `Track A (${report.fileA.name})`
                    : report.qualityRecommendation.preferredFile === 'B'
                    ? `Track B (${report.fileB.name})`
                    : 'Either file (both have identical specifications)'}
                </span>
                <span className="text-zinc-400 block sm:inline sm:ml-1">
                  — {report.qualityRecommendation.reason}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Forensic Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Landmark Constellation */}
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
            <span className="flex items-center space-x-1.5 font-medium text-zinc-300">
              <Fingerprint className="w-3.5 h-3.5 text-emerald-400" />
              <span>Landmark Peaks</span>
            </span>
            <span className="font-mono text-emerald-400 font-semibold">
              {report.metrics.landmarkCoherence}%
            </span>
          </div>
          <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden mb-3">
            <div
              className="bg-emerald-400 h-full rounded-full transition-all"
              style={{ width: `${Math.min(100, report.metrics.landmarkCoherence)}%` }}
            />
          </div>
          <div className="text-[11px] text-zinc-400 space-y-1">
            <div className="flex justify-between">
              <span>Matched Hashes:</span>
              <span className="font-mono text-zinc-200">{report.metrics.matchedLandmarkHashes}</span>
            </div>
            <div className="flex justify-between">
              <span>Constellation SNR:</span>
              <span className="font-mono text-zinc-200">
                {report.landmarkMatch.peakBinCount > 0 ? `${report.landmarkMatch.peakBinCount} peaks` : 'Low'}
              </span>
            </div>
          </div>
        </div>

        {/* Metric 2: Harmonic Chromagram */}
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
            <span className="flex items-center space-x-1.5 font-medium text-zinc-300">
              <Music className="w-3.5 h-3.5 text-cyan-400" />
              <span>Harmonic Chroma</span>
            </span>
            <span className="font-mono text-cyan-400 font-semibold">
              {report.metrics.chromaHarmonicSimilarity}%
            </span>
          </div>
          <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden mb-3">
            <div
              className="bg-cyan-400 h-full rounded-full transition-all"
              style={{ width: `${Math.min(100, report.metrics.chromaHarmonicSimilarity)}%` }}
            />
          </div>
          <div className="text-[11px] text-zinc-400 space-y-1">
            <div className="flex justify-between">
              <span>Chord Progression:</span>
              <span className="font-mono text-zinc-200">{report.metrics.chromaHarmonicSimilarity}%</span>
            </div>
            <div className="flex justify-between">
              <span>Pitch Profile Key:</span>
              <span className="font-mono text-zinc-200">{report.metrics.pitchProfileCorrelation}%</span>
            </div>
          </div>
        </div>

        {/* Metric 3: Spectral Envelope */}
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
            <span className="flex items-center space-x-1.5 font-medium text-zinc-300">
              <BarChart2 className="w-3.5 h-3.5 text-indigo-400" />
              <span>Energy Dynamics</span>
            </span>
            <span className="font-mono text-indigo-400 font-semibold">
              {report.metrics.spectralEnvelopeMatch}%
            </span>
          </div>
          <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden mb-3">
            <div
              className="bg-indigo-400 h-full rounded-full transition-all"
              style={{ width: `${Math.min(100, report.metrics.spectralEnvelopeMatch)}%` }}
            />
          </div>
          <div className="text-[11px] text-zinc-400 space-y-1">
            <div className="flex justify-between">
              <span>RMS Flux Match:</span>
              <span className="font-mono text-zinc-200">{report.metrics.spectralEnvelopeMatch}%</span>
            </div>
            <div className="flex justify-between">
              <span>Rhythm Tempo:</span>
              <span className="font-mono text-zinc-200">
                {report.metrics.spectralEnvelopeMatch > 60 ? 'Locked' : 'Uncorrelated'}
              </span>
            </div>
          </div>
        </div>

        {/* Metric 4: Alignment & Offset */}
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
            <span className="flex items-center space-x-1.5 font-medium text-zinc-300">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>Time Alignment</span>
            </span>
            <span className="font-mono text-amber-400 font-semibold">
              {report.timeOffsetSec >= 0 ? `+${report.timeOffsetSec.toFixed(2)}s` : `${report.timeOffsetSec.toFixed(2)}s`}
            </span>
          </div>
          <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden mb-3">
            <div
              className="bg-amber-400 h-full rounded-full transition-all"
              style={{ width: `${Math.min(100, Math.max(15, (1 - Math.abs(report.timeOffsetSec) / 10) * 100))}%` }}
            />
          </div>
          <div className="text-[11px] text-zinc-400 space-y-1">
            <div className="flex justify-between">
              <span>Overlap Window:</span>
              <span className="font-mono text-zinc-200">{report.overlapDurationSec.toFixed(1)}s</span>
            </div>
            <div className="flex justify-between">
              <span>Start Delay:</span>
              <span className="font-mono text-zinc-200">
                {(report.timeOffsetSec * 1000).toFixed(0)} ms
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Two-Column Deep Dive: 12-TET Harmonic Pitch Distribution & Offset Histogram */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Pitch Class Profile Chart */}
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-2">
              <Music className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-zinc-100">12-TET Harmonic Pitch Profile Comparison</h3>
            </div>
            <span className="text-xs text-zinc-500 font-mono">Chroma Semitones</span>
          </div>
          <p className="text-xs text-zinc-400 mb-4">
            Compares energy distribution across musical notes (C through B). Identical songs have matching harmonic peaks regardless of bitrate or volume.
          </p>

          <div className="space-y-2">
            {PITCH_NAMES.map((pitch, idx) => {
              const valA = report.chromaA.meanChroma[idx] || 0;
              const valB = report.chromaB.meanChroma[idx] || 0;
              const maxVal = 0.6; // normalized scale

              return (
                <div key={pitch} className="flex items-center space-x-2 text-xs">
                  <span className="w-6 font-mono font-bold text-zinc-400 text-right">{pitch}</span>
                  <div className="flex-1 flex flex-col space-y-0.5">
                    {/* Track A bar */}
                    <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-emerald-400 h-full rounded-full transition-all"
                        style={{ width: `${Math.min(100, (valA / maxVal) * 100)}%` }}
                      />
                    </div>
                    {/* Track B bar */}
                    <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-cyan-400 h-full rounded-full transition-all"
                        style={{ width: `${Math.min(100, (valB / maxVal) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-center space-x-6 mt-4 pt-3 border-t border-zinc-800 text-xs">
            <span className="flex items-center space-x-1.5 text-emerald-400 font-medium">
              <span className="w-2.5 h-2.5 rounded bg-emerald-400" />
              <span>Track A Pitch Energy</span>
            </span>
            <span className="flex items-center space-x-1.5 text-cyan-400 font-medium">
              <span className="w-2.5 h-2.5 rounded bg-cyan-400" />
              <span>Track B Pitch Energy</span>
            </span>
          </div>
        </div>

        {/* Time Offset Histogram & Metadata Comparison */}
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <BarChart2 className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-zinc-100">Landmark Match Offset Clustering</h3>
              </div>
              <span className="text-xs text-zinc-500 font-mono">Δt Histogram</span>
            </div>
            <p className="text-xs text-zinc-400 mb-4">
              When two files contain the same song, peak pairs consistently cluster at one single time offset, creating a sharp spike over noise.
            </p>

            {report.landmarkMatch.offsetHistogram.length > 0 ? (
              <div className="space-y-2 mb-4">
                {report.landmarkMatch.offsetHistogram.slice(0, 5).map((item, idx) => {
                  const maxCount = report.landmarkMatch.offsetHistogram[0].count;
                  const pct = Math.max(8, (item.count / maxCount) * 100);
                  const isTop = idx === 0;

                  return (
                    <div key={idx} className="flex items-center space-x-2 text-xs">
                      <span className="w-16 font-mono text-zinc-400 text-right">
                        {item.offsetSec >= 0 ? `+${item.offsetSec.toFixed(2)}s` : `${item.offsetSec.toFixed(2)}s`}
                      </span>
                      <div className="flex-1 bg-zinc-800 h-4 rounded overflow-hidden relative">
                        <div
                          className={`h-full rounded transition-all ${
                            isTop ? 'bg-amber-400' : 'bg-zinc-600'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                        <span className="absolute right-2 top-0.5 text-[10px] font-mono text-zinc-300">
                          {item.count} matched hashes
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-zinc-500 bg-zinc-950/40 rounded-lg border border-zinc-800">
                No coherent time offset clusters found between these audio files.
              </div>
            )}
          </div>

          {/* Metadata Comparison Table */}
          <div className="mt-4 pt-4 border-t border-zinc-800">
            <h4 className="text-xs font-semibold text-zinc-300 mb-2">Technical Properties Comparison:</h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-zinc-950/60 p-2.5 rounded border border-zinc-800/80">
                <span className="text-emerald-400 font-medium block truncate" title={report.fileA.name}>
                  Track A: {report.fileA.name}
                </span>
                <div className="text-zinc-400 text-[11px] mt-1 space-y-0.5">
                  <div>Size: {formatBytes(report.fileA.size)}</div>
                  <div>Sample Rate: {report.fileA.originalSampleRate} Hz</div>
                  <div>Channels: {report.fileA.channels}</div>
                </div>
              </div>
              <div className="bg-zinc-950/60 p-2.5 rounded border border-zinc-800/80">
                <span className="text-cyan-400 font-medium block truncate" title={report.fileB.name}>
                  Track B: {report.fileB.name}
                </span>
                <div className="text-zinc-400 text-[11px] mt-1 space-y-0.5">
                  <div>Size: {formatBytes(report.fileB.size)}</div>
                  <div>Sample Rate: {report.fileB.originalSampleRate} Hz</div>
                  <div>Channels: {report.fileB.channels}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
