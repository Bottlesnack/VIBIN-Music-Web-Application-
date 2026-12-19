import React from 'react';
import {
  Disc3,
  Flame,
  Heart,
  Library,
  Radio,
  Sliders,
} from 'lucide-react';
import { PopToolButton } from './PopToolButton';
import type { AppSection } from './TopBar';

interface SidebarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  jamsCount: number;
  likedCount: number;
  roomCode: string | null;
  listenerCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onNavigate,
  jamsCount,
  likedCount,
  roomCode,
  listenerCount,
}) => {
  const tools: {
    id: AppSection;
    label: string;
    icon: React.ReactNode;
    neon: 'cyan' | 'magenta' | 'lime' | 'violet';
    meta?: string;
  }[] = [
    {
      id: 'trending',
      label: 'Trending',
      icon: <Flame className="w-5 h-5" />,
      neon: 'cyan',
    },
    {
      id: 'mixer',
      label: 'Mix Studio',
      icon: <Sliders className="w-5 h-5" />,
      neon: 'lime',
    },
    {
      id: 'listen-together',
      label: 'Listen Together',
      icon: <Radio className="w-5 h-5" />,
      neon: 'cyan',
      meta: roomCode ? `${listenerCount} live` : undefined,
    },
    {
      id: 'my-jams',
      label: 'MY JAMS',
      icon: <Disc3 className="w-5 h-5" />,
      neon: 'magenta',
      meta: `${jamsCount} mixes`,
    },
    {
      id: 'library',
      label: 'Library',
      icon: <Library className="w-5 h-5" />,
      neon: 'violet',
      meta: `${likedCount} liked`,
    },
  ];

  return (
    <aside
      aria-label="Studio tools"
      className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 border-r border-rose-400/15 bg-[#0C0407]/65 backdrop-blur-lg p-5 pb-28 gap-6"
    >
      <div className="space-y-1.5">
        <p className="px-3 text-xs font-medium text-slate-400">Studio Tools</p>
        <div className="flex flex-col gap-1.5">
          {tools.map((tool) => {
            const active = activeSection === tool.id;
            return (
              <PopToolButton
                key={tool.id}
                neon={tool.neon}
                onClick={() => onNavigate(tool.id)}
                icon={tool.icon}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                  active
                    ? 'bg-white/14 text-white border border-white/55'
                    : 'text-white/80 border border-transparent hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <span className="flex-1 text-left ml-3 whitespace-nowrap truncate">
                  {tool.label}
                </span>
                {tool.meta && (
                  <span className="text-xs font-mono-tabular text-slate-400 ml-2 whitespace-nowrap">
                    {tool.meta}
                  </span>
                )}
              </PopToolButton>
            );
          })}
        </div>
      </div>

      <div className="mt-auto pt-5 border-t border-white/10 space-y-3">
        <div className="px-3 py-3 rounded-xl bg-white/[0.04] border border-white/10 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-200">
            <span className="font-medium">MY JAMS Vault</span>
            <span className="font-mono-tabular text-white drop-">{jamsCount}</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Mashup any two tracks in Mix Studio and save directly to MY JAMS.
          </p>
        </div>

        <PopToolButton
          neon="magenta"
          onClick={() => onNavigate('library')}
          icon={<Heart className="w-4 h-4 text-white drop-" />}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-white/85 hover:text-white hover:bg-white/8 cursor-pointer"
        >
          <span>Liked Tracks</span>
          <span className="ml-auto font-mono-tabular text-slate-400">{likedCount}</span>
        </PopToolButton>
      </div>
    </aside>
  );
};
