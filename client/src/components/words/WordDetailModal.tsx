import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  X,
  Eye,
  Sparkles,
  Tag,
  Loader2,
  ChevronDown,
  Layers,
  BookOpen,
  Trash2,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react';
import { Word, WordMeaningItem, WordExample } from '../../types';
import { wordsApi } from '../../services/api';
import { AudioButton } from '../common/AudioButton';
import { HighlightedWordText } from '../common/HighlightedWordText';

gsap.registerPlugin(useGSAP);

interface WordDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  word: Word | null;
  onWordUpdated?: () => void;
}

export const WordDetailModal: React.FC<WordDetailModalProps> = ({
  isOpen,
  onClose,
  word,
  onWordUpdated,
}) => {
  const [currentWord, setCurrentWord] = useState<Word | null>(word);
  const [openMeaningIds, setOpenMeaningIds] = useState<string[]>([]);
  const [selectedSenseId, setSelectedSenseId] = useState<string>('');
  const [wizardStep, setWizardStep] = useState<1 | 2>(1);
  const [generatingTag, setGeneratingTag] = useState<string | null>(null);
  const [deletingExampleId, setDeletingExampleId] = useState<string | null>(null);
  const [customTag, setCustomTag] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lastOpenedMeaningId, setLastOpenedMeaningId] = useState<string | null>(null);

  const modalRootRef = useRef<HTMLDivElement | null>(null);

  // Sync currentWord when word prop changes
  useEffect(() => {
    setCurrentWord(word);
    if (word) {
      const meanings = Array.isArray(word.meanings) && word.meanings.length > 0
        ? word.meanings
        : [];
      const multi = meanings.length > 1;
      if (meanings.length > 0) {
        const main = meanings.find((m) => m.isMain) || meanings[0];
        setSelectedSenseId(main.id || 'meaning-1');
      } else {
        setSelectedSenseId('default');
      }
      setWizardStep(multi ? 1 : 2);
      // Keep all accordions collapsed by default when opening word details
      setOpenMeaningIds([]);
      setLastOpenedMeaningId(null);
    }
  }, [word]);

  // GSAP Animation when opening Word Detail Modal
  useGSAP(
    () => {
      if (!isOpen || !currentWord) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power2.out', force3D: true, overwrite: 'auto' } });
        tl.fromTo(
          '.detail-modal-backdrop',
          { autoAlpha: 0 },
          { autoAlpha: 1, duration: 0.16 },
        ).fromTo(
          '.detail-modal-panel',
          { autoAlpha: 0, y: 12 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.22,
            ease: 'power2.out',
            clearProps: 'transform',
          },
          '-=0.1',
        );

        const meaningCards = modalRootRef.current?.querySelectorAll('.detail-meaning-item');
        if (meaningCards && meaningCards.length > 0) {
          tl.fromTo(
            meaningCards,
            { autoAlpha: 0, y: 8 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.2,
              stagger: { each: 0.02, amount: 0.12 },
              ease: 'power2.out',
              clearProps: 'transform',
            },
            '-=0.14',
          );
        }
      });
      return () => mm.revert();
    },
    { dependencies: [isOpen, currentWord?.id], scope: modalRootRef },
  );

  // GSAP Animation when expanding a meaning accordion
  useGSAP(
    () => {
      if (!isOpen || !lastOpenedMeaningId) return;
      const el = modalRootRef.current?.querySelector(
        `[data-meaning-body="${lastOpenedMeaningId}"]`,
      );
      if (el) {
        gsap.fromTo(
          el,
          { autoAlpha: 0, y: -4 },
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
    { dependencies: [isOpen, openMeaningIds, lastOpenedMeaningId], scope: modalRootRef },
  );

  // GSAP Animation when switching example generator wizard steps (Step 1 <-> Step 2)
  useGSAP(
    () => {
      if (!isOpen || !currentWord) return;
      gsap.fromTo(
        '.detail-wizard-step',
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
    },
    { dependencies: [isOpen, wizardStep], scope: modalRootRef },
  );

  // GSAP Animation when the contextual examples list changes
  useGSAP(
    () => {
      if (!isOpen || !currentWord) return;
      const items = modalRootRef.current?.querySelectorAll('.detail-example-item');
      if (items && items.length > 0) {
        gsap.fromTo(
          items,
          { autoAlpha: 0, y: 6 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.18,
            stagger: { each: 0.02, amount: 0.12 },
            ease: 'power2.out',
            force3D: true,
            overwrite: 'auto',
            clearProps: 'transform',
          },
        );
      }
    },
    { dependencies: [isOpen, currentWord?.examples?.length], scope: modalRootRef },
  );

  if (!isOpen || !currentWord) return null;

  // Normalize the list of word senses
  const allMeanings: WordMeaningItem[] =
    Array.isArray(currentWord.meanings) && currentWord.meanings.length > 0
      ? currentWord.meanings
      : [
          {
            id: 'default',
            partOfSpeech: currentWord.partOfSpeech || 'noun',
            meaningVi: currentWord.meaningVi,
            meaningEn: currentWord.meaningEn,
            example: currentWord.example,
            exampleVi: currentWord.exampleVi,
            isMain: true,
          },
        ];

  const existingExamples: WordExample[] = currentWord.examples || [];
  const isMultiMeaning = allMeanings.length > 1;

  const toggleMeaning = (id: string) => {
    setOpenMeaningIds((prev) => {
      const isCurrentlyOpen = prev.includes(id);
      if (!isCurrentlyOpen) {
        setLastOpenedMeaningId(id);
      }
      return isCurrentlyOpen ? prev.filter((item) => item !== id) : [...prev, id];
    });
  };

  const getPosLabel = (pos?: string) => {
    switch (pos?.toLowerCase()) {
      case 'noun':
        return 'Danh từ';
      case 'verb':
        return 'Động từ';
      case 'adjective':
        return 'Tính từ';
      case 'adverb':
        return 'Trạng từ';
      case 'idiom':
        return 'Thành ngữ';
      case 'preposition':
        return 'Giới từ';
      default:
        return pos || 'Từ vựng';
    }
  };

  // Identify the selected sense for example generation
  const targetSense = allMeanings.find((m) => m.id === selectedSenseId) || allMeanings[0];

  // Select a sense and advance to Step 2
  const handleSelectSense = (senseId: string) => {
    setSelectedSenseId(senseId);
    setWizardStep(2);
  };

  // Generate a contextual example for a tag or custom context
  const handleGenerateExample = async (tag: string) => {
    if (!tag.trim()) return;
    setError(null);
    setGeneratingTag(tag);

    try {
      await wordsApi.generateExample(currentWord.id, tag.trim(), {
        meaningVi: targetSense?.meaningVi,
        partOfSpeech: targetSense?.partOfSpeech,
        meaningEn: targetSense?.meaningEn,
      });

      // Reload the latest word record
      const freshWord = await wordsApi.getOne(currentWord.id);
      setCurrentWord(freshWord);
      setCustomTag('');
      if (onWordUpdated) {
        onWordUpdated();
      }
    } catch (err: any) {
      setError(err.message || 'Không thể sinh câu ví dụ lúc này');
    } finally {
      setGeneratingTag(null);
    }
  };

  // Delete an individual contextual example
  const handleDeleteExample = async (exampleId: string) => {
    setError(null);
    setDeletingExampleId(exampleId);
    try {
      await wordsApi.deleteExample(currentWord.id, exampleId);
      const freshWord = await wordsApi.getOne(currentWord.id);
      setCurrentWord(freshWord);
      if (onWordUpdated) {
        onWordUpdated();
      }
    } catch (err: any) {
      setError(err.message || 'Không thể xóa ví dụ này');
    } finally {
      setDeletingExampleId(null);
    }
  };

  return createPortal(
    <div
      ref={modalRootRef}
      className="detail-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/80 backdrop-blur-md p-4"
    >
      <div className="detail-modal-panel relative w-full max-w-4xl bg-white/95 dark:bg-zinc-900/95 backdrop-blur-2xl rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col border border-slate-200/80 dark:border-white/10">
        {/* Compact Header */}
        <div className="px-6 py-4.5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between bg-white/60 dark:bg-zinc-950/40 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-500/30 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0 shadow-2xs">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              {/* Top row: Word + Part of speech + Primary topic */}
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="font-bold text-lg text-slate-900 dark:text-white tracking-tight">
                  {currentWord.word}
                </h3>
                <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200/80 dark:border-white/10">
                  {getPosLabel(currentWord.partOfSpeech)}
                </span>
                {currentWord.mainTopic && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60 font-medium">
                    {currentWord.mainTopic.name}
                  </span>
                )}
              </div>

              {/* Bottom row: IPA phonetic directly below word + Audio playback button */}
              {(currentWord.phonetic || currentWord.audioUrl) && (
                <div className="flex items-center gap-2 mt-1">
                  {currentWord.phonetic && (
                    <span className="text-xs font-mono text-slate-600 dark:text-zinc-400 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 border border-slate-200/80 dark:border-white/10">
                      {currentWord.phonetic}
                    </span>
                  )}
                  {currentWord.word && (
                    <AudioButton word={currentWord.word} audioUrl={currentWord.audioUrl} size="sm" />
                  )}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {error && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-xl text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* SECTION 1: ALL WORD SENSES */}
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/80 dark:border-white/10">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-sky-500" />
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Các tầng nghĩa ({allMeanings.length})
                </h4>
              </div>
            </div>

            <div className="space-y-2.5">
              {allMeanings.map((meaningItem, index) => {
                const isOpen = openMeaningIds.includes(meaningItem.id || `item-${index}`);
                const isMain = Boolean(meaningItem.isMain || index === 0);

                return (
                  <div
                    key={meaningItem.id || `meaning-${index}`}
                    className="detail-meaning-item rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-zinc-950/60 transition-all duration-200 overflow-hidden"
                  >
                    {/* Sense Header */}
                    <div
                      onClick={() => toggleMeaning(meaningItem.id || `item-${index}`)}
                      className="w-full px-4.5 py-3.5 flex items-center justify-between text-left cursor-pointer hover:bg-slate-100/50 dark:hover:bg-zinc-800/40 transition-colors select-none"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-3">
                        <span className="w-6 h-6 rounded-lg bg-slate-200/80 dark:bg-zinc-800 text-[11px] font-bold text-slate-700 dark:text-zinc-300 flex items-center justify-center shrink-0">
                          {index + 1}
                        </span>

                        <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                          {meaningItem.meaningVi || '(Chưa có nghĩa tiếng Việt)'}
                        </span>

                        <span className="text-[11px] font-normal px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-white/10 shrink-0">
                          {getPosLabel(meaningItem.partOfSpeech)}
                        </span>
                      </div>

                      <div className="text-slate-400 dark:text-zinc-500 shrink-0">
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-200 ${
                            isOpen ? 'rotate-180 text-sky-500' : ''
                          }`}
                        />
                      </div>
                    </div>

                    {/* Sense Body */}
                    {isOpen && (
                      <div
                        data-meaning-body={meaningItem.id || `item-${index}`}
                        className="px-4.5 pb-4 pt-1 border-t border-slate-100 dark:border-white/5 space-y-3 text-xs"
                      >
                        {/* English Definition */}
                        {meaningItem.meaningEn && (
                          <div>
                            <div className="text-[11px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider mb-1">
                              Định nghĩa tiếng Anh
                            </div>
                            <p className="text-slate-700 dark:text-zinc-300 font-normal leading-relaxed bg-white/50 dark:bg-zinc-900/60 p-2.5 rounded-xl border border-slate-100 dark:border-white/5">
                              {meaningItem.meaningEn}
                            </p>
                          </div>
                        )}

                        {/* Sense Example Sentence */}
                        {(meaningItem.example || meaningItem.exampleVi) && (
                          <div>
                            <div className="text-[11px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider mb-1">
                              Ví dụ minh họa nét nghĩa
                            </div>
                            <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-zinc-900/80 border border-slate-200/70 dark:border-white/10 space-y-1.5">
                              {meaningItem.example && (
                                <p className="text-slate-900 dark:text-zinc-100 font-medium leading-relaxed">
                                  &quot;<HighlightedWordText text={meaningItem.example} word={currentWord.word} />&quot;
                                </p>
                              )}
                              {meaningItem.exampleVi && (
                                <p className="text-slate-600 dark:text-zinc-400 font-normal italic">
                                  →
                                   {meaningItem.exampleVi}
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* RELATIONS SECTION: SYNONYMS & ANTONYMS */}
          {((Array.isArray(currentWord.synonyms) && currentWord.synonyms.length > 0) ||
            (Array.isArray(currentWord.antonyms) && currentWord.antonyms.length > 0)) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {/* Synonyms */}
              {Array.isArray(currentWord.synonyms) && currentWord.synonyms.length > 0 && (
                <div className="p-3.5 bg-emerald-500/5 dark:bg-emerald-500/10 border border-emerald-500/20 rounded-2xl">
                  <div className="flex items-center gap-1.5 mb-2">
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      ≈ Từ đồng nghĩa ({currentWord.synonyms.length})
                    </span>
                  </div>
                  <div className="space-y-1">
                    {currentWord.synonyms.map((s, idx) => (
                      <div key={idx} className="flex items-center gap-1.5 text-xs">
                        <span className="text-emerald-500 font-bold">•</span>
                        <span className="font-semibold text-slate-800 dark:text-zinc-200">{s.word}</span>
                        {s.meaningVi && (
                          <span className="text-slate-500 dark:text-zinc-400 text-[11px] truncate">
                            : {s.meaningVi}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Antonyms */}
              {Array.isArray(currentWord.antonyms) && currentWord.antonyms.length > 0 && (
                <div className="p-3.5 bg-rose-500/5 dark:bg-rose-500/10 border border-rose-500/20 rounded-2xl">
                  <div className="flex items-center gap-1.5 mb-2">
                    <span className="text-xs font-bold text-rose-700 dark:text-rose-400">
                      ≠ Từ trái nghĩa ({currentWord.antonyms.length})
                    </span>
                  </div>
                  <div className="space-y-1">
                    {currentWord.antonyms.map((a, idx) => (
                      <div key={idx} className="flex items-center gap-1.5 text-xs">
                        <span className="text-rose-500 font-bold">•</span>
                        <span className="font-semibold text-slate-800 dark:text-zinc-200">{a.word}</span>
                        {a.meaningVi && (
                          <span className="text-slate-500 dark:text-zinc-400 text-[11px] truncate">
                            : {a.meaningVi}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 2: CONTEXTUAL EXAMPLES & GENERATOR */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/80 dark:border-white/10">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-sky-500" />
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Ví dụ theo ngữ cảnh phụ ({existingExamples.length})
                </h4>
              </div>
            </div>

            {/* NEW EXAMPLE GENERATOR PANEL: 2-STEP WIZARD */}
            <div className="p-4.5 rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200/90 dark:border-white/10 space-y-3.5 shadow-2xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <h5 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Sinh thêm ví dụ mới theo ngữ cảnh
                  </h5>
                </div>
                {isMultiMeaning && (
                  <div className="flex items-center gap-2.5">
                    {wizardStep === 2 && (
                      <button
                        type="button"
                        onClick={() => setWizardStep(1)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 rounded-lg transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="w-3 h-3" />
                        <span>Đổi nghĩa khác</span>
                      </button>
                    )}
                    <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                      Bước {wizardStep} / 2
                    </span>
                  </div>
                )}
              </div>

              {/* STEP 1: SELECT SENSE (SHOWN FOR MULTI-SENSE WORDS ON STEP 1) */}
              {isMultiMeaning && wizardStep === 1 && (
                <div className="detail-wizard-step space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      Bước 1: Chọn nét nghĩa muốn tạo ví dụ:
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {allMeanings.map((sense, idx) => {
                      return (
                        <div
                          key={sense.id || idx}
                          onClick={() => handleSelectSense(sense.id || `meaning-${idx + 1}`)}
                          className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-900 hover:border-slate-300 dark:hover:border-zinc-700 text-xs cursor-pointer transition-all select-none group"
                        >
                          <div className="min-w-0 flex-1 truncate pr-2">
                            <span className="font-semibold text-slate-900 dark:text-zinc-100">{sense.meaningVi}</span>
                            <span className="text-[10px] text-slate-500 dark:text-zinc-400 ml-1.5">
                              ({getPosLabel(sense.partOfSpeech)})
                            </span>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-zinc-300 transition-colors shrink-0" />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* STEP 2: SELECT / ENTER CONTEXT (ON STEP 2 OR SINGLE-SENSE WORDS) */}
              {(!isMultiMeaning || wizardStep === 2) && (
                <div className="detail-wizard-step space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      {isMultiMeaning ? 'Bước 2: Chọn ngữ cảnh sinh ví dụ:' : 'Chọn ngữ cảnh sinh ví dụ:'}
                    </label>

                    {/* Display currently selected sense */}
                    {isMultiMeaning && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 rounded-md border border-slate-200 dark:border-zinc-700">
                        Nghĩa đang chọn: {targetSense?.meaningVi}
                      </span>
                    )}
                  </div>

                  {/* Existing sub-tags */}
                  {currentWord.tags && currentWord.tags.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {currentWord.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          disabled={generatingTag === tag}
                          onClick={() => handleGenerateExample(tag)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-normal bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-700/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                        >
                          {generatingTag === tag ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                          )}
                          <span>Sinh ví dụ cho tag: {tag}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Custom context input */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Hoặc nhập ngữ cảnh bất kỳ (ví dụ: Phỏng vấn xin việc, Du lịch, Cơ khí...)"
                      value={customTag}
                      onChange={(e) => setCustomTag(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleGenerateExample(customTag);
                        }
                      }}
                      className="flex-1 px-3.5 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-300 dark:border-zinc-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-hidden focus:border-sky-500"
                    />
                    <button
                      type="button"
                      disabled={generatingTag === customTag || !customTag.trim()}
                      onClick={() => handleGenerateExample(customTag)}
                      className="px-4 py-2 bg-sky-600 hover:bg-sky-500 active:scale-95 text-white text-xs font-semibold rounded-xl shadow-md shadow-sky-600/30 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {generatingTag === customTag ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>AI Sinh ví dụ</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* EXISTING CONTEXTUAL EXAMPLES LIST (PER-ITEM DELETE ENABLED) */}
            {existingExamples.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-zinc-500 italic py-2">
                Chưa có ví dụ theo ngữ cảnh phụ nào. Hãy sử dụng công cụ phía trên để sinh thêm!
              </p>
            ) : (
              <div className="space-y-2.5">
                {existingExamples.map((ex) => (
                  <div
                    key={ex.id}
                    className="detail-example-item p-3.5 bg-slate-50/80 dark:bg-zinc-950/60 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-1.5 group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium bg-sky-100 dark:bg-sky-500/20 border border-sky-300 dark:border-sky-500/30 text-sky-800 dark:text-sky-300 rounded-md">
                        <Tag className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                        {ex.topicOrTag}
                      </span>

                      {/* Per-example delete button */}
                      <button
                        type="button"
                        onClick={() => handleDeleteExample(ex.id)}
                        disabled={deletingExampleId === ex.id}
                        className="p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                        title="Xóa ví dụ này"
                      >
                        {deletingExampleId === ex.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <p className="text-xs text-slate-900 dark:text-zinc-100 font-normal leading-relaxed">
                      &quot;<HighlightedWordText text={ex.example} word={currentWord.word} />&quot;
                    </p>
                    {ex.exampleVi && (
                      <p className="text-[11px] text-slate-600 dark:text-zinc-400 italic">
                        → {ex.exampleVi}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
