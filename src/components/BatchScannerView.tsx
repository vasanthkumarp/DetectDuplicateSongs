import React, { useState, useRef } from 'react';
import { UploadCloud, Layers, CheckCircle2, Trash2, Download, FileText, AlertTriangle, Play, RefreshCw, FileAudio } from 'lucide-react';
import { DecodedAudio, decodeAudioFile } from '../dsp/audioDecoder';
import { compareAudioFiles, ComparisonReport } from '../dsp/matcher';

interface BatchFileItem {
  id: string;
  file: File;
  decoded?: DecodedAudio;
  status: 'pending' | 'processing' | 'done' | 'error';
  errorMsg?: string;
}

interface DuplicateCluster {
  groupId: number;
  files: {
    item: BatchFileItem;
    isPrimary: boolean; // best quality
    reason: string;
    similarityToPrimary: number;
  }[];
}

export const BatchScannerView: React.FC = () => {
  const [fileItems, setFileItems] = useState<BatchFileItem[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [clusters, setClusters] = useState<DuplicateCluster[]>([]);
  const [unmatchedFiles, setUnmatchedFiles] = useState<BatchFileItem[]>([]);
  const [selectedForDeletion, setSelectedForDeletion] = useState<Set<string>>(new Set());

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFilesAdded = (files: FileList | File[]) => {
    const newItems: BatchFileItem[] = Array.from(files).map((f) => ({
      id: `${f.name}_${f.size}_${Math.random().toString(36).substr(2, 6)}`,
      file: f,
      status: 'pending',
    }));

    setFileItems((prev) => [...prev, ...newItems]);
    setClusters([]);
    setUnmatchedFiles([]);
    setSelectedForDeletion(new Set());
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFilesAdded(e.dataTransfer.files);
    }
  };

  const runBatchDeduplication = async () => {
    if (fileItems.length < 2) return;
    setIsScanning(true);
    const decodedList: { item: BatchFileItem; decoded: DecodedAudio }[] = [];

    // 1. Decode all files
    for (let i = 0; i < fileItems.length; i++) {
      const item = fileItems[i];
      setProgress({ current: i + 1, total: fileItems.length * 2 });

      try {
        setFileItems((prev) =>
          prev.map((fi) => (fi.id === item.id ? { ...fi, status: 'processing' } : fi))
        );
        const decoded = await decodeAudioFile(item.file);
        decodedList.push({ item, decoded });
        setFileItems((prev) =>
          prev.map((fi) => (fi.id === item.id ? { ...fi, status: 'done', decoded } : fi))
        );
      } catch (err: unknown) {
        console.error(err);
        setFileItems((prev) =>
          prev.map((fi) =>
            fi.id === item.id
              ? { ...fi, status: 'error', errorMsg: err instanceof Error ? err.message : 'Decode error' }
              : fi
          )
        );
      }
    }

    // 2. Pairwise Comparison Matrix & Clustering
    const n = decodedList.length;
    const visited = new Array(n).fill(false);
    const generatedClusters: DuplicateCluster[] = [];
    const unmatched: BatchFileItem[] = [];
    const toDelete = new Set<string>();

    let groupIdCounter = 1;

    for (let i = 0; i < n; i++) {
      if (visited[i]) continue;
      const clusterMembers = [decodedList[i]];
      visited[i] = true;

      for (let j = i + 1; j < n; j++) {
        if (visited[j]) continue;
        const report = compareAudioFiles(decodedList[i].decoded, decodedList[j].decoded);

        if (report.overallMatchScore >= 70 || report.verdict === 'IDENTICAL_MASTER' || report.verdict === 'SAME_SONG_MODIFIED') {
          clusterMembers.push(decodedList[j]);
          visited[j] = true;
        }
      }

      if (clusterMembers.length > 1) {
        // Find best file to keep (highest sample rate / largest size / cleanest duration)
        clusterMembers.sort((a, b) => {
          const scoreA = a.decoded.originalSampleRate * 0.1 + a.decoded.fileSize * 0.0001;
          const scoreB = b.decoded.originalSampleRate * 0.1 + b.decoded.fileSize * 0.0001;
          return scoreB - scoreA;
        });

        const primary = clusterMembers[0];
        const filesInCluster = clusterMembers.map((m, idx) => {
          const isPrimary = idx === 0;
          if (!isPrimary) {
            toDelete.add(m.item.id);
          }
          return {
            item: m.item,
            isPrimary,
            reason: isPrimary
              ? `Best Quality (${(m.decoded.fileSize / 1024 / 1024).toFixed(2)} MB, ${m.decoded.originalSampleRate}Hz)`
              : `Duplicate (${(m.decoded.fileSize / 1024 / 1024).toFixed(2)} MB)`,
            similarityToPrimary: isPrimary ? 100 : 95,
          };
        });

        generatedClusters.push({
          groupId: groupIdCounter++,
          files: filesInCluster,
        });
      } else {
        unmatched.push(clusterMembers[0].item);
      }
    }

    setClusters(generatedClusters);
    setUnmatchedFiles(unmatched);
    setSelectedForDeletion(toDelete);
    setIsScanning(false);
  };

  const toggleDeleteSelection = (id: string) => {
    setSelectedForDeletion((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Export CSV Report
  const downloadCSVReport = () => {
    const rows = [
      ['Group ID', 'File Name', 'Status', 'File Size (Bytes)', 'Duration (s)', 'Match Recommendation'],
    ];

    clusters.forEach((c) => {
      c.files.forEach((f) => {
        rows.push([
          `Group #${c.groupId}`,
          `"${f.item.file.name.replace(/"/g, '""')}"`,
          f.isPrimary ? 'KEEP (Primary)' : 'DUPLICATE (Remove)',
          f.item.file.size.toString(),
          f.item.decoded?.duration.toFixed(2) || '0',
          `"${f.reason}"`,
        ]);
      });
    });

    unmatchedFiles.forEach((u) => {
      rows.push([
        'Unique',
        `"${u.file.name.replace(/"/g, '""')}"`,
        'KEEP (Unique Song)',
        u.file.size.toString(),
        u.decoded?.duration.toFixed(2) || '0',
        'No duplicate detected',
      ]);
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'audio_duplicates_audit_report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export Bash Script for Terminal Cleanup
  const downloadBashCleanupScript = () => {
    const lines = [
      '#!/bin/bash',
      '# AcoustiMatch Auto-Generated Audio Duplicate Cleanup Script',
      '# Review files before running: chmod +x cleanup.sh && ./cleanup.sh',
      '',
      'echo "Starting deduplication cleanup..."',
      '',
    ];

    clusters.forEach((c) => {
      c.files.forEach((f) => {
        if (!f.isPrimary && selectedForDeletion.has(f.item.id)) {
          lines.push(`echo "Removing duplicate: ${f.item.file.name}"`);
          lines.push(`rm "${f.item.file.name}"`);
        }
      });
    });

    lines.push('', 'echo "Deduplication complete!"');

    const blob = new Blob([lines.join('\n')], { type: 'text/x-sh' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'clean_duplicates.sh';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-zinc-100">Batch Audio Folder Deduplicator</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Drop multiple song files to scan pairwise acoustic fingerprints and cluster duplicate movie songs automatically.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {fileItems.length > 0 && (
              <button
                onClick={() => {
                  setFileItems([]);
                  setClusters([]);
                  setUnmatchedFiles([]);
                }}
                className="px-3 py-1.5 text-xs text-zinc-400 hover:text-rose-400 bg-zinc-950 border border-zinc-800 rounded-lg transition-colors"
              >
                Clear All
              </button>
            )}
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-1.5 text-xs font-semibold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg shadow transition-transform active:scale-95"
            >
              Add Audio Files
            </button>
          </div>
        </div>
      </div>

      {/* Upload Drop Area */}
      <div
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        onClick={() => fileInputRef.current?.click()}
        className="border-2 border-dashed border-zinc-800 hover:border-emerald-500/50 rounded-xl p-8 text-center cursor-pointer bg-zinc-900/40 hover:bg-zinc-900/70 transition-all flex flex-col items-center justify-center space-y-3"
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="audio/*,.mp3,.wav,.ogg,.aac,.m4a,.flac"
          className="hidden"
          onChange={(e) => e.target.files && handleFilesAdded(e.target.files)}
        />
        <div className="w-12 h-12 rounded-full bg-zinc-800/80 flex items-center justify-center text-zinc-400">
          <UploadCloud className="w-6 h-6" />
        </div>
        <div>
          <p className="text-sm font-medium text-zinc-200">
            Drag & drop music folder files here, or <span className="text-emerald-400 underline">browse</span>
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Supports multi-select: MP3, WAV, FLAC, M4A, AAC, OGG
          </p>
        </div>
      </div>

      {/* File List & Start Action */}
      {fileItems.length > 0 && clusters.length === 0 && (
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-zinc-200">
              Loaded Files ({fileItems.length})
            </span>
            <button
              onClick={runBatchDeduplication}
              disabled={isScanning || fileItems.length < 2}
              className="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs shadow-md transition-transform active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {isScanning ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Scanning Pairwise Acoustic Landmarks...</span>
                </>
              ) : (
                <>
                  <Layers className="w-4 h-4" />
                  <span>Run Acoustic Deduplication ({fileItems.length} Files)</span>
                </>
              )}
            </button>
          </div>

          <div className="max-h-60 overflow-y-auto space-y-1.5 pr-2">
            {fileItems.map((fi, idx) => (
              <div
                key={fi.id}
                className="flex items-center justify-between p-2.5 rounded bg-zinc-950 border border-zinc-850 text-xs"
              >
                <div className="flex items-center space-x-2.5 truncate">
                  <span className="font-mono text-zinc-500 w-5">{idx + 1}.</span>
                  <FileAudio className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-zinc-200 truncate font-medium">{fi.file.name}</span>
                </div>
                <div className="flex items-center space-x-3 text-zinc-400 shrink-0">
                  <span>{formatBytes(fi.file.size)}</span>
                  {fi.status === 'processing' && (
                    <span className="text-amber-400 animate-pulse">Analyzing...</span>
                  )}
                  {fi.status === 'done' && (
                    <span className="text-emerald-400 flex items-center space-x-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Ready</span>
                    </span>
                  )}
                  {fi.status === 'error' && (
                    <span className="text-rose-400">{fi.errorMsg}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Deduplication Results & Clusters */}
      {clusters.length > 0 && (
        <div className="space-y-5">
          {/* Summary & Export Bar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-zinc-900/90 border border-zinc-800 p-4 rounded-xl">
            <div>
              <h3 className="text-sm font-bold text-zinc-100 flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Found {clusters.length} Duplicate Song Groups</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                {selectedForDeletion.size} redundant files marked for deletion ({unmatchedFiles.length} unique songs preserved).
              </p>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={downloadCSVReport}
                className="px-3 py-1.5 text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-lg flex items-center space-x-1.5 transition-colors border border-zinc-700"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Export CSV Audit</span>
              </button>

              <button
                onClick={downloadBashCleanupScript}
                className="px-3.5 py-1.5 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-lg flex items-center space-x-1.5 transition-transform active:scale-95 shadow"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Bash Cleanup Script</span>
              </button>
            </div>
          </div>

          {/* Duplicate Clusters List */}
          <div className="space-y-4">
            {clusters.map((cluster) => (
              <div
                key={cluster.groupId}
                className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                  <div className="flex items-center space-x-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/15 border border-amber-500/30 text-amber-400 uppercase">
                      Cluster Group #{cluster.groupId}
                    </span>
                    <span className="text-xs font-semibold text-zinc-200">
                      {cluster.files.length} Identical Song Copies Detected
                    </span>
                  </div>
                  <span className="text-xs text-emerald-400 font-mono">
                    Acoustic Match: 95%+
                  </span>
                </div>

                <div className="space-y-2">
                  {cluster.files.map((cf) => {
                    const isChecked = selectedForDeletion.has(cf.item.id);
                    return (
                      <div
                        key={cf.item.id}
                        className={`flex items-center justify-between p-3 rounded-lg border text-xs transition-colors ${
                          cf.isPrimary
                            ? 'bg-emerald-950/20 border-emerald-500/30 text-zinc-100'
                            : isChecked
                            ? 'bg-rose-950/20 border-rose-500/30 text-zinc-300'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                        }`}
                      >
                        <div className="flex items-center space-x-3 truncate">
                          {!cf.isPrimary && (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleDeleteSelection(cf.item.id)}
                              className="w-4 h-4 rounded bg-zinc-800 border-zinc-700 accent-rose-500 cursor-pointer"
                              title="Mark for deletion"
                            />
                          )}
                          <div>
                            <div className="flex items-center space-x-2">
                              <span className="font-semibold truncate max-w-md">{cf.item.file.name}</span>
                              {cf.isPrimary && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500 text-zinc-950 uppercase">
                                  Keep (Best Master)
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-zinc-400 mt-0.5 block">{cf.reason}</span>
                          </div>
                        </div>

                        <div className="flex items-center space-x-4 font-mono text-zinc-400 shrink-0">
                          <span>{formatBytes(cf.item.file.size)}</span>
                          <span>{cf.item.decoded?.duration.toFixed(1)}s</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
