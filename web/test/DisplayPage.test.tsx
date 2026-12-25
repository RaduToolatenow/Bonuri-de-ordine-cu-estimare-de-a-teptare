import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { DisplayPage } from '../src/DisplayPage';
import { fakeAudio } from './fake-audio';
import { fakeServer, FakeResponse, liveStream, NETWORK_DOWN } from './fake-server';

const ROUTE = 'GET /api/display';

type DisplayCounter = { name: string; ticket: { code: string; status: string; calledAt: string } | null };

function display(counters: DisplayCounter[], services = SERVICES): FakeResponse {
  return { status: 200, body: { counters, services } };
}

const at = (minute: number) => `2026-12-08T08:${String(minute).padStart(2, '0')}:00.000Z`;
const COUNTERS: DisplayCounter[] = [
  { name: 'Ghișeul 1', ticket: { code: 'A047', status: 'CALLED', calledAt: at(10) } },
  { name: 'Ghișeul 2', ticket: { code: 'B012', status: 'SERVING', calledAt: at(4) } },
  { name: 'Ghișeul 3', ticket: null },
];
const SERVICES = [
  { letter: 'A', name: 'Recoltare analize', next: ['A048', 'A049', 'A050'] },
  { letter: 'C', name: 'Eliberare documente', next: [] },
];

/** The card of one counter on the display. */
function counterCard(name: string): HTMLElement {
  return screen.getByText(name).closest('li') as HTMLElement;
}

