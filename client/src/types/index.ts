export interface Topic {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  _count?: {
    words: number;
  };
}

export interface WordExample {
  id: string;
  wordId: string;
  topicOrTag: string;
  example: string;
  exampleVi?: string;
  createdAt: string;
}

export interface WordMeaningItem {
  id: string;
  partOfSpeech: string;
  meaningVi: string;
  meaningEn?: string;
  example?: string;
  exampleVi?: string;
  isMain?: boolean;
}

export interface WordRelationItem {
  word: string;
  meaningVi: string;
  inUserVocabulary?: boolean;
  wordId?: string;
}

export interface Word {
  id: string;
  userId: string;
  mainTopicId?: string | null;
  mainTopic?: Topic | null;
  word: string;
  phonetic?: string;
  audioUrl?: string;
  partOfSpeech?: string;
  meaningVi: string;
  meaningEn?: string;
  example?: string;
  exampleVi?: string;
  tags: string[];
  meanings?: WordMeaningItem[];
  synonyms?: WordRelationItem[];
  antonyms?: WordRelationItem[];
  srsStage: number;
  nextReviewAt?: string;
  lastReviewed?: string;
  createdAt: string;
  examples?: WordExample[];
}

export type FieldSource = 'wiktionary' | 'groq';

export interface LookupResult {
  word: string;
  isTypo: boolean;
  correctedWord?: string;
  phonetic: string;
  audioUrl?: string;
  partOfSpeech: string;
  meaningVi: string;
  meaningEn: string;
  example: string;
  exampleVi: string;
  meanings?: WordMeaningItem[];
  synonyms?: WordRelationItem[];
  antonyms?: WordRelationItem[];
  recommendedTopicId?: string;
  suggestedTags: string[];
  fieldSources?: Record<string, FieldSource>;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName?: string;
}

export interface AutocompleteHintItem {
  word: string;
  matchType: 'exact' | 'prefix' | 'fuzzy';
  suggestedLabel?: string;
  rank?: number;
}

export interface PaginatedWordsResponse {
  data: Word[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export type SrsQuestionType =
  | 'en_to_vi'
  | 'vi_to_en'
  | 'context_to_word'
  | 'audio_to_word'
  | 'syn_ant'
  | 'word_to_usage';

export interface SrsStageDistributionItem {
  stage: number;
  intervalDays: number;
  count: number;
}

export interface SrsTopicStat {
  topicId: string;
  topicName: string;
  description?: string;
  totalCount: number;
  dueCount: number;
  newCount: number;
}

export interface SrsSessionHistoryWordItem {
  wordId: string;
  word: string;
  phonetic?: string;
  audioUrl?: string;
  meaningVi: string;
  previousStage: number;
  newStage: number;
  isCorrectFirstTry: boolean;
}

export interface SrsSessionRecord {
  id: string;
  topicLabel: string;
  totalWords: number;
  firstTryCorrectCount: number;
  totalAttempts: number;
  items: SrsSessionHistoryWordItem[];
  createdAt: string;
}

export interface SrsOverviewResponse {
  totalWords: number;
  totalDueCount: number;
  totalNewCount: number;
  stageDistribution: SrsStageDistributionItem[];
  topicStats: SrsTopicStat[];
  totalMatchingWords: number;
  sessionWords: Word[];
  sessions?: SrsSessionRecord[];
}

export interface SrsReviewSubmitResponse {
  word: Word;
  previousStage: number;
  newStage: number;
  intervalDays: number;
  previousIntervalDays: number;
  nextReviewAt: string;
}

export interface SrsEvaluationResponse {
  isCorrect: boolean;
  feedbackVi: string;
  correctedSentence?: string;
  score?: number;
}
