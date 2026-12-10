import { bucharestHour } from './service-day';

/** One measured service time (D-015: STARTED → FINISHED) of a DONE ticket. */
export interface ServiceTimeSample {
  serviceId: string;
  counterId: string;
  startedAt: Date;
  finishedAt: Date;
}

/** A short and a long service time, in seconds: the two ends of the estimate (D-021). */
export interface ServiceTime {
  shortSec: number;
  longSec: number;
}

/** The admin's estimate rule, apart from the window, which picks the samples (D-021). */
export interface ServiceTimeRule {
  minSamples: number;
  lowPercentile: number;
  highPercentile: number;
  initialSpreadPercent: number;
}

/** The service time of a service at a counter, for a ticket started at `at`. */
export type ServiceTimeOf = (serviceId: string, counterId: string, at: Date) => ServiceTime;

/** The p-th percentile of ascending values, interpolated between the two nearest. */
export function percentile(sortedValues: number[], p: number): number {
  const index = (p / 100) * (sortedValues.length - 1);
  const below = Math.floor(index);
  const above = Math.ceil(index);
  return sortedValues[below] + (sortedValues[above] - sortedValues[below]) * (index - below);
}

const groupKeys = (serviceId: string, counterId: string, hour: number) => [`${serviceId}|${counterId}|${hour}`, `${serviceId}||${hour}`, serviceId];

/**
 * D-021: the short and long service times from the measured ones, per service + counter + hour
 * of day, falling back to service + hour, then the service, then the initial duration ± spread.
 */
export function serviceTimes(samples: ServiceTimeSample[], initialDurationSec: Record<string, number>, rule: ServiceTimeRule): ServiceTimeOf {
  const groups = new Map<string, number[]>();
  for (const sample of samples) {
    const seconds = (sample.finishedAt.getTime() - sample.startedAt.getTime()) / 1000;
    for (const key of groupKeys(sample.serviceId, sample.counterId, bucharestHour(sample.startedAt))) {
      const values = groups.get(key);
      if (values) values.push(seconds);
      else groups.set(key, [seconds]);
    }
  }
  for (const values of groups.values()) values.sort((a, b) => a - b);

  return (serviceId, counterId, at) => {
    for (const key of groupKeys(serviceId, counterId, bucharestHour(at))) {
      const values = groups.get(key) ?? [];
      if (values.length >= rule.minSamples) {
        return { shortSec: percentile(values, rule.lowPercentile), longSec: percentile(values, rule.highPercentile) };
      }
    }
    const initial = initialDurationSec[serviceId];
    const spread = rule.initialSpreadPercent / 100;
    return { shortSec: initial * (1 - spread), longSec: initial * (1 + spread) };
  };
}
