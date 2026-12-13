import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  Sparkles,
  Check,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Volume2,
  VolumeX,
  BookOpen,
  Layers,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sliders,
  Zap,
  Award,
  Calendar,
  HelpCircle,
  Play,
  ThumbsUp,
  Eye,
  History,
  ChevronRight,
} from 'lucide-react';
import {
  Word,
  Topic,
  SrsQuestionType,
  SrsOverviewResponse,
  SrsTopicStat,
  WordMeaningItem,
  WordRelationItem,
  SrsSessionRecord,
  SrsSessionHistoryWordItem,
} from '../../types';
import { wordsApi } from '../../services/api';
import { AudioButton } from '../common/AudioButton';
import { HighlightedWordText } from '../common/HighlightedWordText';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useToast } from '../../context/ToastContext';
import {
  playCorrectSound,
  playIncorrectSound,
  playVictorySound,
  stopVictorySound,
} from '../../utils/soundEffects';

gsap.registerPlugin(useGSAP);

export const SRS_STAGE_DAYS = [0, 1, 3, 7, 14, 30, 60] as const;

interface QuestionTypeMeta {
  id: SrsQuestionType;
  label: string;
  shortLabel: string;
  description: string;
  badgeText: string;
}

export const QUESTION_TYPES_META: QuestionTypeMeta[] = [
  {
    id: 'en_to_vi',
    label: 'English → Vietnamese',
    shortLabel: 'Anh → Việt',
    description: 'Nhìn từ tiếng Anh và phiên âm, gõ nghĩa tiếng Việt tương ứng.',
    badgeText: 'Nhớ nghĩa Việt',
  },
  {
    id: 'vi_to_en',
    label: 'Vietnamese → English',
    shortLabel: 'Việt → Anh',
    description: 'Nhìn nghĩa tiếng Việt và gợi ý loại từ, gõ lại từ tiếng Anh.',
    badgeText: 'Nhớ từ Anh',
  },
  {
    id: 'context_to_word',
    label: 'Context → Word',
    shortLabel: 'Điền khuyết ngữ cảnh',
    description: 'Đọc câu ví dụ có chỗ trống và nghĩa dịch, điền từ tiếng Anh thích hợp.',
    badgeText: 'Điền từ vào câu',
  },
  {
    id: 'audio_to_word',
    label: 'Audio → Word',
    shortLabel: 'Nghe → Viết từ',
    description: 'Nghe phát âm chuẩn (và tốc độ chậm), nhận diện và gõ lại từ vựng.',
    badgeText: 'Nghe & Gõ từ',
  },
  {
    id: 'syn_ant',
    label: 'Synonyms & Antonyms',
    shortLabel: 'Đồng nghĩa / Trái nghĩa',
    description: 'Ghi từ đồng nghĩa và/hoặc trái nghĩa của từ vựng đang ôn.',
    badgeText: 'Đồng / Trái nghĩa',
  },
  {
    id: 'word_to_usage',
    label: 'Word → Usage (Đặt câu)',
    shortLabel: 'Vận dụng đặt câu',
    description: 'Nhớ cách dùng và tự tạo một câu tiếng Anh hoàn chỉnh với từ vừa học.',
    badgeText: 'Tự đặt câu',
  },
];

interface SessionQueueItem {
  queueId: string;
  word: Word;
  questionType: SrsQuestionType;
  isRetry: boolean;
  attemptCount: number;
  selectedExample?: ExtractedExample | null;
}

interface SessionHistoryItem {
  word: Word;
  questionType: SrsQuestionType;
  userAnswerDisplay: string;
  isCorrectFirstTry: boolean;
  previousStage: number;
  newStage: number;
  intervalDays: number;
  nextReviewAt?: string;
}

interface SpacedRepetitionViewProps {
  topics: Topic[];
  onWordUpdated: () => void;
  onDueCountChange?: (count: number) => void;
  onNavigateToWords?: () => void;
}

function getPosLabel(pos?: string): string {
  if (!pos) return 'noun';
  return pos.toLowerCase();
}

function maskWordInSentence(sentence: string, targetWord: string): { masked: string; matchedToken: string } {
  if (!sentence || !targetWord) {
    return { masked: sentence || '', matchedToken: targetWord };
  }
  const cleanTarget = targetWord.trim();
  const escaped = cleanTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const exactOrInflectedRegex = new RegExp(`\\b(${escaped}(?:s|es|ed|ing|d|er|est)?)\\b`, 'gi');
  let matchedToken = cleanTarget;
  const match = exactOrInflectedRegex.exec(sentence);
  if (match && match[1]) {
    matchedToken = match[1];
    return {
      masked: sentence.replace(exactOrInflectedRegex, '________'),
      matchedToken,
    };
  }

  if (cleanTarget.length >= 4) {
    const stem = cleanTarget.slice(0, -1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const stemRegex = new RegExp(`\\b(${stem}[a-z]{0,4})\\b`, 'gi');
    const stemMatch = stemRegex.exec(sentence);
    if (stemMatch && stemMatch[1]) {
      matchedToken = stemMatch[1];
      return {
        masked: sentence.replace(stemRegex, '________'),
        matchedToken,
      };
    }
  }

  return {
    masked: `${sentence} (________)`,
    matchedToken: cleanTarget,
  };
}

interface ExtractedExample {
  text: string;
  translation?: string;
}

function getAllExamplesForWord(word: Word): ExtractedExample[] {
  const result: ExtractedExample[] = [];
  const seen = new Set<string>();

  const add = (text?: string, translation?: string) => {
    if (!text) return;
    const cleanText = text.trim();
    if (!cleanText) return;
    const key = cleanText.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push({
        text: cleanText,
        translation: translation?.trim() || undefined,
      });
    }
  };

  // 1. word.examples array (contextual sub-topic examples added manually or generated by AI)
  if (Array.isArray(word.examples)) {
    for (const item of word.examples) {
      if (item && item.example) {
        add(item.example, item.exampleVi);
      }
    }
  }

  // 2. word.meanings array (examples per word sense)
  if (Array.isArray(word.meanings)) {
    for (const meaning of word.meanings) {
      if (meaning && meaning.example) {
        add(meaning.example, meaning.exampleVi);
      }
    }
  }

  // 3. Root-level fallback example on the word record
  add(word.example, word.exampleVi);

  return result;
}

function pickRandomExampleForWord(word: Word): ExtractedExample | null {
  const examples = getAllExamplesForWord(word);
  if (examples.length === 0) return null;
  const randomIndex = Math.floor(Math.random() * examples.length);
  return examples[randomIndex];
}

function canUseQuestionType(word: Word, qType: SrsQuestionType): boolean {
  if (qType === 'context_to_word') {
    const hasMainExample = Boolean(word.example && word.example.trim().length > 0);
    const hasSenseExample =
      Array.isArray(word.meanings) &&
      word.meanings.some((m) => m && m.example && m.example.trim().length > 0);
    return hasMainExample || hasSenseExample;
  }
  if (qType === 'syn_ant') {
    const hasSyn = Array.isArray(word.synonyms) && word.synonyms.length > 0;
    const hasAnt = Array.isArray(word.antonyms) && word.antonyms.length > 0;
    return hasSyn || hasAnt;
  }
  return true;
}

function pickQuestionTypeForWord(
  word: Word,
  questionMode: 'adaptive' | 'custom',
  enabledTypes: SrsQuestionType[],
  indexSeed: number,
): SrsQuestionType {
  const stage = Math.max(0, Math.min(6, word.srsStage ?? 0));

  if (questionMode === 'custom' && enabledTypes.length > 0) {
    const validCustom = enabledTypes.filter((t) => canUseQuestionType(word, t));
    if (validCustom.length > 0) {
      return validCustom[indexSeed % validCustom.length];
    }
  }

  let preferredPool: SrsQuestionType[];
  if (stage <= 1) {
    preferredPool = ['en_to_vi', 'vi_to_en', 'audio_to_word'];
  } else if (stage <= 3) {
    preferredPool = ['context_to_word', 'syn_ant', 'vi_to_en', 'audio_to_word'];
  } else {
    preferredPool = ['word_to_usage', 'context_to_word', 'syn_ant', 'vi_to_en'];
  }

  const validPreferred = preferredPool.filter((t) => canUseQuestionType(word, t));
  if (validPreferred.length > 0) {
    return validPreferred[indexSeed % validPreferred.length];
  }

  return indexSeed % 2 === 0 ? 'vi_to_en' : 'en_to_vi';
}

