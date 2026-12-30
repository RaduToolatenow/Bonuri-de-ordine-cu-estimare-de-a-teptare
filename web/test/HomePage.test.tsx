import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HomePage } from '../src/HomePage';
import { FakeResponse, fakeServer, liveStream, NETWORK_DOWN } from './fake-server';

const SERVICES = [
  { letter: 'A', name: 'Recoltare analize', next: ['A001', 'A002', 'A003'] },
  { letter: 'B', name: 'Rezultate analize', next: ['B001'] },
  { letter: 'C', name: 'Consultații', next: [] },
];

const answer = (waiting: Record<string, number>, services = SERVICES): FakeResponse => ({
  status: 200,
  body: { counters: [], services, waiting, lastCallAt: null },
});

const queue = async () => within(await screen.findByRole('list', { name: 'Cine așteaptă acum' }));

describe('HomePage (DS-013): what anyone sees at /', () => {
  it('leads to taking a ticket, and to booking from the account (D-031)', async () => {
    fakeServer({ 'GET /api/display': [answer({ A: 0, B: 0, C: 0 })] });
    render(<HomePage />);

    expect(screen.getByRole('link', { name: /Ia un bon/ })).toHaveAttribute('href', '/bon');
    expect(screen.getByRole('link', { name: /Fă o programare/ })).toHaveAttribute('href', '/cont');
    await queue();
  });

  it('says how many people wait for each service, in correct Romanian', async () => {
    fakeServer({ 'GET /api/display': [answer({ A: 24, B: 1, C: 0 })] });
    render(<HomePage />);

    const rows = (await queue()).getAllByRole('listitem').map((row) => row.textContent);
    expect(rows).toEqual(['ARecoltare analize24 de persoane așteaptă', 'BRezultate analize1 persoană așteaptă', 'CConsultațiiNu așteaptă nimeni']);
  });

  it('follows the live stream: reloads on a change, and says when the numbers may be old', async () => {
    fakeServer({ 'GET /api/display': [answer({ A: 2, B: 0, C: 0 }), answer({ A: 3, B: 0, C: 0 })] });
    render(<HomePage />);
    expect(await screen.findByText('2 persoane așteaptă')).toBeInTheDocument();

    await liveStream.send('changed');
    expect(await screen.findByText('3 persoane așteaptă')).toBeInTheDocument();

    await liveStream.send('error');
    expect(await screen.findByRole('status')).toHaveTextContent('Reconectare… Numerele pot fi vechi.');
    expect(screen.getByText('3 persoane așteaptă')).toBeInTheDocument();
  });

  it('says so when the first load fails, keeps the ticket link, and tries again when the stream reconnects', async () => {
    fakeServer({ 'GET /api/display': [NETWORK_DOWN, answer({ A: 1, B: 0, C: 0 })] });
    render(<HomePage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Nu am putut ajunge la server. Se reîncearcă singur.');
    expect(screen.getByRole('link', { name: /Ia un bon/ })).toBeInTheDocument();

    await liveStream.send('open');

    expect(await screen.findByText('1 persoană așteaptă')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says that no tickets are given when no service is active', async () => {
    fakeServer({ 'GET /api/display': [answer({}, [])] });
    render(<HomePage />);

    expect(await screen.findByText('Acum nu se dau bonuri. Întreabă la ghișeu.')).toBeInTheDocument();
  });
});
