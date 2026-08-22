/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Navbar, AppTab } from './components/Navbar';
import { AudioDropzone } from './components/AudioDropzone';
import { DualSpectrogramViewer } from './components/DualSpectrogramViewer';
import { DualAudioPlayer } from './components/DualAudioPlayer';
import { ComparisonResultView } from './components/ComparisonResultView';
import { BatchScannerView } from './components/BatchScannerView';
import { AlgorithmExplainer } from './components/AlgorithmExplainer';
import { AiSongIdentifier } from './components/AiSongIdentifier';
import { DemoPresetPicker } from './components/DemoPresetPicker';
import { DecodedAudio } from './dsp/audioDecoder';
import { compareAudioFiles, ComparisonReport } from './dsp/matcher';
import { generateDemoPair, DEMO_PRESETS, DemoPair } from './dsp/synthesizer';
import {
  Sparkles,
  Layers,
  Terminal,
  Music2,
  Radio,
  ArrowRight,
  RefreshCw,
  Sliders,
  CheckCircle2,
  FileAudio,
} from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('single');
  const [audioA, setAudioA] = useState<DecodedAudio | null>(null);
  const [audioB, setAudioB] = useState<DecodedAudio | null>(null);
  const [report, setReport] = useState<ComparisonReport | null>(null);
  const [isLoadingA, setIsLoadingA] = useState(false);
  const [isLoadingB, setIsLoadingB] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Playback sync positions
  const [currentTimeA, setCurrentTimeA] = useState(0);
  const [currentTimeB, setCurrentTimeB] = useState(0);

  // Initialize with the romantic theme demo pair for instant interactive preview
  useEffect(() => {
    try {
      const demo = generateDemoPair('movie_theme_offset');
      setAudioA(demo.audioA);
      setAudioB(demo.audioB);
      const initialReport = compareAudioFiles(demo.audioA, demo.audioB);
      setReport(initialReport);
    } catch (e) {
      console.error('Failed to initialize demo audio:', e);
    }
  }, []);

  // Re-run comparison when both audio files are present
  const triggerComparison = (trackA: DecodedAudio, trackB: DecodedAudio) => {
    setIsComparing(true);
    setErrorMessage(null);
    try {
      const result = compareAudioFiles(trackA, trackB);
      setReport(result);
    } catch (err: unknown) {
      console.error(err);
      setErrorMessage(
        err instanceof Error ? err.message : 'Comparison failed during acoustic analysis.'
      );
    } finally {
      setIsComparing(false);
    }
  };

  const handleAudioALoaded = (decoded: DecodedAudio) => {
    setAudioA(decoded);
    if (audioB) {
      triggerComparison(decoded, audioB);
    }
  };

  const handleAudioBLoaded = (decoded: DecodedAudio) => {
    setAudioB(decoded);
    if (audioA) {
      triggerComparison(audioA, decoded);
    }
  };

  const handleLoadDemoPreset = (
    newAudioA: DecodedAudio,
    newAudioB: DecodedAudio,
    _preset: DemoPair
  ) => {
    setAudioA(newAudioA);
    setAudioB(newAudioB);
    triggerComparison(newAudioA, newAudioB);
    setActiveTab('single');
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-zinc-950">
      {/* Top Navbar */}
      <Navbar activeTab={activeTab} onTabChange={setActiveTab} />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Tab 1: Single Audio Comparator */}
        {activeTab === 'single' && (
          <div className="space-y-6">
            {/* Quick Hero Banner */}
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold text-zinc-100 flex items-center space-x-2">
                  <Radio className="w-5 h-5 text-emerald-400" />
                  <span>Acoustic Landmark & Harmonic Song Comparator</span>
                </h1>
                <p className="text-xs text-zinc-400 mt-1 max-w-3xl leading-relaxed">
                  Upload any two audio files to compare their acoustic fingerprints, 12-TET harmonic profiles, and spectral landmark constellations. Ignores fake filenames, missing ID3 tags, and bitrate re-encoding.
                </p>
              </div>

              <div className="flex items-center space-x-2 shrink-0">
                <button
                  onClick={() => setActiveTab('synth')}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-colors flex items-center space-x-1.5"
                >
                  <Music2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Load Sample Presets</span>
                </button>
              </div>
            </div>

            {/* Error Message Toast */}
            {errorMessage && (
              <div className="p-3.5 rounded-lg bg-rose-950/50 border border-rose-800/80 text-xs text-rose-300">
                {errorMessage}
              </div>
            )}

            {/* Dual Audio Dropzones */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <AudioDropzone
                label="First Song File"
                badge="Track A"
                badgeColor="emerald"
                audio={audioA}
                isLoading={isLoadingA}
                onAudioLoaded={handleAudioALoaded}
                onError={(err) => setErrorMessage(err)}
                onClear={() => {
                  setAudioA(null);
                  setReport(null);
                }}
              />

              <AudioDropzone
                label="Second Song File (Duplicate to test)"
                badge="Track B"
                badgeColor="cyan"
                audio={audioB}
                isLoading={isLoadingB}
                onAudioLoaded={handleAudioBLoaded}
                onError={(err) => setErrorMessage(err)}
                onClear={() => {
                  setAudioB(null);
                  setReport(null);
                }}
              />
            </div>

            {/* If both files are loaded: show report, player, and spectrograms */}
            {audioA && audioB && report && (
              <div className="space-y-6">
                {/* Forensic Result Report */}
                <ComparisonResultView report={report} />

                {/* Synced Dual Audio Player */}
                <DualAudioPlayer
                  audioA={audioA}
                  audioB={audioB}
                  timeOffsetSec={report.timeOffsetSec}
                  onTimeUpdate={(tA, tB) => {
                    setCurrentTimeA(tA);
                    setCurrentTimeB(tB);
                  }}
                />

                {/* Dual Spectrogram Canvas Viewer */}
                <DualSpectrogramViewer
                  audioA={audioA}
                  audioB={audioB}
                  report={report}
                  currentTimeA={currentTimeA}
                  currentTimeB={currentTimeB}
                  onSeekA={(tA) => setCurrentTimeA(tA)}
                  onSeekB={(tB) => setCurrentTimeB(tB)}
                />
              </div>
            )}

            {/* If only one file loaded */}
            {((audioA && !audioB) || (!audioA && audioB)) && (
              <div className="p-8 text-center bg-zinc-900/40 border border-zinc-800 rounded-xl">
                <FileAudio className="w-8 h-8 text-zinc-500 mx-auto mb-2 animate-bounce" />
                <p className="text-sm font-medium text-zinc-300">
                  Please upload the second audio file to begin acoustic comparison
                </p>
                <p className="text-xs text-zinc-500 mt-1">
                  Both tracks will be analyzed for constellation peak coherence and harmonic key alignment.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Batch Deduplicator */}
        {activeTab === 'batch' && <BatchScannerView />}

        {/* Tab 3: Demo Presets */}
        {activeTab === 'synth' && (
          <DemoPresetPicker onLoadPreset={handleLoadDemoPreset} isLoading={isComparing} />
        )}

        {/* Tab 4: AI Song Identifier */}
        {activeTab === 'ai' && <AiSongIdentifier audioA={audioA} audioB={audioB} />}

        {/* Tab 5: Technical Guide & Python CLI Script */}
        {activeTab === 'guide' && <AlgorithmExplainer />}
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-900 bg-zinc-950 py-4 text-center text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>AcoustiMatch — Pure In-Browser Acoustic Fingerprinting & Song Deduplicator</span>
          <span className="text-zinc-600">STFT Spectral Peaks • 12-TET Chromagram • RMS Cross-Correlation</span>
        </div>
      </footer>
    </div>
  );
}
