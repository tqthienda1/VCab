import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { LlmModule } from './llm/llm.module';
import { DictionaryModule } from './dictionary/dictionary.module';
import { TranslationModule } from './translation/translation.module';
import { TopicsModule } from './topics/topics.module';
import { WordsModule } from './words/words.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    PrismaModule,
    AuthModule,
    LlmModule,
    DictionaryModule,
    TranslationModule,
    TopicsModule,
    WordsModule,
  ],
})
export class AppModule {}
