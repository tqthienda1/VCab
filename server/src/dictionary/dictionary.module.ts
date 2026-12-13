import { Module } from '@nestjs/common';
import { DictionaryService } from './dictionary.service';
import { WiktionaryService } from './wiktionary.service';

@Module({
  providers: [DictionaryService, WiktionaryService],
  exports: [DictionaryService, WiktionaryService],
})
export class DictionaryModule {}
