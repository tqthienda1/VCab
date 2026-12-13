import React, { useState, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  Eye,
  EyeOff,
  Sparkles,
  Trash2,
  Tag,
  Plus,
  Edit2,
  Languages,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Word, WordRelationItem } from '../../types';
import { wordsApi } from '../../services/api';
import { AudioButton } from '../common/AudioButton';
import { HighlightedWordText } from '../common/HighlightedWordText';
import { WordDetailModal } from './WordDetailModal';
import { DeleteWordConfirmModal } from './DeleteWordConfirmModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useToast } from '../../context/ToastContext';

gsap.registerPlugin(useGSAP);

interface VocabularyTableProps {
  words: Word[];
  totalWords: number;
  currentPage: number;
  pageSize: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onWordUpdated: () => void;
  loading: boolean;
  onAddNewWord?: () => void;
  onAddNewWordWithTerm?: (term: string) => void;
  onEditWord?: (word: Word) => void;
}

function getPageNumbers(current: number, total: number): (number | '...')[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | '...')[] = [1];
  if (current > 3) {
    pages.push('...');
  }
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }
  if (current < total - 2) {
    pages.push('...');
  }
  pages.push(total);
  return pages;
}

function formatTopic(topic: string): string {
  if (!topic) return '';
  const clean = topic.trim().replace(/^#+/, '').trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

interface ColumnHiddenState {
  wordInfo: boolean;
  meaningVi: boolean;
  synonyms: boolean;
  antonyms: boolean;
  topics: boolean;
  example: boolean;
}

const STORAGE_KEY = 'vcab_col_hidden_state_v2';

const DEFAULT_HIDDEN: ColumnHiddenState = {
  wordInfo: false,
  meaningVi: false,
  synonyms: false,
  antonyms: false,
  topics: false,
  example: false,
};

export const VocabularyTable: React.FC<VocabularyTableProps> = ({
  words,
  totalWords,
  currentPage,
  pageSize,
  totalPages,
  onPageChange,
  onPageSizeChange,
  onWordUpdated,
  loading,
  onAddNewWord,
  onAddNewWordWithTerm,
  onEditWord,
}) => {
  const { showToast } = useToast();

  const [hiddenCols, setHiddenCols] = useState<ColumnHiddenState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : DEFAULT_HIDDEN;
    } catch {
      return DEFAULT_HIDDEN;
    }
  });

  const [selectedWordForDetail, setSelectedWordForDetail] = useState<Word | null>(null);
  const [wordToDelete, setWordToDelete] = useState<Word | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Confirm dialog state for adding word from synonyms/antonyms popup
  const [wordToAddConfirm, setWordToAddConfirm] = useState<WordRelationItem | null>(null);
  const [lastToggledCol, setLastToggledCol] = useState<keyof ColumnHiddenState | null>(null);

  const tableContainerRef = useRef<HTMLDivElement | null>(null);

  // GSAP Animation on table container mount
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          tableContainerRef.current,
          { autoAlpha: 0, y: 10 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.24,
            ease: 'power2.out',
            force3D: true,
            overwrite: 'auto',
            clearProps: 'transform',
          },
        );
      });
      return () => mm.revert();
    },
    { scope: tableContainerRef },
  );

  // GSAP Animation when word list, loading state, or pagination changes
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (loading) {
          gsap.fromTo(
            '.vocab-state-box',
            { autoAlpha: 0, y: 6 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.18,
              ease: 'power2.out',
              force3D: true,
              overwrite: 'auto',
              clearProps: 'transform',
            },
          );
          return;
        }

        if (words.length === 0) {
          gsap.fromTo(
            '.vocab-state-box',
            { autoAlpha: 0, y: 8 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.2,
              ease: 'power2.out',
              force3D: true,
              overwrite: 'auto',
              clearProps: 'transform',
            },
          );
          return;
        }

        const rowNodeList = tableContainerRef.current?.querySelectorAll('.vocab-table-row');
        const rows = rowNodeList ? Array.from(rowNodeList).slice(0, 20) : [];
        if (rows.length > 0) {
          gsap.fromTo(
            rows,
            { autoAlpha: 0, y: 8 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.2,
              stagger: { each: 0.012, amount: 0.14 },
              ease: 'power2.out',
              force3D: true,
              overwrite: 'auto',
              clearProps: 'transform',
            },
          );
        }
      });
      return () => mm.revert();
    },
    { dependencies: [words, loading, currentPage, pageSize], scope: tableContainerRef },
  );

  // GSAP Animation when toggling column visibility
  useGSAP(
    () => {
      if (!lastToggledCol) return;
      const cellNodeList = tableContainerRef.current?.querySelectorAll(`.vocab-col-${lastToggledCol}`);
      const cells = cellNodeList ? Array.from(cellNodeList).slice(0, 25) : [];
      if (cells.length > 0) {
        gsap.fromTo(
          cells,
          { autoAlpha: 0, y: 4 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.18,
            ease: 'power2.out',
            force3D: true,
            overwrite: 'auto',
            clearProps: 'transform',
          },
        );
      }
    },
    { dependencies: [hiddenCols, lastToggledCol], scope: tableContainerRef },
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(hiddenCols));
    } catch {
      // ignore
    }
  }, [hiddenCols]);

  const toggleCol = (colKey: keyof ColumnHiddenState) => {
    setLastToggledCol(colKey);
    setHiddenCols((prev) => ({ ...prev, [colKey]: !prev[colKey] }));
  };

  const handleRequestDelete = (word: Word) => {
    setDeleteError(null);
    setWordToDelete(word);
  };

  const handleConfirmDelete = async () => {
    if (!wordToDelete) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await wordsApi.delete(wordToDelete.id);
      setWordToDelete(null);
      onWordUpdated();
    } catch (err: any) {
      setDeleteError(err.message || 'Lỗi khi xóa từ vựng');
    } finally {
      setIsDeleting(false);
    }
  };

  const isWordInUserVocab = (term: string) => {
    const clean = term.trim().toLowerCase();
    return words.some((w) => w.word.trim().toLowerCase() === clean);
  };

  const handleRelationWordClick = (item: WordRelationItem) => {
    if (isWordInUserVocab(item.word)) {
      showToast({
        type: 'warning',
        title: 'Đã có trong kho',
        message: `Từ "${item.word}" đã tồn tại trong kho từ vựng của bạn.`,
      });
      return;
    }

    setWordToAddConfirm(item);
  };

  const handleConfirmAddRelationWord = () => {
    if (!wordToAddConfirm) return;
    const term = wordToAddConfirm.word;
    setWordToAddConfirm(null);
    if (onAddNewWordWithTerm) {
      onAddNewWordWithTerm(term);
    } else if (onAddNewWord) {
      onAddNewWord();
    }
  };

  const renderHeaderCol = (
    key: keyof ColumnHiddenState,
    label: string,
    widthClass?: string,
  ) => {
    const isHidden = hiddenCols[key];

    return (
      <th className={`py-3.5 px-3 whitespace-nowrap bg-slate-100 dark:bg-zinc-900 ${widthClass || ''}`}>
        <div
          onClick={() => toggleCol(key)}
          className="group flex items-center justify-between gap-2 cursor-pointer select-none"
          title={isHidden ? `Bấm để hiện dữ liệu cột "${label}"` : `Bấm để ẩn dữ liệu cột "${label}"`}
        >
          <span className={`whitespace-nowrap transition-colors ${isHidden ? 'text-sky-600 dark:text-sky-400 font-bold' : 'group-hover:text-slate-900 dark:group-hover:text-white'}`}>
            {label}
          </span>
          <button
            type="button"
            className={`p-1 rounded-md transition-all cursor-pointer shrink-0 ${
              isHidden
                ? 'opacity-100 text-sky-600 dark:text-sky-400 bg-sky-500/15'
                : 'opacity-0 group-hover:opacity-100 text-slate-400 hover:text-sky-600 dark:text-zinc-500 dark:hover:text-sky-400 hover:bg-slate-200/50 dark:hover:bg-zinc-800/60'
            }`}
          >
            {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>
      </th>
    );
  };

  const renderMaskedPlaceholder = () => (
    <span className="font-normal text-slate-400/80 dark:text-zinc-600 select-none tracking-widest text-xs">
      _ _ _ _ _
    </span>
  );

  return (
    <div
      ref={tableContainerRef}
      className="flex-1 min-h-0 flex flex-col glass-panel rounded-3xl overflow-hidden border border-white/60 dark:border-white/10 shadow-xl backdrop-blur-2xl"
    >
      {/* Table Header Bar with Add Word CTA */}
      <div className="shrink-0 p-4 sm:px-6 border-b border-white/40 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 bg-white/40 dark:bg-zinc-950/40 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-sm tracking-tight text-slate-900 dark:text-white">
              Kho từ vựng
            </h3>
            <span className="text-[11px] font-normal px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
              {totalWords} từ
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {onAddNewWord && (
            <button
              type="button"
              onClick={onAddNewWord}
              className="px-4 py-2 bg-sky-500/90 hover:bg-sky-500 active:scale-95 text-white text-xs font-normal rounded-xl shadow-md shadow-sky-500/25 transition-all flex items-center gap-2 cursor-pointer backdrop-blur-sm"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
              <span>Thêm từ vựng mới</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Table: Internal Vertical Scroll + Sticky Header */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto relative">
        <table className="w-full text-left border-collapse table-auto">
          <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-zinc-900 shadow-xs">
            <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-900 text-[11px] font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
              {renderHeaderCol('wordInfo', 'Từ vựng & Phát âm', 'w-[15%] min-w-[130px]')}
              {renderHeaderCol('meaningVi', 'Nghĩa tiếng Việt', 'w-[13%] min-w-[110px]')}
              {renderHeaderCol('synonyms', 'Từ đồng nghĩa', 'w-[16%] min-w-[130px]')}
              {renderHeaderCol('antonyms', 'Từ trái nghĩa', 'w-[16%] min-w-[130px]')}
              {renderHeaderCol('topics', 'Chủ đề', 'w-[11%] min-w-[95px]')}
              {renderHeaderCol('example', 'Câu ví dụ', 'w-[29%] min-w-[200px]')}
              <th className="py-3.5 px-3 text-right whitespace-nowrap w-[85px] bg-slate-100 dark:bg-zinc-900">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/40 dark:divide-white/5 text-sm text-slate-700 dark:text-zinc-300">
            {loading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <tr key={`skeleton-${idx}`} className="vocab-state-box animate-pulse">
                  {/* Column 1: Word + IPA + Part of Speech */}
                  <td className="py-3.5 px-3 align-top">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="h-4 w-24 rounded-md bg-slate-200/90 dark:bg-zinc-800" />
                        <div className="w-6 h-6 rounded-lg bg-slate-200/70 dark:bg-zinc-800/70" />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="h-4 w-16 rounded-md bg-slate-200/70 dark:bg-zinc-800/70" />
                        <div className="h-4 w-12 rounded-md bg-sky-500/15 dark:bg-sky-900/30" />
                      </div>
                    </div>
                  </td>
                  {/* Column 2: Vietnamese Meaning */}
                  <td className="py-3.5 px-3 align-top">
                    <div className="space-y-1.5">
                      <div className="h-4 w-36 rounded-md bg-slate-200/90 dark:bg-zinc-800" />
                      <div className="h-3.5 w-24 rounded-md bg-slate-200/60 dark:bg-zinc-800/60" />
                    </div>
                  </td>
                  {/* Column 3: Synonyms */}
                  <td className="py-3.5 px-3 align-top">
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-28 rounded-md bg-slate-200/80 dark:bg-zinc-800" />
                      <div className="h-4 w-8 rounded-md bg-emerald-500/15 dark:bg-emerald-900/30" />
                    </div>
                  </td>
                  {/* Column 4: Antonyms */}
                  <td className="py-3.5 px-3 align-top">
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-24 rounded-md bg-slate-200/80 dark:bg-zinc-800" />
                      <div className="h-4 w-8 rounded-md bg-rose-500/15 dark:bg-rose-900/30" />
                    </div>
                  </td>
                  {/* Column 5: Example Sentence */}
                  <td className="py-3.5 px-3 align-top">
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-full max-w-[260px] rounded-md bg-slate-200/80 dark:bg-zinc-800" />
                      <div className="h-3 w-3/4 max-w-[200px] rounded-md bg-slate-200/60 dark:bg-zinc-800/60" />
                    </div>
                  </td>
                  {/* Column 6: Topics */}
                  <td className="py-3.5 px-3 align-top">
                    <div className="h-5 w-24 rounded-lg bg-sky-500/15 dark:bg-sky-900/30" />
                  </td>
                  {/* Column 7: Actions */}
                  <td className="py-3.5 px-3 align-top text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <div className="w-7 h-7 rounded-lg bg-slate-200/70 dark:bg-zinc-800/70" />
                      <div className="w-7 h-7 rounded-lg bg-slate-200/70 dark:bg-zinc-800/70" />
                      <div className="w-7 h-7 rounded-lg bg-slate-200/70 dark:bg-zinc-800/70" />
                    </div>
                  </td>
                </tr>
              ))
            ) : words.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-16 text-center text-slate-500 dark:text-zinc-500">
                  <div className="vocab-state-box">Chưa có từ vựng nào trong danh sách.</div>
                </td>
              </tr>
            ) : (
              words.map((w, index) => {
                const synList: WordRelationItem[] = Array.isArray(w.synonyms) ? (w.synonyms as any[]) : [];
                const antList: WordRelationItem[] = Array.isArray(w.antonyms) ? (w.antonyms as any[]) : [];
                const topicList: string[] = [];
                if (w.mainTopic?.name) {
                  const formatted = formatTopic(w.mainTopic.name);
                  if (formatted) topicList.push(formatted);
                }
                if (w.tags && Array.isArray(w.tags)) {
                  w.tags.forEach((tag) => {
                    const formatted = formatTopic(tag);
                    if (formatted && !topicList.some((t) => t.toLowerCase() === formatted.toLowerCase())) {
                      topicList.push(formatted);
                    }
                  });
                }

                return (
                  <tr
                    key={w.id}
                    className="vocab-table-row hover:bg-white/40 dark:hover:bg-zinc-800/30 transition-colors group relative hover:z-20"
                  >
                    {/* Column 1: Word + Phonetic + Part of Speech */}
                    <td className="vocab-col-wordInfo py-3.5 px-3 align-top">
                      {hiddenCols.wordInfo ? (
                        renderMaskedPlaceholder()
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                              {w.word}
                            </span>
                            <AudioButton word={w.word} audioUrl={w.audioUrl} size="sm" />
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {w.phonetic && (
                              <span className="text-[11px] font-normal text-slate-600 dark:text-zinc-400 bg-white/60 dark:bg-zinc-950/70 border border-slate-200/60 dark:border-white/10 px-1.5 py-0.2 rounded-md">
                                {w.phonetic}
                              </span>
                            )}
                            <span className="text-[10px] font-medium lowercase text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border border-sky-200/60 dark:border-sky-800/40 px-1.5 py-0.2 rounded-md">
                              {w.partOfSpeech || 'noun'}
                            </span>
                          </div>
                        </div>
                      )}
                    </td>

                    {/* Column 2: Vietnamese Meaning */}
                    <td className="vocab-col-meaningVi py-3.5 px-3 align-top">
                      {hiddenCols.meaningVi ? (
                        renderMaskedPlaceholder()
                      ) : (
                        <div className="font-normal text-slate-900 dark:text-zinc-100 text-xs sm:text-sm leading-snug">
                          {w.meaningVi}
                        </div>
                      )}
                    </td>

                    {/* Column 3: Synonyms (Top-aligned, single line + count badge) */}
                    <td className="vocab-col-synonyms py-3.5 px-3 align-top">
                      {hiddenCols.synonyms ? (
                        renderMaskedPlaceholder()
                      ) : synList.length === 0 ? (
                        <span className="text-xs text-slate-400 dark:text-zinc-500 italic">—</span>
                      ) : (
                        <div className="relative group/syn cursor-default text-left">
                          <div className="space-y-1 text-xs text-slate-700 dark:text-zinc-300">
                            <div className="flex items-center gap-1 leading-tight truncate">
                              <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate">
                                {synList[0].word}
                              </span>
                              {synList[0].meaningVi && (
                                <span className="text-slate-500 dark:text-zinc-400 text-[11px] truncate">
                                  : {synList[0].meaningVi}
                                </span>
                              )}
                            </div>
                            {synList.length > 1 && (
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[10px] font-bold tracking-tight">
                                +{synList.length - 1}
                              </span>
                            )}
                          </div>

                          {/* Synonyms List Hover Popup */}
                          <div
                            className={`absolute left-0 ${
                              index < 2 ? 'top-full pt-1.5' : 'bottom-full pb-1.5'
                            } hidden group-hover/syn:block z-50 animate-in fade-in zoom-in-95 duration-150 w-max min-w-[220px] max-w-[min(90vw,560px)] pointer-events-auto`}
                          >
                            <div className="p-3 bg-white/95 dark:bg-zinc-900/95 border border-emerald-500/30 rounded-2xl shadow-xl backdrop-blur-xl">
                              <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-zinc-800">
                                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider whitespace-nowrap">
                                  ≈ Từ đồng nghĩa ({synList.length})
                                </span>
                              </div>
                              <div className="max-h-56 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                                {synList.map((item, idx) => {
                                  const alreadyInVocab = isWordInUserVocab(item.word);
                                  return (
                                    <div
                                      key={idx}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleRelationWordClick(item);
                                      }}
                                      className="group/item flex items-center justify-between gap-3 px-2 py-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer text-xs"
                                    >
                                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                                        <span className="font-semibold text-slate-800 dark:text-zinc-200 group-hover/item:text-emerald-600 dark:group-hover/item:text-emerald-400 whitespace-nowrap">
                                          {item.word}
                                        </span>
                                        {item.meaningVi && (
                                          <span className="text-slate-500 dark:text-zinc-400 text-[11px] whitespace-nowrap">
                                            : {item.meaningVi}
                                          </span>
                                        )}
                                      </div>
                                      {alreadyInVocab ? (
                                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium shrink-0 whitespace-nowrap">
                                          Đã có
                                        </span>
                                      ) : (
                                        <span className="text-[12px] px-1.5 py-0.2 rounded text-emerald-700 dark:text-emerald-300 font-medium shrink-0 opacity-0 group-hover/item:opacity-100 transition-opacity whitespace-nowrap">
                                          +
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </td>

                    {/* Column 4: Antonyms (Top-aligned, single line + count badge) */}
                    <td className="vocab-col-antonyms py-3.5 px-3 align-top">
                      {hiddenCols.antonyms ? (
                        renderMaskedPlaceholder()
                      ) : antList.length === 0 ? (
                        <span className="text-xs text-slate-400 dark:text-zinc-500 italic">—</span>
                      ) : (
                        <div className="relative group/ant cursor-default text-left">
                          <div className="space-y-1 text-xs text-slate-700 dark:text-zinc-300">
                            <div className="flex items-center gap-1 leading-tight truncate">
                              <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate">
                                {antList[0].word}
                              </span>
                              {antList[0].meaningVi && (
                                <span className="text-slate-500 dark:text-zinc-400 text-[11px] truncate">
                                  : {antList[0].meaningVi}
                                </span>
                              )}
                            </div>
                            {antList.length > 1 && (
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/25 text-[10px] font-bold tracking-tight">
                                +{antList.length - 1}
                              </span>
                            )}
                          </div>

                          {/* Antonyms List Hover Popup */}
                          <div
                            className={`absolute left-0 ${
                              index < 2 ? 'top-full pt-1.5' : 'bottom-full pb-1.5'
                            } hidden group-hover/ant:block z-50 animate-in fade-in zoom-in-95 duration-150 w-max min-w-[220px] max-w-[min(90vw,560px)] pointer-events-auto`}
                          >
                            <div className="p-3 bg-white/95 dark:bg-zinc-900/95 border border-rose-500/30 rounded-2xl shadow-xl backdrop-blur-xl">
                              <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-zinc-800">
                                <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400 uppercase tracking-wider whitespace-nowrap">
                                  ≠ Từ trái nghĩa ({antList.length})
                                </span>
                              </div>
                              <div className="max-h-56 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                                {antList.map((item, idx) => {
                                  const alreadyInVocab = isWordInUserVocab(item.word);
                                  return (
                                    <div
                                      key={idx}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleRelationWordClick(item);
                                      }}
                                      className="group/item flex items-center justify-between gap-3 px-2 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer text-xs"
                                    >
                                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                                        <span className="font-semibold text-slate-800 dark:text-zinc-200 group-hover/item:text-rose-600 dark:group-hover/item:text-rose-400 whitespace-nowrap">
                                          {item.word}
                                        </span>
                                        {item.meaningVi && (
                                          <span className="text-slate-500 dark:text-zinc-400 text-[11px] whitespace-nowrap">
                                            : {item.meaningVi}
                                          </span>
                                        )}
                                      </div>
                                      {alreadyInVocab ? (
                                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium shrink-0 whitespace-nowrap">
                                          Đã có
                                        </span>
                                      ) : (
                                        <span className="text-[12px] px-1.5 py-0.2 rounded text-rose-700 dark:text-rose-300 font-medium shrink-0 opacity-0 group-hover/item:opacity-100 transition-opacity whitespace-nowrap">
                                          +
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </td>

                    {/* Column 5: Topics */}
                    <td className="vocab-col-topics py-3.5 px-3 align-top">
                      {hiddenCols.topics ? (
                        renderMaskedPlaceholder()
                      ) : topicList.length > 0 ? (
                        <div className="relative group/topic inline-block text-left">
                          <div
                            onClick={() => setSelectedWordForDetail(w)}
                            className="inline-flex items-center px-2 py-0.8 rounded-md bg-sky-50 dark:bg-sky-950/40 border border-sky-200/80 dark:border-sky-800/60 text-xs text-sky-700 dark:text-sky-300 font-normal cursor-pointer hover:bg-sky-100/80 dark:hover:bg-sky-900/50 transition-colors"
                          >
                            <span className="truncate max-w-[95px]">{topicList[0]}</span>
                          </div>

                          {/* Topics List Hover Popup */}
                          <div
                            className={`absolute left-0 ${
                              index < 2 ? 'top-full pt-1.5' : 'bottom-full pb-1.5'
                            } hidden group-hover/topic:block z-50 animate-in fade-in zoom-in-95 duration-150 w-max min-w-[200px] max-w-[min(90vw,360px)] pointer-events-auto`}
                          >
                            <div className="p-3 bg-white/95 dark:bg-zinc-900/95 border border-sky-500/30 rounded-2xl shadow-xl backdrop-blur-xl">
                              <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-zinc-800">
                                <span className="text-[11px] font-bold text-sky-700 dark:text-sky-400 uppercase tracking-wider whitespace-nowrap">
                                  Chủ đề ({topicList.length})
                                </span>
                              </div>

                              <div className="max-h-56 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                                {topicList.map((topic, tIdx) => (
                                  <div
                                    key={`${topic}-${tIdx}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedWordForDetail(w);
                                    }}
                                    className="group/item flex items-center justify-between gap-3 px-2 py-1.5 rounded-lg hover:bg-sky-50 dark:hover:bg-sky-950/50 transition-colors cursor-pointer text-xs"
                                  >
                                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                                      <span className="font-semibold text-slate-800 dark:text-zinc-200 group-hover/item:text-sky-600 dark:group-hover/item:text-sky-400 whitespace-nowrap">
                                        {topic}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-zinc-500 italic">Chưa có</span>
                      )}
                    </td>

                    {/* Column 6: Example Sentence (Wider & Top-aligned) */}
                    <td className="vocab-col-example py-3.5 px-3 align-top">
                      {hiddenCols.example ? (
                        renderMaskedPlaceholder()
                      ) : (
                        <div>
                          {w.example ? (
                            w.exampleVi ? (
                              <div className="relative group/example inline-block max-w-full">
                                <p className="text-xs text-slate-800 dark:text-zinc-200 font-normal leading-relaxed group-hover/example:text-sky-600 dark:group-hover/example:text-sky-400 transition-colors cursor-pointer line-clamp-3">
                                  &quot;<HighlightedWordText text={w.example} word={w.word} />&quot;
                                </p>

                                <div
                                  className={`absolute left-0 ${
                                    index < 2 ? 'top-full pt-1.5' : 'bottom-full pb-1.5'
                                  } hidden group-hover/example:block z-50 animate-in fade-in zoom-in-95 duration-150 min-w-[220px] max-w-[340px] pointer-events-auto`}
                                >
                                  <div className="p-3 bg-white/95 dark:bg-zinc-900/95 border border-slate-200 dark:border-zinc-700 rounded-2xl shadow-xl backdrop-blur-xl">
                                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider pb-1.5 mb-1.5 border-b border-slate-100 dark:border-zinc-800">
                                      <Languages className="w-3.5 h-3.5" />
                                      <span>Nghĩa tiếng Việt</span>
                                    </div>
                                    <p className="text-xs text-slate-800 dark:text-zinc-200 leading-relaxed font-normal">
                                      {w.exampleVi}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <p className="text-xs text-slate-800 dark:text-zinc-200 font-normal leading-relaxed line-clamp-3">
                                &quot;<HighlightedWordText text={w.example} word={w.word} />&quot;
                              </p>
                            )
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-zinc-500 italic">—</span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Column 7: Actions (Top-aligned) */}
                    <td className="py-3.5 px-2 text-right whitespace-nowrap align-top">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setSelectedWordForDetail(w)}
                          className="p-1.5 text-slate-400 hover:text-sky-600 dark:text-zinc-500 dark:hover:text-sky-400 hover:bg-sky-500/15 rounded-lg transition-colors cursor-pointer"
                          title="Xem chi tiết từ vựng"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {onEditWord && (
                          <button
                            type="button"
                            onClick={() => onEditWord(w)}
                            className="p-1.5 text-slate-400 hover:text-amber-600 dark:text-zinc-500 dark:hover:text-amber-400 hover:bg-amber-500/15 rounded-lg transition-colors cursor-pointer"
                            title="Chỉnh sửa từ vựng"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleRequestDelete(w)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 dark:text-zinc-500 dark:hover:text-rose-400 hover:bg-rose-500/15 rounded-lg transition-colors cursor-pointer"
                          title="Xóa từ vựng này"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Table Footer: Pagination */}
      <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-white/40 dark:border-white/10 bg-white/40 dark:bg-zinc-950/40 backdrop-blur-md flex items-center justify-between gap-4">
        {/* Left: Page Size Selector */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <select
              id="page-size-select"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              aria-label="Chọn số lượng hiển thị mỗi trang"
              className="appearance-none pl-3 pr-8 py-1.5 text-xs font-normal rounded-xl bg-white/70 dark:bg-zinc-900/70 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:border-sky-500/50 focus:outline-hidden focus:ring-1 focus:ring-sky-500 cursor-pointer transition-all shadow-2xs"
            >
              <option value={10}>10 / trang</option>
              <option value={20}>20 / trang</option>
              <option value={50}>50 / trang</option>
              <option value={100}>100 / trang</option>
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-400 dark:text-zinc-500">
              <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </div>
          </div>
        </div>

        {/* Right: Navigate [<] [1] [2] ... [Y] [>] */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1 || loading}
            title="Trang trước"
            className="p-1.5 rounded-xl border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-zinc-800/60 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xs"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1">
            {getPageNumbers(currentPage, Math.max(1, totalPages)).map((p, idx) => {
              if (p === '...') {
                return (
                  <span
                    key={`ellipsis-${idx}`}
                    className="px-2 py-1 text-xs text-slate-400 dark:text-zinc-500 select-none"
                  >
                    ...
                  </span>
                );
              }
              const pageNum = Number(p);
              const isActive = pageNum === currentPage;
              return (
                <button
                  key={`page-${pageNum}`}
                  type="button"
                  onClick={() => onPageChange(pageNum)}
                  disabled={loading}
                  className={`min-w-[30px] h-[30px] px-2 text-xs font-normal rounded-xl transition-all cursor-pointer flex items-center justify-center ${
                    isActive
                      ? 'bg-sky-500 text-white shadow-xs font-semibold'
                      : 'border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-zinc-800/60 shadow-2xs'
                  }`}
                >
                  {pageNum}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages || loading}
            title="Trang tiếp theo"
            className="p-1.5 rounded-xl border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-zinc-800/60 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xs"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Word Detail Modal */}
      {selectedWordForDetail && (
        <WordDetailModal
          isOpen={Boolean(selectedWordForDetail)}
          onClose={() => setSelectedWordForDetail(null)}
          word={selectedWordForDetail}
          onWordUpdated={onWordUpdated}
        />
      )}

      {/* Word Deletion Confirmation Modal */}
      {wordToDelete && (
        <DeleteWordConfirmModal
          isOpen={Boolean(wordToDelete)}
          onClose={() => {
            if (!isDeleting) setWordToDelete(null);
          }}
          onConfirm={handleConfirmDelete}
          word={wordToDelete}
          loading={isDeleting}
          error={deleteError}
        />
      )}

      {/* Confirm Dialog to add a new word from the synonyms/antonyms popup */}
      {wordToAddConfirm && (
        <ConfirmDialog
          isOpen={Boolean(wordToAddConfirm)}
          onClose={() => setWordToAddConfirm(null)}
          onConfirm={handleConfirmAddRelationWord}
          title="Thêm từ vựng vào kho"
          description={`Bạn có muốn thêm từ "${wordToAddConfirm.word}" ${
            wordToAddConfirm.meaningVi ? `(${wordToAddConfirm.meaningVi}) ` : ''
          }vào kho từ vựng không? Hệ thống sẽ tự động phân tích AI từ vựng này.`}
          confirmText="Thêm từ & Phân tích AI"
          cancelText="Hủy"
          confirmVariant="primary"
        />
      )}
    </div>
  );
};
