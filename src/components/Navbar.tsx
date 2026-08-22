import React from 'react';
import { Music2, Radio, Layers, Sparkles, Terminal, FileAudio } from 'lucide-react';

export type AppTab = 'single' | 'batch' | 'synth' | 'ai' | 'guide';

interface NavbarProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, onTabChange }) => {
  const tabs: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    { id: 'single', label: 'Audio Matcher', icon: <Radio className="w-4 h-4" /> },
    { id: 'batch', label: 'Batch Deduplicator', icon: <Layers className="w-4 h-4" /> },
    { id: 'synth', label: 'Demo Presets', icon: <Music2 className="w-4 h-4" /> },
    { id: 'ai', label: 'AI Song Insight', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'guide', label: 'CLI & Tech Guide', icon: <Terminal className="w-4 h-4" /> },
  ];

  return (
    <header className="sticky top-0 z-40 bg-zinc-950 border-b border-zinc-800 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <FileAudio className="w-5 h-5" />
          </div>
          <div>
            <span className="font-bold text-lg text-zinc-100 tracking-tight">
              Acousti<span className="text-emerald-400">Match</span>
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="hidden md:flex items-center space-x-1 bg-zinc-900/90 p-1 rounded-lg border border-zinc-800">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                className={`flex items-center space-x-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-500 text-zinc-950 font-semibold shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right status badge */}
        <div className="flex items-center space-x-2">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-950/80 text-emerald-300 border border-emerald-800/50 whitespace-nowrap">
            <span className="w-1.5 h-1.5 mr-1.5 bg-emerald-400 rounded-full animate-pulse" />
            100% In-Browser DSP
          </span>
        </div>
      </div>

      {/* Mobile nav bar */}
      <div className="md:hidden border-t border-zinc-800/60 bg-zinc-900/90 px-2 py-1.5 flex items-center justify-around overflow-x-auto">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                isActive
                  ? 'bg-emerald-500 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </header>
  );
};
