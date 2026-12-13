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
