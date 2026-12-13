import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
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