export const SpacedRepetitionView: React.FC<SpacedRepetitionViewProps> = ({
  onWordUpdated,
  onDueCountChange,
  onNavigateToWords,
}) => {
  const { showToast } = useToast();

  // State machine:
  // 0 = Main Dashboard (Progress Overview + Session History)
  // 1 = Wizard Step 1 (Select Topics)
  // 2 = Wizard Step 2 (Configure Session)
  // 3 = Interactive Review Room (Wizard Stepper hidden)
  // 4 = Session Summary Screen (Wizard Stepper hidden)
  const [step, setStep] = useState<0 | 1 | 2 | 3 | 4>(0);

  // SRS statistics fetched from Backend
  const [overview, setOverview] = useState<SrsOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);

  // Confirmation modal for resetting all review intervals back to day 0
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // Confirmation modal for "Mark as Correct" & Override / Undo state
  const [isOverrideDialogOpen, setIsOverrideDialogOpen] = useState(false);
  const [isOverriding, setIsOverriding] = useState(false);

  // Step 1: Topic selection
  const [isAllTopicsSelected, setIsAllTopicsSelected] = useState(true);
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);

  // Step 2: Session configuration
  const [studyMode, setStudyMode] = useState<'srs' | 'cram'>('srs');
  const [wordLimitMode, setWordLimitMode] = useState<'preset' | 'all' | 'custom'>('preset');
  const [presetLimit, setPresetLimit] = useState<number>(10);
  const [customLimit, setCustomLimit] = useState<string>('15');
  const [customLimitError, setCustomLimitError] = useState<string | null>(null);
  const [questionSelectionMode, setQuestionSelectionMode] = useState<'adaptive' | 'custom'>('adaptive');
  const [selectedQuestionTypes, setSelectedQuestionTypes] = useState<SrsQuestionType[]>([
    'en_to_vi',
    'vi_to_en',
    'context_to_word',
    'audio_to_word',
    'syn_ant',
    'word_to_usage',
  ]);
  const [startingSession, setStartingSession] = useState(false);

  // Step 3: Active Review Session state
  const [queue, setQueue] = useState<SessionQueueItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswer, setUserAnswer] = useState('');
  const [secondaryAnswer, setSecondaryAnswer] = useState('');
  const [showAudioMeaningHint, setShowAudioMeaningHint] = useState(false);
  const [playingAudioMode, setPlayingAudioMode] = useState<'normal' | 'slow' | null>(null);
  const playingAudioModeRef = useRef<'normal' | 'slow' | null>(null);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioTimeoutRef = useRef<any>(null);
  const autoPlayedQueueIdRef = useRef<string | null>(null);
  const answerAudioTimeoutRef = useRef<any>(null);

  // Sound effects & auto-pronunciation toggle (persisted in localStorage)
  const [soundEffectsEnabled, setSoundEffectsEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vcab_srs_sound_effects');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const toggleSoundEffects = () => {
    setSoundEffectsEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('vcab_srs_sound_effects', String(next));
      } catch {}
      return next;
    });
  };

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  // Evaluation result for the current submitted item
  const [currentEval, setCurrentEval] = useState<{
    isCorrect: boolean;
    feedbackVi: string;
    correctedSentence?: string;
    previousStage: number;
    newStage: number;
    intervalDays: number;
    nextReviewAt?: string;
    overridden?: boolean;
  } | null>(null);

  // History of reviewed words in the current session (displayed in Step 4)
  const [sessionHistory, setSessionHistory] = useState<Map<string, SessionHistoryItem>>(new Map());
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);

  // Historical review session currently opened for inspection on dashboard (step === 0)
  const [selectedHistorySession, setSelectedHistorySession] = useState<SrsSessionRecord | null>(null);
  const hasSavedSessionRef = useRef<boolean>(false);

  // Refs for GSAP Animations & input focus
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stepperLineFillRef = useRef<HTMLDivElement | null>(null);
  const primaryInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const customLimitInputRef = useRef<HTMLInputElement | null>(null);

  const onDueCountChangeRef = useRef(onDueCountChange);
  useEffect(() => {
    onDueCountChangeRef.current = onDueCountChange;
  }, [onDueCountChange]);

  const fetchSrsOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const res = await wordsApi.getSrsOverview();
      setOverview(res);
      if (onDueCountChangeRef.current) {
        onDueCountChangeRef.current(res.totalDueCount);
      }
    } catch (err) {
      console.error('Failed to load SRS overview', err);
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    fetchSrsOverview();
  }, [fetchSrsOverview]);

  // GSAP Animation for primary Step transitions (0 <-> 1 <-> 2 <-> 3 <-> 4) and Wizard Stepper connector
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(
        {
          normalMotion: '(prefers-reduced-motion: no-preference)',
          reducedMotion: '(prefers-reduced-motion: reduce)',
        },
        (context) => {
          const { reducedMotion } = context.conditions || {};
          if (reducedMotion) return;

          const tl = gsap.timeline({ defaults: { ease: 'power2.out', force3D: true, overwrite: 'auto' } });

          // Animate current step's main panel (GPU y + autoAlpha only; avoid scale on glass-panel)
          tl.fromTo(
            '.srs-stage-panel',
            { autoAlpha: 0, y: 12 },
            { autoAlpha: 1, y: 0, duration: 0.24, clearProps: 'transform' },
          );

          // Animate staggered inner items (cap at first 18 elements to preserve smooth 60fps)
          const staggerNodeList = containerRef.current?.querySelectorAll('.srs-stagger-item');
          const staggerItems = staggerNodeList ? Array.from(staggerNodeList).slice(0, 18) : [];
          if (staggerItems.length > 0) {
            tl.fromTo(
              staggerItems,
              { autoAlpha: 0, y: 10 },
              {
                autoAlpha: 1,
                y: 0,
                duration: 0.22,
                stagger: { each: 0.018, amount: 0.16 },
                ease: 'power2.out',
                clearProps: 'transform',
              },
              '-=0.16',
            );
          }

          // On Wizard Stepper steps (Step 1 or Step 2), animate connector line and active step node
          if (step === 1 || step === 2) {
            if (stepperLineFillRef.current) {
              gsap.to(stepperLineFillRef.current, {
                scaleX: step === 2 ? 1 : 0,
                transformOrigin: 'left center',
                duration: 0.32,
                ease: 'power2.inOut',
                force3D: true,
                overwrite: 'auto',
              });
            }

            gsap.fromTo(
              '.srs-active-step-node',
              { scale: 0.88 },
              { scale: 1, duration: 0.28, ease: 'back.out(1.8)', force3D: true, overwrite: 'auto' },
            );
          }
        },
      );
      return () => mm.revert();
    },
    { dependencies: [step, selectedHistorySession], scope: containerRef },
  );

  // GSAP Animation when enabling "Custom question types" mode in Step 2
  useGSAP(
    () => {
      if (step === 2 && questionSelectionMode === 'custom') {
        gsap.fromTo(
          '.srs-custom-question-card',
          { autoAlpha: 0, y: 8 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.2,
            stagger: { each: 0.02, amount: 0.12 },
            ease: 'power2.out',
            force3D: true,
            overwrite: 'auto',
            clearProps: 'transform',
          },
        );
      }
    },
    { dependencies: [step, questionSelectionMode], scope: containerRef },
  );

  // GSAP Animation when selecting "Custom" word limit button in Step 2
  useGSAP(
    () => {
      if (step === 2 && wordLimitMode === 'custom') {
        gsap.fromTo(
          '.srs-custom-limit-box',
          { autoAlpha: 0, x: -8 },
          {
            autoAlpha: 1,
            x: 0,
            duration: 0.2,
            ease: 'power2.out',
            force3D: true,
            overwrite: 'auto',
            clearProps: 'transform',
          },
        );
        customLimitInputRef.current?.focus();
      }
    },
    { dependencies: [step, wordLimitMode], scope: containerRef },
  );

  // GSAP Animation when custom word limit validation error appears
  useGSAP(
    () => {
      if (!customLimitError) return;
      gsap.fromTo(
        '.srs-limit-error-banner',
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
    },
    { dependencies: [customLimitError], scope: containerRef },
  );

  // GSAP Animation when switching questions or revealing word explanation after Submit in Step 3
  useGSAP(
    () => {
      if (step !== 3) return;
      if (isSubmitted) {
        gsap.fromTo(
          '.srs-word-info-reveal',
          { autoAlpha: 0, y: 12 },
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
      } else {
        gsap.fromTo(
          '.srs-question-box',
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
    },
    { dependencies: [step, currentIndex, isSubmitted], scope: containerRef },
  );

  // Compute available word counts for current topic selection
  const getAvailableCounts = useCallback(() => {
    if (!overview) return { due: 0, total: 0, newCount: 0 };
    if (isAllTopicsSelected) {
      return {
        due: overview.totalDueCount,
        total: overview.totalWords,
        newCount: overview.totalNewCount,
      };
    }
    const chosenStats = overview.topicStats.filter((ts) => selectedTopicIds.includes(ts.topicId));
    const due = chosenStats.reduce((sum, item) => sum + item.dueCount, 0);
    const total = chosenStats.reduce((sum, item) => sum + item.totalCount, 0);
    const newCount = chosenStats.reduce((sum, item) => sum + item.newCount, 0);
    return { due, total, newCount };
  }, [overview, isAllTopicsSelected, selectedTopicIds]);

  const availableCounts = getAvailableCounts();
  const maxPoolCount = studyMode === 'srs' ? availableCounts.due : availableCounts.total;

  const getEffectiveWordLimit = (): number => {
    if (wordLimitMode === 'all') return 0;
    if (wordLimitMode === 'custom') {
      const parsed = parseInt(customLimit, 10);
      return parsed && parsed > 0 ? parsed : 10;
    }
    return presetLimit;
  };

  // Reset all user words back to Day 0
  const handleConfirmResetSrs = async () => {
    setIsResetting(true);
    setResetError(null);
    try {
      const res = await wordsApi.resetSrsProgress();
      setIsResetDialogOpen(false);
      await fetchSrsOverview();
      onWordUpdated();
      showToast({
        type: 'success',
        title: 'Đã reset tiến độ',
        message: `Đã đưa toàn bộ ${res.resetCount} từ vựng về mốc 0 ngày.`,
      });
    } catch (err: any) {
      setResetError(err.message || 'Không thể reset tiến độ lúc này.');
    } finally {
      setIsResetting(false);
    }
  };

  const handleToggleTopic = (topicId: string) => {
    if (isAllTopicsSelected) {
      setIsAllTopicsSelected(false);
      setSelectedTopicIds([topicId]);
      return;
    }
    if (selectedTopicIds.includes(topicId)) {
      const next = selectedTopicIds.filter((id) => id !== topicId);
      setSelectedTopicIds(next);
    } else {
      setSelectedTopicIds([...selectedTopicIds, topicId]);
    }
  };

  const handleSelectAllTopics = () => {
    setIsAllTopicsSelected(true);
    setSelectedTopicIds([]);
  };

  const handleToggleQuestionType = (qType: SrsQuestionType) => {
    if (selectedQuestionTypes.includes(qType)) {
      if (selectedQuestionTypes.length <= 1) {
        showToast({
          type: 'warning',
          title: 'Tối thiểu 1 kiểu câu hỏi',
          message: 'Vui lòng giữ lại ít nhất 1 kiểu câu hỏi cho phiên ôn tập.',
        });
        return;
      }
      setSelectedQuestionTypes(selectedQuestionTypes.filter((t) => t !== qType));
    } else {
      setSelectedQuestionTypes([...selectedQuestionTypes, qType]);
    }
  };

  // Start review session (Transition from Step 2 -> Step 3)
  const handleStartSession = async () => {
    if (!isAllTopicsSelected && selectedTopicIds.length === 0) {
      showToast({
        type: 'warning',
        title: 'Chưa chọn chủ đề',
        message: 'Vui lòng chọn ít nhất 1 chủ đề hoặc chọn Tất cả chủ đề.',
      });
      return;
    }

    // Validate custom word count when in Custom limit mode
    if (wordLimitMode === 'custom') {
      const parsedLimit = parseInt(customLimit.trim(), 10);
      const scopeLabel = isAllTopicsSelected ? 'kho từ vựng' : 'chủ đề đã chọn';
      const totalWords = availableCounts.total;
      const dueWords = availableCounts.due;

      const triggerInputShake = () => {
        if (customLimitInputRef.current) {
          gsap.fromTo(
            customLimitInputRef.current,
            { x: -5 },
            {
              x: 5,
              duration: 0.08,
              repeat: 3,
              yoyo: true,
              ease: 'power2.inOut',
              clearProps: 'transform',
            },
          );
          customLimitInputRef.current.focus();
        }
      };

      if (!parsedLimit || isNaN(parsedLimit) || parsedLimit <= 0) {
        const errorMsg = 'Vui lòng nhập số lượng từ học hợp lệ (lớn hơn 0).';
        setCustomLimitError(errorMsg);
        showToast({
          type: 'warning',
          title: 'Số lượng từ không hợp lệ',
          message: errorMsg,
        });
        triggerInputShake();
        return;
      }

      if (parsedLimit > totalWords) {
        const errorMsg = `Số lượng từ tùy chỉnh (${parsedLimit} từ) vượt quá tổng số từ trong ${scopeLabel} (${totalWords} từ). Vui lòng nhập tối đa ${totalWords} từ.`;
        setCustomLimitError(errorMsg);
        showToast({
          type: 'warning',
          title: 'Vượt quá số từ trong kho / chủ đề',
          message: errorMsg,
        });
        triggerInputShake();
        return;
      }

      if (studyMode === 'srs' && dueWords > 0 && parsedLimit > dueWords) {
        const errorMsg = `Số lượng từ tùy chỉnh (${parsedLimit} từ) vượt quá số từ cần ôn hôm nay (${dueWords} từ) trong ${scopeLabel}. Vui lòng nhập tối đa ${dueWords} từ hoặc chuyển sang chế độ "Luyện tập tự do" để học toàn bộ.`;
        setCustomLimitError(errorMsg);
        showToast({
          type: 'warning',
          title: 'Vượt quá số từ cần ôn hôm nay',
          message: errorMsg,
        });
        triggerInputShake();
        return;
      }

      setCustomLimitError(null);
    }

    setStartingSession(true);
    try {
      const topicIdsParam = isAllTopicsSelected ? 'all' : selectedTopicIds.join(',');
      const limitParam = getEffectiveWordLimit();

      let res = await wordsApi.getSrsOverview({
        topicIds: topicIdsParam,
        mode: studyMode,
        limit: limitParam,
      });

      if (res.sessionWords.length === 0 && studyMode === 'srs') {
        res = await wordsApi.getSrsOverview({
          topicIds: topicIdsParam,
          mode: 'cram',
          limit: limitParam,
        });
        if (res.sessionWords.length > 0) {
          showToast({
            type: 'info',
            title: 'Đã hoàn thành lịch hôm nay',
            message: 'Không còn từ đến hạn, hệ thống chuyển sang ôn tập mở rộng cho chủ đề đã chọn.',
          });
        }
      }

      if (res.sessionWords.length === 0) {
        showToast({
          type: 'warning',
          title: 'Chưa có từ vựng',
          message: 'Không tìm thấy từ vựng nào trong phạm vi đã chọn. Hãy thêm từ vựng mới trước nhé!',
        });
        return;
      }

      const initialQueue: SessionQueueItem[] = res.sessionWords.map((w, idx) => ({
        queueId: `${w.id}-init-${idx}`,
        word: w,
        questionType: pickQuestionTypeForWord(w, questionSelectionMode, selectedQuestionTypes, idx),
        isRetry: false,
        attemptCount: 1,
        selectedExample: pickRandomExampleForWord(w),
      }));

      setQueue(initialQueue);
      setCurrentIndex(0);
      setUserAnswer('');
      setSecondaryAnswer('');
      setIsSubmitted(false);
      setCurrentEval(null);
      setSessionHistory(new Map());
      setCorrectCount(0);
      setWrongCount(0);
      setShowAudioMeaningHint(false);
      hasSavedSessionRef.current = false;
      setSelectedHistorySession(null);
      setStep(3);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Lỗi khởi tạo phiên học',
        message: err.message || 'Không thể tải danh sách từ vựng ôn tập.',
      });
    } finally {
      setStartingSession(false);
    }
  };

  const currentItem: SessionQueueItem | undefined = queue[currentIndex];

  // Random example picked from the word's example list for English -> Vietnamese prompts (kept stable for the queueId)
  const randomEnToViExample = useMemo(() => {
    if (!currentItem || currentItem.questionType !== 'en_to_vi') return null;
    if (currentItem.selectedExample !== undefined) {
      return currentItem.selectedExample;
    }
    return pickRandomExampleForWord(currentItem.word);
  }, [
    currentItem?.queueId,
    currentItem?.questionType,
    currentItem?.word,
    currentItem?.selectedExample,
  ]);

  const stopAllAudio = useCallback(() => {
    stopVictorySound();
    if (answerAudioTimeoutRef.current) {
      clearTimeout(answerAudioTimeoutRef.current);
      answerAudioTimeoutRef.current = null;
    }
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current.currentTime = 0;
      currentAudioRef.current.onended = null;
      currentAudioRef.current.onerror = null;
      currentAudioRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioTimeoutRef.current) {
      clearTimeout(audioTimeoutRef.current);
      audioTimeoutRef.current = null;
    }
    playingAudioModeRef.current = null;
    setPlayingAudioMode(null);
  }, []);

  const speakWithSynthesis = useCallback((text: string, rate = 0.95, onEnd?: () => void) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = rate;
      utterance.onend = () => {
        if (onEnd) onEnd();
      };
      utterance.onerror = () => {
        if (onEnd) onEnd();
      };
      window.speechSynthesis.speak(utterance);
    } else {
      if (onEnd) onEnd();
    }
  }, []);

  const playWordAudio = useCallback(
    (wordObj: Word, rate = 0.95, mode: 'normal' | 'slow' = 'normal', force = false) => {
      // If force = true (e.g. after answering), interrupt any previous audio immediately
      if (force) {
        if (currentAudioRef.current) {
          currentAudioRef.current.pause();
          currentAudioRef.current = null;
        }
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
        if (audioTimeoutRef.current) {
          clearTimeout(audioTimeoutRef.current);
          audioTimeoutRef.current = null;
        }
        playingAudioModeRef.current = null;
        setPlayingAudioMode(null);
      } else if (playingAudioModeRef.current !== null) {
        // If not forced and audio is already playing, block to prevent rapid double-play
        return;
      }

      // Cancel any in-progress audio or speech synthesis before playing
      if (currentAudioRef.current) {
        currentAudioRef.current.pause();
        currentAudioRef.current = null;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (audioTimeoutRef.current) {
        clearTimeout(audioTimeoutRef.current);
      }

      playingAudioModeRef.current = mode;
      setPlayingAudioMode(mode);

      // Safety timeout (5s) in case the browser fails to fire onended
      audioTimeoutRef.current = setTimeout(() => {
        playingAudioModeRef.current = null;
        setPlayingAudioMode(null);
        currentAudioRef.current = null;
      }, 5000);

      const onAudioFinished = () => {
        if (audioTimeoutRef.current) {
          clearTimeout(audioTimeoutRef.current);
          audioTimeoutRef.current = null;
        }
        playingAudioModeRef.current = null;
        setPlayingAudioMode(null);
        currentAudioRef.current = null;
      };

      if (wordObj.audioUrl && rate >= 0.9) {
        try {
          const audio = new Audio(wordObj.audioUrl);
          currentAudioRef.current = audio;
          audio.onended = onAudioFinished;
          audio.onerror = () => {
            speakWithSynthesis(wordObj.word, rate, onAudioFinished);
          };
          audio.play().catch(() => {
            speakWithSynthesis(wordObj.word, rate, onAudioFinished);
          });
        } catch {
          speakWithSynthesis(wordObj.word, rate, onAudioFinished);
        }
      } else {
        speakWithSynthesis(wordObj.word, rate, onAudioFinished);
      }
    },
    [speakWithSynthesis],
  );

  // Stop all audio when changing question, changing step, or unmounting
  useEffect(() => {
    return () => {
      stopAllAudio();
    };
  }, [step, currentItem?.queueId, stopAllAudio]);

  useEffect(() => {
    if (step === 3 && currentItem && !isSubmitted) {
      const timer = setTimeout(() => {
        primaryInputRef.current?.focus();
      }, 80);

      // Auto-play audio upon entering a new question:
      // Applies to: 1) Audio -> Word, and 2) English -> Vietnamese (recall Vietnamese meaning from English word)
      if (
        (currentItem.questionType === 'audio_to_word' || currentItem.questionType === 'en_to_vi') &&
        autoPlayedQueueIdRef.current !== currentItem.queueId
      ) {
        autoPlayedQueueIdRef.current = currentItem.queueId;
        const audioTimer = setTimeout(() => {
          if (soundEffectsEnabled || currentItem.questionType === 'audio_to_word') {
            playWordAudio(currentItem.word, 0.95, 'normal');
          }
        }, 120);

        return () => {
          clearTimeout(timer);
          clearTimeout(audioTimer);
        };
      }

      return () => {
        clearTimeout(timer);
      };
    }
  }, [step, currentItem?.queueId, currentItem?.questionType, currentItem?.word, isSubmitted, playWordAudio, soundEffectsEnabled]);

  // Auto-play victory sound upon completing an SRS review session (step === 4)
  useEffect(() => {
    if (step === 4 && soundEffectsEnabled) {
      playVictorySound(0.5);
    }
    return () => {
      stopVictorySound();
    };
  }, [step, soundEffectsEnabled]);

  // Grade answer when user submits (or presses Enter)
  const handleSubmitAnswer = async (e?: React.FormEvent, giveUp = false) => {
    if (e) e.preventDefault();
    if (!currentItem || isSubmitting || isSubmitted) return;

    const { word, questionType } = currentItem;
    const trimmedPrimary = userAnswer.trim();
    const trimmedSecondary = secondaryAnswer.trim();

    if (!giveUp && !trimmedPrimary && !trimmedSecondary) {
      showToast({
        type: 'warning',
        title: 'Chưa nhập đáp án',
        message: 'Hãy gõ câu trả lời của bạn hoặc bấm "Chưa nhớ / Xem đáp án".',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      let isCorrect = false;
      let feedbackVi = '';
      let correctedSentence: string | undefined;

      if (giveUp) {
        isCorrect = false;
        feedbackVi = '';
      } else if (questionType === 'vi_to_en' || questionType === 'audio_to_word') {
        const cleanUser = trimmedPrimary.toLowerCase().replace(/[.,!?]/g, '').trim();
        const cleanTarget = word.word.trim().toLowerCase();
        isCorrect = cleanUser === cleanTarget;
      } else if (questionType === 'context_to_word') {
        const exampleSentence =
          word.example ||
          (Array.isArray(word.meanings) && word.meanings.find((m) => m.example)?.example) ||
          '';
        const { matchedToken } = maskWordInSentence(exampleSentence, word.word);
        const cleanUser = trimmedPrimary.toLowerCase().replace(/[.,!?]/g, '').trim();
        const cleanTarget = word.word.trim().toLowerCase();
        const cleanMatched = matchedToken.trim().toLowerCase();

        isCorrect = cleanUser === cleanTarget || cleanUser === cleanMatched;
      } else {
        const evalRes = await wordsApi.evaluateSrsAnswer({
          wordId: word.id,
          questionType,
          userAnswer: trimmedPrimary,
          secondaryAnswer: trimmedSecondary,
        });
        isCorrect = evalRes.isCorrect;
        feedbackVi = evalRes.feedbackVi;
        correctedSentence = evalRes.correctedSentence;
      }

      let previousStage = word.srsStage ?? 0;
      let newStage = previousStage;
      let intervalDays: number = SRS_STAGE_DAYS[newStage] ?? 0;
      let nextReviewAt = word.nextReviewAt;
      let updatedWordObj = word;

      if (!currentItem.isRetry) {
        const srsRes = await wordsApi.submitSrsReview(word.id, isCorrect);
        previousStage = srsRes.previousStage;
        newStage = srsRes.newStage;
        intervalDays = srsRes.intervalDays;
        nextReviewAt = srsRes.nextReviewAt;
        updatedWordObj = srsRes.word;

        setSessionHistory((prev) => {
          const next = new Map(prev);
          next.set(word.id, {
            word: updatedWordObj,
            questionType,
            userAnswerDisplay: giveUp
              ? '(Bỏ qua)'
              : trimmedSecondary
              ? `${trimmedPrimary} / ${trimmedSecondary}`
              : trimmedPrimary,
            isCorrectFirstTry: isCorrect,
            previousStage,
            newStage,
            intervalDays,
            nextReviewAt,
          });
          return next;
        });

        onWordUpdated();
      }

      if (isCorrect) {
        setCorrectCount((c) => c + 1);
        if (soundEffectsEnabled) {
          playCorrectSound();
        }
      } else {
        setWrongCount((c) => c + 1);
        if (soundEffectsEnabled) {
          playIncorrectSound();
        }
        const retryQuestionType: SrsQuestionType =
          questionType === 'en_to_vi' ? 'vi_to_en' : 'vi_to_en';
        setQueue((prev) => [
          ...prev,
          {
            queueId: `${word.id}-retry-${Date.now()}`,
            word: updatedWordObj,
            questionType: retryQuestionType,
            isRetry: true,
            attemptCount: currentItem.attemptCount + 1,
          },
        ]);
      }

      setCurrentEval({
        isCorrect,
        feedbackVi,
        correctedSentence,
        previousStage,
        newStage,
        intervalDays,
        nextReviewAt,
        overridden: false,
      });
      setIsSubmitted(true);

      // Auto-play target word pronunciation shortly after the correct/incorrect sound effect (~380ms)
      if (soundEffectsEnabled) {
        if (answerAudioTimeoutRef.current) {
          clearTimeout(answerAudioTimeoutRef.current);
        }
        answerAudioTimeoutRef.current = setTimeout(() => {
          playWordAudio(updatedWordObj || word, 0.95, 'normal', true);
        }, 380);
      }
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Lỗi khi kiểm tra đáp án',
        message: err.message || 'Vui lòng thử lại.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Allow learner to confirm "Mark as Correct (Override)" via ConfirmDialog
  const handleConfirmOverrideCorrect = async () => {
    if (!currentItem || !currentEval || currentEval.isCorrect || currentEval.overridden) return;
    setIsOverriding(true);
    try {
      const { word } = currentItem;
      let newStage = Math.min(currentEval.previousStage + 1, 6);
      let intervalDays: number = SRS_STAGE_DAYS[newStage] ?? 0;
      let nextReviewAt = currentEval.nextReviewAt;
      let updatedWordObj = word;

      if (!currentItem.isRetry) {
        const srsRes = await wordsApi.submitSrsReview(
          word.id,
          true,
          currentEval.previousStage,
        );
        newStage = srsRes.newStage;
        intervalDays = srsRes.intervalDays;
        nextReviewAt = srsRes.nextReviewAt;
        updatedWordObj = srsRes.word;

        setSessionHistory((prev) => {
          const next = new Map(prev);
          const existing = next.get(word.id);
          next.set(word.id, {
            word: updatedWordObj,
            questionType: currentItem.questionType,
            userAnswerDisplay: existing?.userAnswerDisplay || userAnswer,
            isCorrectFirstTry: true,
            previousStage: currentEval.previousStage,
            newStage,
            intervalDays,
            nextReviewAt,
          });
          return next;
        });

        onWordUpdated();
      }

      setQueue((prev) => {
        const lastIdx = prev.length - 1;
        if (lastIdx > currentIndex && prev[lastIdx].word.id === word.id && prev[lastIdx].isRetry) {
          return prev.slice(0, lastIdx);
        }
        return prev;
      });

      setWrongCount((w) => Math.max(0, w - 1));
      setCorrectCount((c) => c + 1);

      setCurrentEval({
        ...currentEval,
        isCorrect: true,
        newStage,
        intervalDays,
        nextReviewAt,
        overridden: true,
      });
      setIsOverrideDialogOpen(false);

      if (soundEffectsEnabled) {
        playCorrectSound();
        if (answerAudioTimeoutRef.current) {
          clearTimeout(answerAudioTimeoutRef.current);
        }
        answerAudioTimeoutRef.current = setTimeout(() => {
          playWordAudio(updatedWordObj || word, 0.95, 'normal', true);
        }, 350);
      }
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Không thể cập nhật trạng thái',
        message: err.message || 'Vui lòng thử lại.',
      });
    } finally {
      setIsOverriding(false);
    }
  };

  // Undo "Mark as Correct" action and revert status back to "Incorrect"
  const handleUndoOverrideCorrect = async () => {
    if (!currentItem || !currentEval || !currentEval.overridden) return;
    setIsOverriding(true);
    try {
      const { word } = currentItem;
      let newStage = currentEval.previousStage <= 2 ? 0 : currentEval.previousStage - 2;
      let intervalDays: number = SRS_STAGE_DAYS[newStage] ?? 0;
      let nextReviewAt = currentEval.nextReviewAt;
      let updatedWordObj = word;

      if (!currentItem.isRetry) {
        const srsRes = await wordsApi.submitSrsReview(
          word.id,
          false,
          currentEval.previousStage,
        );
        newStage = srsRes.newStage;
        intervalDays = srsRes.intervalDays;
        nextReviewAt = srsRes.nextReviewAt;
        updatedWordObj = srsRes.word;

        setSessionHistory((prev) => {
          const next = new Map(prev);
          const existing = next.get(word.id);
          next.set(word.id, {
            word: updatedWordObj,
            questionType: currentItem.questionType,
            userAnswerDisplay: existing?.userAnswerDisplay || userAnswer,
            isCorrectFirstTry: false,
            previousStage: currentEval.previousStage,
            newStage,
            intervalDays,
            nextReviewAt,
          });
          return next;
        });

        onWordUpdated();
      }

      const retryQuestionType: SrsQuestionType = 'vi_to_en';
      setQueue((prev) => [
        ...prev,
        {
          queueId: `${word.id}-retry-${Date.now()}`,
          word: updatedWordObj,
          questionType: retryQuestionType,
          isRetry: true,
          attemptCount: currentItem.attemptCount + 1,
        },
      ]);

      setCorrectCount((c) => Math.max(0, c - 1));
      setWrongCount((w) => w + 1);

      setCurrentEval({
        ...currentEval,
        isCorrect: false,
        newStage,
        intervalDays,
        nextReviewAt,
        overridden: false,
      });

      showToast({
        type: 'info',
        title: 'Đã hoàn tác',
        message: `Đã trả trạng thái từ "${word.word}" về Chưa chính xác.`,
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Không thể hoàn tác',
        message: err.message || 'Vui lòng thử lại.',
      });
    } finally {
      setIsOverriding(false);
    }
  };

  const getSessionTopicLabel = useCallback(() => {
    if (isAllTopicsSelected) return 'Tất cả chủ đề';
    if (!overview) return 'Chủ đề đã chọn';
    const names = overview.topicStats
      .filter((ts) => selectedTopicIds.includes(ts.topicId))
      .map((ts) => ts.topicName);
    return names.length > 0 ? names.join(', ') : 'Tất cả chủ đề';
  }, [isAllTopicsSelected, overview, selectedTopicIds]);

  const finishAndSaveSession = useCallback(async () => {
    setIsOverrideDialogOpen(false);
    const historyItems = Array.from(sessionHistory.values());
    if (historyItems.length > 0 && !hasSavedSessionRef.current) {
      hasSavedSessionRef.current = true;
      const itemsPayload: SrsSessionHistoryWordItem[] = historyItems.map((h) => ({
        wordId: h.word.id,
        word: h.word.word,
        phonetic: h.word.phonetic,
        audioUrl: h.word.audioUrl,
        meaningVi: h.word.meaningVi,
        previousStage: h.previousStage,
        newStage: h.newStage,
        isCorrectFirstTry: h.isCorrectFirstTry,
      }));
      try {
        await wordsApi.saveSrsSession({
          topicLabel: getSessionTopicLabel(),
          totalWords: itemsPayload.length,
          firstTryCorrectCount: itemsPayload.filter((i) => i.isCorrectFirstTry).length,
          totalAttempts: correctCount + wrongCount,
          items: itemsPayload,
        });
      } catch (err) {
        console.error('Failed to save SRS session history:', err);
      }
    }
    fetchSrsOverview();
    setStep(4);
  }, [sessionHistory, getSessionTopicLabel, correctCount, wrongCount, fetchSrsOverview]);

  const handleNextQuestion = () => {
    setIsOverrideDialogOpen(false);
    if (currentIndex + 1 < queue.length) {
      setCurrentIndex((i) => i + 1);
      setUserAnswer('');
      setSecondaryAnswer('');
      setIsSubmitted(false);
      setCurrentEval(null);
      setShowAudioMeaningHint(false);
    } else {
      finishAndSaveSession();
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        step === 3 &&
        isSubmitted &&
        !isOverrideDialogOpen &&
        e.key === 'Enter' &&
        !e.shiftKey
      ) {
        e.preventDefault();
        handleNextQuestion();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step, isSubmitted, isOverrideDialogOpen, currentIndex, queue.length]);

  const formatSessionDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');
      return `${day}/${month}/${year} - ${hours}:${minutes}`;
    } catch {
      return dateStr;
    }
  };

  // Render historical review session detail (mirrors Session Summary layout)
  const renderHistorySessionDetail = (session: SrsSessionRecord) => {
    const totalUniqueWords = session.totalWords || session.items.length;
    const firstTryCorrectCount = session.firstTryCorrectCount;
    const accuracyPercent =
      totalUniqueWords > 0 ? Math.round((firstTryCorrectCount / totalUniqueWords) * 100) : 100;

    return (
      <div className="srs-stage-panel flex-1 min-h-0 glass-panel rounded-3xl p-6 sm:p-8 border border-white/60 dark:border-white/10 shadow-lg backdrop-blur-xl flex flex-col justify-between gap-5 overflow-hidden">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200/60 dark:border-zinc-800">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-500/30 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Kết quả phiên ôn tập
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Ngày ôn: <strong>{formatSessionDate(session.createdAt)}</strong> • Chủ đề:{' '}
                <strong>{session.topicLabel}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSelectedHistorySession(null);
                setStep(1);
              }}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Học phiên mới</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedHistorySession(null)}
              className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-md shadow-sky-500/20 flex items-center gap-2 cursor-pointer transition-all"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại</span>
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto pr-1.5 custom-scrollbar space-y-5">
          {/* Quick statistics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="srs-stagger-item p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/50">
              <div className="text-xs text-slate-500 dark:text-zinc-400">Số từ đã hoàn thành</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {totalUniqueWords} từ
              </div>
            </div>
            <div className="srs-stagger-item p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50">
              <div className="text-xs text-slate-500 dark:text-zinc-400">Tỷ lệ nhớ ngay lần đầu</div>
              <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                {accuracyPercent}%
              </div>
            </div>
            <div className="srs-stagger-item p-4 rounded-2xl bg-slate-100/80 dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800">
              <div className="text-xs text-slate-500 dark:text-zinc-400">Tổng số lượt trả lời</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {session.totalAttempts || totalUniqueWords} lượt
              </div>
            </div>
          </div>

          {/* Reviewed words list and updated SRS intervals */}
          {session.items && session.items.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Danh sách từ vựng trong phiên
              </h4>
              <div className="divide-y divide-slate-200/60 dark:divide-zinc-800 rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60 overflow-hidden">
                {session.items.map((item, idx) => (
                  <div
                    key={`${item.wordId}-${idx}`}
                    className="srs-stagger-item p-3.5 px-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <AudioButton word={item.word} audioUrl={item.audioUrl} size="sm" />
                      <div>
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {item.word}
                        </span>
                        <span className="text-slate-500 dark:text-zinc-400 ml-2">
                          — {item.meaningVi}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-semibold ${
                          item.isCorrectFirstTry
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {SRS_STAGE_DAYS[item.previousStage] ?? 0} ngày →{' '}
                        {SRS_STAGE_DAYS[item.newStage] ?? 0} ngày
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  // 1. Render Spaced Repetition Main Dashboard (step === 0): Progress Panel + Session History cards
  const renderDashboardProgress = () => {
    if (selectedHistorySession) {
      return renderHistorySessionDetail(selectedHistorySession);
    }

    const stageDist =
      overview?.stageDistribution ||
      SRS_STAGE_DAYS.map((d, i) => ({ stage: i, intervalDays: d, count: 0 }));
    const sessions = overview?.sessions || [];

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-hidden">
        {/* Progress Overview Card */}
        <div className="srs-stage-panel shrink-0 glass-panel rounded-3xl p-5 sm:p-6 border border-white/60 dark:border-white/10 shadow-xl backdrop-blur-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-sky-500/15 border border-sky-500/30 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <Calendar className="w-4 h-4" />
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                Tiến độ
              </h2>
            </div>

            <div className="flex items-center gap-2.5">
              {loadingOverview ? (
                <div className="h-7 w-28 rounded-full bg-slate-200/80 dark:bg-zinc-800 animate-pulse" />
              ) : (
                <span className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                  Cần ôn: {overview?.totalDueCount ?? 0} / {overview?.totalWords ?? 0}
                </span>
              )}
            </div>
          </div>

          {/* 7 Interval Stage Cards: 0, 1, 3, 7, 14, 30, 60 days */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {loadingOverview
              ? SRS_STAGE_DAYS.map((days, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl border border-slate-200/70 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/40 animate-pulse"
                  >
                    <div className="h-3.5 w-14 rounded-md bg-slate-200/90 dark:bg-zinc-800" />
                    <div className="mt-2.5 flex items-baseline justify-between">
                      <div className="h-7 w-10 rounded-lg bg-slate-200/90 dark:bg-zinc-800" />
                      <div className="h-3 w-5 rounded-md bg-slate-200/70 dark:bg-zinc-800/70" />
                    </div>
                  </div>
                ))
              : stageDist.map((item) => {
                  const isMastered = item.intervalDays >= 30;
                  return (
                    <div
                      key={item.stage}
                      className={`srs-stagger-item p-3.5 rounded-2xl border transition-all ${
                        isMastered
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/50'
                          : item.stage === 0
                          ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/50'
                          : 'bg-white/60 dark:bg-zinc-900/60 border-slate-200/70 dark:border-zinc-800'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-600 dark:text-zinc-300">
                        {item.intervalDays} ngày
                      </div>
                      <div className="mt-1.5 flex items-baseline justify-between">
                        <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                          {item.count}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-zinc-400">từ</span>
                      </div>
                    </div>
                  );
                })}
          </div>

          {/* Progress card footer: Reset intervals on the left, Start review on the right */}
          <div className="pt-3 border-t border-slate-200/60 dark:border-zinc-800/80 flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={loadingOverview || !overview || overview.totalWords === 0}
              onClick={() => {
                setResetError(null);
                setIsResetDialogOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800/80 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-600 dark:text-zinc-300 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200/80 dark:border-zinc-700 hover:border-rose-300 dark:hover:border-rose-800/60 text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset ngày ôn</span>
            </button>

            <button
              type="button"
              disabled={loadingOverview}
              onClick={() => setStep(1)}
              className="px-6 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 active:scale-95 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-sky-500/25 flex items-center gap-2 cursor-pointer transition-all"
            >
              <span>Bắt đầu ôn</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Review Session History Panel (Full-width cards showing review date, topic, and reviewed word count) */}
        <div className="srs-stage-panel flex-1 min-h-0 glass-panel rounded-3xl p-5 sm:p-6 border border-white/60 dark:border-white/10 shadow-xl backdrop-blur-2xl flex flex-col gap-3.5 overflow-hidden">
          <div className="shrink-0 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-2xl bg-sky-500/15 border border-sky-500/30 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <History className="w-4 h-4" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">
                Lịch sử các lần ôn
              </h3>
            </div>
            {loadingOverview ? (
              <div className="h-5 w-16 rounded-full bg-slate-200/80 dark:bg-zinc-800 animate-pulse" />
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-700">
                {sessions.length} phiên
              </span>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto pr-1.5 custom-scrollbar space-y-2.5">
            {loadingOverview ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="w-full p-3.5 sm:px-5 rounded-2xl bg-white/60 dark:bg-zinc-900/50 border border-slate-200/70 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-3 animate-pulse"
                >
                  <div className="flex flex-wrap items-center gap-3 sm:gap-6 min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="h-3.5 w-14 rounded-md bg-slate-200/80 dark:bg-zinc-800" />
                      <div className="h-4 w-32 rounded-md bg-slate-200 dark:bg-zinc-700/80" />
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-3.5 w-12 rounded-md bg-slate-200/80 dark:bg-zinc-800" />
                      <div className="h-5 w-36 sm:w-48 rounded-lg bg-sky-500/10 dark:bg-sky-900/30 border border-sky-500/15" />
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 ml-auto">
                    <div className="h-6 w-24 rounded-xl bg-slate-200/90 dark:bg-zinc-800" />
                    <div className="h-4 w-4 rounded-md bg-slate-200/80 dark:bg-zinc-800" />
                  </div>
                </div>
              ))
            ) : sessions.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 dark:text-zinc-500">
                Chưa có lịch sử phiên ôn tập nào. Hãy bấm &ldquo;Bắt đầu ôn&rdquo; để thực hiện phiên học đầu tiên!
              </div>
            ) : (
              sessions.map((session) => (
                <div
                  key={session.id}
                  onClick={() => setSelectedHistorySession(session)}
                  className="srs-stagger-item w-full p-3.5 sm:px-5 rounded-2xl bg-white/70 dark:bg-zinc-900/60 hover:bg-white dark:hover:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 hover:border-sky-400/60 dark:hover:border-sky-500/50 transition-all cursor-pointer flex flex-wrap items-center justify-between gap-3 group shadow-2xs"
                >
                  <div className="flex flex-wrap items-center gap-3 sm:gap-6 min-w-0">
                    {/* Review Date */}
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-400 dark:text-zinc-500 font-medium">Ngày ôn:</span>
                      <span className="font-bold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatSessionDate(session.createdAt)}
                      </span>
                    </div>

                    {/* Reviewed Topic */}
                    <div className="flex items-center gap-2 text-xs min-w-0">
                      <span className="text-slate-400 dark:text-zinc-500 font-medium shrink-0">
                        Chủ đề:
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/50 font-semibold truncate max-w-[260px] sm:max-w-[380px]">
                        {session.topicLabel}
                      </span>
                    </div>
                  </div>

                  {/* Reviewed word count + View detail chevron */}
                  <div className="flex items-center gap-2.5 shrink-0 ml-auto">
                    <span className="px-3 py-1 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200 text-xs font-bold border border-slate-200/80 dark:border-zinc-700">
                      Đã ôn: {session.totalWords} từ
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-sky-500 group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  };

  // 2. Render Wizard Stepper (Shown on Step 1 and Step 2: two circular nodes joined by a progress line)
  const renderWizardStepper = () => {
    const steps = [
      { num: 1, title: 'Chọn chủ đề' },
      { num: 2, title: 'Cấu hình phiên' },
    ];

    return (
      <div className="shrink-0 glass-panel rounded-2xl py-4 px-6 border border-white/60 dark:border-white/10 shadow-sm backdrop-blur-xl">
        <div className="max-w-xs mx-auto flex items-start justify-between relative">
          {/* Connector line between the 2 nodes */}
          <div className="absolute top-4 left-10 right-10 h-0.5 bg-slate-200 dark:bg-zinc-800 -z-0 overflow-hidden rounded-full">
            <div
              ref={stepperLineFillRef}
              className="w-full h-full bg-sky-500 origin-left"
              style={{ transform: `scaleX(${step === 2 ? 1 : 0})` }}
            />
          </div>

          {steps.map((s) => {
            const isActive = step === s.num;
            const isCompleted = step > s.num;
            return (
              <div
                key={s.num}
                onClick={() => {
                  if (s.num < step) {
                    setStep(s.num as 1 | 2);
                  }
                }}
                className={`relative z-10 flex flex-col items-center gap-1.5 ${
                  isCompleted ? 'cursor-pointer' : ''
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors border-2 ${
                    isActive
                      ? 'srs-active-step-node bg-sky-600 border-sky-400 text-white shadow-md shadow-sky-500/30'
                      : isCompleted
                      ? 'bg-emerald-600 border-emerald-400 text-white'
                      : 'bg-white dark:bg-zinc-900 border-slate-300 dark:border-zinc-700 text-slate-400 dark:text-zinc-500'
                  }`}
                >
                  {isCompleted ? <Check className="w-4 h-4" strokeWidth={2.5} /> : s.num}
                </div>
                <span
                  className={`text-xs font-bold whitespace-nowrap transition-colors ${
                    isActive
                      ? 'text-sky-700 dark:text-sky-300'
                      : isCompleted
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-zinc-500'
                  }`}
                >
                  {s.title}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // 3. Render Step 1: Select Topics (Internal vertical scroll, avoids full-page scroll)
  const renderStep1SelectTopics = () => {
    return (
      <div className="srs-stage-panel flex-1 min-h-0 glass-panel rounded-3xl p-5 sm:p-6 border border-white/60 dark:border-white/10 shadow-md backdrop-blur-xl flex flex-col gap-4 overflow-hidden">
        {/* Top toolbar: Select All Topics button */}
        <div className="shrink-0 flex items-center justify-end">
          <button
            type="button"
            onClick={handleSelectAllTopics}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 border ${
              isAllTopicsSelected
                ? 'bg-sky-600 text-white border-sky-500 shadow-sm shadow-sky-500/25'
                : 'bg-white/70 dark:bg-zinc-900/70 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-800 hover:border-sky-400'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Chọn tất cả chủ đề</span>
          </button>
        </div>

        {/* Topic list container with internal vertical scroll */}
        <div className="flex-1 min-h-0 overflow-y-auto pr-1.5 custom-scrollbar">
          {loadingOverview ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pb-1">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 bg-white/60 dark:bg-zinc-900/50 flex flex-col justify-between animate-pulse"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-4 w-32 rounded-md bg-slate-200/90 dark:bg-zinc-800" />
                      <div className="w-5 h-5 rounded-full bg-slate-200/80 dark:bg-zinc-800 shrink-0" />
                    </div>
                    <div className="mt-2.5 space-y-1.5">
                      <div className="h-3 w-full rounded-md bg-slate-200/70 dark:bg-zinc-800/70" />
                      <div className="h-3 w-2/3 rounded-md bg-slate-200/70 dark:bg-zinc-800/70" />
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-zinc-800/80 flex items-center justify-between">
                    <div className="h-3.5 w-24 rounded-md bg-slate-200/80 dark:bg-zinc-800" />
                  </div>
                </div>
              ))}
            </div>
          ) : !overview || overview.totalWords === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                Kho từ vựng của bạn hiện chưa có từ nào để ôn tập.
              </p>
              {onNavigateToWords && (
                <button
                  type="button"
                  onClick={onNavigateToWords}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer transition-all"
                >
                  Chuyển đến Bảng từ vựng để thêm từ mới
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pb-1">
              {/* All Topics card */}
              <div
                onClick={handleSelectAllTopics}
                className={`srs-stagger-item p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                  isAllTopicsSelected
                    ? 'bg-sky-500/15 border-sky-500/50 shadow-sm'
                    : 'bg-white/60 dark:bg-zinc-900/50 border-slate-200/80 dark:border-zinc-800/80 hover:border-sky-400/50'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <Layers className="w-4 h-4 text-sky-500 shrink-0" />
                      <span>Tất cả chủ đề</span>
                    </span>
                    <div
                      className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                        isAllTopicsSelected
                          ? 'bg-sky-600 border-sky-600 text-white'
                          : 'border-slate-300 dark:border-zinc-700'
                      }`}
                    >
                      {isAllTopicsSelected && <Check className="w-3 h-3" strokeWidth={3} />}
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5 line-clamp-2">
                    Tổng hợp toàn bộ từ vựng trong kho của bạn từ mọi chủ đề.
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-zinc-800/80 flex items-center justify-between text-xs">
                  <span className="font-semibold text-sky-700 dark:text-sky-300">
                    Cần ôn: {overview.totalDueCount} / {overview.totalWords}
                  </span>
                </div>
              </div>

              {/* Individual topic cards */}
              {overview.topicStats.map((ts: SrsTopicStat) => {
                const isSelected = !isAllTopicsSelected && selectedTopicIds.includes(ts.topicId);
                return (
                  <div
                    key={ts.topicId}
                    onClick={() => handleToggleTopic(ts.topicId)}
                    className={`srs-stagger-item p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-sky-500/15 border-sky-500/50 shadow-sm'
                        : 'bg-white/60 dark:bg-zinc-900/50 border-slate-200/80 dark:border-zinc-800/80 hover:border-sky-400/50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                          {ts.topicName}
                        </span>
                        <div
                          className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 ${
                            isSelected
                              ? 'bg-sky-600 border-sky-600 text-white'
                              : 'border-slate-300 dark:border-zinc-700'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3" strokeWidth={3} />}
                        </div>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5 line-clamp-2">
                        {ts.description || `Các từ vựng thuộc chủ đề ${ts.topicName}`}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-zinc-800/80 flex items-center justify-between text-xs">
                      <span
                        className={
                          ts.dueCount > 0
                            ? 'font-semibold text-sky-700 dark:text-sky-300'
                            : 'text-slate-500 dark:text-zinc-400'
                        }
                      >
                        Cần ôn: {ts.dueCount} / {ts.totalCount}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Step 1 navigation footer */}
        <div className="shrink-0 pt-3.5 border-t border-slate-200/60 dark:border-zinc-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep(0)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại</span>
            </button>
            <span className="text-xs text-slate-600 dark:text-zinc-300 hidden sm:inline">
              Đã chọn:{' '}
              <strong>
                {isAllTopicsSelected ? 'Tất cả chủ đề' : `${selectedTopicIds.length} chủ đề`}
              </strong>
            </span>
          </div>

          <button
            type="button"
            disabled={availableCounts.total === 0}
            onClick={() => setStep(2)}
            className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold shadow-md shadow-sky-500/20 flex items-center gap-2 cursor-pointer transition-all"
          >
            <span>Tiếp theo</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  // 4. Render Step 2: Configure Session (Custom word limit toggle, question cards shown when Custom mode is selected)
  const renderStep2ConfigureSession = () => {
    const presetNumbers = [5, 10, 20, 30, 50];

    return (
      <div className="srs-stage-panel flex-1 min-h-0 glass-panel rounded-3xl p-5 sm:p-6 border border-white/60 dark:border-white/10 shadow-md backdrop-blur-xl flex flex-col justify-between gap-4 overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto pr-1.5 custom-scrollbar space-y-6">
          {/* 1. Study Source Mode */}
          <div className="srs-stagger-item space-y-2.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block">
              1. Nguồn từ vựng đưa vào phiên học
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div
                onClick={() => {
                  setStudyMode('srs');
                  setCustomLimitError(null);
                }}
                className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                  studyMode === 'srs'
                    ? 'bg-sky-500/15 border-sky-500/50 shadow-2xs'
                    : 'bg-white/60 dark:bg-zinc-900/50 border-slate-200/80 dark:border-zinc-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Zap className="w-4 h-4 text-sky-500" />
                    <span>Ôn tập theo lịch SRS (Khuyên dùng)</span>
                  </span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-700 dark:text-sky-300">
                    {availableCounts.due} từ
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5">
                  Ưu tiên các từ đã đến hạn cần ôn tập hôm nay và các từ mới ở mốc 0 ngày.
                </p>
              </div>

              <div
                onClick={() => {
                  setStudyMode('cram');
                  setCustomLimitError(null);
                }}
                className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                  studyMode === 'cram'
                    ? 'bg-sky-500/15 border-sky-500/50 shadow-2xs'
                    : 'bg-white/60 dark:bg-zinc-900/50 border-slate-200/80 dark:border-zinc-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-sky-500" />
                    <span>Luyện tập tự do (Tất cả từ)</span>
                  </span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
                    {availableCounts.total} từ
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5">
                  Ôn tập toàn bộ từ vựng trong chủ đề đã chọn bất kể đã đến ngày hẹn ôn hay chưa.
                </p>
              </div>
            </div>
          </div>

          {/* 2. Session Word Limit */}
          <div className="srs-stagger-item space-y-2.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block">
              2. Số lượng từ muốn học trong phiên này
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              {presetNumbers.map((num) => {
                const isSelected = wordLimitMode === 'preset' && presetLimit === num;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => {
                      setWordLimitMode('preset');
                      setPresetLimit(num);
                      setCustomLimitError(null);
                    }}
                    className={`px-4 py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-sky-600 text-white border-sky-500 shadow-xs'
                        : 'bg-white/60 dark:bg-zinc-900/60 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-800 hover:border-sky-400'
                    }`}
                  >
                    {num} từ
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setWordLimitMode('all');
                  setCustomLimitError(null);
                }}
                className={`px-4 py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  wordLimitMode === 'all'
                    ? 'bg-sky-600 text-white border-sky-500 shadow-xs'
                    : 'bg-white/60 dark:bg-zinc-900/60 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-800 hover:border-sky-400'
                }`}
              >
                Học hết ({maxPoolCount > 0 ? maxPoolCount : availableCounts.total} từ)
              </button>

              {wordLimitMode !== 'custom' ? (
                <button
                  type="button"
                  onClick={() => {
                    setWordLimitMode('custom');
                    setCustomLimitError(null);
                  }}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer bg-white/60 dark:bg-zinc-900/60 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-800 hover:border-sky-400"
                >
                  Tùy chỉnh
                </button>
              ) : (
                <div className="srs-custom-limit-box flex items-center gap-2">
                  <input
                    ref={customLimitInputRef}
                    type="number"
                    min={1}
                    max={500}
                    value={customLimit}
                    onChange={(e) => {
                      setCustomLimit(e.target.value);
                      if (customLimitError) setCustomLimitError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleStartSession();
                      }
                    }}
                    placeholder="Nhập số..."
                    className={`w-24 px-3 py-2 rounded-xl text-xs border ${
                      customLimitError
                        ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/50 dark:bg-rose-950/20 text-rose-900 dark:text-rose-200'
                        : 'border-sky-500 ring-1 ring-sky-500 bg-white/90 dark:bg-zinc-900/90 text-slate-900 dark:text-white'
                    } focus:outline-hidden [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
                  />
                  <span className="text-xs font-medium text-slate-600 dark:text-zinc-300">từ</span>
                </div>
              )}
            </div>

            {wordLimitMode === 'custom' && customLimitError && (
              <div className="srs-limit-error-banner flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400 font-medium pt-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-500" />
                <span>{customLimitError}</span>
              </div>
            )}
          </div>

          {/* 3. Question Types (Question type cards shown only when Custom mode is active) */}
          <div className="srs-stagger-item space-y-3">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block">
              3. Loại câu hỏi
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div
                onClick={() => setQuestionSelectionMode('adaptive')}
                className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                  questionSelectionMode === 'adaptive'
                    ? 'bg-sky-500/15 border-sky-500/50'
                    : 'bg-white/60 dark:bg-zinc-900/50 border-slate-200/80 dark:border-zinc-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-sky-500" />
                    <span>Tự động thông minh theo bậc SRS</span>
                  </span>
                  {questionSelectionMode === 'adaptive' && (
                    <CheckCircle2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5">
                  Mốc 0–1 ngày: Anh↔Việt, Nghe • Mốc 3–7 ngày: Điền câu, Đồng/Trái nghĩa • Mốc 14–60 ngày: Tự đặt câu.
                </p>
              </div>

              <div
                onClick={() => setQuestionSelectionMode('custom')}
                className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                  questionSelectionMode === 'custom'
                    ? 'bg-sky-500/15 border-sky-500/50'
                    : 'bg-white/60 dark:bg-zinc-900/50 border-slate-200/80 dark:border-zinc-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-sky-500" />
                    <span>Tự chọn kiểu câu hỏi muốn luyện</span>
                  </span>
                  {questionSelectionMode === 'custom' && (
                    <CheckCircle2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5">
                  Chủ động bật/tắt các kiểu bài tập cụ thể mà bạn muốn tập trung rèn luyện trong phiên này.
                </p>
              </div>
            </div>

            {/* Show 6 question type selector cards only when "Custom question types" is selected */}
            {questionSelectionMode === 'custom' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                {QUESTION_TYPES_META.map((q) => {
                  const isChecked = selectedQuestionTypes.includes(q.id);
                  return (
                    <div
                      key={q.id}
                      onClick={() => handleToggleQuestionType(q.id)}
                      className={`srs-custom-question-card p-3 rounded-xl border transition-all cursor-pointer ${
                        isChecked
                          ? 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-300 dark:border-sky-700'
                          : 'bg-white/40 dark:bg-zinc-900/40 border-slate-200/60 dark:border-zinc-800 opacity-60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {q.label}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium">
                          {q.badgeText}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                        {q.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Step 2 navigation footer */}
        <div className="shrink-0 pt-3.5 border-t border-slate-200/60 dark:border-zinc-800 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setCustomLimitError(null);
              setStep(1);
            }}
            className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại</span>
          </button>

          <button
            type="button"
            disabled={startingSession}
            onClick={handleStartSession}
            className="px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-sky-500/25 flex items-center gap-2 cursor-pointer transition-all"
          >
            {startingSession ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang chuẩn bị...</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>Bắt đầu ôn tập ngay</span>
              </>
            )}
          </button>
        </div>
      </div>
    );
  };

  // Render Full Vocabulary Info Card
  const renderFullWordInfoCard = (word: Word) => {
    const meaningsList: WordMeaningItem[] =
      Array.isArray(word.meanings) && word.meanings.length > 0
        ? word.meanings
        : [
            {
              id: 'main',
              partOfSpeech: word.partOfSpeech || 'noun',
              meaningVi: word.meaningVi,
              meaningEn: word.meaningEn,
              example: word.example,
              exampleVi: word.exampleVi,
              isMain: true,
            },
          ];

    const synList: WordRelationItem[] = Array.isArray(word.synonyms) ? word.synonyms : [];
    const antList: WordRelationItem[] = Array.isArray(word.antonyms) ? word.antonyms : [];

    const allTopics: string[] = [];
    if (word.mainTopic?.name) allTopics.push(word.mainTopic.name);
    if (Array.isArray(word.tags)) {
      word.tags.forEach((t) => {
        const clean = t.trim().replace(/^#+/, '').trim();
        if (clean) {
          const cap = clean.charAt(0).toUpperCase() + clean.slice(1);
          if (!allTopics.some((existing) => existing.toLowerCase() === cap.toLowerCase())) {
            allTopics.push(cap);
          }
        }
      });
    }

    return (
      <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200/60 dark:border-zinc-800">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h4 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                {word.word}
              </h4>
              <AudioButton word={word.word} audioUrl={word.audioUrl} size="md" />
              {word.phonetic && (
                <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-700">
                  {word.phonetic}
                </span>
              )}
              <span className="text-xs font-medium px-2.5 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200/60 dark:border-sky-800/50">
                {getPosLabel(word.partOfSpeech)}
              </span>
            </div>
            <p className="text-sm font-semibold text-sky-700 dark:text-sky-300">
              Nghĩa chính: {word.meaningVi}
            </p>
          </div>

          {allTopics.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {allTopics.map((topic, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/50"
                >
                  {topic}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* List of word senses & example sentences */}
        <div className="space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
            Chi tiết các nét nghĩa & Ngữ cảnh ({meaningsList.length})
          </div>
          <div className="space-y-2">
            {meaningsList.map((m, idx) => (
              <div
                key={m.id || idx}
                className="p-3 rounded-xl bg-slate-50/80 dark:bg-zinc-950/60 border border-slate-200/60 dark:border-zinc-800/80 space-y-1"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300">
                    {m.partOfSpeech || word.partOfSpeech || 'noun'}
                  </span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {m.meaningVi}
                  </span>
                  {m.meaningEn && (
                    <span className="text-xs text-slate-500 dark:text-zinc-400">
                      — {m.meaningEn}
                    </span>
                  )}
                </div>
                {m.example && (
                  <div className="pt-1 pl-2 border-l-2 border-sky-400/50 text-xs space-y-0.5">
                    <p className="text-slate-800 dark:text-zinc-200">
                      &ldquo;<HighlightedWordText text={m.example} word={word.word} />&rdquo;
                    </p>
                    {m.exampleVi && (
                      <p className="text-slate-500 dark:text-zinc-400 italic">
                        → {m.exampleVi}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Synonyms & Antonyms */}
        {(synList.length > 0 || antList.length > 0) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {synList.length > 0 && (
              <div className="p-3 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1.5">
                  ≈ Từ đồng nghĩa ({synList.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {synList.map((s, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md text-xs bg-white dark:bg-zinc-900 border border-emerald-200 dark:border-emerald-800/60 text-slate-800 dark:text-zinc-200"
                    >
                      <strong>{s.word}</strong>
                      {s.meaningVi ? `: ${s.meaningVi}` : ''}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {antList.length > 0 && (
              <div className="p-3 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/40">
                <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 mb-1.5">
                  ≠ Từ trái nghĩa ({antList.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {antList.map((a, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md text-xs bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-800/60 text-slate-800 dark:text-zinc-200"
                    >
                      <strong>{a.word}</strong>
                      {a.meaningVi ? `: ${a.meaningVi}` : ''}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // 5. Render Step 3: Interactive Review Room (Wizard Stepper hidden; hides prompt on submit and reveals full word card)
  const renderStep3ActiveSession = () => {
    if (!currentItem) return null;

    const { word, questionType, isRetry } = currentItem;
    const qMeta = QUESTION_TYPES_META.find((q) => q.id === questionType) || QUESTION_TYPES_META[0];
    const progressPercent = Math.round(((currentIndex + (isSubmitted ? 1 : 0)) / queue.length) * 100);
    const currentStage = Math.max(0, Math.min(6, word.srsStage ?? 0));
    const currentIntervalDays = SRS_STAGE_DAYS[currentStage];

    const exampleSentence =
      word.example ||
      (Array.isArray(word.meanings) && word.meanings.find((m) => m.example)?.example) ||
      `We need to understand the word ${word.word} in this context.`;
    const exampleTranslation =
      word.exampleVi ||
      (Array.isArray(word.meanings) && word.meanings.find((m) => m.exampleVi)?.exampleVi) ||
      word.meaningVi;

    const { masked: maskedExample } = maskWordInSentence(exampleSentence, word.word);

    const hasSyn = Array.isArray(word.synonyms) && word.synonyms.length > 0;
    const hasAnt = Array.isArray(word.antonyms) && word.antonyms.length > 0;

    return (
      <div className="srs-stage-panel flex-1 min-h-0 flex flex-col gap-4 overflow-hidden">
        {/* Session progress header bar */}
        <div className="shrink-0 glass-panel rounded-2xl p-4 border border-white/60 dark:border-white/10 shadow-sm backdrop-blur-xl space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900 dark:text-white">
                Câu {currentIndex + 1} / {queue.length}
              </span>
              {isRetry && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold border border-amber-500/30">
                  Ôn lại từ chưa nhớ
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                ✓ Đúng: {correctCount}
              </span>
              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                ✗ Sai: {wrongCount}
              </span>

              {/* Toggle button for sound effects & auto-pronunciation */}
              <button
                type="button"
                onClick={toggleSoundEffects}
                title={
                  soundEffectsEnabled
                    ? 'Đang bật âm thanh trả lời & tự động phát từ (Bấm để tắt)'
                    : 'Đang tắt âm thanh (Bấm để bật)'
                }
                className={`px-2 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                  soundEffectsEnabled
                    ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 border-sky-300 dark:border-sky-800'
                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500 border-slate-200 dark:border-zinc-700'
                }`}
              >
                {soundEffectsEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{soundEffectsEnabled ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}</span>
              </button>

              <button
                type="button"
                onClick={finishAndSaveSession}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 text-[11px] font-medium cursor-pointer transition-colors"
              >
                Kết thúc phiên
              </button>
            </div>
          </div>

          <div className="w-full h-2 rounded-full bg-slate-200/70 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-sky-500 transition-all duration-300 rounded-full"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Main session card container (Changes border/background tint to reflect Correct/Incorrect status on submit) */}
        <div className="flex-1 min-h-0 overflow-y-auto pr-1 custom-scrollbar">
          <div
            className={`rounded-3xl p-6 sm:p-8 backdrop-blur-xl space-y-6 transition-colors duration-300 ${
              isSubmitted && currentEval
                ? currentEval.isCorrect
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/45 border-2 border-emerald-400/80 dark:border-emerald-500/50 shadow-lg shadow-emerald-500/10'
                  : 'bg-rose-50/90 dark:bg-rose-950/45 border-2 border-rose-400/80 dark:border-rose-500/50 shadow-lg shadow-rose-500/10'
                : 'glass-panel border border-white/60 dark:border-white/10 shadow-lg'
            }`}
          >
            {!isSubmitted ? (
              /* UNSUBMITTED STATE: Display question prompt and answer input form */
              <div className="srs-question-box space-y-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
                    {qMeta.description}
                  </span>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-700 shrink-0">
                    Mốc hiện tại: {currentIntervalDays} ngày
                  </span>
                </div>

                {/* Centered question prompt */}
                <div className="py-4 px-5 rounded-2xl bg-slate-50/90 dark:bg-zinc-900/70 border border-slate-200/70 dark:border-zinc-800 space-y-3">
                  {questionType === 'en_to_vi' && (
                    <div className="space-y-2 text-center py-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                        Nhìn từ tiếng Anh → Gõ nghĩa tiếng Việt
                      </div>
                      <div className="flex items-center justify-center gap-3">
                        <span className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                          {word.word}
                        </span>
                        <AudioButton word={word.word} audioUrl={word.audioUrl} size="md" />
                      </div>
                      <div className="flex items-center justify-center gap-2">
                        {word.phonetic && (
                          <span className="text-xs font-mono text-slate-500 dark:text-zinc-400">
                            {word.phonetic}
                          </span>
                        )}
                        <span className="text-xs px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium">
                          {getPosLabel(word.partOfSpeech)}
                        </span>
                      </div>

                      {/* Random example sentence from the word's example collection */}
                      {randomEnToViExample && (
                        <div className="pt-2 px-2 max-w-xl mx-auto">
                          <div className="px-3.5 py-2.5 rounded-xl bg-slate-100/80 dark:bg-zinc-800/60 border border-slate-200/60 dark:border-zinc-700/60 text-center shadow-2xs">
                            <p className="text-xs sm:text-sm italic leading-relaxed text-slate-700 dark:text-zinc-300">
                              &ldquo;
                              <HighlightedWordText
                                text={randomEnToViExample.text}
                                word={word.word}
                              />
                              &rdquo;
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {questionType === 'vi_to_en' && (
                    <div className="space-y-2 text-center py-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                        Nhìn nghĩa tiếng Việt → Gõ từ tiếng Anh
                      </div>
                      <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                        {word.meaningVi}
                      </div>
                      <div className="flex items-center justify-center gap-2 flex-wrap">
                        <span className="text-xs px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium">
                          Từ loại: {getPosLabel(word.partOfSpeech)}
                        </span>
                        {word.meaningEn && (
                          <span className="text-xs text-slate-500 dark:text-zinc-400 italic">
                            ({word.meaningEn})
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {questionType === 'context_to_word' && (
                    <div className="space-y-2.5 py-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                        Điền từ tiếng Anh thích hợp vào chỗ trống
                      </div>
                      <p className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-relaxed">
                        &ldquo;{maskedExample}&rdquo;
                      </p>
                      <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
                        <p className="text-xs text-slate-500 dark:text-zinc-400 italic">
                          Dịch nghĩa: &ldquo;{exampleTranslation}&rdquo;
                        </p>
                        <span className="text-xs px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium">
                          {getPosLabel(word.partOfSpeech)} • Nghĩa từ: {word.meaningVi}
                        </span>
                      </div>
                    </div>
                  )}

                  {questionType === 'audio_to_word' && (
                    <div className="space-y-3 text-center py-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                        Nghe phát âm → Nhận diện và gõ lại từ tiếng Anh
                      </div>
                      <div className="flex items-center justify-center gap-3">
                        <button
                          type="button"
                          disabled={playingAudioMode !== null}
                          onClick={() => playWordAudio(word, 0.95, 'normal')}
                          className={`px-4 py-2.5 rounded-2xl text-xs font-bold shadow-md shadow-sky-500/25 flex items-center gap-2 transition-all ${
                            playingAudioMode === 'normal'
                              ? 'bg-sky-500 text-white ring-2 ring-sky-300 ring-offset-2 dark:ring-offset-zinc-900 cursor-wait'
                              : playingAudioMode !== null
                              ? 'bg-sky-600/50 text-white/70 opacity-60 cursor-not-allowed'
                              : 'bg-sky-600 hover:bg-sky-500 text-white active:scale-95 cursor-pointer'
                          }`}
                        >
                          <Volume2 className={`w-4 h-4 ${playingAudioMode === 'normal' ? 'animate-pulse' : ''}`} />
                          <span>{playingAudioMode === 'normal' ? 'Đang phát...' : 'Nghe chuẩn (1.0x)'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={playingAudioMode !== null}
                          onClick={() => playWordAudio(word, 0.65, 'slow')}
                          className={`px-3.5 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
                            playingAudioMode === 'slow'
                              ? 'bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border border-sky-400 ring-2 ring-sky-300 cursor-wait'
                              : playingAudioMode !== null
                              ? 'bg-slate-200/50 dark:bg-zinc-800/50 text-slate-400 dark:text-zinc-600 opacity-60 cursor-not-allowed'
                              : 'bg-slate-200/80 dark:bg-zinc-800 hover:bg-slate-300/80 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 active:scale-95 cursor-pointer'
                          }`}
                        >
                          <Volume2 className={`w-4 h-4 text-sky-500 ${playingAudioMode === 'slow' ? 'animate-pulse' : ''}`} />
                          <span>{playingAudioMode === 'slow' ? 'Đang phát...' : 'Nghe chậm (0.7x)'}</span>
                        </button>
                      </div>
                      <div className="flex items-center justify-center gap-3 pt-1">
                        <span className="text-xs px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium">
                          Từ loại: {getPosLabel(word.partOfSpeech)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAudioMeaningHint((v) => !v)}
                          className="text-xs text-slate-500 hover:text-sky-600 dark:text-zinc-400 dark:hover:text-sky-400 flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{showAudioMeaningHint ? `Nghĩa: ${word.meaningVi}` : 'Hiện gợi ý nghĩa'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {questionType === 'syn_ant' && (
                    <div className="space-y-2 text-center py-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                        Ghi từ Đồng nghĩa / Trái nghĩa bằng tiếng Anh
                      </div>
                      <div className="flex items-center justify-center gap-2.5">
                        <span className="text-2xl font-bold text-slate-900 dark:text-white">
                          {word.word}
                        </span>
                        <AudioButton word={word.word} audioUrl={word.audioUrl} size="sm" />
                        <span className="text-xs px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium">
                          {getPosLabel(word.partOfSpeech)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 dark:text-zinc-300">
                        Nghĩa tiếng Việt: <strong>{word.meaningVi}</strong>
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-zinc-500">
                        (Chỉ cần gõ đúng ít nhất 1 từ đồng nghĩa {hasSyn && hasAnt ? 'và 1 từ trái nghĩa' : ''})
                      </p>
                    </div>
                  )}

                  {questionType === 'word_to_usage' && (
                    <div className="space-y-2 py-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                        Word → Usage: Nhớ cách dùng & Tự tạo câu với từ vừa học
                      </div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="text-2xl font-bold text-slate-900 dark:text-white">
                          {word.word}
                        </span>
                        <AudioButton word={word.word} audioUrl={word.audioUrl} size="sm" />
                        {word.phonetic && (
                          <span className="text-xs font-mono text-slate-500 dark:text-zinc-400">
                            {word.phonetic}
                          </span>
                        )}
                        <span className="text-xs px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium">
                          {getPosLabel(word.partOfSpeech)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-zinc-300">
                        Nghĩa: <strong>{word.meaningVi}</strong>
                        {word.meaningEn ? ` — ${word.meaningEn}` : ''}
                      </p>
                    </div>
                  )}
                </div>

                {/* Answer input form */}
                <form onSubmit={(e) => handleSubmitAnswer(e, false)} className="space-y-3">
                  {questionType === 'syn_ant' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {hasSyn && (
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 block">
                            Từ đồng nghĩa (Synonym) của &ldquo;{word.word}&rdquo;:
                          </label>
                          <input
                            ref={primaryInputRef as React.RefObject<HTMLInputElement>}
                            type="text"
                            disabled={isSubmitting}
                            value={userAnswer}
                            onChange={(e) => setUserAnswer(e.target.value)}
                            placeholder="Gõ ít nhất 1 từ đồng nghĩa tiếng Anh..."
                            className="w-full px-4 py-3 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 focus:border-sky-500 focus:outline-hidden focus:ring-1 focus:ring-sky-500 text-slate-900 dark:text-white"
                          />
                        </div>
                      )}

                      {hasAnt && (
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-rose-700 dark:text-rose-400 block">
                            Từ trái nghĩa (Antonym) của &ldquo;{word.word}&rdquo;:
                          </label>
                          <input
                            ref={!hasSyn ? (primaryInputRef as React.RefObject<HTMLInputElement>) : undefined}
                            type="text"
                            disabled={isSubmitting}
                            value={hasSyn ? secondaryAnswer : userAnswer}
                            onChange={(e) =>
                              hasSyn ? setSecondaryAnswer(e.target.value) : setUserAnswer(e.target.value)
                            }
                            placeholder="Gõ ít nhất 1 từ trái nghĩa tiếng Anh..."
                            className="w-full px-4 py-3 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 focus:border-sky-500 focus:outline-hidden focus:ring-1 focus:ring-sky-500 text-slate-900 dark:text-white"
                          />
                        </div>
                      )}
                    </div>
                  ) : questionType === 'word_to_usage' ? (
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-600 dark:text-zinc-300 block">
                        Hãy tự gõ một câu tiếng Anh có sử dụng từ &ldquo;{word.word}&rdquo;:
                      </label>
                      <input
                        ref={primaryInputRef as React.RefObject<HTMLInputElement>}
                        type="text"
                        disabled={isSubmitting}
                        value={userAnswer}
                        onChange={(e) => setUserAnswer(e.target.value)}
                        placeholder={`Ví dụ: Hãy đặt một câu hoàn chỉnh chứa từ "${word.word}"...`}
                        className="w-full px-4 py-3 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 focus:border-sky-500 focus:outline-hidden focus:ring-1 focus:ring-sky-500 text-slate-900 dark:text-white"
                      />
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <input
                        ref={primaryInputRef as React.RefObject<HTMLInputElement>}
                        type="text"
                        disabled={isSubmitting}
                        value={userAnswer}
                        onChange={(e) => setUserAnswer(e.target.value)}
                        placeholder={
                          questionType === 'en_to_vi'
                            ? 'Gõ nghĩa tiếng Việt của từ và nhấn Enter...'
                            : 'Gõ từ tiếng Anh chính xác và nhấn Enter...'
                        }
                        className="w-full px-4 py-3 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 focus:border-sky-500 focus:outline-hidden focus:ring-1 focus:ring-sky-500 text-slate-900 dark:text-white"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleSubmitAnswer(undefined, true)}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all"
                    >
                      <HelpCircle className="w-4 h-4" />
                      <span>Chưa nhớ / Xem đáp án</span>
                    </button>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-sky-500/25 flex items-center gap-2 cursor-pointer transition-all"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Đang chấm đáp án...</span>
                        </>
                      ) : (
                        <>
                          <span>Kiểm tra đáp án (Enter)</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              /* SUBMITTED STATE: Hide prompt and input, reveal full word explanation card */
              currentEval && (
                <div className="srs-word-info-reveal space-y-4">
                  {/* Minimalist result action bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {currentEval.isCorrect ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Chính xác</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                          <AlertCircle className="w-4 h-4" />
                          <span>Chưa chính xác</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {!currentEval.isCorrect && !currentEval.overridden && (
                        <button
                          type="button"
                          disabled={isOverriding}
                          onClick={() => setIsOverrideDialogOpen(true)}
                          className="px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-zinc-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
                        >
                          <ThumbsUp className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Tính là Đúng</span>
                        </button>
                      )}

                      {currentEval.overridden && (
                        <button
                          type="button"
                          disabled={isOverriding}
                          onClick={handleUndoOverrideCorrect}
                          className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
                        >
                          {isOverriding ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="w-3.5 h-3.5" />
                          )}
                          <span>Hoàn tác</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleNextQuestion}
                        className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-md shadow-sky-500/25 flex items-center gap-2 cursor-pointer transition-all"
                      >
                        <span>
                          {currentIndex + 1 < queue.length ? 'Câu tiếp theo (Enter)' : 'Xem tổng kết phiên'}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Full word details */}
                  {renderFullWordInfoCard(word)}
                </div>
              )
            )}
          </div>
        </div>
      </div>
    );
  };

  // 6. Render Step 4: Session Summary Screen ("Done" returns to dashboard step 0, "Study new session" jumps to step 1)
  const renderStep4Summary = () => {
    const historyItems = Array.from(sessionHistory.values());
    const totalUniqueWords = historyItems.length;
    const firstTryCorrectCount = historyItems.filter((h) => h.isCorrectFirstTry).length;
    const accuracyPercent =
      totalUniqueWords > 0 ? Math.round((firstTryCorrectCount / totalUniqueWords) * 100) : 100;

    return (
      <div className="srs-stage-panel flex-1 min-h-0 glass-panel rounded-3xl p-6 sm:p-8 border border-white/60 dark:border-white/10 shadow-lg backdrop-blur-xl flex flex-col justify-between gap-5 overflow-hidden">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200/60 dark:border-zinc-800">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-500/30 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Kết quả phiên ôn tập
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Tiến độ ôn tập của các từ vựng đã được cập nhật.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                stopVictorySound();
                fetchSrsOverview();
                setStep(1);
              }}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Học phiên mới</span>
            </button>

            <button
              type="button"
              onClick={() => {
                stopVictorySound();
                fetchSrsOverview();
                setStep(0);
              }}
              className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-md shadow-sky-500/20 flex items-center gap-2 cursor-pointer transition-all"
            >
              <Check className="w-4 h-4" />
              <span>Hoàn thành</span>
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto pr-1.5 custom-scrollbar space-y-5">
          {/* Quick statistics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="srs-stagger-item p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/50">
              <div className="text-xs text-slate-500 dark:text-zinc-400">Số từ đã hoàn thành</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {totalUniqueWords} từ
              </div>
            </div>
            <div className="srs-stagger-item p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50">
              <div className="text-xs text-slate-500 dark:text-zinc-400">Tỷ lệ nhớ ngay lần đầu</div>
              <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                {accuracyPercent}%
              </div>
            </div>
            <div className="srs-stagger-item p-4 rounded-2xl bg-slate-100/80 dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800">
              <div className="text-xs text-slate-500 dark:text-zinc-400">Tổng số lượt trả lời</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {correctCount + wrongCount} lượt
              </div>
            </div>
          </div>

          {/* Reviewed words list and updated SRS intervals */}
          {historyItems.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Danh sách từ vựng trong phiên
              </h4>
              <div className="divide-y divide-slate-200/60 dark:divide-zinc-800 rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60 overflow-hidden">
                {historyItems.map((item) => (
                  <div
                    key={item.word.id}
                    className="srs-stagger-item p-3.5 px-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <AudioButton word={item.word.word} audioUrl={item.word.audioUrl} size="sm" />
                      <div>
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {item.word.word}
                        </span>
                        <span className="text-slate-500 dark:text-zinc-400 ml-2">
                          — {item.word.meaningVi}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-semibold ${
                          item.isCorrectFirstTry
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {SRS_STAGE_DAYS[item.previousStage]} ngày →{' '}
                        {SRS_STAGE_DAYS[item.newStage]} ngày
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      className="flex-1 min-h-0 max-w-5xl mx-auto w-full flex flex-col gap-4 overflow-hidden"
    >
      {/* Show 2-step Wizard Stepper only on Step 1 or Step 2 */}
      {(step === 1 || step === 2) && renderWizardStepper()}

      {step === 0 && renderDashboardProgress()}
      {step === 1 && renderStep1SelectTopics()}
      {step === 2 && renderStep2ConfigureSession()}
      {step === 3 && renderStep3ActiveSession()}
      {step === 4 && renderStep4Summary()}

      {/* Confirm Dialog warning before resetting all review intervals to day 0 */}
      <ConfirmDialog
        isOpen={isResetDialogOpen}
        onClose={() => {
          if (!isResetting) setIsResetDialogOpen(false);
        }}
        onConfirm={handleConfirmResetSrs}
        title="Reset tiến độ ôn tập về ngày 0?"
        description="Khi xác nhận reset, tất cả các từ vựng trong kho của bạn sẽ bị đặt lại về mốc 0 ngày và xóa lịch hẹn ôn tập hiện tại. Hành động này không thể hoàn tác."
        confirmText="Reset về ngày 0"
        cancelText="Hủy bỏ"
        confirmVariant="danger"
        confirmIcon={<RotateCcw className="w-4 h-4" />}
        loading={isResetting}
        error={resetError}
      />

      {/* Confirm Dialog confirming "Mark as Correct" */}
      <ConfirmDialog
        isOpen={isOverrideDialogOpen}
        onClose={() => {
          if (!isOverriding) setIsOverrideDialogOpen(false);
        }}
        onConfirm={handleConfirmOverrideCorrect}
        title="Xác nhận tính là Đúng?"
        description={
          currentItem
            ? `Bạn có chắc muốn tính câu trả lời cho từ "${currentItem.word.word}" là Đúng? Bạn vẫn có thể nhấn "Hoàn tác" ngay sau khi xác nhận nếu đổi ý.`
            : 'Bạn có chắc muốn tính câu trả lời này là Đúng?'
        }
        confirmText="Tính là Đúng"
        cancelText="Hủy bỏ"
        confirmVariant="primary"
        confirmIcon={<ThumbsUp className="w-4 h-4" />}
        loading={isOverriding}
      />
    </div>
  );
};
