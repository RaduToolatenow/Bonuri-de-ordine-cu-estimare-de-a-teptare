import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ServiceTimeRule } from './domain/service-times';

/** D-021: the estimate rule; `windowDays` picks the service times it learns from. */
export interface EstimateRule extends ServiceTimeRule {
  windowDays: number;
}

const SETTING_KEY = 'estimate';
// D-021: the values the user chose on 2026-12-10.
const DEFAULT: EstimateRule = { windowDays: 14, minSamples: 10, lowPercentile: 25, highPercentile: 75, initialSpreadPercent: 50 };

/** D-021: the admin's estimate rule. */
@Injectable()
export class EstimateSettingService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<EstimateRule> {
    const row = await this.prisma.setting.findUnique({ where: { key: SETTING_KEY } });
    return row ? (row.value as unknown as EstimateRule) : DEFAULT;
  }

  async set(rule: EstimateRule): Promise<EstimateRule> {
    const value = {
      windowDays: rule.windowDays,
      minSamples: rule.minSamples,
      lowPercentile: rule.lowPercentile,
      highPercentile: rule.highPercentile,
      initialSpreadPercent: rule.initialSpreadPercent,
    };
    await this.prisma.setting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value }, update: { value } });
    return value;
  }
}
