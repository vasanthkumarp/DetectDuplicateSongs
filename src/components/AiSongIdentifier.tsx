import React, { useState } from 'react';
import { Sparkles, Search, Music, Film, User, Calendar, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { DecodedAudio } from '../dsp/audioDecoder';

interface AiSongIdentifierProps {
  audioA?: DecodedAudio | null;
  audioB?: DecodedAudio | null;
}

interface SongInfo {
  songTitle: string;
  movieOrAlbum: string;
  singers: string[];
  musicDirector: string;
  releaseYear: string;
  language: string;
  acousticNotes: string;
  duplicateClues: string;
}

export const AiSongIdentifier: React.FC<AiSongIdentifierProps> = ({ audioA, audioB }) => {
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [songInfo, setSongInfo] = useState<SongInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleIdentify = async (searchQuery: string = query) => {
    if (!searchQuery.trim()) return;
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/gemini-song-query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: searchQuery,
          fileAName: audioA?.fileName,
          fileBName: audioB?.fileName,
          durationA: audioA?.duration,
          durationB: audioB?.duration,
        }),
      });

      if (!res.ok) {
        throw new Error(`Server returned ${res.status}`);
      }

      const data = await res.json();
      if (data.error) {
        throw new Error(data.error);
      }
      setSongInfo(data.result);
    } catch (err: unknown) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to analyze song metadata with AI. Please check your query or API key.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleUseLoadedFile = (file: DecodedAudio) => {
    // Strip common extensions and cleanup
    const clean = file.fileName
      .replace(/\.(mp3|wav|flac|m4a|aac|ogg|opus|wma)$/i, '')
      .replace(/[_-]/g, ' ');
    setQuery(clean);
    handleIdentify(clean);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Top Card */}
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-6 shadow-sm">
        <div className="flex items-center space-x-3 mb-2">
          <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-zinc-100">AI Movie Song Knowledge & Metadata Resolver</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Powered by Gemini 3.7 Flash. Identify true movie titles, original singer credits, composers, and resolve corrupted ID3 tags.
            </p>
          </div>
        </div>

        {/* Quick buttons from loaded files */}
        {(audioA || audioB) && (
          <div className="mt-4 pt-3 border-t border-zinc-800 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-zinc-500">Analyze loaded files:</span>
            {audioA && (
              <button
                onClick={() => handleUseLoadedFile(audioA)}
                className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-emerald-400 font-medium transition-colors truncate max-w-xs"
              >
                Track A: {audioA.fileName}
              </button>
            )}
            {audioB && (
              <button
                onClick={() => handleUseLoadedFile(audioB)}
                className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-cyan-400 font-medium transition-colors truncate max-w-xs"
              >
                Track B: {audioB.fileName}
              </button>
            )}
          </div>
        )}

        {/* Search Bar */}
        <div className="mt-4 flex items-center space-x-2">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleIdentify()}
              placeholder="Enter song name, lyrics fragment, or movie title (e.g. 'Tum Hi Ho', 'Jai Ho Slumdog', or 'track_03_arijit')..."
              className="w-full pl-10 pr-4 py-2.5 bg-zinc-950 border border-zinc-800 rounded-lg text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500 transition-colors"
            />
          </div>

          <button
            onClick={() => handleIdentify()}
            disabled={isLoading || !query.trim()}
            className="px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs shadow transition-transform active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-1.5 shrink-0"
          >
            {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>Resolve Song Info</span>
          </button>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-800/60 text-xs text-rose-300 flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Result Card */}
      {songInfo && (
        <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-6 shadow-lg space-y-6">
          <div className="flex items-start justify-between">
            <div>
              <span className="px-2.5 py-0.5 rounded text-[10px] uppercase font-bold bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                Verified Movie Track
              </span>
              <h3 className="text-xl font-bold text-zinc-100 mt-1">{songInfo.songTitle}</h3>
              <p className="text-sm text-emerald-400 font-medium">Film / Album: {songInfo.movieOrAlbum}</p>
            </div>
            <span className="px-3 py-1 bg-zinc-950 border border-zinc-800 rounded-lg font-mono text-xs text-zinc-400">
              {songInfo.language} • {songInfo.releaseYear}
            </span>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="bg-zinc-950/70 p-3 rounded-lg border border-zinc-850">
              <span className="text-zinc-500 block text-[10px] uppercase flex items-center space-x-1">
                <User className="w-3 h-3" />
                <span>Original Singer(s)</span>
              </span>
              <span className="text-zinc-200 font-medium mt-1 block">
                {songInfo.singers.join(', ')}
              </span>
            </div>

            <div className="bg-zinc-950/70 p-3 rounded-lg border border-zinc-850">
              <span className="text-zinc-500 block text-[10px] uppercase flex items-center space-x-1">
                <Music className="w-3 h-3" />
                <span>Music Director / Composer</span>
              </span>
              <span className="text-zinc-200 font-medium mt-1 block">
                {songInfo.musicDirector}
              </span>
            </div>

            <div className="bg-zinc-950/70 p-3 rounded-lg border border-zinc-850">
              <span className="text-zinc-500 block text-[10px] uppercase flex items-center space-x-1">
                <Film className="w-3 h-3" />
                <span>Movie Title</span>
              </span>
              <span className="text-zinc-200 font-medium mt-1 block">
                {songInfo.movieOrAlbum}
              </span>
            </div>

            <div className="bg-zinc-950/70 p-3 rounded-lg border border-zinc-850">
              <span className="text-zinc-500 block text-[10px] uppercase flex items-center space-x-1">
                <Calendar className="w-3 h-3" />
                <span>Release Year</span>
              </span>
              <span className="text-zinc-200 font-medium mt-1 block">
                {songInfo.releaseYear}
              </span>
            </div>
          </div>

          {/* Forensic Notes */}
          <div className="space-y-3 pt-2">
            <div className="bg-zinc-950/50 p-4 rounded-lg border border-zinc-800/70 space-y-1.5">
              <h4 className="text-xs font-semibold text-zinc-300 flex items-center space-x-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Acoustic Profile & Structure:</span>
              </h4>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {songInfo.acousticNotes}
              </p>
            </div>

            <div className="bg-zinc-950/50 p-4 rounded-lg border border-zinc-800/70 space-y-1.5">
              <h4 className="text-xs font-semibold text-zinc-300 flex items-center space-x-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Common Duplicate & Tag Variations:</span>
              </h4>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {songInfo.duplicateClues}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
