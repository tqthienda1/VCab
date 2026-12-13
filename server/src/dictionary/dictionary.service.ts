import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface AutocompleteHintItem {
  word: string;
  matchType: 'exact' | 'prefix' | 'fuzzy';
  suggestedLabel?: string;
  rank?: number;
}

@Injectable()
export class DictionaryService {
  private readonly logger = new Logger(DictionaryService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Three-tier autocomplete search: Exact -> Prefix -> Fuzzy (wordfreq dataset)
   * - Prioritize Exact match if present
   * - If query length < 4: Prefix search only (sorted by frequency rank)
   * - If query length >= 4:
   *     + Search Prefix matches first.
   *     + If no Prefix match -> fall back to Fuzzy matching via pg_trgm similarity
   */
  async getAutocompleteHints(rawQuery: string): Promise<AutocompleteHintItem[]> {
    if (!rawQuery || rawQuery.trim().length === 0) {
      return [];
    }

    const query = rawQuery.trim().toLowerCase();
    const len = query.length;

    try {
      // 1. Search Prefix Match in dictionary_words table
      const prefixResults: Array<{ word: string; rank: number }> =
        await this.prisma.$queryRawUnsafe(
          `
          SELECT word, rank 
          FROM dictionary_words
          WHERE word ILIKE $1
          ORDER BY 
            CASE WHEN word = $2 THEN 0 ELSE 1 END,
            rank ASC
          LIMIT 8;
        `,
          `${query}%`,
          query,
        );

      if (prefixResults.length > 0) {
        return prefixResults.map((item) => ({
          word: item.word,
          matchType: item.word === query ? 'exact' : 'prefix',
          rank: item.rank,
        }));
      }

      // 2. If no prefix match:
      // - If len < 4: Skip fuzzy search to avoid noisy results
      if (len < 4) {
        return [];
      }

      // - If len >= 4: Run Fuzzy matching using pg_trgm similarity
      const fuzzyResults: Array<{
        word: string;
        rank: number;
        score: number;
      }> = await this.prisma.$queryRawUnsafe(
        `
        SELECT word, rank, similarity(word, $1) as score
        FROM dictionary_words
        WHERE similarity(word, $1) >= 0.35
        ORDER BY score DESC, rank ASC
        LIMIT 5;
      `,
        query,
      );

      return fuzzyResults.map((item) => ({
        word: item.word,
        matchType: 'fuzzy',
        suggestedLabel: `Có phải ý bạn là "${item.word}" ?`,
        rank: item.rank,
      }));
    } catch (error: any) {
      this.logger.error(`Lỗi khi tìm kiếm autocomplete cho "${query}": ${error.message}`);
      return [];
    }
  }
}
