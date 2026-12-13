import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LlmService } from '../llm/llm.service';
import { DictionaryService } from '../dictionary/dictionary.service';
import { WiktionaryService } from '../dictionary/wiktionary.service';
import {
  CreateWordDto,
  EvaluateSrsAnswerDto,
  GenerateExampleDto,
  SaveSrsSessionDto,
  UpdateWordDto,
} from './dto/create-word.dto';

export const SRS_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30, 60] as const;

export type FieldSource = 'wiktionary' | 'groq';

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

@Injectable()
export class WordsService {
  private srsSessionsTableReady = false;

  constructor(
    private prisma: PrismaService,
    private llmService: LlmService,
    private dictService: DictionaryService,
    private wiktionaryService: WiktionaryService,
  ) {}

  private async ensureSrsSessionsTable() {
    if (this.srsSessionsTableReady) return;
    try {
      await this.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "srs_sessions" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "user_id" TEXT NOT NULL,
          "topic_label" TEXT NOT NULL DEFAULT 'Tất cả chủ đề',
          "total_words" INTEGER NOT NULL DEFAULT 0,
          "first_try_correct_count" INTEGER NOT NULL DEFAULT 0,
          "total_attempts" INTEGER NOT NULL DEFAULT 0,
          "items" JSONB NOT NULL DEFAULT '[]'::jsonb,
          "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
      await this.prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "srs_sessions_user_id_created_at_idx"
        ON "srs_sessions"("user_id", "created_at" DESC);
      `);
      this.srsSessionsTableReady = true;
    } catch (err) {
      console.error('Failed to ensure srs_sessions table:', err);
    }
  }

  /**
   * Three-tier autocomplete search: Exact -> Prefix -> Fuzzy (wordfreq dataset)
   */
  async getHints(prefix: string) {
    return this.dictService.getAutocompleteHints(prefix);
  }

  /**
   * Optimal vocabulary analysis & enrichment:
   * 1. Query 2 independent sources in parallel:
   *    - Wiktionary: Standard audio file and IPA transcription
   *    - Groq LLM (openai/gpt-oss-20b): Vietnamese meaning, EN definition, EN example & Vietnamese translation
   * 2. Response time: ~1.2s - 1.5s (eliminating Free Dictionary API 4s timeout & Lara Translate latency)
   */
  async lookup(rawWord: string, userId: string) {
    const cleanTerm = rawWord.trim().toLowerCase();

    // Step 0: Scan user's existing vocabulary for pre-existing synonym / antonym relations
    const [existingTopics, userWords] = await Promise.all([
      this.prisma.topic.findMany({
        where: { userId },
        select: { id: true, name: true, description: true },
      }),
      this.prisma.word.findMany({
        where: { userId },
        select: { id: true, word: true, meaningVi: true, synonyms: true, antonyms: true },
      }),
    ]);

    // Find words in user's vocabulary related to the queried word
    const localSynonyms: WordRelationItem[] = [];
    const localAntonyms: WordRelationItem[] = [];

    for (const uw of userWords) {
      if (Array.isArray(uw.synonyms)) {
        const hasSyn = (uw.synonyms as any[]).some(
          (s) => s && typeof s.word === 'string' && s.word.trim().toLowerCase() === cleanTerm,
        );
        if (hasSyn) {
          localSynonyms.push({
            word: uw.word,
            meaningVi: uw.meaningVi,
            inUserVocabulary: true,
            wordId: uw.id,
          });
        }
      }
      if (Array.isArray(uw.antonyms)) {
        const hasAnt = (uw.antonyms as any[]).some(
          (a) => a && typeof a.word === 'string' && a.word.trim().toLowerCase() === cleanTerm,
        );
        if (hasAnt) {
          localAntonyms.push({
            word: uw.word,
            meaningVi: uw.meaningVi,
            inUserVocabulary: true,
            wordId: uw.id,
          });
        }
      }
    }

    // Step 1: Query Wiktionary (Audio & IPA) and Groq LLM (Lexicographer) in parallel
    const [wiktionaryResult, llmResult] = await Promise.all([
      this.wiktionaryService.lookup(rawWord.trim()),
      this.llmService.spellcheckAndEnrich(rawWord.trim(), existingTopics),
    ]);

    const canonicalWord = llmResult.word || cleanTerm;
    const fieldSources: Record<string, FieldSource> = {};

    // 1. Part of Speech
    let partOfSpeech = 'noun';
    if (wiktionaryResult?.partOfSpeech) {
      partOfSpeech = wiktionaryResult.partOfSpeech;
      fieldSources.partOfSpeech = 'wiktionary';
    } else if (llmResult?.partOfSpeech) {
      partOfSpeech = llmResult.partOfSpeech;
      fieldSources.partOfSpeech = 'groq';
    }

    // 2. Phonetic IPA
    let phonetic = '';
    if (wiktionaryResult?.phonetic) {
      phonetic = wiktionaryResult.phonetic;
      fieldSources.phonetic = 'wiktionary';
    } else if (llmResult?.phonetic) {
      phonetic = llmResult.phonetic;
      fieldSources.phonetic = 'groq';
    }

    // 3. Definition EN
    let meaningEn = '';
    if (wiktionaryResult?.definition) {
      meaningEn = wiktionaryResult.definition;
      fieldSources.meaningEn = 'wiktionary';
    } else if (llmResult?.meaningEn) {
      meaningEn = llmResult.meaningEn;
      fieldSources.meaningEn = 'groq';
    }

    // 4. Example EN
    let example = '';
    if (wiktionaryResult?.example) {
      example = wiktionaryResult.example;
      fieldSources.example = 'wiktionary';
    } else if (llmResult?.example) {
      example = llmResult.example;
      fieldSources.example = 'groq';
    }

    // 5. Audio URL (Extracted from Wiktionary Commons)
    let audioUrl = '';
    if (wiktionaryResult?.audioUrl) {
      audioUrl = wiktionaryResult.audioUrl;
      fieldSources.audioUrl = 'wiktionary';
    }

    // 6. Vietnamese meaning (meaningVi): Handled 100% by Groq LLM
    let meaningVi = llmResult?.meaningVi || '';
    if (meaningVi) {
      fieldSources.meaningVi = 'groq';
    }

    // 7. Aggregate multi-sense definitions & example translations directly from Groq LLM
    const meanings: WordMeaningItem[] = [];
    const groqSenses = llmResult?.senses || [];

    if (groqSenses.length > 0) {
      for (let idx = 0; idx < groqSenses.length; idx++) {
        const s = groqSenses[idx];
        const isMainSense = idx === 0;
        meanings.push({
          id: s.id || `meaning-${idx + 1}`,
          partOfSpeech: s.partOfSpeech || (isMainSense ? partOfSpeech : 'noun'),
          meaningVi: s.meaningVi || (isMainSense ? meaningVi : ''),
          meaningEn: s.meaningEn || (isMainSense && meaningEn ? meaningEn : ''),
          example: s.example || (isMainSense && example ? example : ''),
          exampleVi: s.exampleVi || '',
          isMain: isMainSense,
        });
      }
    } else {
      meanings.push({
        id: 'meaning-1',
        partOfSpeech,
        meaningVi,
        meaningEn,
        example,
        exampleVi: llmResult?.exampleVi || '',
        isMain: true,
      });
    }

    let exampleVi = llmResult?.exampleVi || '';
    fieldSources.exampleVi = 'groq';

    // Sync top-level fields back from the primary sense (isMain: true)
    const mainMeaningItem = meanings.find((m) => m.isMain) || meanings[0];
    if (mainMeaningItem) {
      if (mainMeaningItem.meaningEn) meaningEn = mainMeaningItem.meaningEn;
      if (mainMeaningItem.example) example = mainMeaningItem.example;
      if (mainMeaningItem.exampleVi) exampleVi = mainMeaningItem.exampleVi;
      if (mainMeaningItem.partOfSpeech) partOfSpeech = mainMeaningItem.partOfSpeech;
      if (mainMeaningItem.meaningVi) meaningVi = mainMeaningItem.meaningVi;
    }

    // 8. Main topic & sub-tags: Handled by Groq
    fieldSources.topics = 'groq';

    // 9. Aggregate Synonyms & Antonyms (combining local vocabulary + LLM output)
    const userWordsMap = new Map<string, { id: string; meaningVi: string }>();
    for (const uw of userWords) {
      userWordsMap.set(uw.word.trim().toLowerCase(), { id: uw.id, meaningVi: uw.meaningVi });
    }

    const mergedSynonymsMap = new Map<string, WordRelationItem>();
    for (const ls of localSynonyms) {
      mergedSynonymsMap.set(ls.word.toLowerCase(), ls);
    }
    if (Array.isArray(llmResult?.synonyms)) {
      for (const gs of llmResult.synonyms) {
        const wLower = gs.word.trim().toLowerCase();
        if (wLower === cleanTerm) continue; // Skip if it is the target word itself
        const existingInUser = userWordsMap.get(wLower);
        if (!mergedSynonymsMap.has(wLower)) {
          mergedSynonymsMap.set(wLower, {
            word: gs.word.trim(),
            meaningVi: gs.meaningVi || existingInUser?.meaningVi || '',
            inUserVocabulary: Boolean(existingInUser),
            wordId: existingInUser?.id,
          });
        } else if (existingInUser) {
          const item = mergedSynonymsMap.get(wLower)!;
          item.inUserVocabulary = true;
          item.wordId = existingInUser.id;
          if (!item.meaningVi) item.meaningVi = existingInUser.meaningVi;
        }
      }
    }

    const mergedAntonymsMap = new Map<string, WordRelationItem>();
    for (const la of localAntonyms) {
      mergedAntonymsMap.set(la.word.toLowerCase(), la);
    }
    if (Array.isArray(llmResult?.antonyms)) {
      for (const ga of llmResult.antonyms) {
        const wLower = ga.word.trim().toLowerCase();
        if (wLower === cleanTerm) continue;
        const existingInUser = userWordsMap.get(wLower);
        if (!mergedAntonymsMap.has(wLower)) {
          mergedAntonymsMap.set(wLower, {
            word: ga.word.trim(),
            meaningVi: ga.meaningVi || existingInUser?.meaningVi || '',
            inUserVocabulary: Boolean(existingInUser),
            wordId: existingInUser?.id,
          });
        } else if (existingInUser) {
          const item = mergedAntonymsMap.get(wLower)!;
          item.inUserVocabulary = true;
          item.wordId = existingInUser.id;
          if (!item.meaningVi) item.meaningVi = existingInUser.meaningVi;
        }
      }
    }

    return {
      word: canonicalWord,
      isTypo: llmResult.isTypo,
      correctedWord: llmResult.correctedWord,
      phonetic,
      audioUrl,
      partOfSpeech,
      meaningVi,
      meaningEn,
      example,
      exampleVi,
      meanings,
      synonyms: Array.from(mergedSynonymsMap.values()),
      antonyms: Array.from(mergedAntonymsMap.values()),
      recommendedTopicId: llmResult.recommendedTopicId,
      suggestedTags: llmResult.suggestedTags,
      fieldSources,
    };
  }

  async create(dto: CreateWordDto, userId: string) {
    const cleanWord = dto.word.trim();

    // Check for duplicate word in user's vocabulary before creating
    const existing = await this.prisma.word.findFirst({
      where: {
        userId,
        word: { equals: cleanWord, mode: 'insensitive' },
      },
    });

    if (existing) {
      throw new ConflictException(`Từ vựng "${cleanWord}" đã tồn tại trong kho của bạn.`);
    }

    // Determine primary meaning from the meanings array if provided
    let primaryMeaningVi = dto.meaningVi.trim();
    let primaryMeaningEn = dto.meaningEn?.trim();
    let primaryPos = dto.partOfSpeech?.trim();
    let primaryExample = dto.example?.trim();
    let primaryExampleVi = dto.exampleVi?.trim();

    if (Array.isArray(dto.meanings) && dto.meanings.length > 0) {
      const mainMeaning = dto.meanings.find((m: any) => m.isMain) || dto.meanings[0];
      if (mainMeaning) {
        if (mainMeaning.meaningVi) primaryMeaningVi = mainMeaning.meaningVi.trim();
        if (mainMeaning.meaningEn) primaryMeaningEn = mainMeaning.meaningEn.trim();
        if (mainMeaning.partOfSpeech) primaryPos = mainMeaning.partOfSpeech.trim();
        if (mainMeaning.example) primaryExample = mainMeaning.example.trim();
        if (mainMeaning.exampleVi) primaryExampleVi = mainMeaning.exampleVi.trim();
      }
    }

    return this.prisma.word.create({
      data: {
        userId,
        word: cleanWord,
        phonetic: dto.phonetic?.trim(),
        audioUrl: dto.audioUrl?.trim(),
        partOfSpeech: primaryPos,
        meaningVi: primaryMeaningVi,
        meaningEn: primaryMeaningEn,
        example: primaryExample,
        exampleVi: primaryExampleVi,
        mainTopicId: dto.mainTopicId || null,
        tags: dto.tags || [],
        meanings: dto.meanings || [],
        synonyms: dto.synonyms || [],
        antonyms: dto.antonyms || [],
      },
      include: {
        mainTopic: true,
        examples: true,
      },
    });
  }

  async findAll(
    userId: string,
    query?: { topicId?: string; search?: string; page?: number; limit?: number },
  ) {
    const page = Math.max(1, Number(query?.page) || 1);
    const limit = Math.max(1, Number(query?.limit) || 20);
    const skip = (page - 1) * limit;

    const where: any = { userId };

    if (query?.topicId) {
      where.mainTopicId = query.topicId;
    }

    if (!query?.search || query.search.trim().length === 0) {
      const [total, data] = await Promise.all([
        this.prisma.word.count({ where }),
        this.prisma.word.findMany({
          where,
          include: {
            mainTopic: true,
            examples: true,
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
      ]);

      return {
        data,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      };
    }

    const search = query.search.trim();

    // 1. Basic direct search (Tier 1)
    const directWords = await this.prisma.word.findMany({
      where: {
        ...where,
        OR: [
          { word: { contains: search, mode: 'insensitive' } },
          { meaningVi: { contains: search, mode: 'insensitive' } },
          { meaningEn: { contains: search, mode: 'insensitive' } },
          { tags: { has: search } },
        ],
      },
      include: {
        mainTopic: true,
        examples: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    // Check if search query is Vietnamese or matches any meaningVi
    const isVietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(search);
    const hasMeaningMatch = directWords.some(
      (w) => w.meaningVi.toLowerCase().includes(search.toLowerCase()),
    );

    // Collect matched word IDs
    const resultMap = new Map<string, any>();
    for (const w of directWords) {
      resultMap.set(w.id, w);
    }

    // If searching in Vietnamese or matching meanings: apply synonym cluster matching
    if (isVietnamese || hasMeaningMatch) {
      // Load all user words to evaluate synonym cluster relations
      const allUserWords = await this.prisma.word.findMany({
        where: { userId },
        include: { mainTopic: true, examples: true },
      });

      // Collect English words belonging to the directly matched cluster
      const matchedEnglishWords = new Set<string>();
      for (const w of directWords) {
        matchedEnglishWords.add(w.word.toLowerCase());
        if (Array.isArray(w.synonyms)) {
          for (const s of w.synonyms as any[]) {
            if (s && s.word) matchedEnglishWords.add(String(s.word).toLowerCase());
          }
        }
      }

      // Scan user vocabulary to check if any word belongs to this synonym cluster
      for (const uw of allUserWords) {
        if (resultMap.has(uw.id)) continue;

        const uwWordLower = uw.word.toLowerCase();
        let isRelated = matchedEnglishWords.has(uwWordLower);

        if (!isRelated && Array.isArray(uw.synonyms)) {
          isRelated = (uw.synonyms as any[]).some(
            (s) => s && s.word && matchedEnglishWords.has(String(s.word).toLowerCase()),
          );
        }

        if (isRelated) {
          resultMap.set(uw.id, uw);
        }
      }

      // Tier 2: AI Semantic Expansion when direct search yields zero results
      if (resultMap.size === 0 && isVietnamese) {
        try {
          const expandedKeywords = await this.llmService.expandVietnameseSearchSemantic(search);
          if (expandedKeywords.length > 0) {
            for (const kw of expandedKeywords) {
              const kwLower = kw.toLowerCase();
              const semanticWords = allUserWords.filter((w) =>
                w.meaningVi.toLowerCase().includes(kwLower),
              );
              for (const sw of semanticWords) {
                resultMap.set(sw.id, sw);
              }
            }
          }
        } catch (err) {
          // Ignore semantic LLM errors so the primary search flow is never blocked
        }
      }
    }

    const allMatchedWords = Array.from(resultMap.values());
    const total = allMatchedWords.length;
    const paginatedWords = allMatchedWords.slice(skip, skip + limit);

    return {
      data: paginatedWords,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async findOne(id: string, userId: string) {
    const word = await this.prisma.word.findFirst({
      where: { id, userId },
      include: {
        mainTopic: true,
        examples: true,
      },
    });
    if (!word) {
      throw new NotFoundException('Không tìm thấy từ vựng');
    }
    return word;
  }

  async update(id: string, dto: UpdateWordDto, userId: string) {
    const existing = await this.findOne(id, userId);

    if (dto.word && dto.word.trim().toLowerCase() !== existing.word.toLowerCase()) {
      const duplicate = await this.prisma.word.findFirst({
        where: {
          userId,
          word: { equals: dto.word.trim(), mode: 'insensitive' },
          id: { not: id },
        },
      });
      if (duplicate) {
        throw new ConflictException(`Từ vựng "${dto.word.trim()}" đã tồn tại trong kho của bạn.`);
      }
    }

    // Sync primary meaning if the meanings array is updated
    let meaningVi = dto.meaningVi !== undefined ? dto.meaningVi : existing.meaningVi;
    let meaningEn = dto.meaningEn !== undefined ? dto.meaningEn : existing.meaningEn;
    let partOfSpeech = dto.partOfSpeech !== undefined ? dto.partOfSpeech : existing.partOfSpeech;
    let example = dto.example !== undefined ? dto.example : existing.example;
    let exampleVi = dto.exampleVi !== undefined ? dto.exampleVi : existing.exampleVi;

    if (Array.isArray(dto.meanings) && dto.meanings.length > 0) {
      const mainMeaning = dto.meanings.find((m: any) => m.isMain) || dto.meanings[0];
      if (mainMeaning) {
        if (mainMeaning.meaningVi) meaningVi = mainMeaning.meaningVi;
        if (mainMeaning.meaningEn !== undefined) meaningEn = mainMeaning.meaningEn;
        if (mainMeaning.partOfSpeech) partOfSpeech = mainMeaning.partOfSpeech;
        if (mainMeaning.example !== undefined) example = mainMeaning.example;
        if (mainMeaning.exampleVi !== undefined) exampleVi = mainMeaning.exampleVi;
      }
    }

    return this.prisma.word.update({
      where: { id },
      data: {
        word: dto.word !== undefined ? dto.word.trim() : undefined,
        phonetic: dto.phonetic !== undefined ? dto.phonetic?.trim() : undefined,
        audioUrl: dto.audioUrl !== undefined ? dto.audioUrl?.trim() : undefined,
        partOfSpeech,
        mainTopicId: dto.mainTopicId !== undefined ? dto.mainTopicId : undefined,
        tags: dto.tags !== undefined ? dto.tags : undefined,
        meaningVi,
        meaningEn,
        example,
        exampleVi,
        meanings: dto.meanings !== undefined ? dto.meanings : undefined,
        synonyms: dto.synonyms !== undefined ? dto.synonyms : undefined,
        antonyms: dto.antonyms !== undefined ? dto.antonyms : undefined,
      },
      include: {
        mainTopic: true,
        examples: true,
      },
    });
  }

  async remove(id: string, userId: string) {
    await this.findOne(id, userId);
    return this.prisma.word.delete({
      where: { id },
    });
  }

  async generateExampleForTag(
    id: string,
    dto: GenerateExampleDto,
    userId: string,
  ) {
    const word = await this.findOne(id, userId);
    const targetPos = dto.partOfSpeech || word.partOfSpeech || 'noun';
    const result = await this.llmService.generateExampleForTag(
      word.word,
      targetPos,
      dto.topicOrTag,
      {
        meaningVi: dto.meaningVi || word.meaningVi,
        meaningEn: dto.meaningEn || word.meaningEn,
      },
    );

    return this.prisma.wordExample.create({
      data: {
        wordId: id,
        topicOrTag: dto.topicOrTag,
        example: result.example,
        exampleVi: result.exampleVi || '',
      },
    });
  }

  async removeExample(wordId: string, exampleId: string, userId: string) {
    await this.findOne(wordId, userId);
    return this.prisma.wordExample.delete({
      where: {
        id: exampleId,
        wordId,
      },
    });
  }

  /**
   * Retrieve Spaced Repetition (SRS) overview stats across 7 stages (0, 1, 3, 7, 14, 30, 60 days)
   * and the list of words scheduled for review filtered by topic / study mode
   */
  async getSrsOverview(
    userId: string,
    query?: {
      topicIds?: string;
      mode?: 'srs' | 'cram';
      limit?: number;
    },
  ) {
    const now = new Date();
    const [topics, allWords] = await Promise.all([
      this.prisma.topic.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.word.findMany({
        where: { userId },
        include: {
          mainTopic: true,
          examples: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const isWordDue = (w: any) => {
      if (!w.nextReviewAt) return true;
      return new Date(w.nextReviewAt) <= now;
    };

    const isWordNew = (w: any) => {
      return (w.srsStage ?? 0) === 0 && !w.lastReviewed;
    };

    // Distribution across 7 SRS stages (0 -> 6)
    const stageCounts = [0, 0, 0, 0, 0, 0, 0];
    let totalDueCount = 0;
    let totalNewCount = 0;

    for (const w of allWords) {
      const st = Math.max(0, Math.min(6, w.srsStage ?? 0));
      stageCounts[st]++;
      if (isWordDue(w)) totalDueCount++;
      if (isWordNew(w)) totalNewCount++;
    }

    const stageDistribution = SRS_INTERVAL_DAYS.map((intervalDays, stage) => ({
      stage,
      intervalDays,
      count: stageCounts[stage],
    }));

    // Per-topic statistics (includes words matching mainTopicId or having a tag equal to the topic name)
    const topicStats = topics.map((t) => {
      const topicNameLower = t.name.trim().toLowerCase();
      const wordsInTopic = allWords.filter((w) => {
        if (w.mainTopicId === t.id) return true;
        if (Array.isArray(w.tags)) {
          return w.tags.some(
            (tag) => tag.trim().replace(/^#+/, '').trim().toLowerCase() === topicNameLower,
          );
        }
        return false;
      });

      const dueCount = wordsInTopic.filter(isWordDue).length;
      const newCount = wordsInTopic.filter(isWordNew).length;

      return {
        topicId: t.id,
        topicName: t.name,
        description: t.description || '',
        totalCount: wordsInTopic.length,
        dueCount,
        newCount,
      };
    });

    // Check words without an assigned main topic
    const uncategorizedWords = allWords.filter((w) => !w.mainTopicId);
    if (uncategorizedWords.length > 0) {
      topicStats.push({
        topicId: 'uncategorized',
        topicName: 'Chưa phân loại',
        description: 'Các từ vựng chưa gắn vào chủ đề chính cụ thể',
        totalCount: uncategorizedWords.length,
        dueCount: uncategorizedWords.filter(isWordDue).length,
        newCount: uncategorizedWords.filter(isWordNew).length,
      });
    }

    // Filter words by selected topicIds list
    const rawTopicIds = query?.topicIds
      ? query.topicIds
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const selectedTopicNamesLower = new Set<string>();
    for (const tid of rawTopicIds) {
      const found = topics.find((t) => t.id === tid);
      if (found) {
        selectedTopicNamesLower.add(found.name.trim().toLowerCase());
      }
    }

    let candidateWords = allWords;
    if (rawTopicIds.length > 0 && !rawTopicIds.includes('all')) {
      candidateWords = allWords.filter((w) => {
        if (w.mainTopicId && rawTopicIds.includes(w.mainTopicId)) return true;
        if (!w.mainTopicId && rawTopicIds.includes('uncategorized')) return true;
        if (Array.isArray(w.tags) && selectedTopicNamesLower.size > 0) {
          return w.tags.some((tag) =>
            selectedTopicNamesLower.has(tag.trim().replace(/^#+/, '').trim().toLowerCase()),
          );
        }
        return false;
      });
    }

    const mode = query?.mode === 'cram' ? 'cram' : 'srs';
    if (mode === 'srs') {
      candidateWords = candidateWords.filter(isWordDue);
    }

    // Smart sorting: prioritize most overdue words -> new words -> lower SRS stage first
    candidateWords.sort((a, b) => {
      const aDue = a.nextReviewAt ? new Date(a.nextReviewAt).getTime() : 0;
      const bDue = b.nextReviewAt ? new Date(b.nextReviewAt).getTime() : 0;
      if (aDue !== bDue) return aDue - bDue;
      return (a.srsStage ?? 0) - (b.srsStage ?? 0);
    });

    const totalMatchingWords = candidateWords.length;
    const limit = query?.limit && query.limit > 0 ? Number(query.limit) : 0;
    const sessionWords = limit > 0 ? candidateWords.slice(0, limit) : candidateWords;

    const sessions = await this.getSrsSessions(userId);

    return {
      totalWords: allWords.length,
      totalDueCount,
      totalNewCount,
      stageDistribution,
      topicStats,
      totalMatchingWords,
      sessionWords,
      sessions,
    };
  }

  /**
   * Retrieve user's Spaced Repetition session history
   */
  async getSrsSessions(userId: string) {
    await this.ensureSrsSessionsTable();
    try {
      const rows = await this.prisma.$queryRawUnsafe<any[]>(
        `SELECT
          "id",
          "topic_label" AS "topicLabel",
          "total_words" AS "totalWords",
          "first_try_correct_count" AS "firstTryCorrectCount",
          "total_attempts" AS "totalAttempts",
          "items",
          "created_at" AS "createdAt"
         FROM "srs_sessions"
         WHERE "user_id" = $1
         ORDER BY "created_at" DESC
         LIMIT 50`,
        userId,
      );
      return rows.map((r) => ({
        id: r.id,
        topicLabel: r.topicLabel || 'Tất cả chủ đề',
        totalWords: Number(r.totalWords || 0),
        firstTryCorrectCount: Number(r.firstTryCorrectCount || 0),
        totalAttempts: Number(r.totalAttempts || 0),
        items: Array.isArray(r.items) ? r.items : [],
        createdAt: r.createdAt,
      }));
    } catch (err) {
      console.error('Failed to query srs_sessions:', err);
      return [];
    }
  }

  /**
   * Persist a completed Spaced Repetition review session to history
   */
  async saveSrsSession(dto: SaveSrsSessionDto, userId: string) {
    await this.ensureSrsSessionsTable();
    const id = randomUUID();
    const now = new Date();
    const itemsJson = JSON.stringify(Array.isArray(dto.items) ? dto.items : []);

    await this.prisma.$executeRawUnsafe(
      `INSERT INTO "srs_sessions" (
        "id",
        "user_id",
        "topic_label",
        "total_words",
        "first_try_correct_count",
        "total_attempts",
        "items",
        "created_at"
      ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
      id,
      userId,
      dto.topicLabel || 'Tất cả chủ đề',
      dto.totalWords || 0,
      dto.firstTryCorrectCount || 0,
      dto.totalAttempts || 0,
      itemsJson,
      now,
    );

    return {
      id,
      topicLabel: dto.topicLabel || 'Tất cả chủ đề',
      totalWords: dto.totalWords || 0,
      firstTryCorrectCount: dto.firstTryCorrectCount || 0,
      totalAttempts: dto.totalAttempts || 0,
      items: Array.isArray(dto.items) ? dto.items : [],
      createdAt: now.toISOString(),
    };
  }

  /**
   * Update Spaced Repetition progress after answering a review question
   * Interval milestones (days): 0, 1, 3, 7, 14, 30, 60 (srsStage 0 -> 6)
   */
  async submitSrsReview(
    id: string,
    isCorrect: boolean,
    userId: string,
    baseStage?: number,
  ) {
    const word = await this.findOne(id, userId);
    const previousStage = Math.max(
      0,
      Math.min(6, baseStage !== undefined ? baseStage : (word.srsStage ?? 0)),
    );

    let newStage: number;
    if (isCorrect) {
      newStage = Math.min(previousStage + 1, 6);
    } else {
      newStage = previousStage <= 2 ? 0 : previousStage - 2;
    }

    const intervalDays = SRS_INTERVAL_DAYS[newStage];
    const now = new Date();
    const nextReviewAt = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);

    const updatedWord = await this.prisma.word.update({
      where: { id },
      data: {
        srsStage: newStage,
        lastReviewed: now,
        nextReviewAt,
      },
      include: {
        mainTopic: true,
        examples: true,
      },
    });

    return {
      word: updatedWord,
      previousStage,
      newStage,
      intervalDays,
      previousIntervalDays: SRS_INTERVAL_DAYS[previousStage],
      nextReviewAt,
    };
  }

