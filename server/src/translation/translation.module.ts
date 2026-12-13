import { Module } from '@nestjs/common';
import { LaraTranslationService } from './lara-translation.service';

@Module({
  providers: [LaraTranslationService],
  exports: [LaraTranslationService],
})
export class TranslationModule {}
