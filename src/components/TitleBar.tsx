import React, { useState, useEffect } from 'react';
import { Search, ChevronRight, Zap, Command, Globe, Settings, User, Mic, Eye, EyeOff, Plane, RotateCw } from 'lucide-react';
import { cn } from '../lib/utils';
import { FileNode } from '../hooks/useFileSystem';
import { APP_VERSION } from '../constants/version';

interface TitleBarProps {
  activeFile: FileNode | null;
  onSearch: (query: string) => void;
  onSettings?: () => void;
  onToggleVoice?: () => void;
  onToggleZenMode?: () => void;
  isZenMode?: boolean;
  isOffline?: boolean;
  onToggleAirplaneMode?: () => void;
  onRefresh?: () => void;
}

export default function TitleBar({ activeFile, onSearch, onSettings, onToggleVoice, onToggleZenMode, isZenMode, isOffline, onToggleAirplaneMode, onRefresh }: TitleBarProps) {
  const [isWCOSupported, setIsWCOSupported] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if ('windowControlsOverlay' in navigator) {
      // @ts-ignore
      setIsWCOSupported(navigator.windowControlsOverlay.visible);
      // @ts-ignore
      navigator.windowControlsOverlay.addEventListener('geometrychange', (e) => {
        setIsWCOSupported(e.visible);
      });
    }
  }, []);

  const breadcrumbs = activeFile ? activeFile.name.split('/') : [];

  return (
    <div 
      className={cn(
        "h-8 flex items-center nexus-titlebar-gradient border-b border-nexus-border select-none",
        isWCOSupported ? "titlebar-overlay" : ""
      )}
      style={{
        // @ts-ignore
        paddingLeft: 'env(titlebar-area-x, 0)',
        // @ts-ignore
        paddingRight: 'calc(100% - env(titlebar-area-width, 100%))',
        // @ts-ignore
        width: 'env(titlebar-area-width, 100%)',
        // @ts-ignore
        height: 'env(titlebar-area-height, 32px)',
        appRegion: 'drag'
      } as any}
    >
      <div className="flex items-center gap-3 px-4 w-full h-full">
        {/* App Icon & Name */}
        <div className="flex items-center gap-2 mr-4">
          <span className="nexus-logo-mark">
            <Zap size={11} className="text-white" />
          </span>
          <span className="text-[11px] font-bold text-white uppercase tracking-widest">Nexus</span>
          <span className="hidden sm:inline text-[9px] font-mono text-nexus-text-muted/70">v{APP_VERSION}</span>
        </div>

        {/* Breadcrumbs */}
        <div className="flex items-center gap-1 text-[11px] text-gray-500 overflow-hidden whitespace-nowrap flex-1">
          {breadcrumbs.map((crumb, i) => (
            <React.Fragment key={i}>
              <span className={cn(
                "hover:text-gray-300 cursor-pointer transition-colors",
                i === breadcrumbs.length - 1 ? "text-gray-300 font-medium" : ""
              )}>
                {crumb}
              </span>
              {i < breadcrumbs.length - 1 && <ChevronRight size={10} className="opacity-40" />}
            </React.Fragment>
          ))}
        </div>

        {/* Global Search Bar */}
        <div className="flex-1 max-w-md mx-4 flex items-center gap-2" style={{ appRegion: 'no-drag' } as any}>
          <div className="relative group flex-1">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-nexus-text-muted group-focus-within:text-nexus-accent transition-colors" />
            <input 
              type="text"
              placeholder="Search files or commands... (Ctrl+P)"
              aria-label="Search files or commands"
              className="w-full bg-nexus-bg/80 border border-nexus-border rounded-md px-8 py-0.5 text-[11px] text-nexus-text transition-all focus:outline-none focus:border-nexus-accent/60 focus:ring-1 focus:ring-nexus-accent/30"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                onSearch(e.target.value);
              }}
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5 opacity-40">
              <Command size={10} />
              <span className="text-[9px]">P</span>
            </div>
          </div>
          
          {onToggleVoice && (
            <button 
              onClick={onToggleVoice}
              className="p-1 hover:bg-[#333] rounded text-nexus-accent hover:text-white transition-colors"
              title="Voice Control"
            >
              <Mic size={14} />
            </button>
          )}
        </div>

        {/* Right Side Actions */}
        <div className="flex items-center gap-2 ml-auto" style={{ appRegion: 'no-drag' } as any}>
          {onRefresh && (
            <button
              onClick={onRefresh}
              className="p-1 hover:bg-white/10 rounded text-gray-500 hover:text-gray-200 transition-colors"
              title="Refresh Nexus IDE"
              aria-label="Refresh Nexus IDE"
            >
              <RotateCw size={14} />
            </button>
          )}
          {onToggleZenMode && (
            <button 
              onClick={onToggleZenMode}
              className="p-1 hover:bg-white/10 rounded text-gray-500 hover:text-gray-300 transition-colors"
              title="Toggle Zen Mode"
            >
              {isZenMode ? <EyeOff size={14} className="text-nexus-accent" /> : <Eye size={14} />}
            </button>
          )}
          {onToggleAirplaneMode && (
            <button 
              onClick={onToggleAirplaneMode}
              className={cn(
                "p-1 rounded transition-colors",
                isOffline 
                  ? "bg-amber-500/20 text-amber-400 hover:bg-amber-500/30" 
                  : "hover:bg-[#333] text-gray-500 hover:text-gray-300"
              )}
              title={isOffline ? 'Exit Airplane Mode' : 'Enable Airplane Mode'}
            >
              <Plane size={14} />
            </button>
          )}
          <button
            className="p-1 hover:bg-white/10 rounded text-gray-500 hover:text-gray-300 transition-colors"
            title="Open preview in browser"
            aria-label="Open preview in browser"
            onClick={() => window.open(window.location.href, '_blank', 'noopener,noreferrer')}
          >
            <Globe size={14} />
          </button>
          <button
            className="p-1 hover:bg-white/10 rounded text-gray-500 hover:text-gray-300 transition-colors"
            title="Account"
            aria-label="Account"
          >
            <User size={14} />
          </button>
          <button 
            onClick={onSettings}
            className="p-1 hover:bg-white/10 rounded text-gray-500 hover:text-gray-300 transition-colors"
            title="Settings"
            aria-label="Settings"
          >
            <Settings size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
