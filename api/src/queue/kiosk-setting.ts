import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface KioskReset {
  seconds: number;
}

const SETTING_KEY = 'kioskResetSec';
// D-018: the value the user chose on 2026-12-09.
const DEFAULT: KioskReset = { seconds: 20 };

/** D-018: after how many seconds the kiosk goes back from a taken ticket to the services. */
@Injectable()
export class KioskSettingService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<KioskReset> {
    const row = await this.prisma.setting.findUnique({ where: { key: SETTING_KEY } });
    return row ? (row.value as unknown as KioskReset) : DEFAULT;
  }

  async set(setting: KioskReset): Promise<KioskReset> {
    const value = { seconds: setting.seconds };
    await this.prisma.setting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value }, update: { value } });
    return value;
  }
}
