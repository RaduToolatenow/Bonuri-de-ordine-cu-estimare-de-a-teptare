import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { NETWORK_ERROR } from '../src/api';
import { ConsolePage } from '../src/ConsolePage';
import { waitingText } from '../src/console-text';
import {
  consoleTicket,
  COUNTERS,
  fakeServer,
  liveStream,
  NETWORK_DOWN,
  NO_COUNTER,
  OPERATOR,
  overview,
  SERVICES,
} from './fake-server';

const CONSOLE = 'GET /api/console';

function renderConsole(onLoggedOut = vi.fn()) {
  render(<ConsolePage user={OPERATOR} onLoggedOut={onLoggedOut} onAppointments={vi.fn()} />);
  return userEvent.setup();
}

function bodyOf(fetchMock: ReturnType<typeof fakeServer>, key: string): unknown {
  const call = fetchMock.mock.calls.find(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}` === key);
  return call?.[1]?.body === undefined ? undefined : JSON.parse(String(call[1].body));
}

function callsTo(fetchMock: ReturnType<typeof fakeServer>, key: string): number {
  return fetchMock.mock.calls.filter(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}` === key).length;
}

describe('ConsolePage (DS-003): picking the counter', () => {
  it('lists only the open counters while no counter is picked', async () => {
    fakeServer({ [CONSOLE]: [NO_COUNTER], 'GET /api/counters': [{ status: 200, body: COUNTERS }] });
    renderConsole();

    expect(await screen.findByRole('heading', { name: 'Alege ghișeul' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Ghișeul 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ghișeul 3' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ghișeul 2' })).not.toBeInTheDocument();
  });

  it('shows Administrare only to an admin, beside Ieși din cont', async () => {
    fakeServer({ [CONSOLE]: [NO_COUNTER], 'GET /api/counters': [{ status: 200, body: COUNTERS }] });
    renderConsole();
    await screen.findByRole('button', { name: 'Ghișeul 1' });
    expect(screen.queryByRole('button', { name: 'Administrare' })).not.toBeInTheDocument();
  });

  it('says so when no counter is open', async () => {
    fakeServer({ [CONSOLE]: [NO_COUNTER], 'GET /api/counters': [{ status: 200, body: [COUNTERS[1]] }] });
    renderConsole();

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Niciun ghișeu nu este deschis. Cere administratorului să deschidă unul.',
    );
  });

  it('picks a counter, then shows its name and the waiting count', async () => {
    const fetchMock = fakeServer({
      [CONSOLE]: [NO_COUNTER, overview(null, 3)],
      'GET /api/counters': [{ status: 200, body: COUNTERS }],
      'PUT /api/console/counter': [{ status: 200, body: { id: 'c1', name: 'Ghișeul 1' } }],
    });
    const user = renderConsole();

    await user.click(await screen.findByRole('button', { name: 'Ghișeul 1' }));

    expect(await screen.findByRole('heading', { name: 'Ghișeul 1' })).toBeInTheDocument();
    expect(screen.getByText('3 bonuri în așteptare')).toBeInTheDocument();
    expect(bodyOf(fetchMock, 'PUT /api/console/counter')).toEqual({ counterId: 'c1' });
  });

  it('goes back to the counter list with Schimbă ghișeul', async () => {
    fakeServer({ [CONSOLE]: [overview(null, 3)], 'GET /api/counters': [{ status: 200, body: COUNTERS }] });
    const user = renderConsole();

    await user.click(await screen.findByRole('button', { name: 'Schimbă ghișeul' }));

    expect(await screen.findByRole('heading', { name: 'Alege ghișeul' })).toBeInTheDocument();
  });
});

