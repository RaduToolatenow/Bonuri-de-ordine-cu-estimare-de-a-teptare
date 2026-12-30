import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { bucharestDay, bucharestToIso, nextWeekday } from '../src/bucharest-time';
import { MyAppointmentsPage } from '../src/MyAppointmentsPage';
import { CLIENT, FakeResponse, fakeServer, liveStream, NETWORK_DOWN, SERVICES } from './fake-server';

const MINE = 'GET /api/my-appointments';
const DAY = '2027-01-07';
const FIRST_DAY = nextWeekday(bucharestDay(new Date()));
const slotsOf = (day: string, serviceId = 's1') => `GET /api/my-appointments/slots?serviceId=${serviceId}&day=${day}`;
const window_ = (from: string, to: string, day = DAY) => ({ windowStart: bucharestToIso(day, from), windowEnd: bucharestToIso(day, to) });
const slots = (...list: ReturnType<typeof window_>[]): FakeResponse => ({ status: 200, body: { slots: list, closed: null } });
const mine = (appointments: unknown[], canBook = true): FakeResponse => ({ status: 200, body: { appointments, maxUpcoming: 3, canBook } });
const appointment = (id: string, code: string, extra: object = {}) => ({
  id,
  code,
  ...window_('09:00', '09:15'),
  service: { letter: 'A', name: 'Recoltare analize' },
  ticketCode: null,
  ticketToken: null,
  ...extra,
});
const SERVICE_LIST = { 'GET /api/services': [{ status: 200, body: SERVICES }] };
const FREE = slots(window_('09:00', '09:15'), window_('14:30', '14:45'));

function renderPage() {
  render(<MyAppointmentsPage user={CLIENT} onLoggedOut={vi.fn()} />);
  return userEvent.setup();
}
const pickDay = (day: string) => fireEvent.change(screen.getByLabelText('Ziua'), { target: { value: day } });

describe('nextWeekday', () => {
  it('keeps a weekday and moves a weekend to Monday', () => {
    expect(nextWeekday('2027-01-08')).toBe('2027-01-08');
    expect(nextWeekday('2027-01-09')).toBe('2027-01-11');
    expect(nextWeekday('2027-01-31')).toBe('2027-02-01');
  });
});

