import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface AbsentAfterCalls {
  calls: number;
}

const SETTING_KEY = 'absentAfterCalls';
// D-015: the sheet's value until the interview gives the clinic's (Q-005).
const DEFAULT: AbsentAfterCalls = { calls: 2 };

/** D-015: after how many calls the operator may mark a ticket absent. */
@Injectable()
export class AbsentSettingService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<AbsentAfterCalls> {
    const row = await this.prisma.setting.findUnique({ where: { key: SETTING_KEY } });
    return row ? (row.value as unknown as AbsentAfterCalls) : DEFAULT;
  }

  async set(setting: AbsentAfterCalls): Promise<AbsentAfterCalls> {
    const value = { calls: setting.calls };
    await this.prisma.setting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value }, update: { value } });
    return value;
  }
}
