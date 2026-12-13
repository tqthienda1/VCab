import { Module } from '@nestjs/common';
import { WordsService } from './words.service';
import { WordsController } from './words.controller';
import { LlmModule } from '../llm/llm.module';
import { DictionaryModule } from '../dictionary/dictionary.module';

@Module({
  imports: [LlmModule, DictionaryModule],
  controllers: [WordsController],
  providers: [WordsService],
  exports: [WordsService],
})
export class WordsModule {}