  /**
   * Evaluate free-form answers in an SRS session (Vietnamese meaning, Synonyms/Antonyms, Custom sentence)
   */
  async evaluateSrsAnswer(dto: EvaluateSrsAnswerDto, userId: string) {
    const word = await this.findOne(dto.wordId, userId);
    return this.llmService.evaluateSrsAnswer({
      word: word.word,
      partOfSpeech: word.partOfSpeech || 'noun',
      meaningVi: word.meaningVi,
      meaningEn: word.meaningEn || undefined,
      meanings: Array.isArray(word.meanings) ? (word.meanings as any[]) : [],
      synonyms: Array.isArray(word.synonyms) ? (word.synonyms as any[]) : [],
      antonyms: Array.isArray(word.antonyms) ? (word.antonyms as any[]) : [],
      questionType: dto.questionType,
      userAnswer: dto.userAnswer,
      secondaryAnswer: dto.secondaryAnswer,
    });
  }

  /**
   * Reset all user words back to day 0 (srsStage = 0, nextReviewAt = null, lastReviewed = null)
   */
  async resetAllSrsProgress(userId: string) {
    const res = await this.prisma.word.updateMany({
      where: { userId },
      data: {
        srsStage: 0,
        nextReviewAt: null,
        lastReviewed: null,
      },
    });
    return {
      resetCount: res.count,
    };
  }
}
