import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppointmentsPage } from '../src/AppointmentsPage';
import { bucharestDay, bucharestToIso } from '../src/bucharest-time';
import { fakeServer, FakeResponse, liveStream, NETWORK_DOWN, OPERATOR, SERVICES } from './fake-server';

const TODAY = bucharestDay(new Date());
const OTHER_DAY = '2027-01-08';
const list = (day: string) => `GET /api/appointments?day=${day}`;
const SERVICE_LIST = { 'GET /api/services': [{ status: 200, body: SERVICES }] };

function appointment(id: string, code: string, from: string, to: string, ticketCode: string | null = null, day = TODAY) {
  const service = { letter: 'A', name: 'Recoltare analize' };
  return { id, code, windowStart: bucharestToIso(day, from), windowEnd: bucharestToIso(day, to), service, ticketCode };
}
const CAME = appointment('p1', '81C04E', '09:00', '09:20', 'A012');
const EXPECTED = appointment('p2', '3F7A9C', '09:30', '09:50');
const rows = (...body: unknown[]): FakeResponse => ({ status: 200, body });

function renderPage(props: { onConsole?: () => void; onLoggedOut?: () => void } = {}) {
  render(<AppointmentsPage user={OPERATOR} onConsole={props.onConsole ?? vi.fn()} onLoggedOut={props.onLoggedOut ?? vi.fn()} />);
  return userEvent.setup();
}
const row = async (time: string) => (await screen.findByText(new RegExp(`^${time}`))).closest('li') as HTMLElement;

describe('AppointmentsPage (DS-011, D-028)', () => {
  it("lists today's appointments with their codes, and who came; only an unused one can be deleted", async () => {
    fakeServer({ ...SERVICE_LIST, [list(TODAY)]: [rows(CAME, EXPECTED)] });
    renderPage();

    const came = await row('09:00–09:20 · A · Recoltare analize');
    expect(came).toHaveTextContent('Cod 81C 04E · A venit · bonul A012');
    expect(within(came).queryByRole('button')).not.toBeInTheDocument();
    const expected = await row('09:30–09:50');
    expect(expected).toHaveTextContent('Cod 3F7 A9C · Nu a venit încă');
    expect(within(expected).getByRole('button', { name: /Șterge/ })).toBeEnabled();
  });

  it('adds an appointment on the chosen day, sent in UTC, and shows the code to tell the client', async () => {
    const saved = appointment('p3', 'D205B7', '11:00', '11:30', null, OTHER_DAY);
    const server = fakeServer({
      ...SERVICE_LIST,
      [list(TODAY)]: [rows()],
      [list(OTHER_DAY)]: [rows(), rows(saved)],
      'POST /api/appointments': [{ status: 201, body: saved }],
    });
    const user = renderPage();
    expect(await screen.findByText('Nicio programare în această zi. Adaugă una mai jos.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Ziua'), { target: { value: OTHER_DAY } });
    expect(await screen.findByRole('heading', { name: 'Adaugă o programare vineri, 8 ianuarie' })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Serviciul'), 'A · Recoltare analize');
    fireEvent.change(screen.getByLabelText('De la'), { target: { value: '11:00' } });
    fireEvent.change(screen.getByLabelText('Până la'), { target: { value: '11:30' } });
    await user.click(screen.getByRole('button', { name: 'Adaugă programarea' }));

    const told = await screen.findByRole('status');
    expect(told).toHaveTextContent('D20 5B7');
    expect(told).toHaveTextContent('Spune-i clientului codul.');
    expect(await row('11:00–11:30')).toBeInTheDocument();
    const post = server.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      serviceId: 's1',
      windowStart: '2027-01-08T09:00:00.000Z',
      windowEnd: '2027-01-08T09:30:00.000Z',
    });
    expect(screen.getByLabelText('De la')).toHaveValue('');
  });

  it("shows the server's message when it refuses, and keeps what was typed", async () => {
    const refusal = 'Programarea trebuie să se termine după ce începe.';
    fakeServer({ ...SERVICE_LIST, [list(TODAY)]: [rows()], 'POST /api/appointments': [{ status: 400, body: { message: refusal } }] });
    const user = renderPage();
    fireEvent.change(await screen.findByLabelText('De la'), { target: { value: '10:30' } });
    fireEvent.change(screen.getByLabelText('Până la'), { target: { value: '10:00' } });

    await user.click(screen.getByRole('button', { name: 'Adaugă programarea' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(refusal);
    expect(screen.getByLabelText('De la')).toHaveValue('10:30');
  });

  it('asks before deleting: Renunță keeps it, confirming deletes it', async () => {
    const server = fakeServer({
      ...SERVICE_LIST,
      [list(TODAY)]: [rows(EXPECTED), rows()],
      'DELETE /api/appointments/p2': [{ status: 204 }],
    });
    const user = renderPage();
    const deletes = () => server.mock.calls.filter(([, init]) => init?.method === 'DELETE').length;

    await user.click(within(await row('09:30–09:50')).getByRole('button', { name: /Șterge/ }));
    expect(screen.getByText('Ștergi programarea de la 09:30–09:50, codul 3F7 A9C?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Renunță' }));
    expect(deletes()).toBe(0);
    await user.click(within(await row('09:30–09:50')).getByRole('button', { name: /Șterge/ }));
    await user.click(screen.getByRole('button', { name: 'Șterge programarea' }));

    expect(await screen.findByText('Nicio programare în această zi. Adaugă una mai jos.')).toBeInTheDocument();
    expect(deletes()).toBe(1);
  });

  it('follows the live stream: a client who takes the ticket shows as arrived; a failed reload keeps the list', async () => {
    fakeServer({ ...SERVICE_LIST, [list(TODAY)]: [rows(EXPECTED), rows({ ...EXPECTED, ticketCode: 'A013' }), NETWORK_DOWN] });
    renderPage();
    await row('09:30–09:50');

    await liveStream.send('changed');
    expect(await screen.findByText(/bonul A013/)).toBeInTheDocument();
    await liveStream.send('error');
    expect(screen.getByRole('status')).toHaveTextContent('Reconectare… Lista poate fi veche.');
    await liveStream.send('open');
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    expect(screen.getByText(/bonul A013/)).toBeInTheDocument();
  });

  it('offers a retry when the first load fails', async () => {
    fakeServer({ ...SERVICE_LIST, [list(TODAY)]: [NETWORK_DOWN, rows(EXPECTED)] });
    const user = renderPage();

    await user.click(await screen.findByRole('button', { name: 'Încearcă din nou' }));

    expect(await row('09:30–09:50')).toBeInTheDocument();
  });

  it('goes back to the console, and logs out', async () => {
    fakeServer({ ...SERVICE_LIST, [list(TODAY)]: [rows()], 'POST /api/auth/logout': [{ status: 204 }] });
    const onConsole = vi.fn();
    const onLoggedOut = vi.fn();
    const user = renderPage({ onConsole, onLoggedOut });

    await user.click(screen.getByRole('button', { name: 'Consola ghișeului' }));
    expect(onConsole).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Ieși din cont' }));
    await waitFor(() => expect(onLoggedOut).toHaveBeenCalledOnce());
  });
});
