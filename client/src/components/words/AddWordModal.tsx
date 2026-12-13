import React, { useState, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  X,
  Sparkles,
  Check,
  Tag,
  Loader2,
  ChevronDown,
  AlertTriangle,
  HelpCircle,
  CheckCircle2,
  BookOpen,
  Globe,
  Bot,
  Plus,
  Trash2,
  Edit2,
} from 'lucide-react';
import { Topic, LookupResult, AutocompleteHintItem, FieldSource, Word, WordMeaningItem, WordRelationItem } from '../../types';
import { wordsApi } from '../../services/api';
import { AudioButton } from '../common/AudioButton';

gsap.registerPlugin(useGSAP);

interface AddWordModalProps {
  isOpen: boolean;
  onClose: () => void;
  topics: Topic[];
  onWordAdded: () => void;
  activeTopicId?: string;
  editWord?: Word | null;
  existingWords?: Word[];
  initialWord?: string | null;
}

const formatPos = (pos?: string) => {
  switch (pos?.toLowerCase()) {
    case 'noun':
      return 'Danh từ';
    case 'verb':
      return 'Động từ';
    case 'adjective':
    case 'adj':
      return 'Tính từ';
    case 'adverb':
    case 'adv':
      return 'Trạng từ';
    case 'idiom':
      return 'Thành ngữ';
    case 'preposition':
      return 'Giới từ';
    case 'conjunction':
      return 'Liên từ';
    case 'interjection':
      return 'Thán từ';
    default:
      return pos || 'Khác';
  }
};

