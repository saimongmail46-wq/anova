import React, { useState, useEffect } from 'react';
import {
  Subtitles,
  Mic,
  Headphones,
  Download,
  RefreshCw,
  ShieldAlert,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import { cn } from '../lib/utils';

export interface DubFilterOption {
  category: string;
  label: string;
  fullLabel: string;
  items: any[];
}

export interface ServerEntryItem {
  srvItem: any;
  displayLabel: string;
}

export interface ServerSectionGroup {
  key: string;
  label: string;
  entries: ServerEntryItem[];
  emptyText: string;
}

export interface ServerAudioTrackButton {
  key: string;
  label: string;
  isActive: boolean;
  onSelect: () => void;
}

export interface PlayerAudioServerSwitcherProps {
  episode: number;
  audio: 'sub' | 'dub' | 'raw';
  hasSubAvailable: boolean;
  hasDubAvailable: boolean;
  onSelectSub: () => void;
  onSelectDub: () => void;
  // Active server's actual available audio tracks
  activeServerName?: string;
  activeServerAudioTracks: ServerAudioTrackButton[];
  // Dub language quick-filter bar
  dubFilterOptions: DubFilterOption[];
  activeDubFilter: string;
  onSelectDubFilter: (category: string) => void;
  // Server sections & downloads
  sections: ServerSectionGroup[];
  selectedServerId: string;
  switchingServerId: string | null;
  switchingProviderId: string | null;
  switchingAudioLang: string | null;
  showAllEmbeds: boolean;
  onToggleShowAllEmbeds: () => void;
  onSelectServer: (srvItem: any) => void;
  resolveServerDownloadUrl: (srvItem: any) => string | null;
  standaloneDownloads: any[];
  getSafeDownloadUrl: (url?: string | null) => string | null;
  isLoadingServers: boolean;
  hasServersPayload: boolean;
  serverSwitchError: {
    providerId: string;
    label: string;
    error: string;
    availableLanguages?: string[];
  } | null;
  audioSwitchError: string | null;
  onRetryFailedServer: () => void;
  onDismissServerError: () => void;
  onSwitchToSubFallback?: () => void;
}

export const PlayerAudioServerSwitcher: React.FC<PlayerAudioServerSwitcherProps> = ({
  episode,
  audio,
  hasSubAvailable,
  hasDubAvailable,
  onSelectSub,
  onSelectDub,
  activeServerName,
  activeServerAudioTracks,
  dubFilterOptions,
  activeDubFilter,
  onSelectDubFilter,
  sections,
  selectedServerId,
  switchingServerId,
  switchingProviderId,
  switchingAudioLang,
  showAllEmbeds,
  onToggleShowAllEmbeds,
  onSelectServer,
  resolveServerDownloadUrl,
  standaloneDownloads,
  getSafeDownloadUrl,
  isLoadingServers,
  hasServersPayload,
  serverSwitchError,
  audioSwitchError,
  onRetryFailedServer,
  onDismissServerError,
  onSwitchToSubFallback,
}) => {
  const showSubButton = !hasServersPayload || hasSubAvailable || audio === 'sub';
  const showDubButton = !hasServersPayload || hasDubAvailable || audio === 'dub';
  const isBusy = Boolean(switchingProviderId || switchingServerId || switchingAudioLang);
  const [isDubSectionsCollapsed, setIsDubSectionsCollapsed] = useState(false);

  useEffect(() => {
    if (audio !== 'dub') {
      setIsDubSectionsCollapsed(false);
    }
  }, [audio]);

  return (
    <div className="bg-[#0a0d14]/90 border border-white/10 backdrop-blur-md rounded-2xl p-4 sm:p-5 space-y-4 shadow-[0_12px_40px_rgba(0,0,0,0.65)]">
      {/* 1. Header + Actual SUB / DUB Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <h3 className="text-base font-bold text-white tracking-tight whitespace-nowrap">
            Audio & Servers
          </h3>
          {activeServerName && (
            <span className="text-xs text-slate-400 truncate hidden sm:inline">
              · {activeServerName}
            </span>
          )}
        </div>

        <div className="inline-flex items-center bg-[#060911] border border-white/10 rounded-xl p-1 gap-1">
          {showSubButton && (
            <button
              type="button"
              data-testid="servers-toggle-sub"
              disabled={!hasSubAvailable && hasServersPayload && audio !== 'sub'}
              onClick={onSelectSub}
              className={cn(
                'min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0',
                audio === 'sub'
                  ? 'bg-white text-black font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-white font-medium hover:bg-white/5'
              )}
            >
              <Subtitles size={13} />
              <span>Sub</span>
            </button>
          )}
          {showDubButton && (
            <button
              type="button"
              data-testid="servers-toggle-dub"
              disabled={!hasDubAvailable && hasServersPayload && audio !== 'dub'}
              onClick={onSelectDub}
              className={cn(
                'min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0',
                audio === 'dub'
                  ? 'bg-white text-black font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-white font-medium hover:bg-white/5'
              )}
            >
              <Mic size={13} />
              <span>Dub</span>
            </button>
          )}
          {hasServersPayload && !hasDubAvailable && audio === 'sub' && (
            <span className="px-2.5 text-[11px] text-slate-500 whitespace-nowrap">
              Sub only
            </span>
          )}
        </div>
      </div>

      {/* 2. Per-Server Actual Audio Track Selector (only shown when server/source exposes 2+ real audio tracks) */}
      {activeServerAudioTracks.length > 1 && (
        <div
          data-testid="server-audio-tracks-strip"
          className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1 pb-2 border-b border-white/10"
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00e5ff] whitespace-nowrap shrink-0">
            <Headphones size={14} />
            <span>Audio Track:</span>
          </span>
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
            {activeServerAudioTracks.map((trk) => (
              <button
                key={`srv-aud-trk-${trk.key}`}
                type="button"
                data-testid={`server-audio-track-${trk.key}`}
                onClick={trk.onSelect}
                className={cn(
                  'min-h-[40px] rounded-xl border px-3 py-1.5 text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer',
                  trk.isActive
                    ? 'bg-[#00e5ff] border-[#00e5ff] text-black font-semibold shadow-[0_0_12px_rgba(0,229,255,0.3)]'
                    : 'border-white/10 bg-[#0d1424] text-slate-300 font-medium hover:text-white hover:border-white/25'
                )}
              >
                {trk.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3. Dub Language Quick-Filter Strip (Actual Available Dub Languages Only; 2nd click on All collapses/expands UI cleanly) */}
      {audio === 'dub' && dubFilterOptions.length > 1 && (
        <div
          data-testid="dub-language-filter-strip"
          className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5"
        >
          <button
            type="button"
            data-testid="dub-filter-all"
            title={
              activeDubFilter === 'all' && !isDubSectionsCollapsed
                ? 'Click again to collapse dub lists'
                : 'Show all dub server groups'
            }
            onClick={() => {
              if (activeDubFilter === 'all') {
                setIsDubSectionsCollapsed((prev) => !prev);
              } else {
                setIsDubSectionsCollapsed(false);
                onSelectDubFilter('all');
              }
            }}
            className={cn(
              'min-h-[40px] rounded-xl border px-3.5 py-1.5 text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer inline-flex items-center gap-1.5',
              activeDubFilter === 'all'
                ? 'bg-[#00e5ff]/15 border-[#00e5ff]/50 text-[#00e5ff] font-semibold'
                : 'border-white/10 bg-[#0c1220] text-zinc-400 font-medium hover:text-white hover:border-white/25'
            )}
          >
            <span>All ({dubFilterOptions.length})</span>
            {activeDubFilter === 'all' &&
              (isDubSectionsCollapsed ? (
                <ChevronDown size={13} className="shrink-0" />
              ) : (
                <ChevronUp size={13} className="shrink-0" />
              ))}
          </button>
          {dubFilterOptions.map((dubOpt) => {
            const isFilterActive = activeDubFilter === dubOpt.category;
            return (
              <button
                key={`dub-filter-${dubOpt.category}`}
                type="button"
                data-testid={`dub-filter-${dubOpt.category}`}
                onClick={() => {
                  setIsDubSectionsCollapsed(false);
                  onSelectDubFilter(dubOpt.category);
                }}
                className={cn(
                  'min-h-[40px] rounded-xl border px-3.5 py-1.5 text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer',
                  isFilterActive
                    ? 'bg-[#00e5ff]/15 border-[#00e5ff]/50 text-[#00e5ff] font-semibold'
                    : 'border-white/10 bg-[#0c1220] text-zinc-400 font-medium hover:text-white hover:border-white/25'
                )}
              >
                {dubOpt.label}
              </button>
            );
          })}
        </div>
      )}

      {/* 4. Server Sections (Mobile Horizontal Scroll + Desktop Wrap) */}
      {isLoadingServers && !hasServersPayload ? (
        <div className="py-4 flex items-center gap-2.5 text-xs text-slate-300">
          <RefreshCw size={14} className="animate-spin text-[#00e5ff]" />
          <span>Loading available audio tracks and servers for Episode {episode}...</span>
        </div>
      ) : audio === 'dub' && dubFilterOptions.length > 1 && isDubSectionsCollapsed ? null : (
        <div className="space-y-4">
          {sections.map((section) => {
            const isEmbedSec = section.key === 'embed';
            const totalEmbeds = section.entries.length;
            const visibleEntries =
              isEmbedSec && !showAllEmbeds && totalEmbeds > 8
                ? section.entries.slice(0, 8)
                : section.entries;

            return (
              <div key={section.key} data-testid={`server-group-${section.key}`}>
                <div className="flex items-center gap-3 mb-2">
                  <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                    {section.label}
                  </span>
                  <div className="h-px flex-1 bg-white/10" />
                </div>

                {visibleEntries.length > 0 ? (
                  <>
                    <div className="flex flex-nowrap sm:flex-wrap gap-2 overflow-x-auto sm:overflow-visible scrollbar-none pb-1 sm:pb-0">
                      {visibleEntries.map(({ srvItem, displayLabel }, srvIdx: number) => {
                        const isSelected = selectedServerId === srvItem.id;
                        const isItemBusy = switchingServerId === srvItem.id;
                        const srvDlUrl = resolveServerDownloadUrl(srvItem);
                        const isHlsServer =
                          srvItem.playbackType === 'hls' ||
                          section.key === 'sub' ||
                          (section.key !== 'embed' && srvItem.playbackType !== 'iframe');
                        return (
                          <div
                            key={`${section.key}-${srvItem.id}-${srvIdx}`}
                            className={cn(
                              'inline-flex items-center rounded-xl border transition-all shrink-0',
                              isSelected
                                ? 'bg-white text-black border-white font-semibold shadow-sm'
                                : isItemBusy
                                ? 'bg-[#121c33] border-[#00e5ff]/50 text-white'
                                : 'bg-[#0d121f] border-white/10 hover:bg-[#141d33] hover:border-[#00e5ff]/35 text-slate-200'
                            )}
                          >
                            <button
                              type="button"
                              data-testid={`server-btn-${srvItem.id}`}
                              onClick={() => onSelectServer(srvItem)}
                              className={cn(
                                'min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-[13px] cursor-pointer select-none active:scale-[0.98] whitespace-nowrap py-2',
                                srvDlUrl ? 'pl-3.5 pr-1.5' : 'px-3.5',
                                isSelected ? 'font-semibold text-black' : 'font-medium'
                              )}
                            >
                              {isItemBusy && (
                                <RefreshCw
                                  size={12}
                                  className={cn(
                                    'animate-spin shrink-0',
                                    isSelected ? 'text-black' : 'text-[#00e5ff]'
                                  )}
                                />
                              )}
                              <span className="whitespace-nowrap">{displayLabel}</span>
                              {isHlsServer && !isSelected && (
                                <span className="text-[10px] font-semibold text-emerald-400/90">
                                  HLS
                                </span>
                              )}
                            </button>
                            {srvDlUrl && (
                              <a
                                href={srvDlUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                download
                                data-testid={`server-download-${srvItem.id}`}
                                onClick={(e) => e.stopPropagation()}
                                title={`Download from ${displayLabel}`}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] ml-1 mr-1.5 border transition-colors cursor-pointer whitespace-nowrap min-h-[32px]',
                                  isSelected
                                    ? 'border-black/15 bg-black/5 hover:bg-black/10 text-black/80'
                                    : 'border-white/10 bg-white/5 hover:bg-emerald-500/15 hover:text-emerald-300 text-slate-400'
                                )}
                              >
                                <Download size={11} />
                                <span>DL</span>
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {isEmbedSec && totalEmbeds > 8 && (
                      <button
                        type="button"
                        data-testid="toggle-all-embeds-btn"
                        onClick={onToggleShowAllEmbeds}
                        className="mt-2 min-h-[36px] text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer inline-flex items-center gap-1"
                      >
                        {showAllEmbeds ? 'Hide extra embeds' : `Show all (${totalEmbeds}) embeds`}
                      </button>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-slate-500 px-1">{section.emptyText}</p>
                )}
              </div>
            );
          })}

          {standaloneDownloads.length > 0 && (
            <div data-testid="server-group-downloads">
              <div className="flex items-center gap-3 mb-2">
                <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                  Downloads
                </span>
                <div className="h-px flex-1 bg-white/10" />
              </div>
              <div className="flex flex-nowrap sm:flex-wrap gap-2 overflow-x-auto sm:overflow-visible scrollbar-none pb-1 sm:pb-0">
                {standaloneDownloads.map((dl: any, dlIdx: number) => (
                  <a
                    key={`dl-${dlIdx}`}
                    href={getSafeDownloadUrl(dl.url) || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    download
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/10 bg-[#0d121f] text-slate-200 hover:bg-emerald-500/15 hover:border-emerald-500/40 hover:text-emerald-300 text-xs sm:text-[13px] font-medium transition-all whitespace-nowrap shrink-0"
                  >
                    <Download size={12} />
                    <span>{dl.label || dl.serverName || `Download ${dlIdx + 1}`}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Non-Blocking Switching Loader & Clean Error / Fallback Banner */}
      {isBusy && (
        <div
          data-testid="server-switching-status"
          className="px-3.5 py-2.5 rounded-xl bg-[#071829] border border-[#00e5ff]/35 text-[#00e5ff] text-xs font-semibold flex items-center gap-2"
        >
          <RefreshCw size={14} className="animate-spin shrink-0" />
          <span>Switching Episode {episode} stream & audio tracks...</span>
        </div>
      )}

      {!isBusy && (serverSwitchError || audioSwitchError) && (
        <div
          data-testid="server-switch-error-banner"
          className="px-3.5 py-3 rounded-xl bg-rose-950/35 border border-rose-500/35 text-rose-200 text-xs flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex items-start gap-2 flex-1 min-w-[200px]">
            <ShieldAlert size={15} className="text-rose-400 shrink-0 mt-0.5" />
            <span>
              {serverSwitchError ? (
                <>
                  <strong className="text-rose-300 uppercase">{serverSwitchError.label}:</strong>{' '}
                  {serverSwitchError.error}
                </>
              ) : (
                audioSwitchError
              )}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {serverSwitchError && (
              <button
                type="button"
                data-testid="server-error-retry-btn"
                onClick={onRetryFailedServer}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#00e5ff]/15 hover:bg-[#00e5ff]/25 border border-[#00e5ff]/45 text-[#00e5ff] text-xs font-semibold cursor-pointer whitespace-nowrap flex items-center gap-1.5"
              >
                <RefreshCw size={12} />
                Retry
              </button>
            )}
            {audio !== 'sub' && hasSubAvailable && onSwitchToSubFallback && (
              <button
                type="button"
                onClick={onSwitchToSubFallback}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Switch to SUB
              </button>
            )}
            <button
              type="button"
              onClick={onDismissServerError}
              className="min-h-[36px] text-xs font-semibold text-rose-300 hover:text-white px-2.5 py-1 rounded-lg bg-rose-500/20 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
