import React from 'react';
import {
  Menu,
  Search,
  Volume2,
  Languages,
  Target,
  Sparkles,
  Key
} from 'lucide-react';
import { AppTab, NAV_CATEGORIES } from '../data/navigation';

interface TopBarProps {
  currentTab: AppTab;
  onSelectTab?: (tab: AppTab) => void;
  onOpenMobileMenu: () => void;
  showSinhala: boolean;
  setShowSinhala: (val: boolean | ((prev: boolean) => boolean)) => void;
  onOpenVoiceSettings: () => void;
  onOpenApiSettings: () => void;
  hasApiKey: boolean;
  onOpenSearch: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentTab,
  onSelectTab,
  onOpenMobileMenu,
  showSinhala,
  setShowSinhala,
  onOpenVoiceSettings,
  onOpenApiSettings,
  hasApiKey,
  onOpenSearch,
}) => {
  // Find current tab details
  let currentCategory = 'Cambridge Real Exams';
  let currentItem: {
    label: string;
    badge?: string;
    iconColor: string;
  } = {
    label: 'IELTS Practice',
    badge: '21–1',
    iconColor: 'text-red-600',
  };

  for (const cat of NAV_CATEGORIES) {
    const found = cat.items.find(i => i.id === currentTab);
    if (found) {
      currentCategory = cat.title;
      currentItem = found;
      break;
    }
  }

  return (
    <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 gap-1.5 sm:gap-3">
          {/* Left: Mobile Menu Toggle + Breadcrumb / Title */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className="lg:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 hidden sm:inline">
                  {currentCategory}
                </span>
                <span className="text-slate-300 hidden sm:inline">/</span>
                <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate flex items-center gap-2">
                  <span className="truncate">{currentItem.label}</span>
                  {currentItem.badge && (
                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 hidden md:inline shrink-0">
                      {currentItem.badge}
                    </span>
                  )}
                </h1>
              </div>
            </div>
          </div>

          {/* Right: Quick Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Quick AI Speaking Buddy Launcher */}
            {onSelectTab && (
              <button
                type="button"
                onClick={() => onSelectTab('buddy')}
                className={`px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                  currentTab === 'buddy'
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-violet-50 hover:bg-violet-100 text-violet-800 border-violet-200'
                }`}
                title="Open AI Speaking Buddy (Lingo Buddy) — talk with an AI English friend"
              >
                <Sparkles className={`w-3.5 h-3.5 ${currentTab === 'buddy' ? 'text-amber-300' : 'text-violet-600'}`} />
                <span className="hidden sm:inline">AI Buddy</span>
              </button>
            )}

            {/* Quick Word Search Pill */}
            <button
              type="button"
              onClick={onOpenSearch}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 transition-colors cursor-pointer"
              title="Search vocabulary, definitions & exam topics (Ctrl + K)"
            >
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <span>Search...</span>
              <kbd className="text-[10px] font-mono text-slate-400 bg-white px-1.5 py-0.2 rounded border border-slate-200">
                ⌘K
              </kbd>
            </button>

            {/* Sinhala Toggle Switch */}
            <button
              type="button"
              onClick={() => setShowSinhala(prev => !prev)}
              className={`px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1 cursor-pointer ${showSinhala
                ? 'bg-indigo-50 text-indigo-900 border-indigo-200 hover:bg-indigo-100'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              title="Toggle Sinhala translations across all modules"
            >
              <Languages className={`w-3.5 h-3.5 ${showSinhala ? 'text-indigo-600' : 'text-slate-400'}`} />
              <span className="hidden sm:inline">සිංහල:</span>
              <span className="text-[11px] sm:text-xs">{showSinhala ? 'ON' : 'OFF'}</span>
            </button>

            {/* Voice Settings Launcher */}
            <button
              type="button"
              onClick={onOpenVoiceSettings}
              className="p-2 sm:px-2.5 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer"
              title="Studio Natural Voice Settings"
              aria-label="Voice Settings"
            >
              <Volume2 className="w-3.5 h-3.5 text-indigo-600" />
              <span className="hidden sm:inline">Voice</span>
            </button>

            {/* Gemini API Key Settings Launcher */}
            <button
              type="button"
              onClick={onOpenApiSettings}
              className={`px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1 cursor-pointer ${
                hasApiKey
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
              }`}
              title={hasApiKey ? 'Change or test your Gemini API Key' : 'Add your Gemini API Key'}
              aria-label={hasApiKey ? 'Change Gemini API Key' : 'Add Gemini API Key'}
            >
              <Key className={`w-3.5 h-3.5 shrink-0 ${hasApiKey ? 'text-emerald-600' : 'text-amber-600'}`} />
              <span className="hidden sm:inline">{hasApiKey ? 'API Key ✓' : 'Add API Key'}</span>
              <span className="sm:hidden text-[11px]">{hasApiKey ? 'API ✓' : 'API'}</span>
            </button>

            {/* Target Band Pill */}
            <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-900 text-white shadow-2xs">
              <Target className="w-3.5 h-3.5 text-amber-400" />
              <span>Target: Band 7.5+</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