describe('DisplayPage (DS-006): the room display (R-03)', () => {
  it('shows each open counter with its ticket and its status in words, or that it is free', async () => {
    fakeServer({ [ROUTE]: [display(COUNTERS)] });
    render(<DisplayPage />);

    expect(screen.getByRole('heading', { name: 'Bonuri chemate' })).toBeInTheDocument();
    expect(await screen.findByText('A047')).toBeInTheDocument();
    expect(within(counterCard('Ghișeul 1')).getByText('Chemat')).toBeInTheDocument();
    expect(within(counterCard('Ghișeul 2')).getByText('B012')).toBeInTheDocument();
    expect(within(counterCard('Ghișeul 2')).getByText('În servire')).toBeInTheDocument();
    expect(within(counterCard('Ghișeul 3')).getByLabelText('Niciun bon')).toHaveTextContent('—');
    expect(within(counterCard('Ghișeul 3')).getByText('Liber')).toBeInTheDocument();
  });

  it('carries the theme switch in its header, so the room screen keeps no room for it at the bottom (DS-008)', async () => {
    fakeServer({ [ROUTE]: [display(COUNTERS)] });
    render(<DisplayPage />);

    const header = screen.getByRole('heading', { name: 'Bonuri chemate' }).closest('header') as HTMLElement;
    expect(within(header).getByRole('group', { name: 'Tema' })).toBeInTheDocument();
    expect(await screen.findByText('A047')).toBeInTheDocument();
  });

  it('marks only the newest call with Acum', async () => {
    fakeServer({ [ROUTE]: [display(COUNTERS)] });
    render(<DisplayPage />);
    await screen.findByText('A047');

    expect(screen.getAllByText('Acum')).toHaveLength(1);
    expect(within(counterCard('Ghișeul 1')).getByText('Acum')).toBeInTheDocument();
  });

  it('lists the next codes of each service, or that nobody waits', async () => {
    fakeServer({ [ROUTE]: [display(COUNTERS)] });
    render(<DisplayPage />);

    const next = await screen.findByRole('region', { name: 'Urmează' });
    expect(within(next).getByText('A · Recoltare analize')).toBeInTheDocument();
    expect(within(next).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['A048', 'A049', 'A050']);
    expect(within(next).getByText('Nimeni în așteptare')).toBeInTheDocument();
  });

  it('says so when no counter is open', async () => {
    fakeServer({ [ROUTE]: [display([])] });
    render(<DisplayPage />);

    expect(await screen.findByText('Niciun ghișeu nu este deschis acum.')).toBeInTheDocument();
  });

  it('uses the compact layout only with more than 4 open counters', async () => {
    const five = Array.from({ length: 5 }, (_, i) => ({ name: `Ghișeul ${i + 1}`, ticket: null }));
    fakeServer({ [ROUTE]: [display(five.slice(0, 4)), display(five)] });
    render(<DisplayPage />);

    expect(await screen.findByRole('list', { name: 'Ghișee' })).not.toHaveClass('compact');
    await liveStream.send('changed');
    await screen.findByText('Ghișeul 5');
    expect(screen.getByRole('list', { name: 'Ghișee' })).toHaveClass('compact');
  });

  it('follows the live stream, and says when the connection is lost until it is back', async () => {
    fakeServer({
      [ROUTE]: [
        display(COUNTERS),
        display([{ name: 'Ghișeul 1', ticket: { code: 'A048', status: 'CALLED', calledAt: at(12) } }]),
        display([{ name: 'Ghișeul 1', ticket: { code: 'A049', status: 'CALLED', calledAt: at(15) } }]),
      ],
    });
    render(<DisplayPage />);
    await screen.findByText('A047');
    await waitFor(() => expect(liveStream.urls()).toEqual(['/api/stream']));

    await liveStream.send('changed');
    expect(await within(counterCard('Ghișeul 1')).findByText('A048')).toBeInTheDocument();

    await liveStream.send('error');
    expect(screen.getByRole('status')).toHaveTextContent('Reconectare… Ce vedeți poate fi vechi.');
    await liveStream.send('open');
    expect(await within(counterCard('Ghișeul 1')).findByText('A049')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('says so when the first load fails, and tries again on its own when the stream reconnects', async () => {
    fakeServer({ [ROUTE]: [NETWORK_DOWN, display(COUNTERS)] });
    render(<DisplayPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Nu am putut ajunge la server. Se reîncearcă singur.');
    await liveStream.send('open');

    expect(await screen.findByText('A047')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('DisplayPage: the chime (D-030)', () => {
  const withCall = (lastCallAt: string | null): FakeResponse => ({
    status: 200,
    body: { counters: COUNTERS, services: SERVICES, lastCallAt },
  });
  const soundButton = () => screen.queryByRole('button', { name: 'Pornește sunetul' });

  it('chimes once on a new call or recall, not on the first load and not on an unchanged reload', async () => {
    const audio = fakeAudio('running');
    const server = fakeServer({ [ROUTE]: [withCall(at(10)), withCall(at(10)), withCall(at(11)), withCall(at(11))] });
    render(<DisplayPage />);
    await screen.findByText('A047');
    const reload = async (loads: number) => {
      await liveStream.send('changed');
      await waitFor(() => expect(server).toHaveBeenCalledTimes(loads));
    };

    await reload(2);
    expect(audio.chimes()).toBe(0);
    await reload(3);
    await waitFor(() => expect(audio.chimes()).toBe(1));
    await reload(4);
    expect(audio.chimes()).toBe(1);
  });

  it('chimes on the first call of the day', async () => {
    const audio = fakeAudio('running');
    fakeServer({ [ROUTE]: [withCall(null), withCall(at(1))] });
    render(<DisplayPage />);
    await screen.findByText('A047');

    await liveStream.send('changed');

    await waitFor(() => expect(audio.chimes()).toBe(1));
  });

  it('shows Pornește sunetul only while the browser blocks audio; a tap turns it on and chimes once', async () => {
    const audio = fakeAudio('suspended');
    const server = fakeServer({ [ROUTE]: [withCall(at(10)), withCall(at(11)), withCall(at(12))] });
    render(<DisplayPage />);
    await screen.findByText('A047');
    expect(screen.queryByText('Bonuri de ordine')).not.toBeInTheDocument();

    // A call while blocked stays silent, and is not played late after the tap.
    await liveStream.send('changed');
    await waitFor(() => expect(server).toHaveBeenCalledTimes(2));
    expect(audio.chimes()).toBe(0);
    await userEvent.click(soundButton() as HTMLElement);

    await waitFor(() => expect(audio.chimes()).toBe(1));
    expect(soundButton()).not.toBeInTheDocument();
    expect(screen.getByText('Bonuri de ordine')).toBeInTheDocument();
    await liveStream.send('changed');
    await waitFor(() => expect(audio.chimes()).toBe(2));
  });

  it('shows no sound button when audio is already allowed', async () => {
    fakeAudio('running');
    fakeServer({ [ROUTE]: [withCall(at(10))] });
    render(<DisplayPage />);
    await screen.findByText('A047');

    expect(soundButton()).not.toBeInTheDocument();
  });

  it('puts the reconnecting notice before the sound button until the connection is back', async () => {
    fakeAudio('suspended');
    fakeServer({ [ROUTE]: [withCall(at(10))] });
    render(<DisplayPage />);
    await screen.findByText('A047');

    await liveStream.send('error');
    expect(screen.getByRole('status')).toHaveTextContent('Reconectare…');
    expect(soundButton()).not.toBeInTheDocument();
    await liveStream.send('open');
    expect(soundButton()).toBeInTheDocument();
  });
});
