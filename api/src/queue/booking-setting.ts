import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BookingRule } from './domain/booking-slots';

const SETTING_KEY = 'booking';
// D-031: the values the user chose on 2026-12-30.
const DEFAULT: BookingRule = { opensAt: '08:00', closesAt: '20:00', daysAhead: 30 };

/** D-031: when clients can book online, and how far ahead. */
@Injectable()
export class BookingSettingService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<BookingRule> {
    const row = await this.prisma.setting.findUnique({ where: { key: SETTING_KEY } });
    return row ? (row.value as unknown as BookingRule) : DEFAULT;
  }

  async set(rule: BookingRule): Promise<BookingRule> {
    const value = { opensAt: rule.opensAt, closesAt: rule.closesAt, daysAhead: rule.daysAhead };
    await this.prisma.setting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value }, update: { value } });
    return value;
  }
}