describe('MyAppointmentsPage (DS-015, D-031)', () => {
  it('books a free hour and shows the code to type on arrival', async () => {
    const booked = appointment('p1', '3F7A9C');
    const fetchMock = fakeServer({
      ...SERVICE_LIST,
      [MINE]: [mine([]), mine([booked])],
      [slotsOf(FIRST_DAY)]: [slots()],
      [slotsOf(DAY)]: [FREE, slots(window_('14:30', '14:45'))],
      'POST /api/my-appointments': [{ status: 201, body: booked }],
    });
    const user = renderPage();
    expect(await screen.findByText('Nu ai nicio programare. Alege mai jos serviciul, ziua și ora.')).toBeInTheDocument();

    pickDay(DAY);
    const morning = await screen.findByRole('group', { name: 'Dimineața' });
    expect(within(screen.getByRole('group', { name: 'După-amiaza' })).getByRole('radio', { name: '14:30' })).toBeInTheDocument();
    await user.click(within(morning).getByRole('radio', { name: '09:00' }));
    await user.click(screen.getByRole('button', { name: 'Fă programarea' }));

    const done = await screen.findByRole('status');
    expect(done).toHaveTextContent('Joi, 7 ianuarie · 09:00–09:15 · A · Recoltare analize');
    expect(done).toHaveTextContent('3F7 A9C');
    const sent = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(sent?.[1]?.body))).toEqual({ serviceId: 's1', windowStart: bucharestToIso(DAY, '09:00') });
    await waitFor(() => expect(screen.queryByRole('radio', { name: '09:00' })).not.toBeInTheDocument());
    expect(within(screen.getByRole('list', { name: 'Programările mele' })).getAllByRole('listitem')).toHaveLength(1);
  });

  it('asks for an hour when none is chosen, and sends nothing', async () => {
    const fetchMock = fakeServer({ ...SERVICE_LIST, [MINE]: [mine([])], [slotsOf(FIRST_DAY)]: [slots(window_('09:00', '09:15', FIRST_DAY))] });
    const user = renderPage();
    await screen.findByRole('radio', { name: '09:00' });

    await user.click(screen.getByRole('button', { name: 'Fă programarea' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Alege ora.');
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('says when the hour was just taken, and offers the ones still free', async () => {
    fakeServer({
      ...SERVICE_LIST,
      [MINE]: [mine([])],
      [slotsOf(FIRST_DAY)]: [slots()],
      [slotsOf(DAY)]: [FREE, slots(window_('14:30', '14:45'))],
      'POST /api/my-appointments': [{ status: 409, body: { statusCode: 409, message: 'Ora 09:00 tocmai a fost luată. Alege alta.' } }],
    });
    const user = renderPage();
    await screen.findByLabelText('Ziua');
    pickDay(DAY);
    await user.click(await screen.findByRole('radio', { name: '09:00' }));
    await user.click(screen.getByRole('button', { name: 'Fă programarea' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ora 09:00 tocmai a fost luată. Alege alta.');
    await waitFor(() => expect(screen.queryByRole('radio', { name: '09:00' })).not.toBeInTheDocument());
    expect(screen.getByRole('radio', { name: '14:30' })).toBeInTheDocument();
  });

  it('says when the day is full, and when it cannot be booked', async () => {
    const closed = 'Programări se fac de luni până vineri, între 08:00 și 20:00, cu cel mult 30 de zile înainte.';
    fakeServer({
      ...SERVICE_LIST,
      [MINE]: [mine([appointment('p1', '3F7A9C')])],
      [slotsOf(FIRST_DAY)]: [slots()],
      [slotsOf(DAY)]: [slots()],
      [slotsOf('2027-01-09')]: [{ status: 200, body: { slots: [], closed } }],
    });
    renderPage();
    await screen.findByLabelText('Ziua');

    pickDay(DAY);
    expect(await screen.findByText(/Nu mai sunt ore libere joi, 7 ianuarie\. Alege altă zi\./)).toBeInTheDocument();
    pickDay('2027-01-09');
    expect(await screen.findByText(new RegExp(closed))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Fă programarea' })).not.toBeInTheDocument();
  });

  it('cancels only after the client confirms', async () => {
    const fetchMock = fakeServer({
      ...SERVICE_LIST,
      [MINE]: [mine([appointment('p1', '3F7A9C')]), mine([])],
      [slotsOf(FIRST_DAY)]: [slots()],
      'DELETE /api/my-appointments/p1': [{ status: 204 }],
    });
    const user = renderPage();
    const cancelled = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE').length;

    await user.click(await screen.findByRole('button', { name: /^Anulează programarea de joi/ }));
    await user.click(screen.getByRole('button', { name: 'Păstrează programarea' }));
    expect(cancelled()).toBe(0);
    await user.click(screen.getByRole('button', { name: /^Anulează programarea de joi/ }));
    await user.click(screen.getByRole('button', { name: 'Anulează programarea' }));

    expect(await screen.findByText('Nu ai nicio programare. Alege mai jos serviciul, ziua și ora.')).toBeInTheDocument();
    expect(cancelled()).toBe(1);
  });

  it('links to the ticket once it is taken, with nothing left to cancel', async () => {
    const taken = appointment('p1', '3F7A9C', { ticketCode: 'A012', ticketToken: 'tok' });
    fakeServer({ ...SERVICE_LIST, [MINE]: [mine([taken])], [slotsOf(FIRST_DAY)]: [slots()] });
    renderPage();

    expect(await screen.findByRole('link', { name: 'bonul A012' })).toHaveAttribute('href', '/bon/tok');
    expect(screen.queryByRole('button', { name: /^Anulează/ })).not.toBeInTheDocument();
  });

  it('shows why there is no form when the client has as many appointments as allowed', async () => {
    const three = ['p1', 'p2', 'p3'].map((id, i) => appointment(id, `AAAAA${i}`));
    fakeServer({ ...SERVICE_LIST, [MINE]: [mine(three, false)], [slotsOf(FIRST_DAY)]: [slots()] });
    renderPage();

    expect(await screen.findByText(/Ai 3 programări, cel mult câte se pot face\. Anulează una ca să faci alta\./)).toBeInTheDocument();
    expect(screen.queryByLabelText('Ziua')).not.toBeInTheDocument();
  });

  it('follows the live stream: an hour taken by someone else disappears', async () => {
    fakeServer({
      ...SERVICE_LIST,
      [MINE]: [mine([])],
      [slotsOf(FIRST_DAY)]: [slots(window_('09:00', '09:15', FIRST_DAY)), slots(window_('10:00', '10:15', FIRST_DAY))],
    });
    renderPage();
    await screen.findByRole('radio', { name: '09:00' });

    await liveStream.send('changed');

    expect(await screen.findByRole('radio', { name: '10:00' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: '09:00' })).not.toBeInTheDocument();
  });

  it('says so when the appointments cannot be loaded, and tries again', async () => {
    fakeServer({ ...SERVICE_LIST, [MINE]: [NETWORK_DOWN, mine([])], [slotsOf(FIRST_DAY)]: [slots()] });
    const user = renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Nu am putut ajunge la server. Încearcă din nou.');
    await user.click(screen.getByRole('button', { name: 'Încearcă din nou' }));

    expect(await screen.findByLabelText('Ziua')).toBeInTheDocument();
  });
});
