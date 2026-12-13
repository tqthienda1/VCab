import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { TopicsService } from './topics.service';
import { CreateTopicDto, SuggestDescriptionDto } from './dto/create-topic.dto';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { CurrentUser, AuthUser } from '../auth/current-user.decorator';

@Controller('api/topics')
@UseGuards(SupabaseAuthGuard)
export class TopicsController {
  constructor(private readonly topicsService: TopicsService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser) {
    return this.topicsService.findAll(user.id);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.topicsService.findOne(id, user.id);
  }

  @Post()
  create(@Body() createTopicDto: CreateTopicDto, @CurrentUser() user: AuthUser) {
    return this.topicsService.create(createTopicDto, user.id);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() updateTopicDto: CreateTopicDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.topicsService.update(id, updateTopicDto, user.id);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.topicsService.remove(id, user.id);
  }

  @Post('suggest-description')
  suggestDescription(@Body() dto: SuggestDescriptionDto) {
    return this.topicsService.suggestDescription(dto.name);
  }
}
