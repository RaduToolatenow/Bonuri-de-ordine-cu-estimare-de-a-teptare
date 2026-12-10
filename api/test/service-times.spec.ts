import { percentile, ServiceTimeSample, serviceTimes } from '../src/queue/domain/service-times';

// 08:xx UTC in December is 10:xx in Bucharest; the group key is the Bucharest hour (D-021).
const at = (hourUtc: number, minute = 0) => new Date(Date.UTC(2026, 11, 7, hourUtc, minute));
const sample = (serviceId: string, counterId: string, hourUtc: number, minutes: number): ServiceTimeSample => ({
  serviceId,
  counterId,
  startedAt: at(hourUtc, 5),
  finishedAt: new Date(at(hourUtc, 5).getTime() + minutes * 60_000),
});
const RULE = { minSamples: 5, lowPercentile: 25, highPercentile: 75, initialSpreadPercent: 50 };
const INITIAL = { A: 300, B: 600 };

describe('percentile', () => {
  it('interpolates between the two nearest sorted values', () => {
    expect(percentile([2, 4, 6, 8, 10], 25)).toBe(4);
    expect(percentile([2, 4, 6, 8, 10, 20], 75)).toBe(9.5);
    expect(percentile([7], 25)).toBe(7);
  });
});

describe('serviceTimes (D-021)', () => {
  // A at counter c1 from 10:00 Bucharest: 2, 4, 6, 8, 10 min; c2 at 10:00: 20 min; c1 at 12:00: 30 min.
  const samples = [
    ...[2, 4, 6, 8, 10].map((minutes) => sample('A', 'c1', 8, minutes)),
    sample('A', 'c2', 8, 20),
    sample('A', 'c1', 10, 30),
  ];
  const timeOf = serviceTimes(samples, INITIAL, RULE);

  it('takes the short and long time from the service+counter+hour group once it has enough times', () => {
    expect(timeOf('A', 'c1', at(8, 40))).toEqual({ shortSec: 240, longSec: 480 });
  });

  it('falls back to the service+hour group when the counter has too few times at that hour', () => {
    // [2, 4, 6, 8, 10, 20] → 4.5 and 9.5 min.
    expect(timeOf('A', 'c2', at(8, 40))).toEqual({ shortSec: 270, longSec: 570 });
  });

  it('falls back to the whole service when the hour has too few times', () => {
    // [2, 4, 6, 8, 10, 20, 30] → 5 and 15 min.
    expect(timeOf('A', 'c1', at(13))).toEqual({ shortSec: 300, longSec: 900 });
  });

  it('uses the initial duration ± the spread when the service has too few times', () => {
    expect(timeOf('B', 'c1', at(8))).toEqual({ shortSec: 300, longSec: 900 });
    expect(serviceTimes([], INITIAL, { ...RULE, initialSpreadPercent: 25 })('A', 'c1', at(8))).toEqual({ shortSec: 225, longSec: 375 });
  });
});