describe('ConsolePage (DS-003): working on a ticket', () => {
  it('calls the next ticket and shows it with Recall, Start, Absent and Transfer, without Finish', async () => {
    fakeServer({
      [CONSOLE]: [overview(null, 3), overview(consoleTicket('CALLED'), 2)],
      'POST /api/console/call': [{ status: 200, body: consoleTicket('CALLED') }],
    });
    const user = renderConsole();

    await user.click(await screen.findByRole('button', { name: 'Cheamă următorul' }));

    expect(await screen.findByText('A047')).toBeInTheDocument();
    expect(screen.getByText('Recoltare analize')).toBeInTheDocument();
    expect(screen.getByText('chemat o dată', { exact: false })).toBeInTheDocument();
    for (const name of ['Începe', 'Cheamă din nou', 'Absent', 'Transferă']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: 'Termină' })).not.toBeInTheDocument();
  });

  it('says so when nobody is waiting', async () => {
    fakeServer({
      [CONSOLE]: [overview(null, 0)],
      'POST /api/console/call': [{ status: 404, body: { statusCode: 404, message: 'Nu este niciun bon în așteptare.' } }],
    });
    const user = renderConsole();

    await user.click(await screen.findByRole('button', { name: 'Cheamă următorul' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Nu este niciun bon în așteptare.');
    expect(screen.getByText('Niciun bon în așteptare')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('starts and finishes a ticket, then is ready for the next with a fresh count', async () => {
    fakeServer({
      [CONSOLE]: [overview(consoleTicket('CALLED'), 2), overview(consoleTicket('SERVING'), 2), overview(null, 1)],
      'POST /api/console/start': [{ status: 200, body: consoleTicket('SERVING') }],
      'POST /api/console/finish': [{ status: 200, body: { ...consoleTicket('SERVING'), status: 'DONE' } }],
    });
    const user = renderConsole();

    await user.click(await screen.findByRole('button', { name: 'Începe' }));
    expect(await screen.findByText('În servire')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Absent' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Transferă' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Termină' }));
    expect(await screen.findByRole('button', { name: 'Cheamă următorul' })).toBeInTheDocument();
    expect(screen.getByText('1 bon în așteptare')).toBeInTheDocument();
  });

  it('asks before marking absent: Renunță sends nothing, confirming sends it', async () => {
    const fetchMock = fakeServer({
      [CONSOLE]: [overview(consoleTicket('CALLED', 2), 2), overview(null, 2)],
      'POST /api/console/absent': [{ status: 200, body: { ...consoleTicket('CALLED', 2), status: 'ABSENT' } }],
    });
    const user = renderConsole();

    await user.click(await screen.findByRole('button', { name: 'Absent' }));
    expect(screen.getByText('Marchezi bonul A047 absent? Își pierde rândul.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Renunță' }));
    expect(callsTo(fetchMock, 'POST /api/console/absent')).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Absent' }));
    await user.click(screen.getByRole('button', { name: 'Da, marchează absent' }));

    expect(await screen.findByRole('button', { name: 'Cheamă următorul' })).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /api/console/absent')).toBe(1);
  });

  it('shows the server refusal and keeps the ticket on screen', async () => {
    fakeServer({
      [CONSOLE]: [overview(consoleTicket('CALLED', 1), 2)],
      'POST /api/console/absent': [
        { status: 409, body: { statusCode: 409, message: 'Bonul poate fi marcat absent după 2 chemări.' } },
      ],
    });
    const user = renderConsole();

    await user.click(await screen.findByRole('button', { name: 'Absent' }));
    await user.click(screen.getByRole('button', { name: 'Da, marchează absent' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Bonul poate fi marcat absent după 2 chemări.');
    expect(screen.getByText('A047')).toBeInTheDocument();
  });

  it('transfers to another service: lists only the others and sends the chosen one', async () => {
    const fetchMock = fakeServer({
      [CONSOLE]: [overview(consoleTicket('SERVING'), 2), overview(null, 2)],
      'GET /api/services': [{ status: 200, body: SERVICES }],
      'POST /api/console/transfer': [{ status: 200, body: { ...consoleTicket('SERVING'), status: 'WAITING' } }],
    });
    const user = renderConsole();

    await user.click(await screen.findByRole('button', { name: 'Transferă' }));
    const select = await screen.findByLabelText('Transferă la serviciul');
    expect(screen.queryByRole('option', { name: 'A · Recoltare analize' })).not.toBeInTheDocument();
    await user.selectOptions(select, 'C · Eliberare documente');
    await user.click(screen.getByRole('button', { name: 'Transferă bonul' }));

    expect(await screen.findByRole('button', { name: 'Cheamă următorul' })).toBeInTheDocument();
    expect(bodyOf(fetchMock, 'POST /api/console/transfer')).toEqual({ serviceId: 's3' });
  });

  it('keeps the ticket and says so when the server cannot be reached', async () => {
    fakeServer({ [CONSOLE]: [overview(consoleTicket('SERVING'), 2)], 'POST /api/console/finish': [NETWORK_DOWN] });
    const user = renderConsole();

    await user.click(await screen.findByRole('button', { name: 'Termină' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(NETWORK_ERROR);
    expect(screen.getByText('A047')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Termină' })).toBeEnabled();
  });
});

describe('ConsolePage (DS-003): loading, refresh and leaving', () => {
  it('says so when the console cannot be loaded, and tries again', async () => {
    fakeServer({ [CONSOLE]: [NETWORK_DOWN, overview(null, 3)] });
    const user = renderConsole();

    expect(await screen.findByRole('alert')).toHaveTextContent(NETWORK_ERROR);
    await user.click(screen.getByRole('button', { name: 'Încearcă din nou' }));

    expect(await screen.findByRole('heading', { name: 'Ghișeul 1' })).toBeInTheDocument();
  });

  it('refreshes the waiting count when the window gets the focus back', async () => {
    fakeServer({ [CONSOLE]: [overview(null, 3), overview(null, 5)] });
    renderConsole();
    expect(await screen.findByText('3 bonuri în așteptare')).toBeInTheDocument();

    // The focus listener is added in an effect, which can run just after the count shows.
    await waitFor(() => {
      fireEvent.focus(window);
      expect(screen.getByText('5 bonuri în așteptare')).toBeInTheDocument();
    });
  });

  it('reloads the console when the live stream says the queue changed, and when it reconnects (T-01)', async () => {
    fakeServer({ [CONSOLE]: [overview(null, 3), overview(null, 4), overview(null, 6)] });
    renderConsole();
    expect(await screen.findByText('3 bonuri în așteptare')).toBeInTheDocument();
    await waitFor(() => expect(liveStream.urls()).toEqual(['/api/stream']));

    await liveStream.send('changed');
    expect(await screen.findByText('4 bonuri în așteptare')).toBeInTheDocument();

    await liveStream.send('error');
    await liveStream.send('open');
    expect(await screen.findByText('6 bonuri în așteptare')).toBeInTheDocument();
  });

  it('listens to the live stream only while a counter is open', async () => {
    fakeServer({ [CONSOLE]: [NO_COUNTER], 'GET /api/counters': [{ status: 200, body: COUNTERS }] });
    renderConsole();
    await screen.findByRole('button', { name: 'Ghișeul 1' });

    expect(liveStream.urls()).toEqual([]);
  });

    it('logs out from the console', async () => {
    fakeServer({ [CONSOLE]: [overview(null, 3)], 'POST /api/auth/logout': [{ status: 204 }] });
    const onLoggedOut = vi.fn();
    const user = renderConsole(onLoggedOut);

    await user.click(await screen.findByRole('button', { name: 'Ieși din cont' }));

    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledOnce());
  });
});

describe('waitingText: Romanian counts', () => {
  it('writes none, one, a few, and 20 or more with "de"', () => {
    expect(waitingText(0)).toBe('Niciun bon în așteptare');
    expect(waitingText(1)).toBe('1 bon în așteptare');
    expect(waitingText(19)).toBe('19 bonuri în așteptare');
    expect(waitingText(20)).toBe('20 de bonuri în așteptare');
    expect(waitingText(101)).toBe('101 bonuri în așteptare');
    expect(waitingText(120)).toBe('120 de bonuri în așteptare');
  });
});
