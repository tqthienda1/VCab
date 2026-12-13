import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { LlmService } from '../llm/llm.service';
import { CreateTopicDto } from './dto/create-topic.dto';

@Injectable()
export class TopicsService {
  constructor(
    private prisma: PrismaService,
    private llmService: LlmService,
  ) {}

  async findAll(userId: string) {
    return this.prisma.topic.findMany({
      where: { userId },
      include: {
        _count: {
          select: { words: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string, userId: string) {
    const topic = await this.prisma.topic.findFirst({
      where: { id, userId },
      include: {
        words: true,
      },
    });
    if (!topic) {
      throw new NotFoundException('Không tìm thấy chủ đề');
    }
    return topic;
  }

  async create(createTopicDto: CreateTopicDto, userId: string) {
    return this.prisma.topic.create({
      data: {
        userId,
        name: createTopicDto.name.trim(),
        description: createTopicDto.description?.trim(),
      },
    });
  }

  async update(id: string, updateTopicDto: CreateTopicDto, userId: string) {
    await this.findOne(id, userId);
    return this.prisma.topic.update({
      where: { id },
      data: {
        name: updateTopicDto.name.trim(),
        description: updateTopicDto.description?.trim(),
      },
    });
  }

  async remove(id: string, userId: string) {
    await this.findOne(id, userId);
    return this.prisma.topic.delete({
      where: { id },
    });
  }

  async suggestDescription(name: string) {
    const description = await this.llmService.suggestTopicDescription(name);
    return { description };
  }
}
