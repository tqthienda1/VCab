import React, { useState, useEffect, useCallback, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  Search,
  User,
  Command,
  Sun,
  Moon,
  BookOpen,
  Layers,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
} from 'lucide-react';
import { Topic, Word, PaginatedWordsResponse } from './types';
import { wordsApi, topicsApi } from './services/api';
import { useAuth } from './context/AuthContext';
import { useTheme } from './context/ThemeContext';
import { VocabularyTable } from './components/words/VocabularyTable';
import { AddWordModal } from './components/words/AddWordModal';
import { TopicHubView } from './components/topics/TopicHubView';
import { SpacedRepetitionView } from './components/srs/SpacedRepetitionView';

gsap.registerPlugin(useGSAP);

export const App: React.FC = () => {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();

  // Navigation state (Default to SRS Review at position 1)
  const [activeTab, setActiveTab] = useState<'srs' | 'words' | 'topics'>('srs');
  const [srsDueCount, setSrsDueCount] = useState<number>(0);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('vcab_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  // Data state
  const [words, setWords] = useState<Word[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [topicsLoading, setTopicsLoading] = useState(true);
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [totalWords, setTotalWords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Client-side Page Cache Map
  const pageCacheRef = useRef<Map<string, PaginatedWordsResponse>>(new Map());
  const workspaceRef = useRef<HTMLDivElement | null>(null);

  // GSAP Animation when switching tabs (srs <-> words <-> topics) or when topic list updates
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          '.app-header-title',
          { autoAlpha: 0, y: -5 },
          { autoAlpha: 1, y: 0, duration: 0.18, ease: 'power2.out', force3D: true, clearProps: 'transform' },
        );

        if (activeTab === 'words') {
          const pills = workspaceRef.current?.querySelectorAll('.vocab-topic-filter-pill');
          if (pills && pills.length > 0) {
            gsap.fromTo(
              pills,
              { autoAlpha: 0, y: 6 },
              {
                autoAlpha: 1,
                y: 0,
                duration: 0.2,
                stagger: { each: 0.015, amount: 0.14 },
                ease: 'power2.out',
                force3D: true,
                clearProps: 'transform',
              },
            );
          }
        }
      });
      return () => mm.revert();
    },
    { dependencies: [activeTab, topics.length], scope: workspaceRef },
  );

  const clearCache = useCallback(() => {
    pageCacheRef.current.clear();
  }, []);

  // Modals
  const [isAddWordOpen, setIsAddWordOpen] = useState(false);
  const [editingWord, setEditingWord] = useState<Word | null>(null);
  const [initialWordForAdd, setInitialWordForAdd] = useState<string | null>(null);

  const fetchTopics = useCallback(async () => {
    setTopicsLoading(true);
    try {
      const data = await topicsApi.getAll();
      setTopics(data);
    } catch (err) {
      console.error('Failed to load topics', err);
    } finally {
      setTopicsLoading(false);
    }
  }, []);

  const fetchWords = useCallback(
    async (targetPage = currentPage, targetPageSize = pageSize) => {
      const cacheKey = `${selectedTopicId || 'all'}_${searchQuery.trim()}_${targetPageSize}_p${targetPage}`;

      // If page already exists in cache -> load immediately in 0ms without network request
      if (pageCacheRef.current.has(cacheKey)) {
        const cached = pageCacheRef.current.get(cacheKey)!;
        setWords(cached.data);
        setTotalWords(cached.total);
        setTotalPages(cached.totalPages);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const res = await wordsApi.getAll({
          topicId: selectedTopicId || undefined,
          search: searchQuery || undefined,
          page: targetPage,
          limit: targetPageSize,
        });
        pageCacheRef.current.set(cacheKey, res);
        setWords(res.data);
        setTotalWords(res.total);
        setTotalPages(res.totalPages);
      } catch (err) {
        console.error('Failed to load words', err);
      } finally {
        setLoading(false);
      }
    },
    [selectedTopicId, searchQuery, currentPage, pageSize],
  );

  useEffect(() => {
    fetchTopics();
  }, [fetchTopics]);

  // Reset page to 1 when search query or topic filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedTopicId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchWords(currentPage, pageSize);
    }, 300);
    return () => clearTimeout(timer);
  }, [currentPage, pageSize, selectedTopicId, searchQuery, fetchWords]);

  // Keyboard shortcuts: Ctrl/Cmd + K to focus search input & Ctrl/Cmd + N to open Add Word modal
  const handleSrsWordUpdated = useCallback(() => {
    clearCache();
    fetchWords(currentPage, pageSize);
  }, [clearCache, fetchWords, currentPage, pageSize]);

  const handleNavigateToWords = useCallback(() => {
    setActiveTab('words');
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        const searchInput = document.getElementById('search-input');
        if (searchInput) searchInput.focus();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
        e.preventDefault();
        setIsAddWordOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="h-screen w-screen overflow-hidden bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 flex antialiased transition-colors duration-150 relative selection:bg-sky-500 selection:text-white">
      {/* Ambient Decorative Light Gradient - zero GPU blur cost, smooth 60fps */}
      <div
        className="fixed inset-0 pointer-events-none overflow-hidden z-0 opacity-70 dark:opacity-40"
        style={{
          backgroundImage:
            'radial-gradient(circle at 10% 10%, rgba(56, 189, 248, 0.16) 0%, transparent 45%), radial-gradient(circle at 90% 35%, rgba(34, 211, 238, 0.12) 0%, transparent 45%), radial-gradient(circle at 35% 90%, rgba(59, 130, 246, 0.12) 0%, transparent 45%)',
        }}
      />

      {/* Mobile Drawer Backdrop */}
      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/40 backdrop-blur-xs z-40 md:hidden"
        />
      )}

      {/* Glassmorphism Sidebar */}
      <aside
        className={`fixed md:sticky top-0 left-0 h-screen glass-panel border-r border-white/60 dark:border-white/10 z-50 flex flex-col justify-between transition-all duration-300 ease-in-out md:translate-x-0 ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        } ${
          isSidebarCollapsed ? 'md:w-[72px] p-2.5' : 'md:w-64 p-4'
        } w-64`}
      >
        <div>
          {/* Brand Header */}
          <div className={`flex items-center ${isSidebarCollapsed ? 'justify-center py-2' : 'justify-between px-1 py-2'} mb-6 border-b border-slate-200/50 dark:border-zinc-800/80`}>
            {isSidebarCollapsed ? (
              /* When sidebar is collapsed: show logo only; reveal expand icon on hover */
              <button
                type="button"
                onClick={() => {
                  setIsSidebarCollapsed(false);
                  try {
                    localStorage.setItem('vcab_sidebar_collapsed', 'false');
                  } catch {}
                }}
                title="Mở sidebar"
                className="relative w-10 h-10 rounded-2xl bg-white shadow-md shadow-sky-500/15 border border-slate-200/80 dark:border-white/10 flex items-center justify-center p-1.5 overflow-hidden shrink-0 group cursor-pointer transition-transform hover:scale-105"
              >
                <img
                  src="/logo.png"
                  alt="VCab Logo"
                  className="w-full h-full object-contain transition-all duration-200 group-hover:opacity-0 group-hover:scale-75"
                />
                <div className="absolute inset-0 bg-sky-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 rounded-2xl">
                  <PanelLeftOpen className="w-5 h-5" />
                </div>
              </button>
            ) : (
              /* When sidebar is expanded: show full logo, app name, and collapse button */
              <>
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-white shadow-md shadow-sky-500/15 border border-slate-200/80 dark:border-white/10 flex items-center justify-center p-1 overflow-hidden shrink-0">
                    <img
                      src="/logo.png"
                      alt="VCab Logo"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="truncate">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-base tracking-tight text-slate-900 dark:text-white">
                        VCab
                      </span>
                      <span className="px-1.5 py-0.2 text-[9px] font-normal tracking-widest uppercase bg-sky-500/15 border border-sky-500/30 text-sky-700 dark:text-sky-300 rounded">
                        STUDIO
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-zinc-400 font-normal truncate">Học từ vựng ngữ cảnh</p>
                  </div>
                </div>

                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSidebarCollapsed(true);
                      try {
                        localStorage.setItem('vcab_sidebar_collapsed', 'true');
                      } catch {}
                    }}
                    title="Thu gọn sidebar"
                    className="hidden md:flex p-1.5 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-white rounded-lg hover:bg-slate-200/60 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
                  >
                    <PanelLeftClose className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="md:hidden p-1.5 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-white rounded-lg hover:bg-slate-200/60 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Navigation Links (Order 1: SRS Review -> 2: Vocabulary Table -> 3: Topics) */}
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('srs');
                setIsMobileMenuOpen(false);
              }}
              title="Ôn tập Spaced Repetition"
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center p-2.5' : 'justify-between gap-2 px-3.5 py-2.5'
              } rounded-2xl text-xs font-normal transition-all cursor-pointer ${
                activeTab === 'srs'
                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 shadow-xs backdrop-blur-md'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-zinc-800/40 border border-transparent'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Sparkles
                  className={`${isSidebarCollapsed ? 'w-5 h-5' : 'w-4 h-4'} shrink-0 ${
                    activeTab === 'srs'
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-slate-400 dark:text-zinc-500'
                  }`}
                />
                {!isSidebarCollapsed && <span className="truncate">Ôn tập SRS</span>}
              </div>
              {!isSidebarCollapsed && srsDueCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/30 shrink-0">
                  {srsDueCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('words');
                setIsMobileMenuOpen(false);
              }}
              title="Bảng từ vựng"
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center p-2.5' : 'gap-2.5 px-3.5 py-2.5'
              } rounded-2xl text-xs font-normal transition-all cursor-pointer ${
                activeTab === 'words'
                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 shadow-xs backdrop-blur-md'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-zinc-800/40 border border-transparent'
              }`}
            >
              <BookOpen className={`${isSidebarCollapsed ? 'w-5 h-5' : 'w-4 h-4'} shrink-0 ${activeTab === 'words' ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400 dark:text-zinc-500'}`} />
              {!isSidebarCollapsed && <span className="truncate">Bảng từ vựng</span>}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('topics');
                setIsMobileMenuOpen(false);
              }}
              title="Chủ đề"
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center p-2.5' : 'gap-2.5 px-3.5 py-2.5'
              } rounded-2xl text-xs font-normal transition-all cursor-pointer ${
                activeTab === 'topics'
                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 shadow-xs backdrop-blur-md'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-zinc-800/40 border border-transparent'
              }`}
            >
              <Layers className={`${isSidebarCollapsed ? 'w-5 h-5' : 'w-4 h-4'} shrink-0 ${activeTab === 'topics' ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400 dark:text-zinc-500'}`} />
              {!isSidebarCollapsed && <span className="truncate">Chủ đề</span>}
            </button>
          </div>
        </div>

        {/* Sidebar Footer Controls */}
        <div className="pt-4 border-t border-slate-200/50 dark:border-zinc-800/80">
          {isSidebarCollapsed ? (
            /* When sidebar is collapsed: show only theme toggle and user icon */
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'dark' ? 'Chuyển sang chế độ Sáng' : 'Chuyển sang chế độ Tối'}
                className="p-2 text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white rounded-xl bg-white/60 hover:bg-white dark:bg-zinc-800/60 dark:hover:bg-zinc-800 border border-slate-200/60 dark:border-white/10 transition-colors cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-sky-400" />
                ) : (
                  <Moon className="w-4 h-4 text-sky-600" />
                )}
              </button>

              <div
                title={`${user?.displayName || 'Tài khoản Local'} (Docker DB)`}
                className="p-2 text-sky-600 dark:text-sky-400 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center"
              >
                <User className="w-4 h-4" />
              </div>
            </div>
          ) : (
            /* When sidebar is expanded: show full theme switcher & user name */
            <div className="flex items-center justify-between gap-2 px-1">
              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'dark' ? 'Chuyển sang chế độ Sáng' : 'Chuyển sang chế độ Tối'}
                className="p-2 text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white rounded-xl bg-white/60 hover:bg-white dark:bg-zinc-800/60 dark:hover:bg-zinc-800 border border-slate-200/60 dark:border-white/10 transition-colors cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-sky-400" />
                ) : (
                  <Moon className="w-4 h-4 text-sky-600" />
                )}
              </button>

              <div className="flex items-center gap-2 flex-1 justify-end min-w-0">
                <div className="w-7 h-7 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <User className="w-3.5 h-3.5" />
                </div>
                <div className="text-right truncate max-w-[120px]">
                  <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200 truncate">
                    {user?.displayName || 'Local User'}
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-zinc-500">
                    Docker DB
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div ref={workspaceRef} className="flex-1 flex flex-col min-w-0 h-full overflow-hidden z-10">
        {/* Top Floating Glass Header with Search */}
        <header className="shrink-0 z-30 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4 glass-panel border-b border-white/60 dark:border-white/10 backdrop-blur-xl">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-xl bg-white/70 dark:bg-zinc-900/70 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="md:hidden flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-white border border-slate-200/80 dark:border-white/10 p-0.5 flex items-center justify-center shrink-0 shadow-xs">
                <img src="/logo.png" alt="VCab" className="w-full h-full object-contain" />
              </div>
              <span className="font-bold text-sm text-slate-900 dark:text-white">VCab</span>
            </div>
            <h1 className="app-header-title text-base font-bold text-slate-900 dark:text-white hidden sm:block">
              {activeTab === 'srs'
                ? 'Spaced Repetition'
                : activeTab === 'words'
                ? 'Bảng từ vựng'
                : 'Không gian Chủ đề'}
            </h1>
          </div>

          {/* Search bar with Keyboard Shortcut indicator */}
          <div className="flex-1 max-w-md">
            <div className="relative">
              <Search className="absolute left-3.5 top-2.5 w-4 h-4 text-slate-400 dark:text-zinc-500" />
              <input
                id="search-input"
                type="text"
                placeholder="Tìm từ vựng, nghĩa tiếng Việt, tag..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeTab !== 'words') {
                    setActiveTab('words');
                  }
                }}
                className="w-full pl-9 pr-14 py-2 text-xs bg-white/60 dark:bg-zinc-950/60 border border-slate-200/80 dark:border-white/10 focus:border-sky-500 dark:focus:border-sky-500 rounded-xl text-slate-900 dark:text-zinc-200 placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-hidden focus:ring-1 focus:ring-sky-500 transition-all backdrop-blur-md"
              />
              <span className="absolute right-2.5 top-2 px-1.5 py-0.5 text-[10px] font-normal text-slate-400 dark:text-zinc-500 bg-white/80 dark:bg-zinc-800/80 rounded border border-slate-200/80 dark:border-zinc-700/60 flex items-center gap-0.5 shadow-2xs">
                <Command className="w-2.5 h-2.5" />K
              </span>
            </div>
          </div>
        </header>

        {/* Tab Content Body */}
        <main
          className={`flex-1 min-h-0 w-full ${
            activeTab === 'words' || activeTab === 'srs'
              ? 'px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col gap-3 overflow-hidden'
              : 'px-4 sm:px-6 lg:px-8 py-6 space-y-6 overflow-y-auto'
          }`}
        >
          {activeTab === 'srs' ? (
            <SpacedRepetitionView
              topics={topics}
              onWordUpdated={handleSrsWordUpdated}
              onDueCountChange={setSrsDueCount}
              onNavigateToWords={handleNavigateToWords}
            />
          ) : activeTab === 'words' ? (
            <>
              {/* Topic Filters Bar */}
              <div className="shrink-0 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setSelectedTopicId('')}
                  className={`vocab-topic-filter-pill px-3.5 py-1.5 text-xs font-normal rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                    selectedTopicId === ''
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-zinc-950 shadow-xs'
                      : 'glass-card text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                  }`}
                >
                  Tất cả chủ đề ({topicsLoading ? '...' : topics.reduce((acc, t) => acc + (t._count?.words || 0), 0)})
                </button>

                {topicsLoading
                  ? Array.from({ length: 5 }).map((_, idx) => (
                      <div
                        key={`filter-skeleton-${idx}`}
                        className="h-7 w-24 rounded-xl bg-slate-200/80 dark:bg-zinc-800/80 animate-pulse shrink-0"
                      />
                    ))
                  : topics.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTopicId(t.id === selectedTopicId ? '' : t.id)}
                        className={`vocab-topic-filter-pill inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-normal rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                          selectedTopicId === t.id
                            ? 'bg-sky-600 text-white shadow-xs'
                            : 'glass-card text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span>{t.name}</span>
                        <span
                          className={`text-[10px] font-normal px-1.5 py-0.2 rounded ${
                            selectedTopicId === t.id
                              ? 'bg-sky-700 text-sky-100'
                              : 'bg-slate-200/60 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
                          }`}
                        >
                          {t._count?.words || 0}
                        </span>
                      </button>
                    ))}
              </div>

              {/* Interactive Glassmorphism Vocabulary Table with Add Word CTA in header */}
              <VocabularyTable
                words={words}
                totalWords={totalWords}
                currentPage={currentPage}
                pageSize={pageSize}
                totalPages={totalPages}
                onPageChange={(page) => {
                  setCurrentPage(page);
                  fetchWords(page, pageSize);
                }}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setCurrentPage(1);
                  fetchWords(1, size);
                }}
                onWordUpdated={() => {
                  clearCache();
                  fetchWords(currentPage, pageSize);
                  fetchTopics();
                }}
                loading={loading}
                onAddNewWord={() => {
                  setEditingWord(null);
                  setInitialWordForAdd(null);
                  setIsAddWordOpen(true);
                }}
                onAddNewWordWithTerm={(term) => {
                  setEditingWord(null);
                  setInitialWordForAdd(term);
                  setIsAddWordOpen(true);
                }}
                onEditWord={(word) => {
                  setEditingWord(word);
                  setInitialWordForAdd(null);
                  setIsAddWordOpen(true);
                }}
              />
            </>
          ) : (
            // Topic Hub Management Space
            <TopicHubView
              topics={topics}
              loading={topicsLoading}
              onTopicsUpdated={() => {
                fetchTopics();
                fetchWords();
              }}
              onSelectTopicForWords={(topicId) => {
                setSelectedTopicId(topicId);
                setActiveTab('words');
              }}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <AddWordModal
        key={editingWord ? `edit-${editingWord.id}` : initialWordForAdd ? `new-${initialWordForAdd}` : 'new-word'}
        isOpen={isAddWordOpen}
        onClose={() => {
          setIsAddWordOpen(false);
          setEditingWord(null);
          setInitialWordForAdd(null);
        }}
        topics={topics}
        onWordAdded={() => {
          clearCache();
          setCurrentPage(1);
          fetchWords(1, pageSize);
          fetchTopics();
        }}
        activeTopicId={selectedTopicId}
        editWord={editingWord}
        existingWords={words}
        initialWord={initialWordForAdd}
      />
    </div>
  );
};

export default App;
