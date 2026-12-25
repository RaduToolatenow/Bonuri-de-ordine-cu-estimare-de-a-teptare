import { queueReport, ReportRow, ReportTicket } from '../src/queue/domain/queue-report';

// 8 January 2027, a Friday; Bucharest is UTC+2, so 07:05 UTC is 09:05 there.
const DAY = '2027-01-08';
const at = (time: string) => new Date(`${DAY}T${time}:00Z`);
const ticket = (taken: string, extra: Partial<ReportTicket> = {}): ReportTicket => ({
  issuingServiceId: 'A',
  serviceId: 'A',
  counterId: null,
  status: 'WAITING',
  serviceDay: DAY,
  createdAt: at(taken),
  startedAt: null,
  finishedAt: null,
  calls: [],
  ...extra,
});
const call = (time: string, counterId = '1', serviceId = 'A') => ({ at: at(time), counterId, serviceId });
const served = (taken: string, called: string, started: string, finished: string, counterId = '1') =>
  ticket(taken, { status: 'DONE', counterId, calls: [call(called, counterId)], startedAt: at(started), finishedAt: at(finished) });
const row = <K>(rows: ReportRow<K>[], key: K) => rows.find((each) => each.key === key);

describe('queueReport (D-029)', () => {
  it('gives the mean wait and service time per service, counter and Bucharest hour', () => {
    const report = queueReport([served('07:05', '07:15', '07:16', '07:20', '1'), served('07:50', '08:10', '08:11', '08:19', '2')], DAY);

    expect(row(report.services, 'A')).toMatchObject({ taken: 2, meanWaitMin: 15, meanServiceMin: 6 });
    expect(row(report.counters, '1')).toMatchObject({ called: 1, meanWaitMin: 10, meanServiceMin: 4 });
    expect(row(report.counters, '2')).toMatchObject({ called: 1, meanWaitMin: 20, meanServiceMin: 8 });
    // The wait belongs to the hour the ticket was taken, the service time to the hour it started.
    expect(report.hours.map(({ key, taken, meanWaitMin, meanServiceMin }) => [key, taken, meanWaitMin, meanServiceMin])).toEqual([
      [9, 2, 15, 4],
      [10, 0, null, 8],
    ]);
  });

  it('rounds a mean to whole minutes, and keeps "nothing measured" apart from 0', () => {
    const quick = ticket('07:00', { status: 'CALLED', calls: [{ ...call('07:00'), at: new Date(at('07:00').getTime() + 20_000) }] });

    expect(row(queueReport([quick], DAY).services, 'A')).toMatchObject({ meanWaitMin: 0, meanServiceMin: null });
  });

  it('counts only the first wait of a transferred ticket, for the service and counter of that call', () => {
    const moved = ticket('07:00', {
      serviceId: 'B',
      counterId: '2',
      status: 'DONE',
      calls: [call('07:10', '1', 'A'), call('07:40', '2', 'B')],
      startedAt: at('07:41'),
      finishedAt: at('07:46'),
    });

    const report = queueReport([moved], DAY);

    expect(row(report.services, 'A')).toMatchObject({ taken: 1, meanWaitMin: 10, meanServiceMin: null });
    expect(row(report.services, 'B')).toMatchObject({ taken: 0, meanWaitMin: null, meanServiceMin: 5 });
    expect(row(report.counters, '1')).toMatchObject({ called: 1, meanWaitMin: 10, meanServiceMin: null });
    expect(row(report.counters, '2')).toMatchObject({ called: 1, meanWaitMin: null, meanServiceMin: 5 });
  });

  it('measures the service time of finished tickets only', () => {
    const serving = ticket('07:00', { status: 'SERVING', counterId: '1', calls: [call('07:05')], startedAt: at('07:06') });

    expect(row(queueReport([serving], DAY).services, 'A')?.meanServiceMin).toBeNull();
  });

  it('counts absent and never-called tickets apart, at the service they ended up in; never-called only once their day is over', () => {
    const tickets = [ticket('07:00', { status: 'ABSENT', serviceId: 'B', calls: [call('07:05')] }), ticket('07:10'), ticket('07:20', { status: 'CANCELLED' })];

    const later = queueReport(tickets, '2027-01-09');
    expect(later.totals).toEqual({ taken: 3, absent: 1, neverCalled: 1 });
    expect(row(later.services, 'B')).toMatchObject({ taken: 0, absent: 1, neverCalled: 0 });
    expect(row(later.services, 'A')).toMatchObject({ taken: 3, absent: 0, neverCalled: 1 });
    expect(queueReport(tickets, DAY).totals.neverCalled).toBe(0);
  });

  it('names every hour that ties for the most tickets taken as a peak', () => {
    const report = queueReport([ticket('06:00'), ticket('07:00'), ticket('07:30'), ticket('14:00'), ticket('14:59')], DAY);

    expect(report.peakHours).toEqual([9, 16]);
  });

  it('is empty, with no peak, when no ticket was taken', () => {
    expect(queueReport([], DAY)).toEqual({ totals: { taken: 0, absent: 0, neverCalled: 0 }, peakHours: [], services: [], counters: [], hours: [] });
  });
});
