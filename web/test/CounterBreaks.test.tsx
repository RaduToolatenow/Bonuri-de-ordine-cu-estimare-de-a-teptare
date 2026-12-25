import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminPage } from '../src/AdminPage';
import { ADMIN, ADMIN_SERVICES, COUNTERS, fakeServer, FakeResponse, NETWORK_DOWN } from './fake-server';

// The clock is fixed at 10 December 2026, 10:00 in Bucharest (08:00 UTC, winter: UTC+2).
const NOW = new Date('2026-12-10T08:00:00Z');
const TODAY_START = '2026-12-09T22:00:00.000Z';
const BREAKS_GET = `GET /api/admin/counters/c1/breaks?from=${encodeURIComponent(TODAY_START)}`;
const BREAKS_POST = 'POST /api/admin/counters/c1/breaks';
const ok = (body: unknown): FakeResponse => ({ status: 200, body });

const LUNCH = { id: 'b1', startsAt: '2026-12-10T10:00:00.000Z', endsAt: '2026-12-10T10:30:00.000Z' };
const TOMORROW = { id: 'b2', startsAt: '2026-12-11T08:00:00.000Z', endsAt: '2026-12-11T08:15:00.000Z' };

function server(breaks: FakeResponse[], more: Record<string, FakeResponse[]> = {}) {
  return fakeServer({
    'GET /api/admin/services': [ok(ADMIN_SERVICES)],
    'GET /api/counters': [ok(COUNTERS)],
    [BREAKS_GET]: breaks,
    ...more,
  });
}

/** Opens Ghișee, then the breaks of Ghișeul 1; answers the panel. */
async function openBreaks() {
  render(<AdminPage user={ADMIN} onLoggedOut={vi.fn()} onConsole={vi.fn()} onReports={vi.fn()} />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('tab', { name: 'Ghișee' }));
  const row = (await screen.findByText('Ghișeul 1')).closest('li') as HTMLElement;
  await user.click(within(row).getByRole('button', { name: 'Pauze' }));
  return { user, panel: screen.getByRole('region', { name: 'Pauzele ghișeului Ghișeul 1' }) };
}

function sentBody(fetchMock: ReturnType<typeof fakeServer>, key: string): unknown {
  const call = fetchMock.mock.calls.find(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}` === key);
  return call?.[1]?.body === undefined ? undefined : JSON.parse(String(call[1].body));
}

describe('AdminPage (DS-004): the breaks of a counter (R-01, D-020)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lists the counter's breaks from today's Bucharest midnight, in Bucharest time, and closes", async () => {
    const fetchMock = server([ok([LUNCH, TOMORROW])]);
    const { user, panel } = await openBreaks();

    const list = await within(panel).findByRole('list', { name: 'Pauze' });
    expect(within(list).getAllByRole('listitem').map((item) => item.querySelector('p')?.textContent)).toEqual([
      'Azi, joi 10 decembrie · 12:00–12:30',
      'Vineri, 11 decembrie · 10:00–10:15',
    ]);
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toContain(BREAKS_GET.slice(4));
    expect(within(panel).getByLabelText('Ziua')).toHaveValue('2026-12-10');

    await user.click(within(panel).getByRole('button', { name: 'Închide' }));
    expect(screen.queryByRole('region', { name: 'Pauzele ghișeului Ghișeul 1' })).not.toBeInTheDocument();
  });

  it('adds a break typed in Bucharest time, sent in UTC, then shows it', async () => {
    const added = { id: 'b3', startsAt: '2026-12-11T13:00:00.000Z', endsAt: '2026-12-11T13:15:00.000Z' };
    const fetchMock = server([ok([LUNCH]), ok([LUNCH, added])], { [BREAKS_POST]: [{ status: 201, body: added }] });
    const { user, panel } = await openBreaks();
    await within(panel).findByText('Azi, joi 10 decembrie · 12:00–12:30');

    fireEvent.change(within(panel).getByLabelText('Ziua'), { target: { value: '2026-12-11' } });
    fireEvent.change(within(panel).getByLabelText('De la'), { target: { value: '15:00' } });
    fireEvent.change(within(panel).getByLabelText('Până la'), { target: { value: '15:15' } });
    await user.click(within(panel).getByRole('button', { name: 'Adaugă pauza' }));

    expect(await within(panel).findByText('Vineri, 11 decembrie · 15:00–15:15')).toBeInTheDocument();
    expect(sentBody(fetchMock, BREAKS_POST)).toEqual({ startsAt: '2026-12-11T13:00:00.000Z', endsAt: '2026-12-11T13:15:00.000Z' });
  });

  it("shows the server's refusal and keeps what was typed", async () => {
    const refusal = { statusCode: 400, message: 'Pauza trebuie să se termine după ce începe.' };
    server([ok([])], { [BREAKS_POST]: [{ status: 400, body: refusal }] });
    const { user, panel } = await openBreaks();
    await within(panel).findByRole('button', { name: 'Adaugă pauza' });

    fireEvent.change(within(panel).getByLabelText('De la'), { target: { value: '14:00' } });
    fireEvent.change(within(panel).getByLabelText('Până la'), { target: { value: '13:30' } });
    await user.click(within(panel).getByRole('button', { name: 'Adaugă pauza' }));

    expect(await within(panel).findByRole('alert')).toHaveTextContent(refusal.message);
    expect(within(panel).getByLabelText('De la')).toHaveValue('14:00');
    expect(within(panel).getByLabelText('Până la')).toHaveValue('13:30');
  });

  it('asks before deleting a break: Renunță sends nothing, confirming deletes it', async () => {
    const deleteKey = 'DELETE /api/admin/counters/c1/breaks/b1';
    const fetchMock = server([ok([LUNCH, TOMORROW]), ok([TOMORROW])], { [deleteKey]: [{ status: 204 }] });
    const { user, panel } = await openBreaks();
    const lunch = (await within(panel).findByText('Azi, joi 10 decembrie · 12:00–12:30')).closest('li') as HTMLElement;

    await user.click(within(lunch).getByRole('button', { name: 'Șterge' }));
    expect(within(lunch).getByText('Ștergi pauza de azi, joi 10 decembrie · 12:00–12:30?')).toBeInTheDocument();
    await user.click(within(lunch).getByRole('button', { name: 'Renunță' }));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);

    await user.click(within(lunch).getByRole('button', { name: 'Șterge' }));
    await user.click(within(lunch).getByRole('button', { name: 'Șterge pauza' }));

    await vi.waitFor(() => expect(within(panel).queryByText('Azi, joi 10 decembrie · 12:00–12:30')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([input, init]) => `${init?.method} ${String(input)}` === deleteKey)).toBe(true);
  });

  it('says so when the counter has no break from today on', async () => {
    server([ok([])]);
    const { panel } = await openBreaks();

    expect(await within(panel).findByRole('status')).toHaveTextContent('Nicio pauză de azi încolo. Adaugă una mai jos.');
  });

  it('says so when the breaks cannot be loaded, and tries again', async () => {
    server([NETWORK_DOWN, ok([LUNCH])]);
    const { user, panel } = await openBreaks();

    expect(await within(panel).findByRole('alert')).toHaveTextContent('Nu am putut ajunge la server. Încearcă din nou.');
    await user.click(within(panel).getByRole('button', { name: 'Încearcă din nou' }));
    expect(await within(panel).findByText('Azi, joi 10 decembrie · 12:00–12:30')).toBeInTheDocument();
  });
});
