import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface NotifyAhead {
  count: number;
}

const SETTING_KEY = 'notifyAhead';
// D-027: the sheet's "mai sunt 3 în fața ta", chosen by the user on 2026-12-23 (Q-006).
const DEFAULT: NotifyAhead = { count: 3 };

/** D-027: how many tickets ahead trigger the "turn is near" notification. */
@Injectable()
export class NotifySettingService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<NotifyAhead> {
    const row = await this.prisma.setting.findUnique({ where: { key: SETTING_KEY } });
    return row ? (row.value as unknown as NotifyAhead) : DEFAULT;
  }

  async set(setting: NotifyAhead): Promise<NotifyAhead> {
    const value = { count: setting.count };
    await this.prisma.setting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value }, update: { value } });
    return value;
  }
}
