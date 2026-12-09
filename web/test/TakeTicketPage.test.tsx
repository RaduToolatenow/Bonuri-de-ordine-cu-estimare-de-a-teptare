import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import qrcode from 'qrcode-generator';
import { afterEach, describe, expect, it } from 'vitest';
import { TakeTicketPage } from '../src/TakeTicketPage';
import { fakeServer, FakeResponse, liveStream, NETWORK_DOWN, SERVICES } from './fake-server';

const TOKEN = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const TAKEN: FakeResponse = { status: 201, body: { code: 'A047', publicToken: TOKEN } };
const kiosk = (resetAfterSec = 20): FakeResponse => ({ status: 200, body: { resetAfterSec } });
const services = (list = SERVICES): FakeResponse => ({ status: 200, body: list });

function serviceButton(name: string): HTMLElement {
  return within(screen.getByRole('list', { name: 'Servicii' })).getByRole('button', { name: new RegExp(name) });
}

/** The dark squares the QR on screen draws, as "column,row" without its quiet zone. */
function drawnSquares(): string[] {
  const path = screen.getByRole('img', { name: 'Cod QR către pagina bonului' }).querySelector('path');
  const moves = [...(path?.getAttribute('d') ?? '').matchAll(/M(\d+) (\d+)/g)];
  const margin = Math.min(...moves.map(([, x]) => Number(x)), ...moves.map(([, , y]) => Number(y)));
  return moves.map(([, x, y]) => `${Number(x) - margin},${Number(y) - margin}`).sort();
}

/** The dark squares of a QR for this text, from the library itself. */
function squaresOf(text: string): string[] {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const squares: string[] = [];
  for (let row = 0; row < qr.getModuleCount(); row++) {
    for (let col = 0; col < qr.getModuleCount(); col++) if (qr.isDark(row, col)) squares.push(`${col},${row}`);
  }
  return squares.sort();
}

describe('TakeTicketPage (DS-007): taking a ticket at the kiosk (R-02, D-018)', () => {
  it('lists the active services and, on a tap, shows the code, the service and a QR to the ticket page', async () => {
    const fetchMock = fakeServer({ 'GET /api/services': [services()], 'GET /api/kiosk': [kiosk()], 'POST /api/tickets': [TAKEN] });
    render(<TakeTicketPage mode="kiosk" />);

    expect(screen.getByRole('heading', { name: 'Alege serviciul' })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: /Recoltare analize/ }));

    expect(await screen.findByText('A047')).toBeInTheDocument();
    expect(screen.getByText('Recoltare analize')).toBeInTheDocument();
    expect(screen.getByText('Ecranul revine singur în 20 de secunde.')).toBeInTheDocument();
    expect(drawnSquares()).toEqual(squaresOf(`${window.location.origin}/bon/${TOKEN}`));
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ serviceId: 's1' });
  });

  it('goes back to the services on Gata', async () => {
    fakeServer({ 'GET /api/services': [services()], 'GET /api/kiosk': [kiosk()], 'POST /api/tickets': [TAKEN] });
    render(<TakeTicketPage mode="kiosk" />);
    await userEvent.click(await screen.findByRole('button', { name: /Recoltare analize/ }));
    await screen.findByText('A047');

    await userEvent.click(screen.getByRole('button', { name: 'Gata' }));

    expect(screen.queryByText('A047')).not.toBeInTheDocument();
    expect(serviceButton('Consultație')).toBeEnabled();
  });

  it('goes back to the services on its own after the seconds the admin set', async () => {
    fakeServer({ 'GET /api/services': [services()], 'GET /api/kiosk': [kiosk(1)], 'POST /api/tickets': [TAKEN] });
    render(<TakeTicketPage mode="kiosk" />);
    await userEvent.click(await screen.findByRole('button', { name: /Recoltare analize/ }));

    expect(await screen.findByText('A047')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('A047')).not.toBeInTheDocument(), { timeout: 2000 });
    expect(serviceButton('Recoltare analize')).toBeEnabled();
  });

  it('shows the server message when a ticket is refused, and the services stay usable', async () => {
    const limit = { statusCode: 429, message: 'Prea multe bonuri luate de aici. Mai încearcă peste 10 min.' };
    fakeServer({
      'GET /api/services': [services()],
      'GET /api/kiosk': [kiosk()],
      'POST /api/tickets': [{ status: 429, body: limit }, TAKEN],
    });
    render(<TakeTicketPage mode="kiosk" />);

    await userEvent.click(await screen.findByRole('button', { name: /Recoltare analize/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(limit.message);

    await userEvent.click(serviceButton('Recoltare analize'));
    expect(await screen.findByText('A047')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says so when no service gives tickets now', async () => {
    fakeServer({ 'GET /api/services': [services([])], 'GET /api/kiosk': [kiosk()] });
    render(<TakeTicketPage mode="kiosk" />);

    expect(await screen.findByText('Acum nu se dau bonuri. Întreabă la ghișeu.')).toBeInTheDocument();
  });

  it('follows the live stream, and keeps the last services while the connection is lost', async () => {
    fakeServer({
      'GET /api/services': [services(SERVICES.slice(0, 1)), services(), NETWORK_DOWN],
      'GET /api/kiosk': [kiosk()],
    });
    render(<TakeTicketPage mode="kiosk" />);
    await screen.findByRole('button', { name: /Recoltare analize/ });

    await liveStream.send('changed');
    expect(await screen.findByRole('button', { name: /Consultație/ })).toBeInTheDocument();

    await liveStream.send('error');
    expect(screen.getByRole('status')).toHaveTextContent('Reconectare… Lista poate fi veche.');
    await liveStream.send('open');
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    expect(serviceButton('Consultație')).toBeEnabled();
  });

  it('says so when the first load fails, and tries again on its own when the stream reconnects', async () => {
    fakeServer({ 'GET /api/services': [NETWORK_DOWN, services()], 'GET /api/kiosk': [kiosk()] });
    render(<TakeTicketPage mode="kiosk" />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Nu am putut ajunge la server. Se reîncearcă singur.');
    await liveStream.send('open');

    expect(await screen.findByRole('button', { name: /Recoltare analize/ })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('TakeTicketPage (DS-007): taking a ticket on the phone (R-02, D-018)', () => {
  afterEach(() => window.history.pushState({}, '', '/'));

  it('opens the ticket page at /bon/<token> right after a tap', async () => {
    window.history.pushState({}, '', '/bon');
    const fetchMock = fakeServer({
      'GET /api/services': [services()],
      'POST /api/tickets': [TAKEN],
      [`GET /api/tickets/${TOKEN}`]: [
        { status: 200, body: { code: 'A047', serviceName: 'Recoltare analize', status: 'WAITING', ahead: 2, counterName: null } },
      ],
    });
    render(<TakeTicketPage mode="phone" />);

    await userEvent.click(await screen.findByRole('button', { name: /Recoltare analize/ }));

    expect(await screen.findByRole('heading', { name: 'Bonul tău' })).toBeInTheDocument();
    expect(await screen.findByText('Mai sunt 2 persoane înaintea ta.')).toBeInTheDocument();
    expect(window.location.pathname).toBe(`/bon/${TOKEN}`);
    expect(fetchMock.mock.calls.map(([input]) => String(input))).not.toContain('/api/kiosk');
  });
});
