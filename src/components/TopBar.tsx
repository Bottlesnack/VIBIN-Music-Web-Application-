import React from 'react';
import { Radio } from 'lucide-react';
import { PopToolButton } from './PopToolButton';

export type AppSection = 'trending' | 'mixer' | 'listen-together' | 'my-jams' | 'library';

interface TopBarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  onStartJamRoom: () => void;
  isRoomConnected: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  onNavigate,
  onStartJamRoom,
  isRoomConnected,
}) => {
  const navItems: { id: AppSection; label: string }[] = [
    { id: 'trending', label: 'Trending' },
    { id: 'mixer', label: 'Mix Studio' },
    { id: 'listen-together', label: 'Listen Together' },
    { id: 'my-jams', label: 'MY JAMS' },
    { id: 'library', label: 'Library' },
  ];

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-8 px-6 py-4 bg-[#0A0306]/80 backdrop-blur-xl border-b border-rose-400/15">
      {/* Zone 1: Brand Wordmark */}
      <a
        href="#trending"
        onClick={(e) => {
          e.preventDefault();
          onNavigate('trending');
        }}
        className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 hover:drop- transition-all"
      >
        VIBIN
      </a>

      {/* Zone 2: Clean single-line navigation links */}
      <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
        {navItems.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`text-sm font-medium whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors cursor-pointer ${
                isActive
                  ? 'text-white border-white drop-'
                  : 'text-slate-300 border-transparent hover:text-white hover:border-white/40'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: 1 Primary CTA */}
      <div className="flex items-center shrink-0">
        <PopToolButton
          neon="magenta"
          onClick={onStartJamRoom}
          icon={<Radio className="w-4 h-4" />}
          className="neon-white-btn inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{isRoomConnected ? 'Sync Room Live' : 'Start Jam Room'}</span>
        </PopToolButton>
      </div>
    </header>
  );
};