export const AddWordModal: React.FC<AddWordModalProps> = ({
  isOpen,
  onClose,
  topics,
  onWordAdded,
  activeTopicId,
  editWord,
  existingWords = [],
  initialWord,
}) => {
  // Mode: edit or create
  const isEditMode = Boolean(editWord);

  // AI toggle & analysis state
  const [isAiMode, setIsAiMode] = useState(!isEditMode);
  const [hasAnalyzed, setHasAnalyzed] = useState(isEditMode);
  const [fieldSources, setFieldSources] = useState<Record<string, FieldSource>>({});

  // Input & autocomplete hints
  const [inputWord, setInputWord] = useState(() => editWord?.word || '');
  const [hints, setHints] = useState<AutocompleteHintItem[]>([]);
  const [showHints, setShowHints] = useState(false);
  const [isTypoAlert, setIsTypoAlert] = useState(false);
  const [correctedWord, setCorrectedWord] = useState<string | null>(null);

  // Form Fields
  const [word, setWord] = useState(() => editWord?.word || '');
  const [phonetic, setPhonetic] = useState(() => editWord?.phonetic || '');
  const [audioUrl, setAudioUrl] = useState(() => editWord?.audioUrl || '');
  const [partOfSpeech, setPartOfSpeech] = useState(() => editWord?.partOfSpeech || 'noun');
  const [meaningVi, setMeaningVi] = useState(() => editWord?.meaningVi || '');
  const [meaningEn, setMeaningEn] = useState(() => editWord?.meaningEn || '');
  const [example, setExample] = useState(() => editWord?.example || '');
  const [exampleVi, setExampleVi] = useState(() => editWord?.exampleVi || '');
  const [mainTopicId, setMainTopicId] = useState<string>(() => editWord?.mainTopicId || activeTopicId || '');
  const [tags, setTags] = useState<string[]>(() => editWord?.tags || []);
  const [tagInput, setTagInput] = useState('');
  const [isAiRecommendedTopic, setIsAiRecommendedTopic] = useState(false);

  // Multi-meanings state (accordions)
  const [meanings, setMeanings] = useState<WordMeaningItem[]>(() => {
    if (editWord?.meanings && editWord.meanings.length > 0) {
      return editWord.meanings;
    }
    if (editWord) {
      return [
        {
          id: '1',
          partOfSpeech: editWord.partOfSpeech || 'noun',
          meaningVi: editWord.meaningVi || '',
          meaningEn: editWord.meaningEn || '',
          example: editWord.example || '',
          exampleVi: editWord.exampleVi || '',
          isMain: true,
        },
      ];
    }
    return [];
  });
  const [openAccordionIds, setOpenAccordionIds] = useState<string[]>([]);

  // Synonyms and Antonyms states
  const [synonyms, setSynonyms] = useState<WordRelationItem[]>(() => (Array.isArray(editWord?.synonyms) ? editWord.synonyms : []));
  const [antonyms, setAntonyms] = useState<WordRelationItem[]>(() => (Array.isArray(editWord?.antonyms) ? editWord.antonyms : []));
  const [newSynWord, setNewSynWord] = useState('');
  const [newSynMeaning, setNewSynMeaning] = useState('');
  const [newAntWord, setNewAntWord] = useState('');
  const [newAntMeaning, setNewAntMeaning] = useState('');
  const [isAddingSynonym, setIsAddingSynonym] = useState(false);
  const [isAddingAntonym, setIsAddingAntonym] = useState(false);

  // Multiselect dropdown state
  const [isTopicDropdownOpen, setIsTopicDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const hintsDropdownRef = useRef<HTMLDivElement>(null);

  // Loading states
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const modalRootRef = useRef<HTMLDivElement | null>(null);
  const debounceTimerRef = useRef<any>(null);

  // GSAP Animation when opening Add / Edit Word modal
  useGSAP(
    () => {
      if (!isOpen) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power2.out', force3D: true, overwrite: 'auto' } });
        tl.fromTo(
          '.add-word-backdrop',
          { autoAlpha: 0 },
          { autoAlpha: 1, duration: 0.16 },
        ).fromTo(
          '.add-word-panel',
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
      });
      return () => mm.revert();
    },
    { dependencies: [isOpen], scope: modalRootRef },
  );

  // GSAP Animation when toggling AI Analysis state (isLookingUp <-> showManualFields)
  useGSAP(
    () => {
      if (!isOpen) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (isLookingUp) {
          gsap.fromTo(
            '.add-word-ai-loading',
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
        } else if (!isAiMode || hasAnalyzed || isEditMode) {
          gsap.fromTo(
            '.add-word-fields-container',
            { autoAlpha: 0, y: 10 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.22,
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
    { dependencies: [isOpen, isLookingUp, isAiMode, hasAnalyzed, isEditMode], scope: modalRootRef },
  );

  /**
   * Helper to render data source attribution badge
   */
  const renderSourceBadge = (source?: FieldSource) => {
    if (!source || !hasAnalyzed) return null;

    switch (source) {
      case 'wiktionary':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-normal bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20" title="Dữ liệu từ Wiktionary / Wiktextract">
            <BookOpen className="w-2.5 h-2.5" />
            Wiktionary
          </span>
        );
      case 'groq':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-normal bg-sky-500/10 text-sky-700 dark:text-sky-400 border border-sky-500/20" title="Phân tích & suy luận bởi Groq AI">
            <Bot className="w-2.5 h-2.5" />
            Groq AI
          </span>
        );
      default:
        return null;
    }
  };

  // Populate form if in edit mode or when activeTopicId changes
  useEffect(() => {
    if (isOpen) {
      if (editWord) {
        setInputWord(editWord.word);
        setWord(editWord.word);
        setPhonetic(editWord.phonetic || '');
        setAudioUrl(editWord.audioUrl || '');
        setPartOfSpeech(editWord.partOfSpeech || 'noun');
        setMeaningVi(editWord.meaningVi || '');
        setMeaningEn(editWord.meaningEn || '');
        setExample(editWord.example || '');
        setExampleVi(editWord.exampleVi || '');
        setMainTopicId(editWord.mainTopicId || '');
        setTags(editWord.tags || []);
        setIsAiMode(false);
        setHasAnalyzed(true);

        const loadedMeanings = editWord.meanings && editWord.meanings.length > 0
          ? editWord.meanings
          : [
              {
                id: '1',
                partOfSpeech: editWord.partOfSpeech || 'noun',
                meaningVi: editWord.meaningVi || '',
                meaningEn: editWord.meaningEn || '',
                example: editWord.example || '',
                exampleVi: editWord.exampleVi || '',
                isMain: true,
              },
            ];

        setMeanings(loadedMeanings);
        setOpenAccordionIds([]);
        setSynonyms(Array.isArray(editWord.synonyms) ? editWord.synonyms : []);
        setAntonyms(Array.isArray(editWord.antonyms) ? editWord.antonyms : []);
        setError(null);
      } else {
        if (activeTopicId) {
          setMainTopicId(activeTopicId);
        }
        if (initialWord && initialWord.trim().length > 0) {
          const cleanInit = initialWord.trim();
          setInputWord(cleanInit);
          setWord(cleanInit);
          setTimeout(() => {
            triggerLookup(cleanInit);
          }, 50);
        }
      }
    }
  }, [isOpen, editWord, activeTopicId, initialWord]);

  // Handle outside click to close topic multiselect dropdown and hints dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsTopicDropdownOpen(false);
      }
      if (hintsDropdownRef.current && !hintsDropdownRef.current.contains(event.target as Node)) {
        setShowHints(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputWord(val);
    setWord(val);
    setHasAnalyzed(false);

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

    if (val.trim().length >= 1) {
      debounceTimerRef.current = setTimeout(async () => {
        try {
          const list = await wordsApi.getHints(val);
          setHints(list);
          setShowHints(list.length > 0);
        } catch {
          setHints([]);
        }
      }, 200);
    } else {
      setHints([]);
      setShowHints(false);
    }
  };

  const selectHint = (hintItem: AutocompleteHintItem) => {
    const selectedWord = hintItem.word;
    setInputWord(selectedWord);
    setWord(selectedWord);
    setShowHints(false);
  };

  const triggerLookup = async (lookupTerm?: string) => {
    const term = (lookupTerm || inputWord).trim();
    if (!term) {
      setError('Vui lòng nhập từ vựng cần phân tích');
      return;
    }

    // Check duplicate in existingWords to save quota
    const isDuplicate = existingWords.some(
      (w) => w.word.trim().toLowerCase() === term.toLowerCase() && w.id !== editWord?.id
    );
    if (isDuplicate) {
      setError(`Từ "${term}" đã có trong kho từ vựng của bạn. Không cần phân tích lại.`);
      return;
    }

    setError(null);
    setIsLookingUp(true);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    setShowHints(false);
    setHints([]);

    try {
      const data: LookupResult = await wordsApi.lookup(term);

      setWord(data.word);
      setInputWord(data.word);
      setShowHints(false);
      setHints([]);
      setPhonetic(data.phonetic || '');
      setAudioUrl(data.audioUrl || '');
      setPartOfSpeech(data.partOfSpeech || 'noun');
      setMeaningVi(data.meaningVi || '');
      setMeaningEn(data.meaningEn || '');
      setExample(data.example || '');
      setExampleVi(data.exampleVi || '');

      // Multi-meanings / Accordions setup
      if (data.meanings && data.meanings.length > 0) {
        setMeanings(data.meanings);
        setOpenAccordionIds([]); // Collapsed by default as requested
      } else {
        setMeanings([
          {
            id: '1',
            partOfSpeech: data.partOfSpeech || 'noun',
            meaningVi: data.meaningVi || '',
            meaningEn: data.meaningEn || '',
            example: data.example || '',
            exampleVi: data.exampleVi || '',
            isMain: true,
          },
        ]);
        setOpenAccordionIds([]);
      }

      if (data.isTypo && data.correctedWord) {
        setIsTypoAlert(true);
        setCorrectedWord(data.correctedWord);
      } else {
        setIsTypoAlert(false);
        setCorrectedWord(null);
      }

      if (data.recommendedTopicId) {
        setMainTopicId(data.recommendedTopicId);
        setIsAiRecommendedTopic(true);
      }

      if (data.suggestedTags && data.suggestedTags.length > 0) {
        setTags(data.suggestedTags);
      }

      // Synonyms and Antonyms from AI & User vocab
      if (Array.isArray(data.synonyms)) {
        setSynonyms(data.synonyms);
      } else {
        setSynonyms([]);
      }
      if (Array.isArray(data.antonyms)) {
        setAntonyms(data.antonyms);
      } else {
        setAntonyms([]);
      }

      setFieldSources(data.fieldSources || {});
      setHasAnalyzed(true);
    } catch (err: any) {
      setError(err.message || 'Không thể phân tích từ vựng vào lúc này');
    } finally {
      setIsLookingUp(false);
      setShowHints(false);
    }
  };

  const applyCorrection = () => {
    if (correctedWord) {
      setInputWord(correctedWord);
      setWord(correctedWord);
      setIsTypoAlert(false);
      triggerLookup(correctedWord);
    }
  };

  const toggleTopicTag = (topicName: string) => {
    if (tags.includes(topicName)) {
      setTags(tags.filter((t) => t !== topicName));
    } else {
      setTags([...tags, topicName]);
    }
  };

  const addCustomTag = () => {
    const trimmed = tagInput.trim();
    if (trimmed && !tags.includes(trimmed)) {
      setTags([...tags, trimmed]);
      setTagInput('');
    }
  };

  const removeTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  // Meaning management methods
  const handleSetMainMeaning = (id: string) => {
    setMeanings((prev) =>
      prev.map((m) => ({
        ...m,
        isMain: m.id === id,
      }))
    );
    const target = meanings.find((m) => m.id === id);
    if (target) {
      setMeaningVi(target.meaningVi);
      setMeaningEn(target.meaningEn || '');
      setPartOfSpeech(target.partOfSpeech || 'noun');
      setExample(target.example || '');
      setExampleVi(target.exampleVi || '');
    }
  };

  const handleUpdateMeaning = (id: string, updates: Partial<WordMeaningItem>) => {
    setMeanings((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const updated = { ...m, ...updates };
        if (updated.isMain) {
          if (updates.meaningVi !== undefined) setMeaningVi(updates.meaningVi);
          if (updates.meaningEn !== undefined) setMeaningEn(updates.meaningEn);
          if (updates.partOfSpeech !== undefined) setPartOfSpeech(updates.partOfSpeech);
          if (updates.example !== undefined) setExample(updates.example);
          if (updates.exampleVi !== undefined) setExampleVi(updates.exampleVi);
        }
        return updated;
      })
    );
  };

  const handleAddMeaning = () => {
    const newId = Date.now().toString();
    const isFirst = meanings.length === 0;

    // If previously we only had flat fields without meanings, include current flat fields as meaning 1
    let baseList = [...meanings];
    if (baseList.length === 0 && (meaningVi || word)) {
      baseList = [
        {
          id: '1',
          partOfSpeech: partOfSpeech || 'noun',
          meaningVi: meaningVi || '',
          meaningEn: meaningEn || '',
          example: example || '',
          exampleVi: exampleVi || '',
          isMain: true,
        },
      ];
    }

    const newMeaning: WordMeaningItem = {
      id: newId,
      partOfSpeech: 'noun',
      meaningVi: '',
      meaningEn: '',
      example: '',
      exampleVi: '',
      isMain: isFirst,
    };

    setMeanings([...baseList, newMeaning]);
    setOpenAccordionIds((prev) => [...prev, newId]);
  };

  const handleDeleteMeaning = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setMeanings((prev) => {
      const filtered = prev.filter((m) => m.id !== id);
      if (filtered.length > 0 && !filtered.some((m) => m.isMain)) {
        filtered[0].isMain = true;
        setMeaningVi(filtered[0].meaningVi);
        setMeaningEn(filtered[0].meaningEn || '');
        setPartOfSpeech(filtered[0].partOfSpeech || 'noun');
        setExample(filtered[0].example || '');
        setExampleVi(filtered[0].exampleVi || '');
      }
      return filtered;
    });
    setOpenAccordionIds((prev) => prev.filter((openId) => openId !== id));
  };

  const handleRemoveSynonym = (index: number) => {
    setSynonyms((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddCustomSynonym = () => {
    if (!newSynWord.trim()) return;
    setSynonyms((prev) => [
      ...prev,
      { word: newSynWord.trim(), meaningVi: newSynMeaning.trim() },
    ]);
    setNewSynWord('');
    setNewSynMeaning('');
    setIsAddingSynonym(false);
  };

  const handleRemoveAntonym = (index: number) => {
    setAntonyms((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddCustomAntonym = () => {
    if (!newAntWord.trim()) return;
    setAntonyms((prev) => [
      ...prev,
      { word: newAntWord.trim(), meaningVi: newAntMeaning.trim() },
    ]);
    setNewAntWord('');
    setNewAntMeaning('');
    setIsAddingAntonym(false);
  };

  const toggleAccordion = (id: string) => {
    setOpenAccordionIds((prev) =>
      prev.includes(id) ? prev.filter((openId) => openId !== id) : [...prev, id]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    // In AI mode, if user hasn't analyzed yet, clicking action triggers lookup
    if (isAiMode && !hasAnalyzed) {
      await triggerLookup();
      return;
    }

    if (isTypoAlert && correctedWord) {
      setError(`Từ vựng đang bị sai chính tả. Vui lòng bấm "Sửa ngay" (gợi ý: ${correctedWord}) trước khi lưu.`);
      return;
    }

    const trimmedWord = word.trim();
    if (!trimmedWord) {
      setError('Vui lòng nhập từ vựng');
      return;
    }

    // Duplicate check
    const isDuplicate = existingWords.some(
      (w) => w.word.trim().toLowerCase() === trimmedWord.toLowerCase() && w.id !== editWord?.id
    );
    if (isDuplicate) {
      setError(`Từ "${trimmedWord}" đã có trong kho từ vựng của bạn.`);
      return;
    }

    // Validate meaningVi
    const mainMeaning = meanings.find((m) => m.isMain) || meanings[0];
    const finalMeaningVi = (mainMeaning?.meaningVi || meaningVi).trim();
    if (!finalMeaningVi) {
      setError('Nghĩa tiếng Việt là bắt buộc');
      return;
    }

    setError(null);
    setIsSaving(true);

    try {
      const payload: Partial<Word> = {
        word: trimmedWord,
        phonetic,
        audioUrl,
        partOfSpeech: mainMeaning?.partOfSpeech || partOfSpeech,
        meaningVi: finalMeaningVi,
        meaningEn: mainMeaning?.meaningEn || meaningEn,
        example: mainMeaning?.example || example,
        exampleVi: mainMeaning?.exampleVi || exampleVi,
        mainTopicId: mainTopicId || undefined,
        tags,
        meanings: meanings.length > 0 ? meanings : undefined,
        synonyms: synonyms.length > 0 ? synonyms : [],
        antonyms: antonyms.length > 0 ? antonyms : [],
      };

      if (editWord) {
        await wordsApi.update(editWord.id, payload);
      } else {
        await wordsApi.create(payload);
      }

      onWordAdded();
      onClose();
      resetForm();
    } catch (err: any) {
      setError(err.message || 'Lỗi khi lưu từ vựng');
    } finally {
      setIsSaving(false);
    }
  };

  const resetForm = () => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    setInputWord('');
    setHints([]);
    setShowHints(false);
    setWord('');
    setPhonetic('');
    setAudioUrl('');
    setPartOfSpeech('noun');
    setMeaningVi('');
    setMeaningEn('');
    setExample('');
    setExampleVi('');
    setMainTopicId(activeTopicId || '');
    setTags([]);
    setTagInput('');
    setMeanings([]);
    setOpenAccordionIds([]);
    setSynonyms([]);
    setAntonyms([]);
    setNewSynWord('');
    setNewSynMeaning('');
    setNewAntWord('');
    setNewAntMeaning('');
    setIsAddingSynonym(false);
    setIsAddingAntonym(false);
    setIsTypoAlert(false);
    setCorrectedWord(null);
    setIsAiRecommendedTopic(false);
    setHasAnalyzed(false);
    setFieldSources({});
    setIsAiMode(true);
    setIsTopicDropdownOpen(false);
    setError(null);
  };

  useEffect(() => {
    if (!isOpen) {
      resetForm();
    }
  }, [isOpen]);

  const handleClose = () => {
    resetForm();
    onClose();
  };

  if (!isOpen) return null;

  const showManualFields = !isAiMode || hasAnalyzed || isEditMode;
  const activeMeanings = meanings.length > 0
    ? meanings
    : (Array.isArray(editWord?.meanings) && editWord.meanings.length > 0 ? editWord.meanings : []);
  const isMultiMeaning = activeMeanings.length > 1;

  return (
    <div
      ref={modalRootRef}
      className="add-word-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/80 backdrop-blur-md p-4"
    >
      <div
        className={`add-word-panel relative w-full max-w-5xl 2xl:max-w-6xl bg-white/95 dark:bg-zinc-900/95 backdrop-blur-2xl rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-slate-200/80 dark:border-white/10 transition-all duration-300 ${
          !showManualFields && !isLookingUp ? 'h-[520px]' : 'max-h-[92vh]'
        }`}
      >
        {/* Header */}
        <div className="px-6 py-4.5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between bg-white/60 dark:bg-zinc-950/40 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-600 dark:text-sky-400 shadow-2xs">
              {isEditMode ? <Edit2 className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                {isEditMode ? 'Chỉnh sửa từ vựng' : 'Thêm từ vựng mới'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 font-normal">
                {isEditMode
                  ? 'Điều chỉnh thông tin từ vựng và các nét nghĩa'
                  : isAiMode
                  ? 'Tự động phân tích ngữ cảnh thông minh bằng AI'
                  : 'Điền thông tin từ vựng thủ công'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-white rounded-xl hover:bg-slate-200/50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 flex flex-col min-h-0">
          {/* Form Body */}
          <div
            className={`p-6 flex-1 space-y-4.5 ${
              !showManualFields && !isLookingUp ? 'overflow-visible' : 'overflow-y-auto'
            }`}
          >
            {error && (
              <div className="p-3 bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-2xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2 backdrop-blur-sm">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500 dark:text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            {/* Word input & AI Analysis toggle */}
            {!isLookingUp && (
              <div className="bg-white/60 dark:bg-zinc-950/60 backdrop-blur-xl p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <label className="text-xs font-normal text-slate-800 dark:text-zinc-200 tracking-wide flex items-center gap-1">
                    <span>Từ vựng</span>
                    <span className="text-rose-500 font-bold">*</span>
                  </label>

                  {/* AI Analysis toggle switch (hidden in Edit mode) */}
                  {!isEditMode && (
                    <div
                      onClick={() => setIsAiMode(!isAiMode)}
                      className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-slate-100/80 dark:bg-zinc-900/80 border border-slate-200/80 dark:border-zinc-800 cursor-pointer select-none transition-all hover:border-sky-500/40"
                      title="Bật/Tắt chế độ tự động phân tích AI"
                    >
                      <div className="flex items-center gap-1.5">
                        <Sparkles
                          className={`w-3.5 h-3.5 transition-colors ${
                            isAiMode ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400 dark:text-zinc-500'
                          }`}
                        />
                        <span
                          className={`text-[11px] font-normal transition-colors ${
                            isAiMode ? 'text-sky-700 dark:text-sky-300' : 'text-slate-500 dark:text-zinc-400'
                          }`}
                        >
                          AI phân tích
                        </span>
                      </div>
                      <div
                        className={`w-8 h-4.5 rounded-full p-0.5 transition-colors duration-200 ease-in-out flex items-center ${
                          isAiMode ? 'bg-sky-500 justify-end' : 'bg-slate-300 dark:bg-zinc-700 justify-start'
                        }`}
                      >
                        <div className="w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform" />
                      </div>
                    </div>
                  )}
                </div>

                {/* Word input with autocomplete hints */}
                <div className="relative z-30" ref={hintsDropdownRef}>
                  <input
                    type="text"
                    required
                    placeholder="Nhập từ tiếng Anh (ví dụ: resilient, articulate, optimize...)"
                    value={inputWord}
                    onChange={handleInputChange}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        if (isAiMode && !hasAnalyzed) {
                          e.preventDefault();
                          triggerLookup();
                        }
                      }
                    }}
                    onFocus={() => hints.length > 0 && setShowHints(true)}
                    className="w-full px-4 py-2.5 bg-white/70 dark:bg-zinc-950/70 border border-slate-300 dark:border-white/10 rounded-xl text-sm font-normal text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all backdrop-blur-md"
                  />

                  {/* Autocomplete suggestions dropdown */}
                  {showHints && hints.length > 0 && (
                    <div className="absolute top-full left-0 right-0 mt-1.5 bg-white/95 dark:bg-zinc-900/95 border border-slate-200/80 dark:border-white/10 rounded-2xl shadow-xl dark:shadow-2xl z-50 overflow-hidden max-h-56 overflow-y-auto backdrop-blur-xl">
                      <div className="px-3.5 py-1.5 text-[11px] font-bold text-slate-500 dark:text-zinc-400 bg-slate-50/80 dark:bg-zinc-950/80 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between">
                        <span>GỢI Ý TỪ PHÙ HỢP</span>
                        <span className="text-[10px] text-slate-400 dark:text-zinc-500 font-normal">Từ điển thông minh</span>
                      </div>
                      <div className="p-1 space-y-0.5">
                        {hints.map((hintItem) => {
                          const isFuzzy = hintItem.matchType === 'fuzzy';
                          const isExact = hintItem.matchType === 'exact';

                          return (
                            <button
                              key={hintItem.word}
                              type="button"
                              onClick={() => selectHint(hintItem)}
                              className={`w-full text-left px-3.5 py-2 text-xs rounded-xl transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                isFuzzy
                                  ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/20'
                                  : isExact
                                  ? 'bg-sky-500/10 hover:bg-sky-500/20 text-sky-900 dark:text-sky-200 font-normal'
                                  : 'text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-zinc-800/80'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {isFuzzy ? (
                                  <HelpCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                ) : isExact ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                                ) : (
                                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-zinc-600 shrink-0" />
                                )}

                                {isFuzzy ? (
                                  <span className="text-xs truncate">
                                    Có phải ý bạn là{' '}
                                    <strong className="font-bold underline text-amber-800 dark:text-amber-300">
                                      {hintItem.word}
                                    </strong>{' '}
                                    ?
                                  </span>
                                ) : (
                                  <span className="font-normal text-slate-800 dark:text-zinc-200 truncate">
                                    {hintItem.word}
                                  </span>
                                )}
                              </div>

                              <div className="shrink-0 flex items-center gap-1.5">
                                {isExact && (
                                  <span className="text-[10px] font-normal px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                                    Khớp chuẩn
                                  </span>
                                )}
                                {isFuzzy && (
                                  <span className="text-[10px] font-normal px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                    Gợi ý sửa lỗi
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Spelling error alert (Typo Alert) */}
                {isTypoAlert && correctedWord && (
                  <div className="p-3 bg-amber-500/15 border border-amber-500/30 rounded-xl flex items-center justify-between animate-in fade-in duration-200 backdrop-blur-sm">
                    <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>
                        Phát hiện lỗi chính tả! Có phải ý bạn là:{' '}
                        <strong className="font-bold underline text-amber-900 dark:text-amber-200">{correctedWord}</strong>?
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={applyCorrection}
                      className="px-3 py-1 text-xs font-normal bg-amber-600 hover:bg-amber-500 text-white rounded-lg transition-colors cursor-pointer active:scale-95"
                    >
                      Sửa ngay
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Loading spinner during AI analysis */}
            {isLookingUp && (
              <div className="add-word-ai-loading p-8 rounded-2xl glass-card border border-sky-500/30 bg-sky-500/5 flex flex-col items-center justify-center gap-3 backdrop-blur-md">
                <div className="relative">
                  <div className="w-10 h-10 rounded-full border-2 border-sky-500/20 border-t-sky-500 animate-spin" />
                  <Sparkles className="w-4 h-4 text-sky-500 absolute inset-0 m-auto animate-pulse" />
                </div>
                <div className="text-center">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    AI đang phân tích từ vựng...
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 font-normal mt-0.5">
                    Đang phân tích ngữ nghĩa, phiên âm và ví dụ ngữ cảnh bằng AI...
                  </p>
                </div>
              </div>
            )}

            {/* Detailed word fields section */}
            {showManualFields && !isLookingUp && (
              <div className="add-word-fields-container space-y-4">
                {/* AI analysis completed banner */}
                {isAiMode && hasAnalyzed && !isEditMode && (
                  <div className="px-4 py-2.5 rounded-2xl bg-sky-50 dark:bg-sky-950/60 border border-sky-300 dark:border-sky-500/30 flex items-center justify-between text-xs text-sky-900 dark:text-sky-200 shadow-xs">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                      <span className="font-medium text-slate-800 dark:text-slate-100">
                        AI đã phân tích xong. Bạn có thể kiểm tra và tùy chỉnh lại các trường dưới đây:
                      </span>
                    </div>
                  </div>
                )}

                {/* Phonetics & Pronunciation */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-800 dark:text-zinc-200">Phiên âm IPA</label>
                    <div className="flex items-center gap-1.5">
                      {renderSourceBadge(fieldSources.phonetic)}
                      {fieldSources.audioUrl && renderSourceBadge(fieldSources.audioUrl)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="/.../"
                      value={phonetic}
                      onChange={(e) => setPhonetic(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs font-normal bg-white dark:bg-zinc-950 border border-slate-300 dark:border-white/15 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-hidden focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-colors shadow-2xs"
                    />
                    {word && <AudioButton word={word} audioUrl={audioUrl} size="md" />}
                  </div>
                </div>

                {/* Main Topic & Sub-topics block */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Main topic */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-800 dark:text-zinc-200">Chủ đề chính</label>
                      <div className="flex items-center gap-1.5">
                        {isAiRecommendedTopic && (
                          <span className="text-[10px] text-sky-600 dark:text-sky-400 font-medium flex items-center gap-0.5">
                            <Sparkles className="w-3 h-3" /> AI gợi ý
                          </span>
                        )}
                        {renderSourceBadge(fieldSources.topics)}
                      </div>
                    </div>
                    <select
                      value={mainTopicId}
                      onChange={(e) => {
                        setMainTopicId(e.target.value);
                        setIsAiRecommendedTopic(false);
                      }}
                      className={`w-full px-3.5 py-2.5 text-xs rounded-xl border focus:outline-hidden focus:ring-1 focus:ring-sky-500 cursor-pointer transition-colors shadow-2xs ${
                        isAiRecommendedTopic
                          ? 'border-sky-400/80 bg-sky-50/80 dark:bg-sky-950/40 text-sky-900 dark:text-sky-300 font-medium'
                          : 'border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-950 text-slate-900 dark:text-white'
                      }`}
                    >
                      <option value="" className="bg-white dark:bg-zinc-900">-- Chưa phân loại --</option>
                      {topics.map((t) => (
                        <option key={t.id} value={t.id} className="bg-white dark:bg-zinc-900">
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Sub-topics / Tags (Multiselect dropdown) */}
                  <div className="relative" ref={dropdownRef}>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-800 dark:text-zinc-200">
                        Chủ đề phụ (Multiselect)
                      </label>
                      {renderSourceBadge(fieldSources.topics)}
                    </div>

                    <div
                      onClick={() => setIsTopicDropdownOpen(!isTopicDropdownOpen)}
                      className="w-full min-h-[42px] px-3.5 py-2 bg-white dark:bg-zinc-950 border border-slate-300 dark:border-white/15 rounded-xl cursor-pointer flex items-center justify-between gap-2 hover:border-sky-500/60 transition-colors shadow-2xs"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 max-w-[calc(100%-20px)]">
                        {tags.length === 0 ? (
                          <span className="text-xs text-slate-400 dark:text-zinc-500">Chọn chủ đề phụ...</span>
                        ) : (
                          tags.map((tag) => {
                            const matchedTopic = topics.find((t) => t.name === tag);
                            return (
                              <span
                                key={tag}
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium bg-sky-100 dark:bg-sky-500/20 border border-sky-300 dark:border-sky-500/30 text-sky-800 dark:text-sky-300 rounded-md"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeTag(tag);
                                }}
                              >
                                <span>{tag}</span>
                                <span className="text-slate-500 hover:text-rose-500 cursor-pointer ml-0.5">×</span>
                              </span>
                            );
                          })
                        )}
                      </div>
                      <ChevronDown className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${isTopicDropdownOpen ? 'rotate-180' : ''}`} />
                    </div>

                    {isTopicDropdownOpen && (
                      <div className="absolute top-full left-0 right-0 mt-1.5 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-white/15 rounded-2xl shadow-2xl z-50 overflow-hidden backdrop-blur-xl animate-in fade-in duration-150">
                        <div className="p-2 border-b border-slate-200 dark:border-white/10 flex gap-1.5 bg-slate-50/80 dark:bg-zinc-950/80">
                          <input
                            type="text"
                            placeholder="Thêm tag tự do khác..."
                            value={tagInput}
                            onChange={(e) => setTagInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                addCustomTag();
                              }
                            }}
                            className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-hidden focus:border-sky-500"
                          />
                          <button
                            type="button"
                            onClick={addCustomTag}
                            className="px-3 py-1.5 text-xs font-medium bg-sky-500/20 hover:bg-sky-500/30 text-sky-700 dark:text-sky-300 rounded-lg transition-colors cursor-pointer"
                          >
                            + Thêm
                          </button>
                        </div>

                        <div className="max-h-44 overflow-y-auto p-1.5 space-y-0.5">
                          <div className="px-2 py-1 text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider">
                            Kho chủ đề hiện có
                          </div>
                          {topics.length === 0 ? (
                            <div className="px-3 py-2 text-xs text-slate-400 dark:text-zinc-500 italic">
                              Chưa có chủ đề nào trong hệ thống
                            </div>
                          ) : (
                            topics.map((t) => {
                              const isSelected = tags.includes(t.name);
                              return (
                                <div
                                  key={t.id}
                                  onClick={() => toggleTopicTag(t.name)}
                                  className={`px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between cursor-pointer transition-colors ${
                                    isSelected
                                      ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300 font-medium'
                                      : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800/80'
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <Tag className="w-3 h-3 text-sky-600 dark:text-sky-400 shrink-0" />
                                    <span>{t.name}</span>
                                  </div>
                                  <div
                                    className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                                      isSelected
                                        ? 'bg-sky-500 border-sky-500 text-white'
                                        : 'border-slate-300 dark:border-zinc-700'
                                    }`}
                                  >
                                    {isSelected && <Check className="w-3 h-3" />}
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* WORD SENSES SECTION (ACCORDION OR SINGLE SENSE) */}
                {isMultiMeaning ? (
                  /* ACCORDION LAYOUT FOR MULTI-SENSE WORDS */
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-white/10">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                          Các nghĩa cho từ "{word || inputWord}"
                        </h4>
                        <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300">
                          {meanings.length} nghĩa
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Chọn 1 nghĩa chính muốn học
                      </span>
                    </div>

                    {/* Accordion list */}
                    <div className="space-y-2">
                      {meanings.map((m, idx) => {
                        const isOpen = openAccordionIds.includes(m.id);
                        return (
                          <div
                            key={m.id || idx}
                            className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-zinc-950/70 transition-all overflow-hidden"
                          >
                            {/* Accordion Header: Vietnamese Meaning & Part of Speech */}
                            <div
                              onClick={() => toggleAccordion(m.id)}
                              className="w-full px-4 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-100/60 dark:hover:bg-zinc-800/50 transition-colors select-none"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {/* Primary meaning radio selector */}
                                <label
                                  className="flex items-center cursor-pointer shrink-0"
                                  onClick={(e) => e.stopPropagation()}
                                  title="Chọn 1 nghĩa chính muốn học"
                                >
                                  <input
                                    type="radio"
                                    name="mainMeaning"
                                    checked={Boolean(m.isMain)}
                                    onChange={() => handleSetMainMeaning(m.id)}
                                    className="w-4 h-4 text-sky-600 focus:ring-sky-500 border-slate-300 dark:border-zinc-700 cursor-pointer accent-sky-600"
                                  />
                                </label>

                                {/* Header text: [Vietnamese Meaning] • [Part of Speech] */}
                                <div className="flex items-center gap-2 truncate text-xs">
                                  <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                                    {m.meaningVi || `Nghĩa #${idx + 1} (chưa điền)`}
                                  </span>
                                  <span className="text-slate-400 dark:text-zinc-500">•</span>
                                  <span className="px-2 py-0.5 text-[10px] font-medium rounded-md bg-slate-200/80 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 shrink-0">
                                    {formatPos(m.partOfSpeech)}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {meanings.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={(e) => handleDeleteMeaning(m.id, e)}
                                    title="Xóa nghĩa này"
                                    className="p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <div className="p-1 text-slate-400 dark:text-zinc-500">
                                  <ChevronDown
                                    className={`w-4 h-4 transition-transform duration-200 ${
                                      isOpen ? 'rotate-180 text-sky-500' : ''
                                    }`}
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Accordion Body: Editable sense fields */}
                            {isOpen && (
                              <div className="px-4 pb-4 pt-2 border-t border-slate-200/70 dark:border-white/5 space-y-3 bg-white/40 dark:bg-zinc-950/40">
                                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                                  <div className="sm:col-span-1">
                                    <label className="block text-[11px] font-medium text-slate-700 dark:text-zinc-300 mb-1">
                                      Loại từ
                                    </label>
                                    <select
                                      value={m.partOfSpeech || 'noun'}
                                      onChange={(e) => handleUpdateMeaning(m.id, { partOfSpeech: e.target.value })}
                                      className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 border border-slate-300 dark:border-white/15 rounded-xl text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500"
                                    >
                                      <option value="noun">Noun (Danh từ)</option>
                                      <option value="verb">Verb (Động từ)</option>
                                      <option value="adjective">Adjective (Tính từ)</option>
                                      <option value="adverb">Adverb (Trạng từ)</option>
                                      <option value="idiom">Idiom / Cụm từ</option>
                                      <option value="preposition">Preposition (Giới từ)</option>
                                      <option value="conjunction">Conjunction (Liên từ)</option>
                                    </select>
                                  </div>

                                  <div className="sm:col-span-3">
                                    <label className="block text-[11px] font-medium text-slate-700 dark:text-zinc-300 mb-1">
                                      Nghĩa tiếng Việt <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                      type="text"
                                      required
                                      value={m.meaningVi || ''}
                                      placeholder="Nghĩa tiếng Việt..."
                                      onChange={(e) => handleUpdateMeaning(m.id, { meaningVi: e.target.value })}
                                      className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 border border-slate-300 dark:border-white/15 rounded-xl text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500"
                                    />
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-zinc-300 mb-1">
                                    Giải thích tiếng Anh
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={m.meaningEn || ''}
                                    placeholder="English definition..."
                                    onChange={(e) => handleUpdateMeaning(m.id, { meaningEn: e.target.value })}
                                    className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 border border-slate-300 dark:border-white/15 rounded-xl text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500"
                                  />
                                </div>

                                <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-900/60 border border-slate-200/80 dark:border-white/10">
                                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                                    Câu ví dụ minh họa (1 câu duy nhất)
                                  </label>
                                  <textarea
                                    rows={3}
                                    value={m.example || ''}
                                    placeholder="Example sentence in English..."
                                    onChange={(e) => handleUpdateMeaning(m.id, { example: e.target.value })}
                                    className="w-full min-h-[85px] px-3.5 py-2.5 text-xs bg-white dark:bg-zinc-950 border border-slate-300 dark:border-white/15 rounded-xl text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500 leading-relaxed"
                                  />
                                  <textarea
                                    rows={3}
                                    value={m.exampleVi || ''}
                                    placeholder="Dịch câu ví dụ sang tiếng Việt..."
                                    onChange={(e) => handleUpdateMeaning(m.id, { exampleVi: e.target.value })}
                                    className="w-full min-h-[85px] px-3.5 py-2.5 text-xs bg-white dark:bg-zinc-950 border border-slate-300 dark:border-white/15 rounded-xl text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500 leading-relaxed"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* "+ Add another meaning" button */}
                    <button
                      type="button"
                      onClick={handleAddMeaning}
                      className="w-full py-2.5 px-4 rounded-xl border border-dashed border-sky-400 dark:border-sky-500/40 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Thêm 1 nghĩa khác</span>
                    </button>
                  </div>
                ) : (
                  /* CLASSIC SINGLE-SENSE LAYOUT */
                  <div className="space-y-4">
                    {/* Row 1: Part of Speech (POS) and Vietnamese Meaning (1/4 vs 3/4 width ratio) */}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="sm:col-span-1">
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-medium text-slate-800 dark:text-zinc-200">
                            Loại từ (POS)
                          </label>
                          {renderSourceBadge(fieldSources.partOfSpeech)}
                        </div>
                        <select
                          value={partOfSpeech}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPartOfSpeech(val);
                            if (meanings.length > 0) {
                              handleUpdateMeaning(meanings[0].id, { partOfSpeech: val });
                            }
                          }}
                          className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-zinc-950 border border-slate-300 dark:border-white/15 rounded-xl text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500 focus:ring-1 focus:ring-sky-500 cursor-pointer transition-colors shadow-2xs"
                        >
                          <option value="noun" className="bg-white dark:bg-zinc-900">Noun (Danh từ)</option>
                          <option value="verb" className="bg-white dark:bg-zinc-900">Verb (Động từ)</option>
                          <option value="adjective" className="bg-white dark:bg-zinc-900">Adjective (Tính từ)</option>
                          <option value="adverb" className="bg-white dark:bg-zinc-900">Adverb (Trạng từ)</option>
                          <option value="idiom" className="bg-white dark:bg-zinc-900">Idiom / Phrasal Verb</option>
                          <option value="preposition" className="bg-white dark:bg-zinc-900">Preposition (Giới từ)</option>
                        </select>
                      </div>

                      <div className="sm:col-span-3">
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-medium text-slate-800 dark:text-zinc-200">
                            <span>Nghĩa tiếng Việt</span>
                            <span className="text-rose-500 font-bold ml-0.5">*</span>
                          </label>
                          {renderSourceBadge(fieldSources.meaningVi)}
                        </div>
                        <input
                          type="text"
                          required={showManualFields}
                          placeholder="Nghĩa tiếng Việt ngắn gọn, dễ nhớ..."
                          value={meaningVi}
                          onChange={(e) => {
                            const val = e.target.value;
                            setMeaningVi(val);
                            if (meanings.length > 0) {
                              handleUpdateMeaning(meanings[0].id, { meaningVi: val });
                            }
                          }}
                          className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-zinc-950 border border-slate-300 dark:border-white/15 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-hidden focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-colors shadow-2xs"
                        />
                      </div>
                    </div>

                    {/* Row 2: English definition */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-slate-800 dark:text-zinc-200">
                          Giải thích tiếng Anh
                        </label>
                        {renderSourceBadge(fieldSources.meaningEn)}
                      </div>
                      <textarea
                        rows={2}
                        placeholder="English definition..."
                        value={meaningEn}
                        onChange={(e) => {
                          const val = e.target.value;
                          setMeaningEn(val);
                          if (meanings.length > 0) {
                            handleUpdateMeaning(meanings[0].id, { meaningEn: val });
                          }
                        }}
                        className="w-full px-3.5 py-2 text-xs bg-white dark:bg-zinc-950 border border-slate-300 dark:border-white/15 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-hidden focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-colors shadow-2xs"
                      />
                    </div>

                    {/* Example sentence (taller textarea) */}
                    <div className="p-4 bg-white/90 dark:bg-zinc-950/80 border border-slate-200/90 dark:border-white/10 rounded-2xl space-y-3 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-800 dark:text-zinc-200">
                          Câu ví dụ minh họa
                        </label>
                        <div className="flex items-center gap-1.5">
                          {fieldSources.example && renderSourceBadge(fieldSources.example)}
                          {fieldSources.exampleVi && renderSourceBadge(fieldSources.exampleVi)}
                        </div>
                      </div>
                      <textarea
                        rows={4}
                        placeholder="Example sentence in English..."
                        value={example}
                        onChange={(e) => {
                          const val = e.target.value;
                          setExample(val);
                          if (meanings.length > 0) {
                            handleUpdateMeaning(meanings[0].id, { example: val });
                          }
                        }}
                        className="w-full min-h-[105px] px-3.5 py-2.5 text-xs bg-white dark:bg-zinc-900 border border-slate-300 dark:border-white/15 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-hidden focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-colors shadow-2xs leading-relaxed"
                      />
                      <textarea
                        rows={3}
                        placeholder="Bản dịch câu ví dụ sang tiếng Việt..."
                        value={exampleVi}
                        onChange={(e) => {
                          const val = e.target.value;
                          setExampleVi(val);
                          if (meanings.length > 0) {
                            handleUpdateMeaning(meanings[0].id, { exampleVi: val });
                          }
                        }}
                        className="w-full min-h-[85px] px-3.5 py-2.5 text-xs bg-white dark:bg-zinc-900 border border-slate-300 dark:border-white/15 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-hidden focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-colors shadow-2xs leading-relaxed"
                      />
                    </div>

                    {/* "+ Add another meaning" button for single-sense words */}
                    <button
                      type="button"
                      onClick={handleAddMeaning}
                      className="w-full py-2.5 px-4 rounded-xl border border-dashed border-sky-400 dark:border-sky-500/40 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Thêm 1 nghĩa khác</span>
                    </button>
                  </div>
                )}

                {/* Synonyms & Antonyms: Single row, 2 columns */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-3 border-t border-slate-200/70 dark:border-white/10">
                  {/* Left column: Synonyms */}
                  <div className="p-3.5 bg-emerald-500/5 dark:bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                            ≈ Từ đồng nghĩa (Synonyms)
                          </span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                            {synonyms.length}
                          </span>
                        </div>
                        {!isAddingSynonym && (
                          <button
                            type="button"
                            onClick={() => setIsAddingSynonym(true)}
                            className="text-[11px] text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1 hover:underline cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Thêm</span>
                          </button>
                        )}
                      </div>

                      {synonyms.length === 0 && !isAddingSynonym ? (
                        <p className="text-xs text-slate-400 dark:text-zinc-500 italic py-1">
                          Không có từ đồng nghĩa phù hợp.
                        </p>
                      ) : (
                        <div className="space-y-1.5 mb-2">
                          {synonyms.map((item, idx) => (
                            <div
                              key={idx}
                              className="group flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white/80 dark:bg-zinc-900/80 border border-emerald-500/20 rounded-xl text-xs"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                                  {item.word}
                                </span>
                                {item.meaningVi && (
                                  <span className="text-slate-500 dark:text-zinc-400 text-[11px] truncate">
                                    : {item.meaningVi}
                                  </span>
                                )}
                                {item.inUserVocabulary && (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium shrink-0">
                                    Trong kho
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveSynonym(idx)}
                                className="text-slate-400 hover:text-rose-500 p-0.5 rounded transition-colors opacity-60 group-hover:opacity-100 cursor-pointer shrink-0"
                                title="Xóa từ đồng nghĩa này"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {isAddingSynonym && (
                      <div className="pt-2 border-t border-emerald-500/20 space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="Từ tiếng Anh..."
                            value={newSynWord}
                            onChange={(e) => setNewSynWord(e.target.value)}
                            className="px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-emerald-500/30 rounded-lg text-slate-900 dark:text-white"
                          />
                          <input
                            type="text"
                            placeholder="Nghĩa tiếng Việt..."
                            value={newSynMeaning}
                            onChange={(e) => setNewSynMeaning(e.target.value)}
                            className="px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-emerald-500/30 rounded-lg text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setIsAddingSynonym(false);
                              setNewSynWord('');
                              setNewSynMeaning('');
                            }}
                            className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-700 dark:text-zinc-400 cursor-pointer"
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            onClick={handleAddCustomSynonym}
                            disabled={!newSynWord.trim()}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-medium cursor-pointer disabled:opacity-50"
                          >
                            Thêm
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right column: Antonyms */}
                  <div className="p-3.5 bg-rose-500/5 dark:bg-rose-500/10 border border-rose-500/20 rounded-2xl flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-rose-700 dark:text-rose-400">
                            ≠ Từ trái nghĩa (Antonyms)
                          </span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold">
                            {antonyms.length}
                          </span>
                        </div>
                        {!isAddingAntonym && (
                          <button
                            type="button"
                            onClick={() => setIsAddingAntonym(true)}
                            className="text-[11px] text-rose-600 hover:text-rose-700 dark:text-rose-400 font-medium flex items-center gap-1 hover:underline cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Thêm</span>
                          </button>
                        )}
                      </div>

                      {antonyms.length === 0 && !isAddingAntonym ? (
                        <p className="text-xs text-slate-400 dark:text-zinc-500 italic py-1">
                          Không có từ trái nghĩa phù hợp.
                        </p>
                      ) : (
                        <div className="space-y-1.5 mb-2">
                          {antonyms.map((item, idx) => (
                            <div
                              key={idx}
                              className="group flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white/80 dark:bg-zinc-900/80 border border-rose-500/20 rounded-xl text-xs"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-semibold text-rose-800 dark:text-rose-300">
                                  {item.word}
                                </span>
                                {item.meaningVi && (
                                  <span className="text-slate-500 dark:text-zinc-400 text-[11px] truncate">
                                    : {item.meaningVi}
                                  </span>
                                )}
                                {item.inUserVocabulary && (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium shrink-0">
                                    Trong kho
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveAntonym(idx)}
                                className="text-slate-400 hover:text-rose-500 p-0.5 rounded transition-colors opacity-60 group-hover:opacity-100 cursor-pointer shrink-0"
                                title="Xóa từ trái nghĩa này"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {isAddingAntonym && (
                      <div className="pt-2 border-t border-rose-500/20 space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="Từ tiếng Anh..."
                            value={newAntWord}
                            onChange={(e) => setNewAntWord(e.target.value)}
                            className="px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-rose-500/30 rounded-lg text-slate-900 dark:text-white"
                          />
                          <input
                            type="text"
                            placeholder="Nghĩa tiếng Việt..."
                            value={newAntMeaning}
                            onChange={(e) => setNewAntMeaning(e.target.value)}
                            className="px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-rose-500/30 rounded-lg text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setIsAddingAntonym(false);
                              setNewAntWord('');
                              setNewAntMeaning('');
                            }}
                            className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-700 dark:text-zinc-400 cursor-pointer"
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            onClick={handleAddCustomAntonym}
                            disabled={!newAntWord.trim()}
                            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-medium cursor-pointer disabled:opacity-50"
                          >
                            Thêm
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer buttons */}
          <div className="px-6 py-4 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-end gap-2.5 bg-white/60 dark:bg-zinc-950/40 backdrop-blur-md shrink-0">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-xs font-normal text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white rounded-xl transition-colors cursor-pointer"
            >
              Hủy
            </button>

            {isAiMode && !hasAnalyzed && !isEditMode ? (
              <button
                type="button"
                onClick={() => triggerLookup()}
                disabled={isLookingUp || !inputWord.trim()}
                className="px-5 py-2.5 bg-sky-500/90 hover:bg-sky-500 active:scale-95 text-white text-xs font-normal rounded-xl shadow-md shadow-sky-500/25 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isLookingUp ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang phân tích...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Phân tích</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="submit"
                disabled={isSaving || !word.trim() || (!meaningVi.trim() && meanings.length === 0) || (isTypoAlert && Boolean(correctedWord))}
                className="px-5 py-2.5 bg-sky-500/90 hover:bg-sky-500 active:scale-95 text-white text-xs font-normal rounded-xl shadow-md shadow-sky-500/25 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                title={isTypoAlert && correctedWord ? `Vui lòng sửa lỗi chính tả (gợi ý: ${correctedWord}) trước khi lưu` : undefined}
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isEditMode ? 'Đang lưu thay đổi...' : 'Đang lưu từ...'}</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>{isEditMode ? 'Lưu thay đổi' : 'Lưu vào kho từ vựng'}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
