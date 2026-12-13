import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreateWordDto {
  @IsString()
  @IsNotEmpty()
  word: string;

  @IsString()
  @IsOptional()
  phonetic?: string;

  @IsString()
  @IsOptional()
  audioUrl?: string;

  @IsString()
  @IsOptional()
  partOfSpeech?: string;

  @IsString()
  @IsNotEmpty()
  meaningVi: string;

  @IsString()
  @IsOptional()
  meaningEn?: string;

  @IsString()
  @IsOptional()
  example?: string;

  @IsString()
  @IsOptional()
  exampleVi?: string;

  @IsString()
  @IsOptional()
  mainTopicId?: string;

  @IsArray()
  @IsOptional()
  tags?: string[];

  @IsArray()
  @IsOptional()
  meanings?: any[];

  @IsArray()
  @IsOptional()
  synonyms?: any[];

  @IsArray()
  @IsOptional()
  antonyms?: any[];
}

export class LookupWordDto {
  @IsString()
  @IsNotEmpty()
  word: string;
}

export class GenerateExampleDto {
  @IsString()
  @IsNotEmpty()
  topicOrTag: string;

  @IsString()
  @IsOptional()
  meaningVi?: string;

  @IsString()
  @IsOptional()
  partOfSpeech?: string;

  @IsString()
  @IsOptional()
  meaningEn?: string;
}

export class UpdateWordDto {
  @IsString()
  @IsOptional()
  word?: string;

  @IsString()
  @IsOptional()
  phonetic?: string;

  @IsString()
  @IsOptional()
  audioUrl?: string;

  @IsString()
  @IsOptional()
  partOfSpeech?: string;

  @IsString()
  @IsOptional()
  mainTopicId?: string;

  @IsArray()
  @IsOptional()
  tags?: string[];

  @IsString()
  @IsOptional()
  meaningVi?: string;

  @IsString()
  @IsOptional()
  meaningEn?: string;

  @IsString()
  @IsOptional()
  example?: string;

  @IsString()
  @IsOptional()
  exampleVi?: string;

  @IsArray()
  @IsOptional()
  meanings?: any[];

  @IsArray()
  @IsOptional()
  synonyms?: any[];

  @IsArray()
  @IsOptional()
  antonyms?: any[];
}

export class SubmitSrsReviewDto {
  @IsBoolean()
  isCorrect: boolean;

  @IsInt()
  @Min(0)
  @Max(6)
  @IsOptional()
  baseStage?: number;
}

export class EvaluateSrsAnswerDto {
  @IsString()
  @IsNotEmpty()
  wordId: string;

  @IsString()
  @IsNotEmpty()
  questionType: 'en_to_vi' | 'syn_ant' | 'word_to_usage';

  @IsString()
  userAnswer: string;

  @IsString()
  @IsOptional()
  secondaryAnswer?: string;
}

export class SaveSrsSessionDto {
  @IsString()
  @IsNotEmpty()
  topicLabel: string;

  @IsInt()
  @Min(0)
  totalWords: number;

  @IsInt()
  @Min(0)
  firstTryCorrectCount: number;

  @IsInt()
  @Min(0)
  totalAttempts: number;

  @IsArray()
  items: any[];
}
