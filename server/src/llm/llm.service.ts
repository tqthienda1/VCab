import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Groq from 'groq-sdk';

export interface EnrichedSenseItem {
  id?: string;
  partOfSpeech: string;
  meaningVi: string;
  meaningEn: string;
  example: string;
  exampleVi: string;
}

export interface EnrichedWordRelationItem {
  word: string;
  meaningVi: string;
}

export interface EnrichWordResult {
  word: string;
  isTypo: boolean;
  correctedWord?: string;
  phonetic: string;
  partOfSpeech: string;
  meaningVi: string;
  meaningEn: string;
  example: string;
  exampleVi: string;
  recommendedTopicId?: string;
  suggestedTags: string[];
  senses?: EnrichedSenseItem[];
  synonyms?: EnrichedWordRelationItem[];
  antonyms?: EnrichedWordRelationItem[];
}

export interface TagExampleResult {
  example: string;
  exampleVi: string;
}

export interface SrsEvalContext {
  word: string;
  partOfSpeech: string;
  meaningVi: string;
  meaningEn?: string;
  meanings?: any[];
  synonyms?: any[];
  antonyms?: any[];
  questionType: 'en_to_vi' | 'syn_ant' | 'word_to_usage';
  userAnswer: string;
  secondaryAnswer?: string;
}

