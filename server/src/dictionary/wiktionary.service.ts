import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

export interface WiktionaryParsedResult {
  word: string;
  partOfSpeech?: string;
  phonetic?: string;
  definition?: string;
  example?: string;
  audioUrl?: string;
}

@Injectable()
export class WiktionaryService {
  private readonly logger = new Logger(WiktionaryService.name);
  private readonly userAgent = 'VcabApp/1.0 (https://vcab.local; contact@vcab.local)';

  /**
   * Normalize Part of Speech values from Wiktionary to the system's standard set:
   * 'noun' | 'verb' | 'adjective' | 'adverb' | 'idiom' | 'preposition'
   */
  mapPartOfSpeech(rawPos?: string): string | undefined {
    if (!rawPos) return undefined;
    const lower = rawPos.toLowerCase().trim();
    if (lower.includes('noun')) return 'noun';
    if (lower.includes('verb')) return 'verb';
    if (lower.includes('adj')) return 'adjective';
    if (lower.includes('adv')) return 'adverb';
    if (lower.includes('prep')) return 'preposition';
    if (lower.includes('idiom') || lower.includes('phrase') || lower.includes('phrasal')) return 'idiom';
    return undefined;
  }

  /**
   * Strip HTML tags and leftover Wikipedia markup from text
   */
  private cleanHtml(html: string): string {
    if (!html) return '';
    return html
      .replace(/<[^>]*>/g, '') // Strip HTML tags
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Look up word on Wiktionary:
   * 1. Call REST API definition: https://en.wiktionary.org/api/rest_v1/page/definition/{word}
   * 2. Parse wikitext to extract standard IPA phonetic and Audio file
   */
  async lookup(word: string): Promise<WiktionaryParsedResult | null> {
    const cleanWord = word.trim().toLowerCase();
    if (!cleanWord) return null;

    let partOfSpeech: string | undefined;
    let definition: string | undefined;
    let example: string | undefined;
    let phonetic: string | undefined;
    let audioUrl: string | undefined;

    // Call REST definition and wikitext parse in parallel via Promise.allSettled
    const [defResult, wikiResult] = await Promise.allSettled([
      axios.get(
        `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(cleanWord)}`,
        {
          headers: { 'User-Agent': this.userAgent },
          timeout: 2500,
        },
      ),
      axios.get(
        `https://en.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(cleanWord)}&prop=wikitext&format=json`,
        {
          headers: { 'User-Agent': this.userAgent },
          timeout: 2500,
        },
      ),
    ]);

    // 1. Process REST API result (if fulfilled)
    if (defResult.status === 'fulfilled') {
      try {
        const enEntries = defResult.value.data?.en;
        if (Array.isArray(enEntries) && enEntries.length > 0) {
          for (const entry of enEntries) {
            const mappedPos = this.mapPartOfSpeech(entry.partOfSpeech);
            if (!partOfSpeech && mappedPos) {
              partOfSpeech = mappedPos;
            }

            if (Array.isArray(entry.definitions) && entry.definitions.length > 0) {
              for (const defItem of entry.definitions) {
                const cleanedDef = this.cleanHtml(defItem.definition || '');
                if (!definition && cleanedDef && !cleanedDef.startsWith('(Can we add')) {
                  definition = cleanedDef;
                  if (!partOfSpeech && mappedPos) partOfSpeech = mappedPos;
                }

                if (!example) {
                  const examples = defItem.parsedExamples || defItem.examples;
                  if (Array.isArray(examples) && examples.length > 0) {
                    for (const ex of examples) {
                      const exStr = typeof ex === 'string' ? ex : ex?.example || '';
                      const cleanedEx = this.cleanHtml(exStr);
                      if (cleanedEx && !cleanedEx.includes('(Can we add') && !cleanedEx.includes('Requests for')) {
                        example = cleanedEx;
                        break;
                      }
                    }
                  }
                }

                if (definition && example) break;
              }
            }
            if (definition && example && partOfSpeech) break;
          }
        }
      } catch (err: any) {
        this.logger.debug(`Wiktionary parse def error: ${err.message}`);
      }
    }

    // 2. Process Wikitext result (extract IPA and Audio)
    if (wikiResult.status === 'fulfilled') {
      try {
        const wikitext = wikiResult.value.data?.parse?.wikitext?.['*'] || '';
        if (wikitext) {
          // Extract English IPA: {{IPA|en|/.../}}
          const ipaMatches = [...wikitext.matchAll(/\{\{IPA\|en\|([^|}]+)/g)];
          if (ipaMatches.length > 0 && ipaMatches[0][1]) {
            phonetic = ipaMatches[0][1].trim();
            if (!phonetic.startsWith('/')) phonetic = `/${phonetic}/`;
          }

          // Extract English Audio: {{audio|en|File:...}}
          const audioMatches = [...wikitext.matchAll(/\{\{audio\|en\|([^|}]+)/g)];
          if (audioMatches.length > 0 && audioMatches[0][1]) {
            const audioFileName = audioMatches[0][1].trim();
            const resolvedAudio = await this.resolveCommonsAudioUrl(audioFileName);
            if (resolvedAudio) {
              audioUrl = resolvedAudio;
            }
          }
        }
      } catch (err: any) {
        this.logger.debug(`Wiktionary parse wikitext error: ${err.message}`);
      }
    }

    if (!partOfSpeech && !definition && !phonetic && !audioUrl && !example) {
      return null;
    }

    return {
      word: cleanWord,
      partOfSpeech,
      phonetic,
      definition,
      example,
      audioUrl,
    };
  }

  /**
   * Resolve direct audio file download URL from Wikimedia Commons
   */
  private async resolveCommonsAudioUrl(fileName: string): Promise<string | undefined> {
    try {
      const formattedTitle = fileName.startsWith('File:') ? fileName : `File:${fileName}`;
      const res = await axios.get(
        `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(
          formattedTitle,
        )}&prop=imageinfo&iiprop=url&format=json`,
        {
          headers: { 'User-Agent': this.userAgent },
          timeout: 3000,
        },
      );

      const pages = res.data?.query?.pages;
      if (pages) {
        const page: any = Object.values(pages)[0];
        const directUrl = page?.imageinfo?.[0]?.url;
        if (directUrl) return directUrl;
      }
    } catch (err: any) {
      this.logger.debug(`Resolve Commons Audio URL failed for "${fileName}": ${err.message}`);
    }
    return undefined;
  }
}
