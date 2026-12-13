import axios from 'axios';
import {
  Word,
  Topic,
  LookupResult,
  WordExample,
  AutocompleteHintItem,
  PaginatedWordsResponse,
  SrsOverviewResponse,
  SrsReviewSubmitResponse,
  SrsEvaluationResponse,
  SrsQuestionType,
  SrsSessionRecord,
  SrsSessionHistoryWordItem,
} from '../types';

export const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

export const wordsApi = {
  getHints: async (query: string): Promise<AutocompleteHintItem[]> => {
    if (!query || query.trim().length === 0) return [];
    const res = await api.get<AutocompleteHintItem[]>(`/words/hints?q=${encodeURIComponent(query)}`);
    return res.data;
  },

  lookup: async (word: string): Promise<LookupResult> => {
    const res = await api.post<LookupResult>('/words/lookup', { word });
    return res.data;
  },

  getAll: async (params?: {
    topicId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedWordsResponse> => {
    const res = await api.get<PaginatedWordsResponse>('/words', { params });
    return res.data;
  },

  getOne: async (id: string): Promise<Word> => {
    const res = await api.get<Word>(`/words/${id}`);
    return res.data;
  },

  create: async (data: Partial<Word>): Promise<Word> => {
    const res = await api.post<Word>('/words', data);
    return res.data;
  },

  update: async (id: string, data: Partial<Word>): Promise<Word> => {
    const res = await api.patch<Word>(`/words/${id}`, data);
    return res.data;
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/words/${id}`);
  },

  generateExample: async (
    wordId: string,
    topicOrTag: string,
    options?: { meaningVi?: string; partOfSpeech?: string; meaningEn?: string },
  ): Promise<WordExample> => {
    const res = await api.post<WordExample>(`/words/${wordId}/generate-example`, {
      topicOrTag,
      meaningVi: options?.meaningVi,
      partOfSpeech: options?.partOfSpeech,
      meaningEn: options?.meaningEn,
    });
    return res.data;
  },

  deleteExample: async (wordId: string, exampleId: string): Promise<void> => {
    await api.delete(`/words/${wordId}/examples/${exampleId}`);
  },

  getSrsOverview: async (params?: {
    topicIds?: string;
    mode?: 'srs' | 'cram';
    limit?: number;
  }): Promise<SrsOverviewResponse> => {
    const res = await api.get<SrsOverviewResponse>('/words/srs/overview', { params });
    return res.data;
  },

  evaluateSrsAnswer: async (payload: {
    wordId: string;
    questionType: SrsQuestionType;
    userAnswer: string;
    secondaryAnswer?: string;
  }): Promise<SrsEvaluationResponse> => {
    const res = await api.post<SrsEvaluationResponse>('/words/srs/evaluate', payload);
    return res.data;
  },

  submitSrsReview: async (
    wordId: string,
    isCorrect: boolean,
    baseStage?: number,
  ): Promise<SrsReviewSubmitResponse> => {
    const res = await api.post<SrsReviewSubmitResponse>(`/words/${wordId}/srs-review`, {
      isCorrect,
      baseStage,
    });
    return res.data;
  },

  resetSrsProgress: async (): Promise<{ resetCount: number }> => {
    const res = await api.post<{ resetCount: number }>('/words/srs/reset');
    return res.data;
  },

  saveSrsSession: async (payload: {
    topicLabel: string;
    totalWords: number;
    firstTryCorrectCount: number;
    totalAttempts: number;
    items: SrsSessionHistoryWordItem[];
  }): Promise<SrsSessionRecord> => {
    const res = await api.post<SrsSessionRecord>('/words/srs/sessions', payload);
    return res.data;
  },
};

export const topicsApi = {
  getAll: async (): Promise<Topic[]> => {
    const res = await api.get<Topic[]>('/topics');
    return res.data;
  },

  create: async (data: { name: string; description?: string }): Promise<Topic> => {
    const res = await api.post<Topic>('/topics', data);
    return res.data;
  },

  update: async (id: string, data: { name: string; description?: string }): Promise<Topic> => {
    const res = await api.put<Topic>(`/topics/${id}`, data);
    return res.data;
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/topics/${id}`);
  },

  suggestDescription: async (name: string): Promise<{ description: string }> => {
    const res = await api.post<{ description: string }>('/topics/suggest-description', {
      name,
    });
    return res.data;
  },
};
