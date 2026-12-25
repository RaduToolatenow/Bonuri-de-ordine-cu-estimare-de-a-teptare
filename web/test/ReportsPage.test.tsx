import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Report } from '../src/api';
import { bucharestDay } from '../src/bucharest-time';
import { ReportsPage } from '../src/ReportsPage';
import { ADMIN, fakeServer, FakeResponse, NETWORK_DOWN, SUPERVISOR } from './fake-server';

const TODAY = bucharestDay(new Date());
const route = (from: string, to: string) => `GET /api/reports?from=${from}&to=${to}`;
const EMPTY: Report = { from: TODAY, to: TODAY, totals: { taken: 0, absent: 0, neverCalled: 0 }, peakHours: [], services: [], counters: [], hours: [] };
const BUSY: Report = {
  ...EMPTY,
  totals: { taken: 30, absent: 2, neverCalled: 1 },
  peakHours: [9],
  services: [
    { id: 's1', letter: 'A', name: 'Recoltare analize', taken: 18, meanWaitMin: 9, meanServiceMin: 0, absent: 2, neverCalled: 0 },
    { id: 's2', letter: 'B', name: 'Consultație', taken: 12, meanWaitMin: 14, meanServiceMin: null, absent: 0, neverCalled: 1 },
  ],
  counters: [{ id: 'c1', name: 'Ghișeul 1', called: 17, meanWaitMin: 8, meanServiceMin: 5 }],
  hours: [
    { hour: 8, taken: 5, meanWaitMin: 4, meanServiceMin: 5 },
    { hour: 9, taken: 25, meanWaitMin: 12, meanServiceMin: 6 },
  ],
};
const answer = (body: Report): FakeResponse => ({ status: 200, body });

function renderPage(props: { user?: typeof SUPERVISOR | typeof ADMIN; onBack?: () => void; onLoggedOut?: () => void } = {}) {
  render(<ReportsPage user={props.user ?? SUPERVISOR} onBack={props.onBack ?? vi.fn()} onLoggedOut={props.onLoggedOut ?? vi.fn()} />);
  return userEvent.setup();
}
/** The cells of one row of the table with this caption, its name first. */
async function cells(caption: string, name: RegExp) {
  const table = await screen.findByRole('table', { name: caption });
  const row = within(table).getByRole('rowheader', { name }).closest('tr') as HTMLElement;
  return [...row.children].map((cell) => cell.textContent?.replace(/\u00a0/g, ' ').trim());
}
const show = () => screen.getByRole('button', { name: 'Arată raportul' });

describe('ReportsPage (DS-012, D-029)', () => {
  it("opens on today's report: totals, the peak hour, and a table per service, counter and hour", async () => {
    fakeServer({ [route(TODAY, TODAY)]: [answer(BUSY)] });
    renderPage();

    expect(await cells('Pe servicii', /Recoltare/)).toEqual(['A · Recoltare analize', '18', '9 min', 'sub 1 min', '2', '0']);
    expect(await cells('Pe servicii', /Consultație/)).toEqual(['B · Consultație', '12', '14 min', '—', '0', '1']);
    expect(await cells('Pe ghișee', /Ghișeul 1/)).toEqual(['Ghișeul 1', '17', '8 min', '5 min']);
    expect((await cells('Pe ore', /^08:00–09:00$/)).slice(1)).toEqual(['5', '4 min', '5 min']);
    expect((await cells('Pe ore', /^09:00–10:00 Vârf$/)).slice(1)).toEqual(['25', '12 min', '6 min']);
    const total = (label: string) => screen.getAllByText(label).find((each) => each.tagName === 'DT')?.nextElementSibling;
    expect(total('Bonuri luate')).toHaveTextContent('30');
    expect(total('Ora de vârf')).toHaveTextContent('09:00–10:00');
    expect(total('Absenți')).toHaveTextContent('2');
    expect(total('Nechemați')).toHaveTextContent('1');
    expect(screen.getByText(/Bonurile de azi care așteaptă nu sunt numărate încă\./)).toBeInTheDocument();
  });

  it('shows another period only after Arată raportul, with both peak hours when they tie', async () => {
    const week = { ...BUSY, from: '2027-01-04', to: '2027-01-08', peakHours: [8, 9] };
    const server = fakeServer({ [route(TODAY, TODAY)]: [answer(EMPTY)], [route('2027-01-04', '2027-01-08')]: [answer(week)] });
    const user = renderPage();
    await screen.findByText(/Niciun bon în această perioadă/);

    fireEvent.change(screen.getByLabelText('De la'), { target: { value: '2027-01-04' } });
    fireEvent.change(screen.getByLabelText('Până la'), { target: { value: '2027-01-08' } });
    expect(server).toHaveBeenCalledTimes(1);
    await user.click(show());

    expect(await screen.findByRole('heading', { name: '4 ianuarie – 8 ianuarie 2027' })).toBeInTheDocument();
    expect(screen.getByText('Ora de vârf').nextElementSibling).toHaveTextContent('08:00–09:00 și 09:00–10:00');
    expect(screen.queryByText(/Bonurile de azi/)).not.toBeInTheDocument();
  });

  it("shows the server's message when it refuses the period, and keeps the last report", async () => {
    const refused = { status: 400, body: { message: 'Alege cel mult 92 de zile.' } };
    fakeServer({ [route(TODAY, TODAY)]: [answer(BUSY)], [route('2020-01-01', TODAY)]: [refused] });
    const user = renderPage();
    await screen.findByRole('table', { name: 'Pe servicii' });

    fireEvent.change(screen.getByLabelText('De la'), { target: { value: '2020-01-01' } });
    await user.click(show());

    expect(await screen.findByRole('alert')).toHaveTextContent('Alege cel mult 92 de zile.');
    expect(screen.getByRole('table', { name: 'Pe servicii' })).toBeInTheDocument();
  });

  it('says so when the first load fails, and Arată raportul tries again', async () => {
    fakeServer({ [route(TODAY, TODAY)]: [NETWORK_DOWN, answer(BUSY)] });
    const user = renderPage();
    expect(screen.getByText('Se calculează raportul…')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Nu am putut ajunge la server.');

    await user.click(show());

    expect(await screen.findByRole('table', { name: 'Pe ore' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    ['a supervisor to the console', SUPERVISOR, 'Consola ghișeului'],
    ['an admin to the admin screen', ADMIN, 'Administrare'],
  ])('takes %s, and logs out', async (_who, account, label) => {
    fakeServer({ [route(TODAY, TODAY)]: [answer(EMPTY)], 'POST /api/auth/logout': [{ status: 204 }] });
    const onBack = vi.fn();
    const onLoggedOut = vi.fn();
    const user = renderPage({ user: account, onBack, onLoggedOut });

    await user.click(screen.getByRole('button', { name: label }));
    expect(onBack).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Ieși din cont' }));
    await waitFor(() => expect(onLoggedOut).toHaveBeenCalledOnce());
  });
});
