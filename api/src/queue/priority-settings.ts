import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PriorityRule } from './domain/call-order';

export interface Interleave {
  normalPerPriority: number;
}

export interface AppointmentTolerance {
  minutes: number;
}

const INTERLEAVE_KEY = 'interleave';
const TOLERANCE_KEY = 'appointmentTolerance';
// D-026: the values the user chose after the interview (Q-003, Q-004).
const INTERLEAVE_DEFAULT: Interleave = { normalPerPriority: 2 };
const TOLERANCE_DEFAULT: AppointmentTolerance = { minutes: 15 };

/** D-026: how many normal calls come between two priority ones, and how late an appointment may be. */
@Injectable()
export class PrioritySettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async rule(): Promise<PriorityRule> {
    const [interleave, tolerance] = await Promise.all([this.interleave(), this.tolerance()]);
    return { normalPerPriority: interleave.normalPerPriority, toleranceMin: tolerance.minutes };
  }

  async interleave(): Promise<Interleave> {
    const row = await this.prisma.setting.findUnique({ where: { key: INTERLEAVE_KEY } });
    return row ? (row.value as unknown as Interleave) : INTERLEAVE_DEFAULT;
  }

  async setInterleave(setting: Interleave): Promise<Interleave> {
    const value = { normalPerPriority: setting.normalPerPriority };
    await this.prisma.setting.upsert({ where: { key: INTERLEAVE_KEY }, create: { key: INTERLEAVE_KEY, value }, update: { value } });
    return value;
  }

  async tolerance(): Promise<AppointmentTolerance> {
    const row = await this.prisma.setting.findUnique({ where: { key: TOLERANCE_KEY } });
    return row ? (row.value as unknown as AppointmentTolerance) : TOLERANCE_DEFAULT;
  }

  async setTolerance(setting: AppointmentTolerance): Promise<AppointmentTolerance> {
    const value = { minutes: setting.minutes };
    await this.prisma.setting.upsert({ where: { key: TOLERANCE_KEY }, create: { key: TOLERANCE_KEY, value }, update: { value } });
    return value;
  }
}