export interface SrsEvalResult {
  isCorrect: boolean;
  feedbackVi: string;
  correctedSentence?: string;
  score?: number;
}

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private groq: Groq | null = null;
  private readonly model = 'openai/gpt-oss-20b';

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('GROQ_API_KEY');
    if (apiKey && apiKey.startsWith('gsk_')) {
      this.groq = new Groq({ apiKey });
      this.logger.log('Groq SDK initialized successfully with model openai/gpt-oss-20b');
    } else {
      this.logger.warn(
        'GROQ_API_KEY is not set or invalid. Running LLM service with smart fallback mode.',
      );
    }
  }

  /**
   * Spellcheck, generate EN/VI meanings, examples, and auto-classify Topic
   */
  async spellcheckAndEnrich(
    rawWord: string,
    existingTopics: { id: string; name: string; description?: string }[] = [],
  ): Promise<EnrichWordResult> {
    if (!this.groq) {
      return this.fallbackEnrich(rawWord, existingTopics);
    }

    const topicsContext = existingTopics.length > 0
      ? JSON.stringify(
          existingTopics.map((t) => ({ id: t.id, name: t.name, desc: t.description || '' })),
        )
      : '[]';

    const systemPrompt = `You are an expert English-Vietnamese lexicographer and tutor.
Your task is to analyze the user's input word, check for typos/spelling errors, provide highly accurate modern definitions, identify distinct multi-meaning senses, and classify it into an existing user topic if appropriate.

CRITICAL RULES:
1. Modern Vietnamese Lexicography:
   - "meaningVi" MUST reflect current, standard modern Vietnamese usage in daily and professional life (concise, 1-4 words).
   - NEVER use archaic, obsolete, historical, or misleading dictionary definitions (e.g., for "optimize", the meaning MUST be "tối ưu hóa", NEVER "lạc quan").
2. Multi-Sense Senses (Nét nghĩa đa nghĩa):
   - In "senses", provide 1 to 4 distinct common meanings or common parts of speech (e.g., for "spring": sense 1 "mùa xuân", sense 2 "con suối", sense 3 "lò xo"; for "book": sense 1 "quyển sách", sense 2 "đặt chỗ").
   - Sort senses by modern usage frequency.
   - The first sense in "senses" MUST match the primary top-level fields (partOfSpeech, meaningVi, meaningEn, example, exampleVi).
   - For each sense in "senses", provide:
     - partOfSpeech: "noun" | "verb" | "adjective" | "adverb" | "idiom" | "preposition"
     - meaningVi: concise modern Vietnamese definition (1-4 words)
     - meaningEn: clear, simple English definition
     - example: one practical English example sentence highlighting this exact sense
     - exampleVi: natural Vietnamese translation of that example sentence
3. Synonyms & Antonyms (Từ đồng nghĩa & Trái nghĩa):
   - Provide "synonyms" and "antonyms" ONLY IF genuine, natural, common synonyms/antonyms exist in the real world for this word.
   - For concrete nouns, tools, specific materials, or technical terms that lack natural opposites or equivalents (e.g., "pencil", "oxygen", "iron", "keyboard"), leave the list EMPTY []! NEVER invent unnatural, clumsy, or forced synonyms/antonyms.
   - For each item in "synonyms" and "antonyms", provide:
     - word: English word/phrase (e.g. "expand", "soar")
     - meaningVi: concise Vietnamese meaning in this context (1-3 words, e.g. "mở rộng", "tăng vọt")
   - Maximum 3 to 5 items per list.

Available user topics:
${topicsContext}

OUTPUT IN STRICT JSON ONLY, adhering to this schema:
{
  "word": "canonical correct word",
  "isTypo": boolean,
  "correctedWord": "string or null if no typo",
  "phonetic": "IPA pronunciation, e.g. /ˈkəm.pjuː.tər/",
  "partOfSpeech": "noun | verb | adjective | adverb | idiom | preposition",
  "meaningVi": "concise, accurate modern Vietnamese meaning (e.g. tối ưu hóa)",
  "meaningEn": "clear, simple English explanation",
  "example": "a practical English example sentence in everyday or professional context",
  "exampleVi": "natural Vietnamese translation of the example sentence",
  "recommendedTopicId": "id of the best matching topic from the provided list, or null if none match",
  "suggestedTags": ["tag1", "tag2"],
  "senses": [
    {
      "partOfSpeech": "noun | verb | adjective | adverb | idiom | preposition",
      "meaningVi": "concise modern Vietnamese meaning",
      "meaningEn": "clear English explanation",
      "example": "practical English example sentence",
      "exampleVi": "natural Vietnamese translation"
    }
  ],
  "synonyms": [
    {
      "word": "synonym in English",
      "meaningVi": "concise Vietnamese meaning"
    }
  ],
  "antonyms": [
    {
      "word": "antonym in English",
      "meaningVi": "concise Vietnamese meaning"
    }
  ]
}`;

    try {
      const completion = await this.groq.chat.completions.create({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Analyze the word: "${rawWord}"` },
        ],
        model: this.model,
        response_format: { type: 'json_object' },
        temperature: 0.2,
      });

      const content = completion.choices[0]?.message?.content;
      if (!content) {
        return this.fallbackEnrich(rawWord, existingTopics);
      }

      const parsed = JSON.parse(content);
      let parsedSenses: EnrichedSenseItem[] = [];
      if (Array.isArray(parsed.senses) && parsed.senses.length > 0) {
        parsedSenses = parsed.senses.map((s: any, idx: number) => ({
          id: s.id || `meaning-${idx + 1}`,
          partOfSpeech: s.partOfSpeech || parsed.partOfSpeech || 'noun',
          meaningVi: s.meaningVi || parsed.meaningVi || '',
          meaningEn: s.meaningEn || parsed.meaningEn || '',
          example: s.example || parsed.example || '',
          exampleVi: s.exampleVi || parsed.exampleVi || '',
        }));
      } else {
        parsedSenses = [
          {
            id: 'meaning-1',
            partOfSpeech: parsed.partOfSpeech || 'noun',
            meaningVi: parsed.meaningVi || '',
            meaningEn: parsed.meaningEn || '',
            example: parsed.example || '',
            exampleVi: parsed.exampleVi || '',
          },
        ];
      }

      const parsedSynonyms: EnrichedWordRelationItem[] = Array.isArray(parsed.synonyms)
        ? parsed.synonyms
            .filter((s: any) => s && s.word && typeof s.word === 'string' && s.word.trim().length > 0)
            .map((s: any) => ({
              word: s.word.trim(),
              meaningVi: s.meaningVi ? String(s.meaningVi).trim() : '',
            }))
        : [];

      const parsedAntonyms: EnrichedWordRelationItem[] = Array.isArray(parsed.antonyms)
        ? parsed.antonyms
            .filter((a: any) => a && a.word && typeof a.word === 'string' && a.word.trim().length > 0)
            .map((a: any) => ({
              word: a.word.trim(),
              meaningVi: a.meaningVi ? String(a.meaningVi).trim() : '',
            }))
        : [];

      return {
        word: parsed.word || rawWord,
        isTypo: Boolean(parsed.isTypo),
        correctedWord: parsed.correctedWord || undefined,
        phonetic: parsed.phonetic || '',
        partOfSpeech: parsed.partOfSpeech || 'noun',
        meaningVi: parsed.meaningVi || '',
        meaningEn: parsed.meaningEn || '',
        example: parsed.example || '',
        exampleVi: parsed.exampleVi || '',
        recommendedTopicId: parsed.recommendedTopicId || undefined,
        suggestedTags: Array.isArray(parsed.suggestedTags) ? parsed.suggestedTags : [],
        senses: parsedSenses,
        synonyms: parsedSynonyms,
        antonyms: parsedAntonyms,
      };
    } catch (error: any) {
      this.logger.error(`Groq LLM error: ${error.message}`);
      return this.fallbackEnrich(rawWord, existingTopics);
    }
  }

  /**
   * Generate a contextual example sentence for a sub-topic / tag, optionally constrained to a specific sense
   */
  async generateExampleForTag(
    word: string,
    partOfSpeech: string,
    topicOrTag: string,
    meaningContext?: { meaningVi?: string; meaningEn?: string },
  ): Promise<TagExampleResult> {
    if (!this.groq) {
      return {
        example: `This is an example sentence demonstrating "${word}" in the context of ${topicOrTag}.`,
        exampleVi: `Đây là câu ví dụ minh họa từ "${word}" trong bối cảnh ${topicOrTag}.`,
      };
    }

    const senseConstraint = meaningContext?.meaningVi
      ? `\nCRITICAL SENSE REQUIREMENT: The sentence MUST specifically illustrate this exact sense: "${meaningContext.meaningVi}"${
          meaningContext.meaningEn ? ` (${meaningContext.meaningEn})` : ''
        } of the word "${word}". Do NOT use any other meaning of this word.`
      : '';

    const systemPrompt = `You are an expert English language coach and lexicographer.
Generate a realistic, natural example sentence for the word "${word}" (${partOfSpeech}) specifically tailored to the topic/context: "${topicOrTag}".${senseConstraint}
Provide both the English sentence and its natural Vietnamese translation.

OUTPUT IN STRICT JSON ONLY:
{
  "example": "English sentence",
  "exampleVi": "natural Vietnamese translation"
}`;

    try {
      const userContent = meaningContext?.meaningVi
        ? `Word: "${word}" (${partOfSpeech})\nTarget Sense: "${meaningContext.meaningVi}"\nContext/Topic: "${topicOrTag}"`
        : `Word: "${word}" (${partOfSpeech})\nContext/Topic: "${topicOrTag}"`;

      const completion = await this.groq.chat.completions.create({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
        model: this.model,
        response_format: { type: 'json_object' },
        temperature: 0.4,
      });

      const content = completion.choices[0]?.message?.content;
      if (!content) throw new Error('No content returned from Groq');

      return JSON.parse(content);
    } catch (error: any) {
      this.logger.error(`Generate example for tag error: ${error.message}`);
      return {
        example: `We applied the concept of ${word} when working on ${topicOrTag}.`,
        exampleVi: `Chúng tôi đã áp dụng khái niệm ${word} khi làm việc về ${topicOrTag}.`,
      };
    }
  }

  /**
   * Enrich English definition (meaningEn), example sentence (example), and translation (exampleVi) for each sense
   */
  async enrichMultipleSenses(
    word: string,
    senses: Array<{ id: string; partOfSpeech: string; meaningVi: string }>,
  ): Promise<EnrichedSenseItem[]> {
    if (!senses || senses.length === 0) return [];

    if (!this.groq) {
      return senses.map((s) => ({
        id: s.id,
        partOfSpeech: s.partOfSpeech,
        meaningVi: s.meaningVi,
        meaningEn: `Meaning of "${word}" as ${s.partOfSpeech}: ${s.meaningVi}`,
        example: `This is an example showing the use of "${word}" as a ${s.partOfSpeech}.`,
        exampleVi: `Đây là ví dụ minh họa cách dùng từ "${word}" như một ${s.partOfSpeech}.`,
      }));
    }

    const sensesPrompt = JSON.stringify(
      senses.map((s) => ({
        id: s.id,
        partOfSpeech: s.partOfSpeech,
        meaningVi: s.meaningVi,
      })),
    );

    const systemPrompt = `You are an expert English lexicographer and tutor.
For the English word "${word}", you are given a list of distinct senses with their part of speech and Vietnamese meaning:
${sensesPrompt}

For EACH sense in the list, provide:
1. "meaningEn": concise, clear English definition strictly matching that specific sense.
2. "example": one natural, realistic English example sentence illustrating that specific sense.
3. "exampleVi": natural Vietnamese translation of that example sentence.

OUTPUT IN STRICT JSON ONLY, adhering to this schema:
{
  "enrichedSenses": [
    {
      "id": "matching sense id from input",
      "meaningEn": "concise English definition",
      "example": "one natural English example sentence",
      "exampleVi": "natural Vietnamese translation of the example sentence"
    }
  ]
}`;

    try {
      const completion = await this.groq.chat.completions.create({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Enrich senses for the word: "${word}"` },
        ],
        model: this.model,
        response_format: { type: 'json_object' },
        temperature: 0.3,
      });

      const content = completion.choices[0]?.message?.content;
      if (!content) throw new Error('No content returned from Groq');

      const parsed = JSON.parse(content);
      const enrichedMap = new Map<string, any>(
        (Array.isArray(parsed.enrichedSenses) ? parsed.enrichedSenses : []).map((item: any) => [
          item.id,
          item,
        ]),
      );

      return senses.map((s) => {
        const item = enrichedMap.get(s.id);
        return {
          id: s.id,
          partOfSpeech: s.partOfSpeech,
          meaningVi: s.meaningVi,
          meaningEn: item?.meaningEn || `Definition of "${word}"`,
          example: item?.example || '',
          exampleVi: item?.exampleVi || '',
        };
      });
    } catch (error: any) {
      this.logger.error(`enrichMultipleSenses error for "${word}": ${error.message}`);
      return senses.map((s) => ({
        id: s.id,
        partOfSpeech: s.partOfSpeech,
        meaningVi: s.meaningVi,
        meaningEn: `Meaning of "${word}" as ${s.partOfSpeech}: ${s.meaningVi}`,
        example: `An example demonstrating "${word}" as a ${s.partOfSpeech}.`,
        exampleVi: `Ví dụ minh họa từ "${word}" theo dạng ${s.partOfSpeech}.`,
      }));
    }
  }

  /**
   * Suggest a Vietnamese description for a new Topic
   */
  async suggestTopicDescription(topicName: string): Promise<string> {
    if (!this.groq) {
      return `Chủ đề tập trung vào các từ vựng, khái niệm và thuật ngữ trọng tâm về ${topicName}.`;
    }

    const systemPrompt = `Bạn là một chuyên gia ngôn ngữ học và biên soạn từ điển học thuật.
Nhiệm vụ: Viết một đoạn mô tả ngắn gọn, súc tích (1 đến 2 câu, khoảng 20-35 từ) bằng tiếng Việt giải thích rõ nội dung thực chất của chủ đề từ vựng: "${topicName}".

YÊU CẦU BẮT BUỘC VỀ NỘI DUNG:
1. Trả lời trực diện câu hỏi: "Chủ đề này NÓI VỀ ĐIỀU GÌ?" (lĩnh vực, nội dung cốt lõi, kiến thức hoặc hiện tượng trọng tâm).
2. Nêu rõ các khía cạnh hoặc nhóm từ vựng cụ thể mà người học sẽ bắt gặp trong chủ đề này.
3. TUYỆT ĐỐI KHÔNG dùng các mẫu câu chung chung sáo rỗng như: "Chủ đề tổng hợp từ vựng hữu ích...", "Dành cho giao tiếp và thi cử...".
4. Đi thẳng vào định nghĩa và phạm vi thực chất của chủ đề.
5. Chỉ trả về trực tiếp chuỗi văn bản mô tả bằng tiếng Việt, không thêm dấu ngoặc kép, không có lời chào hay định dạng markdown.`;

    try {
      const completion = await this.groq.chat.completions.create({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Chủ đề: ${topicName}` },
        ],
        model: this.model,
        temperature: 0.35,
      });

      const description = completion.choices[0]?.message?.content?.trim();
      return (
        description ||
        `Chủ đề tập trung vào các từ vựng, khái niệm và thuật ngữ trọng tâm về ${topicName}.`
      );
    } catch (error: any) {
      this.logger.error(`Suggest topic description error: ${error.message}`);
      return `Chủ đề tập trung vào các từ vựng, khái niệm và thuật ngữ trọng tâm về ${topicName}.`;
    }
  }

  /**
   * Heuristic fallback when Groq API Key is not configured
   */
  private fallbackEnrich(
    rawWord: string,
    existingTopics: { id: string; name: string }[],
  ): EnrichWordResult {
    const clean = rawWord.trim();
    const fallbackSense: EnrichedSenseItem = {
      id: 'meaning-1',
      partOfSpeech: 'noun',
      meaningVi: `Nghĩa của từ ${clean}`,
      meaningEn: `Definition for ${clean}`,
      example: `Please remember to review the word ${clean} regularly.`,
      exampleVi: `Hãy nhớ ôn lại từ ${clean} thường xuyên nhé.`,
    };

    return {
      word: clean,
      isTypo: false,
      phonetic: '',
      partOfSpeech: 'noun',
      meaningVi: fallbackSense.meaningVi,
      meaningEn: fallbackSense.meaningEn,
      example: fallbackSense.example,
      exampleVi: fallbackSense.exampleVi,
      recommendedTopicId: existingTopics[0]?.id,
      suggestedTags: ['General', 'Daily'],
      senses: [fallbackSense],
      synonyms: [],
      antonyms: [],
    };
  }

  /**
   * Expand Vietnamese search query semantics using Groq LLM (Semantic Search)
   * Surfaces semantically related Vietnamese meanings (e.g., near-synonyms) stored in the database
   */
  async expandVietnameseSearchSemantic(query: string): Promise<string[]> {
    if (!this.groq || !query || query.trim().length === 0) return [];
    try {
      const completion = await this.groq.chat.completions.create({
        messages: [
          {
            role: 'system',
            content: `You are an expert Vietnamese lexical semantic assistant.
Given a Vietnamese query, identify 2 to 4 closely related synonyms, near-synonyms, or semantically equivalent Vietnamese words/phrases that might represent the same core concept in an English vocabulary database (e.g., for "thất bại", return ["thua cuộc", "hỏng việc", "đổ vỡ"]).
Return strictly JSON adhering to this schema:
{
  "keywords": ["keyword1", "keyword2"]
}`,
          },
          { role: 'user', content: query.trim() },
        ],
        model: this.model,
        response_format: { type: 'json_object' },
        temperature: 0.2,
      });

      const content = completion.choices[0]?.message?.content;
      if (!content) return [];
      const parsed = JSON.parse(content);
      return Array.isArray(parsed.keywords)
        ? parsed.keywords
            .filter((k: any) => typeof k === 'string' && k.trim().length > 0)
            .map((k: string) => k.trim())
        : [];
    } catch (error: any) {
      this.logger.warn(`Semantic search expansion error: ${error.message}`);
      return [];
    }
  }

  /**
   * AI-powered grading for Spaced Repetition answers (Vietnamese meaning, Synonyms/Antonyms, Custom sentence)
   */
  async evaluateSrsAnswer(ctx: SrsEvalContext): Promise<SrsEvalResult> {
    const cleanAnswer = (ctx.userAnswer || '').trim();
    const cleanSecondary = (ctx.secondaryAnswer || '').trim();

    if (!cleanAnswer && !cleanSecondary) {
      return {
        isCorrect: false,
        feedbackVi: 'Bạn chưa nhập câu trả lời.',
      };
    }

    // Collect all stored Vietnamese meanings for the word
    const allViMeanings = new Set<string>();
    const addSplitMeanings = (raw?: string) => {
      if (!raw) return;
      allViMeanings.add(raw.trim().toLowerCase());
      raw
        .split(/[,;/|()-]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length > 0)
        .forEach((s) => allViMeanings.add(s));
    };

    addSplitMeanings(ctx.meaningVi);
    if (Array.isArray(ctx.meanings)) {
      for (const m of ctx.meanings) {
        if (m && typeof m.meaningVi === 'string') {
          addSplitMeanings(m.meaningVi);
        }
      }
    }

    // 1. Evaluate English -> Vietnamese question
    if (ctx.questionType === 'en_to_vi') {
      const normalizedUser = cleanAnswer
        .toLowerCase()
        .replace(/[.,!?]/g, '')
        .trim();

      for (const validVi of allViMeanings) {
        if (
          normalizedUser === validVi ||
          (normalizedUser.length >= 3 && validVi.includes(normalizedUser)) ||
          (validVi.length >= 3 && normalizedUser.includes(validVi))
        ) {
          return {
            isCorrect: true,
            feedbackVi: 'Chính xác! Bạn đã nhớ đúng nghĩa tiếng Việt của từ.',
          };
        }
      }

      if (!this.groq) {
        return {
          isCorrect: false,
          feedbackVi: `Chưa khớp với nghĩa trong kho ("${ctx.meaningVi}"). Nếu từ bạn gõ đồng nghĩa, bạn có thể bấm "Tính là Đúng".`,
        };
      }

      try {
        const completion = await this.groq.chat.completions.create({
          messages: [
            {
              role: 'system',
              content: `You are an expert English-Vietnamese vocabulary examiner.
Evaluate if the user's Vietnamese translation is an accurate or acceptable meaning for the English word "${ctx.word}" (${ctx.partOfSpeech}).
Stored Vietnamese meanings: ${Array.from(allViMeanings).join(', ')}.
 English definition: ${ctx.meaningEn || ''}.
Be fair and accept valid Vietnamese synonyms or equivalent phrasing.
Return STRICT JSON ONLY:
{
  "isCorrect": boolean,
  "feedbackVi": "short, encouraging explanation in Vietnamese (1 sentence)"
}`,
            },
            {
              role: 'user',
              content: `User's Vietnamese answer: "${cleanAnswer}"`,
            },
          ],
          model: this.model,
          response_format: { type: 'json_object' },
          temperature: 0.1,
        });

        const content = completion.choices[0]?.message?.content;
        if (content) {
          const parsed = JSON.parse(content);
          return {
            isCorrect: Boolean(parsed.isCorrect),
            feedbackVi:
              parsed.feedbackVi ||
              (parsed.isCorrect
                ? 'Chính xác! Nghĩa tiếng Việt hoàn toàn phù hợp.'
                : `Chưa chính xác. Nghĩa chuẩn của "${ctx.word}" là: ${ctx.meaningVi}.`),
          };
        }
      } catch (err: any) {
        this.logger.warn(`SRS evaluate en_to_vi error: ${err.message}`);
      }

      return {
        isCorrect: false,
        feedbackVi: `Đáp án chưa khớp ("${ctx.meaningVi}").`,
      };
    }

    // 2. Evaluate Synonyms / Antonyms question (syn_ant)
    if (ctx.questionType === 'syn_ant') {
      const synList: string[] = Array.isArray(ctx.synonyms)
        ? ctx.synonyms.map((s: any) => String(s?.word || '').trim().toLowerCase()).filter(Boolean)
        : [];
      const antList: string[] = Array.isArray(ctx.antonyms)
        ? ctx.antonyms.map((a: any) => String(a?.word || '').trim().toLowerCase()).filter(Boolean)
        : [];

      const hasSynTask = synList.length > 0;
      const hasAntTask = antList.length > 0;

      const userSynWords = cleanAnswer
        .toLowerCase()
        .split(/[,;/]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const userAntWords = cleanSecondary
        .toLowerCase()
        .split(/[,;/]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const localSynMatched = !hasSynTask || userSynWords.some((u) => synList.includes(u));
      const localAntMatched = !hasAntTask || userAntWords.some((u) => antList.includes(u));

      if (localSynMatched && localAntMatched) {
        return {
          isCorrect: true,
          feedbackVi: 'Tuyệt vời! Bạn đã nhớ chính xác từ đồng nghĩa / trái nghĩa.',
        };
      }

      if (this.groq) {
        try {
          const completion = await this.groq.chat.completions.create({
            messages: [
              {
                role: 'system',
                content: `You are an English vocabulary examiner.
Target word: "${ctx.word}" (${ctx.partOfSpeech} - ${ctx.meaningVi}).
Known synonyms: ${synList.join(', ') || 'none'}.
Known antonyms: ${antList.join(', ') || 'none'}.
Check if the user's provided synonym (if required: ${hasSynTask}) and antonym (if required: ${hasAntTask}) are valid in English for "${ctx.word}".
Note: The user only needs to provide AT LEAST ONE valid synonym (when synonyms exist) and AT LEAST ONE valid antonym (when antonyms exist), and must not type "${ctx.word}" itself.
Return STRICT JSON ONLY:
{
  "isCorrect": boolean,
  "feedbackVi": "short feedback in Vietnamese (1-2 sentences)"
}`,
              },
              {
                role: 'user',
                content: `User synonym input: "${cleanAnswer}"\nUser antonym input: "${cleanSecondary}"`,
              },
            ],
            model: this.model,
            response_format: { type: 'json_object' },
            temperature: 0.1,
          });

          const content = completion.choices[0]?.message?.content;
          if (content) {
            const parsed = JSON.parse(content);
            return {
              isCorrect: Boolean(parsed.isCorrect),
              feedbackVi:
                parsed.feedbackVi ||
                (parsed.isCorrect
                  ? 'Chính xác! Từ đồng nghĩa / trái nghĩa hợp lệ.'
                  : 'Từ đồng nghĩa hoặc trái nghĩa chưa chính xác.'),
            };
          }
        } catch (err: any) {
          this.logger.warn(`SRS evaluate syn_ant error: ${err.message}`);
        }
      }

      return {
        isCorrect: false,
        feedbackVi: 'Từ đồng nghĩa / trái nghĩa chưa khớp với danh sách của từ này.',
      };
    }

    // 3. Evaluate Word -> Usage question (User writes a custom sentence with the target word)
    const targetLower = ctx.word.trim().toLowerCase();
    const stem = targetLower.length > 4 ? targetLower.slice(0, -1) : targetLower;
    const containsWord = cleanAnswer.toLowerCase().includes(stem);
    const wordCount = cleanAnswer.split(/\s+/).filter(Boolean).length;

    if (!containsWord) {
      return {
        isCorrect: false,
        feedbackVi: `Câu của bạn chưa có sự xuất hiện của từ vựng "${ctx.word}". Hãy đặt một câu tiếng Anh có chứa từ này nhé!`,
      };
    }

    if (wordCount < 3) {
      return {
        isCorrect: false,
        feedbackVi: `Câu quá ngắn. Hãy viết một câu tiếng Anh hoàn chỉnh (tối thiểu 3 từ) sử dụng từ "${ctx.word}".`,
      };
    }

    if (!this.groq) {
      return {
        isCorrect: true,
        score: 85,
        feedbackVi: `Tốt lắm! Bạn đã đặt câu hợp lệ với từ "${ctx.word}".`,
      };
    }

    try {
      const completion = await this.groq.chat.completions.create({
        messages: [
          {
            role: 'system',
            content: `You are an encouraging English writing coach evaluating a student's practice sentence.
Target word: "${ctx.word}" (${ctx.partOfSpeech})
Vietnamese meaning: "${ctx.meaningVi}"
English definition: "${ctx.meaningEn || ''}"

Rules for evaluation:
1. Check if the student's sentence uses "${ctx.word}" (or a valid inflected form) in a meaningful context and with understandable grammar.
2. Mark "isCorrect": true if the word is used with the right meaning and basic sentence structure, even if there are minor capitalization, punctuation, or small article typos.
3. Mark "isCorrect": false ONLY if the sentence is gibberish, uses the word with a completely wrong meaning/part-of-speech, or is not an English sentence.
4. Provide "feedbackVi": concise, helpful feedback in Vietnamese (1-2 sentences).
5. Provide "correctedSentence": a polished, natural version of the student's sentence in English.

Return STRICT JSON ONLY:
{
  "isCorrect": boolean,
  "score": number,
  "feedbackVi": "feedback in Vietnamese",
  "correctedSentence": "polished English sentence"
}`,
          },
          {
            role: 'user',
            content: `Student's sentence: "${cleanAnswer}"`,
          },
        ],
        model: this.model,
        response_format: { type: 'json_object' },
        temperature: 0.2,
      });

      const content = completion.choices[0]?.message?.content;
      if (content) {
        const parsed = JSON.parse(content);
        return {
          isCorrect: Boolean(parsed.isCorrect),
          score: typeof parsed.score === 'number' ? parsed.score : parsed.isCorrect ? 90 : 40,
          feedbackVi:
            parsed.feedbackVi ||
            (parsed.isCorrect
              ? 'Câu đặt rất tự nhiên và đúng ngữ cảnh!'
              : 'Cách dùng từ trong câu chưa phù hợp ngữ cảnh hoặc ngữ pháp.'),
          correctedSentence: parsed.correctedSentence || undefined,
        };
      }
    } catch (err: any) {
      this.logger.warn(`SRS evaluate word_to_usage error: ${err.message}`);
    }

    return {
      isCorrect: true,
      score: 85,
      feedbackVi: `Bạn đã vận dụng từ "${ctx.word}" vào câu thành công!`,
    };
  }
}
