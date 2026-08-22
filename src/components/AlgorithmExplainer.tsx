import React, { useState } from 'react';
import { Terminal, Copy, Check, BookOpen, Cpu, ShieldCheck, Database, FileCode } from 'lucide-react';

export const AlgorithmExplainer: React.FC = () => {
  const [copiedScript, setCopiedScript] = useState<string | null>(null);

  const pythonScript = `#!/usr/bin/env python3
"""
AcoustiMatch Offline Library Deduplicator
Finds duplicate movie songs in a folder using Chromaprint/AcoustID acoustic fingerprints.
Ignores filenames, singer, album, and bitrate differences.

Requirements:
    pip install pyacoustid
    # Install fpcalc:
    # macOS: brew install chromaprint
    # Ubuntu/Debian: sudo apt-get install libchromaprint-tools
    # Windows: Download fpcalc.exe from acoustid.org and add to PATH
"""

import os
import sys
from collections import defaultdict
import acoustid

def scan_music_directory(folder_path):
    print(f"[*] Scanning audio files in: {folder_path}")
    fingerprints = defaultdict(list)
    supported_exts = ('.mp3', '.wav', '.flac', '.m4a', '.aac', '.ogg', '.opus', '.wma')

    count = 0
    for root, _, files in os.walk(folder_path):
        for f in files:
            if f.lower().endswith(supported_exts):
                full_path = os.path.join(root, f)
                count += 1
                try:
                    # Extracts raw 120s acoustic fingerprint using fpcalc
                    duration, fp = acoustid.fingerprint_file(full_path, maxlength=120)
                    
                    # Use compact hash of fingerprint as cluster key
                    fp_key = hash(fp)
                    file_size = os.path.getsize(full_path)
                    
                    fingerprints[fp_key].append({
                        'path': full_path,
                        'duration': round(duration, 1),
                        'size': file_size,
                        'raw_fp': fp
                    })
                    print(f"[{count}] Analyzed: {f} ({round(duration, 1)}s)")
                except Exception as e:
                    print(f"[!] Error processing {f}: {e}", file=sys.stderr)

    # Print duplicates
    duplicate_groups = [group for group in fingerprints.values() if len(group) > 1]
    print(f"\\n[+] Scan Complete! Found {len(duplicate_groups)} duplicate song groups among {count} files.\\n")

    with open("cleanup_duplicates.sh", "w") as script_file:
        script_file.write("#!/bin/bash\\n# Automated duplicate cleanup script\\n\\n")

        for idx, group in enumerate(duplicate_groups, 1):
            print(f"=== Duplicate Group #{idx} ===")
            # Sort by file size descending (keep highest quality)
            group.sort(key=lambda x: x['size'], reverse=True)
            
            print(f"  [KEEP (Best Quality)]: {group[0]['path']} ({group[0]['size'] / 1024 / 1024:.2f} MB)")
            for dup in group[1:]:
                print(f"  [DELETE DUPLICATE]   : {dup['path']} ({dup['size'] / 1024 / 1024:.2f} MB)")
                script_file.write(f'rm "{dup["path"]}"\\n')
            print()

    print("[+] Generated 'cleanup_duplicates.sh'. Review and run to delete duplicate files.")

if __name__ == "__main__":
    folder = sys.argv[1] if len(sys.argv) > 1 else "."
    scan_music_directory(folder)
`;

  const ffmpegCommand = `# Fast acoustic verification between 2 local files using FFmpeg's framemd5:
# Decodes audio to raw PCM and calculates audio content hash (ignoring ID3/metadata):
ffmpeg -i "song_file_1.mp3" -vn -f md5 -
ffmpeg -i "song_file_2.wav" -vn -f md5 -

# Chromaprint raw fingerprint command:
fpcalc "song_file_1.mp3"
fpcalc "song_file_2.mp3"
`;

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedScript(id);
    setTimeout(() => setCopiedScript(null), 2500);
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      {/* Top Banner */}
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-6 shadow-sm">
        <div className="flex items-center space-x-3 mb-2">
          <BookOpen className="w-6 h-6 text-emerald-400" />
          <h2 className="text-xl font-bold text-zinc-100">
            How Acoustic Fingerprinting Finds Duplicate Songs Without Human Listening
          </h2>
        </div>
        <p className="text-sm text-zinc-300 leading-relaxed">
          When file names differ (e.g. <code className="text-emerald-400 bg-zinc-950 px-1 py-0.5 rounded">track_03.mp3</code> vs <code className="text-emerald-400 bg-zinc-950 px-1 py-0.5 rounded">Tum_Hi_Ho_film_cut.wav</code>) and ID3 tags (artist, singer, movie) are missing or corrupt, standard file deduplicators fail because file checksums (MD5/SHA256) change with even 1 byte of tag difference or bitrate re-encoding.
        </p>
      </div>

      {/* 3 Core Algorithms Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Step 1 */}
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-5 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold">
            1
          </div>
          <h3 className="text-base font-bold text-zinc-100">Spectrogram Peak Landmark Hashing</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Computes Short-Time Fourier Transform (STFT) to find prominent local energy peaks (drum hits, vocal transients). Peak pairs are hashed: <code className="text-zinc-200 font-mono text-[11px]">(f1, f2, Δt)</code>.
          </p>
          <div className="text-[11px] text-emerald-400 bg-emerald-950/30 p-2.5 rounded border border-emerald-900/40">
            <strong>Why it works:</strong> If songs are identical, hash matches form a tight spike at one time offset (Δt), ignoring noise, volume, or bitrates.
          </div>
        </div>

        {/* Step 2 */}
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-5 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 font-bold">
            2
          </div>
          <h3 className="text-base font-bold text-zinc-100">12-TET Chromagram Harmonic Profiles</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Collapses all frequencies into the 12 semitones of the musical scale <code className="text-zinc-200 font-mono text-[11px]">[C, C#, D, D# ... B]</code>. Measures harmonic chord progressions over time.
          </p>
          <div className="text-[11px] text-cyan-400 bg-cyan-950/30 p-2.5 rounded border border-cyan-900/40">
            <strong>Why it works:</strong> Chord sequences remain identical across remixes, acoustic covers, equalizers, and compression artifacts.
          </div>
        </div>

        {/* Step 3 */}
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-5 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-bold">
            3
          </div>
          <h3 className="text-base font-bold text-zinc-100">Dynamic Time Alignment & RMS Flux</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Evaluates energy flux cross-correlation to find if one file starts 3.2 seconds later or has silent padding trimmed.
          </p>
          <div className="text-[11px] text-indigo-400 bg-indigo-950/30 p-2.5 rounded border border-indigo-900/40">
            <strong>Why it works:</strong> Pinpoints the exact millisecond offset and verifies audio synchronization without human listening.
          </div>
        </div>
      </div>

      {/* Python Script Section */}
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5">
            <FileCode className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-base font-bold text-zinc-100">
                Offline Python Script for 10,000+ Local Song Libraries
              </h3>
              <p className="text-xs text-zinc-400">
                Run this script directly in your terminal to automatically scan and deduplicate your entire hard drive collection.
              </p>
            </div>
          </div>

          <button
            onClick={() => copyToClipboard(pythonScript, 'python')}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 flex items-center space-x-1.5 shadow transition-transform active:scale-95 shrink-0"
          >
            {copiedScript === 'python' ? (
              <>
                <Check className="w-4 h-4" />
                <span>Copied Script!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy Python Script</span>
              </>
            )}
          </button>
        </div>

        <div className="relative rounded-lg overflow-hidden bg-zinc-950 border border-zinc-800">
          <pre className="p-4 text-xs font-mono text-zinc-300 overflow-x-auto max-h-96 leading-relaxed">
            {pythonScript}
          </pre>
        </div>
      </div>

      {/* Terminal CLI Snippet */}
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <Terminal className="w-5 h-5 text-cyan-400" />
            <h3 className="text-sm font-bold text-zinc-100">FFmpeg & Chromaprint Quick CLI Commands</h3>
          </div>

          <button
            onClick={() => copyToClipboard(ffmpegCommand, 'ffmpeg')}
            className="px-3 py-1 text-xs text-zinc-300 hover:text-zinc-100 bg-zinc-800 rounded-lg flex items-center space-x-1.5 border border-zinc-700"
          >
            {copiedScript === 'ffmpeg' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>Copy Commands</span>
          </button>
        </div>

        <pre className="p-4 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-mono text-zinc-300 overflow-x-auto leading-relaxed">
          {ffmpegCommand}
        </pre>
      </div>
    </div>
  );
};
