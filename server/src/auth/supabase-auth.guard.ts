import {
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  constructor(private prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    // Default local workspace account for VCab
    const localUserId = '00000000-0000-0000-0000-000000000001';
    let profile = await this.prisma.profile.findUnique({
      where: { id: localUserId },
    });

    if (!profile) {
      profile = await this.prisma.profile.create({
        data: {
          id: localUserId,
          email: 'local@vcab.app',
          displayName: 'VCab Learner',
        },
      });
    }

    request.user = {
      id: profile.id,
      email: profile.email,
      displayName: profile.displayName,
    };

    return true;
  }
}
