import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { bucharestDay } from '../src/bucharest-time';
import { ADMIN, ADMIN_SERVICES, CLIENT, fakeServer, NO_COUNTER, NO_SESSION, OPERATOR, overview, SUPERVISOR } from './fake-server';

/** A client with nothing booked, and no service open, so no hours are asked for. */
const NO_APPOINTMENTS = {
  'GET /api/my-appointments': [{ status: 200, body: { appointments: [], maxUpcoming: 3, canBook: true } }],
  'GET /api/services': [{ status: 200, body: [] }],
};

describe('App: the public pages, by address, need no session', () => {
  afterEach(() => window.history.pushState({}, '', '/'));

  it('opens the ticket page at /bon/<token> without asking who is logged in (DS-005)', async () => {
    window.history.pushState({}, '', '/bon/6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b');
    const fetchMock = fakeServer({
      'GET /api/tickets/6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b': [
        { status: 200, body: { code: 'A047', serviceName: 'Recoltare analize', status: 'WAITING', ahead: 0, counterName: null } },
      ],
    });
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Bonul tău' })).toBeInTheDocument();
    expect(await screen.findByText('A047')).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([input]) => String(input))).not.toContain('/api/auth/me');
  });
});

describe('App: the room display at /afisaj needs no session', () => {
  afterEach(() => window.history.pushState({}, '', '/'));

  it('opens the display without asking who is logged in (DS-006)', async () => {
    window.history.pushState({}, '', '/afisaj');
    const fetchMock = fakeServer({ 'GET /api/display': [{ status: 200, body: { counters: [], services: [] } }] });
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Bonuri chemate' })).toBeInTheDocument();
    expect(await screen.findByText('Niciun ghișeu nu este deschis acum.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([input]) => String(input))).not.toContain('/api/auth/me');
  });
});

describe('App: taking a ticket at /chiosc and /bon needs no session (DS-007)', () => {
  afterEach(() => window.history.pushState({}, '', '/'));

  it.each(['/chiosc', '/bon'])('opens the service list at %s without asking who is logged in', async (address) => {
    window.history.pushState({}, '', address);
    const fetchMock = fakeServer({
      'GET /api/services': [{ status: 200, body: [{ id: 's1', letter: 'A', name: 'Recoltare analize' }] }],
      'GET /api/kiosk': [{ status: 200, body: { resetAfterSec: 20 } }],
    });
    render(<App />);

    expect(await screen.findByRole('button', { name: /Recoltare analize/ })).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([input]) => String(input))).not.toContain('/api/auth/me');
  });
});

describe('App: the home page at / is for everyone (DS-013, D-033)', () => {
  it('opens without asking who is logged in, and links to the account at /cont', async () => {
    const fetchMock = fakeServer({ 'GET /api/display': [{ status: 200, body: { counters: [], services: [], waiting: {}, lastCallAt: null } }] });
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Vino când îți vine rândul' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Intră în cont' })).toHaveAttribute('href', '/cont');
    expect(fetchMock.mock.calls.map(([input]) => String(input))).not.toContain('/api/auth/me');
  });
});

