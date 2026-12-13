import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { WordsService } from './words.service';
import {
  CreateWordDto,
  EvaluateSrsAnswerDto,
  GenerateExampleDto,
  LookupWordDto,
  SaveSrsSessionDto,
  SubmitSrsReviewDto,
  UpdateWordDto,
} from './dto/create-word.dto';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { CurrentUser, AuthUser } from '../auth/current-user.decorator';

@Controller('api/words')
@UseGuards(SupabaseAuthGuard)
export class WordsController {
  constructor(private readonly wordsService: WordsService) {}

  @Get('hints')
  getHints(@Query('q') query: string) {
    return this.wordsService.getHints(query || '');
  }

  @Post('lookup')
  lookup(@Body() dto: LookupWordDto, @CurrentUser() user: AuthUser) {
    return this.wordsService.lookup(dto.word, user.id);
  }

  @Get('srs/overview')
  getSrsOverview(
    @CurrentUser() user: AuthUser,
    @Query('topicIds') topicIds?: string,
    @Query('mode') mode?: 'srs' | 'cram',
    @Query('limit') limit?: string,
  ) {
    const limitNum = limit ? Math.max(0, parseInt(limit, 10) || 0) : 0;
    return this.wordsService.getSrsOverview(user.id, {
      topicIds,
      mode,
      limit: limitNum,
    });
  }

  @Post('srs/evaluate')
  evaluateSrsAnswer(
    @Body() dto: EvaluateSrsAnswerDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.wordsService.evaluateSrsAnswer(dto, user.id);
  }

  @Post('srs/reset')
  resetAllSrsProgress(@CurrentUser() user: AuthUser) {
    return this.wordsService.resetAllSrsProgress(user.id);
  }

  @Post('srs/sessions')
  saveSrsSession(
    @Body() dto: SaveSrsSessionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.wordsService.saveSrsSession(dto, user.id);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthUser,
    @Query('topicId') topicId?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pageNum = page ? Math.max(1, parseInt(page, 10) || 1) : 1;
    const limitNum = limit ? Math.max(1, parseInt(limit, 10) || 20) : 20;

    return this.wordsService.findAll(user.id, {
      topicId,
      search,
      page: pageNum,
      limit: limitNum,
    });
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.wordsService.findOne(id, user.id);
  }

  @Post()
  create(@Body() dto: CreateWordDto, @CurrentUser() user: AuthUser) {
    return this.wordsService.create(dto, user.id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateWordDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.wordsService.update(id, dto, user.id);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.wordsService.remove(id, user.id);
  }

  @Post(':id/srs-review')
  submitSrsReview(
    @Param('id') id: string,
    @Body() dto: SubmitSrsReviewDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.wordsService.submitSrsReview(
      id,
      dto.isCorrect,
      user.id,
      dto.baseStage,
    );
  }

  @Post(':id/generate-example')
  generateExampleForTag(
    @Param('id') id: string,
    @Body() dto: GenerateExampleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.wordsService.generateExampleForTag(id, dto, user.id);
  }

  @Delete(':id/examples/:exampleId')
  removeExample(
    @Param('id') wordId: string,
    @Param('exampleId') exampleId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.wordsService.removeExample(wordId, exampleId, user.id);
  }
}
