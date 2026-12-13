import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class LaraTranslationService {
  private readonly logger = new Logger(LaraTranslationService.name);
  private translator: any = null;
  private isAvailable = false;

  constructor(private readonly configService: ConfigService) {
    const accessKeyId = this.configService.get<string>('LARA_ACCESS_KEY_ID');
    const accessKeySecret = this.configService.get<string>('LARA_ACCESS_KEY_SECRET');

    if (accessKeyId && accessKeySecret) {
      try {
        // Dynamic require or import from @translated/lara
        const { Credentials, Translator } = require('@translated/lara');
        const credentials = new Credentials(accessKeyId, accessKeySecret);
        this.translator = new Translator(credentials);
        this.isAvailable = true;
        this.logger.log('Lara Translation SDK initialized successfully');
      } catch (err: any) {
        this.logger.warn(`Failed to initialize Lara Translation SDK: ${err.message}`);
        this.isAvailable = false;
      }
    } else {
      this.logger.warn('LARA_ACCESS_KEY_ID or LARA_ACCESS_KEY_SECRET is not configured. Lara service will fallback gracefully.');
    }
  }

  /**
   * Check whether the Lara service is initialized and ready
   */
  hasCredentials(): boolean {
    return this.isAvailable && this.translator !== null;
  }

  /**
   * Translate English text to Vietnamese via Lara Translate
   */
  async translateToVietnamese(text: string): Promise<string | null> {
    if (!this.hasCredentials() || !text || text.trim().length === 0) {
      return null;
    }

    try {
      const res = await this.translator.translate(text.trim(), 'en-US', 'vi-VN');
      if (res && res.translation) {
        return res.translation.trim();
      }
      return null;
    } catch (err: any) {
      this.logger.error(`Lara Translate error: ${err.message}`);
      return null;
    }
  }
}