describe('App: login form, console or signed-in card, from the session', () => {
  beforeEach(() => window.history.pushState({}, '', '/cont'));
  afterEach(() => window.history.pushState({}, '', '/'));

  it('shows the login form when there is no session', async () => {
    fakeServer({ 'GET /api/auth/me': [NO_SESSION] });
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Autentificare' })).toBeInTheDocument();
  });

  it('shows a client their appointments, with the name and the role in Romanian (DS-015)', async () => {
    fakeServer({ 'GET /api/auth/me': [{ status: 200, body: CLIENT }], ...NO_APPOINTMENTS });
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Programările mele' })).toBeInTheDocument();
    expect(screen.getByText('Cont test client · Client')).toBeInTheDocument();
  });

  it('opens sign-up at /cont/nou, then the appointments of the new client at /cont (DS-014)', async () => {
    window.history.pushState({}, '', '/cont/nou');
    fakeServer({ 'GET /api/auth/me': [NO_SESSION], 'POST /api/auth/register': [{ status: 201, body: CLIENT }], ...NO_APPOINTMENTS });
    const user = userEvent.setup();
    render(<App />);

    await user.type(await screen.findByLabelText('Nume'), CLIENT.fullName);
    await user.type(screen.getByLabelText('Email'), CLIENT.email);
    await user.type(screen.getByLabelText('Parolă'), 'o-parola-lunga');
    await user.click(screen.getByRole('button', { name: 'Creează contul' }));

    expect(await screen.findByRole('heading', { name: 'Programările mele' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/cont');
  });

  it('shows staff the counter console instead of the card (DS-003)', async () => {
    fakeServer({
      'GET /api/auth/me': [{ status: 200, body: OPERATOR }],
      'GET /api/console': [NO_COUNTER],
      'GET /api/counters': [{ status: 200, body: [] }],
    });
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Alege ghișeul' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Ești autentificat' })).not.toBeInTheDocument();
  });

  it('lands an admin on the admin screen, and switches to the console and back (DS-004)', async () => {
    fakeServer({
      'GET /api/auth/me': [{ status: 200, body: ADMIN }],
      'GET /api/admin/services': [{ status: 200, body: ADMIN_SERVICES }],
      'GET /api/console': [NO_COUNTER],
      'GET /api/counters': [{ status: 200, body: [] }],
    });
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Administrare' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Consola ghișeului' }));
    expect(await screen.findByRole('heading', { name: 'Alege ghișeul' })).toBeInTheDocument();
    expect(await screen.findByRole('status')).toHaveTextContent('Niciun ghișeu nu este deschis. Deschide unul din Administrare.');

    await user.click(screen.getByRole('button', { name: 'Administrare' }));
    expect(await screen.findByRole('heading', { name: 'Administrare' })).toBeInTheDocument();
  });

  it.each([
    ['an operator', OPERATOR],
    ['an admin', ADMIN],
  ])('takes %s from the console to Programări and back (DS-011)', async (_who, account) => {
    fakeServer({
      'GET /api/auth/me': [{ status: 200, body: account }],
      'GET /api/admin/services': [{ status: 200, body: ADMIN_SERVICES }],
      'GET /api/console': [overview(null, 0)],
      'GET /api/services': [{ status: 200, body: [] }],
      [`GET /api/appointments?day=${bucharestDay(new Date())}`]: [{ status: 200, body: [] }],
    });
    const user = userEvent.setup();
    render(<App />);
    if (account === ADMIN) await user.click(await screen.findByRole('button', { name: 'Consola ghișeului' }));

    await user.click(await screen.findByRole('button', { name: 'Programări' }));
    expect(await screen.findByRole('heading', { name: 'Programări' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Consola ghișeului' }));

    expect(await screen.findByRole('heading', { name: 'Ghișeul 1' })).toBeInTheDocument();
  });

  it.each([
    ['a supervisor from the console', SUPERVISOR, 'Consola ghișeului', 'Ghișeul 1'],
    ['an admin from the admin screen', ADMIN, 'Administrare', 'Administrare'],
  ])('takes %s to Rapoarte and back (DS-012)', async (_who, account, back, heading) => {
    const today = bucharestDay(new Date());
    const report = { from: today, to: today, totals: { taken: 0, absent: 0, neverCalled: 0 }, peakHours: [], services: [], counters: [], hours: [] };
    fakeServer({
      'GET /api/auth/me': [{ status: 200, body: account }],
      'GET /api/admin/services': [{ status: 200, body: ADMIN_SERVICES }],
      'GET /api/console': [overview(null, 0)],
      [`GET /api/reports?from=${today}&to=${today}`]: [{ status: 200, body: report }],
    });
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: 'Rapoarte' }));
    expect(await screen.findByRole('heading', { name: 'Rapoarte' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: back }));

    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
  });

  it('offers Rapoarte neither to an operator nor on the console of an admin (D-029)', async () => {
    for (const account of [OPERATOR, ADMIN]) {
      fakeServer({
        'GET /api/auth/me': [{ status: 200, body: account }],
        'GET /api/admin/services': [{ status: 200, body: ADMIN_SERVICES }],
        'GET /api/console': [overview(null, 0)],
      });
      const { unmount } = render(<App />);
      if (account === ADMIN) await userEvent.click(await screen.findByRole('button', { name: 'Consola ghișeului' }));

      expect(await screen.findByRole('button', { name: 'Programări' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Rapoarte' })).not.toBeInTheDocument();
      unmount();
    }
  });

  it('logs in to the appointments, then logs out back to the form', async () => {
    fakeServer({
      'GET /api/auth/me': [NO_SESSION],
      'POST /api/auth/login': [{ status: 200, body: CLIENT }],
      'POST /api/auth/logout': [{ status: 204 }],
      ...NO_APPOINTMENTS,
    });
    const user = userEvent.setup();
    render(<App />);

    await user.type(await screen.findByLabelText('Email'), CLIENT.email);
    await user.type(screen.getByLabelText('Parolă'), 'o-parola-lunga');
    await user.click(screen.getByRole('button', { name: 'Intră în cont' }));
    await user.click(await screen.findByRole('button', { name: 'Ieși din cont' }));

    expect(await screen.findByRole('heading', { name: 'Autentificare' })).toBeInTheDocument();
  });

  it('keeps the screen and says so when logout fails', async () => {
    fakeServer({
      'GET /api/auth/me': [{ status: 200, body: CLIENT }],
      'POST /api/auth/logout': [{ status: 500, body: { statusCode: 500, message: 'Internal server error' } }],
      ...NO_APPOINTMENTS,
    });
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: 'Ieși din cont' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Nu am putut închide sesiunea. Încearcă din nou.');
    expect(screen.getByRole('heading', { name: 'Programările mele' })).toBeInTheDocument();
  });
});

describe('App: the theme switch is on every screen (DS-008, D-025)', () => {
  afterEach(() => window.history.pushState({}, '', '/'));

  it.each([
    ['/cont', { 'GET /api/auth/me': [NO_SESSION] }],
    ['/', { 'GET /api/display': [{ status: 200, body: { counters: [], services: [], waiting: {}, lastCallAt: null } }] }],
    ['/afisaj', { 'GET /api/display': [{ status: 200, body: { counters: [], services: [] } }] }],
    ['/chiosc', { 'GET /api/services': [{ status: 200, body: [] }], 'GET /api/kiosk': [{ status: 200, body: { resetAfterSec: 20 } }] }],
    ['/bon', { 'GET /api/services': [{ status: 200, body: [] }], 'GET /api/kiosk': [{ status: 200, body: { resetAfterSec: 20 } }] }],
    ['/bon/6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b', { 'GET /api/tickets/6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b': [{ status: 404, body: { statusCode: 404, message: 'Bonul nu există.' } }] }],
  ])('shows the switch at %s', async (address, routes) => {
    window.history.pushState({}, '', address);
    fakeServer(routes);
    render(<App />);

    expect(await screen.findAllByRole('group', { name: 'Tema' })).toHaveLength(1);
    for (const name of ['Auto', 'Luminos', 'Întunecat']) {
      expect(screen.getByRole('radio', { name })).toBeInTheDocument();
    }
  });
});
