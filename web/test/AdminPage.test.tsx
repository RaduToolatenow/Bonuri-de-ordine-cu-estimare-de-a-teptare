import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { NETWORK_ERROR } from '../src/api';
import { AdminPage } from '../src/AdminPage';
import { ADMIN, ADMIN_SERVICES, COUNTERS, fakeServer, FakeResponse, NETWORK_DOWN } from './fake-server';

const SERVICES_GET = 'GET /api/admin/services';
const COUNTERS_GET = 'GET /api/counters';
const ok = (body: unknown): FakeResponse => ({ status: 200, body });

function renderAdmin(props: { onLoggedOut?: () => void; onConsole?: () => void } = {}) {
  render(<AdminPage user={ADMIN} onLoggedOut={props.onLoggedOut ?? vi.fn()} onConsole={props.onConsole ?? vi.fn()} onReports={vi.fn()} />);
  return userEvent.setup();
}

function bodyOf(fetchMock: ReturnType<typeof fakeServer>, key: string): unknown {
  const call = fetchMock.mock.calls.find(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}` === key);
  return call?.[1]?.body === undefined ? undefined : JSON.parse(String(call[1].body));
}

function callsTo(fetchMock: ReturnType<typeof fakeServer>, key: string): number {
  return fetchMock.mock.calls.filter(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}` === key).length;
}

/** The list row that holds this text. */
async function rowOf(text: string): Promise<HTMLElement> {
  return (await screen.findByText(text)).closest('li') as HTMLElement;
}

async function openCounters(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('tab', { name: 'Ghișee' }));
}

describe('AdminPage (DS-004): services', () => {
  it('lists every service with its letter, duration in minutes and status in words', async () => {
    fakeServer({ [SERVICES_GET]: [ok(ADMIN_SERVICES)] });
    renderAdmin();

    expect(screen.getByRole('heading', { name: 'Administrare' })).toBeInTheDocument();
    expect(screen.getByText('Se încarcă serviciile…')).toBeInTheDocument();
    const first = await rowOf('A · Recoltare analize');
    expect(within(first).getByText(/Durată inițială 5 min/)).toBeInTheDocument();
    expect(within(first).getByText('Activ')).toBeInTheDocument();
    expect(within(first).getByRole('button', { name: 'Dezactivează' })).toBeInTheDocument();
    const inactive = await rowOf('C · Eliberare documente');
    expect(within(inactive).getByText('Inactiv')).toBeInTheDocument();
    expect(within(inactive).getByRole('button', { name: 'Activează' })).toBeInTheDocument();
  });

  it('says what to do when there is no service yet', async () => {
    fakeServer({ [SERVICES_GET]: [ok([])] });
    renderAdmin();

    expect(await screen.findByRole('status')).toHaveTextContent('Niciun serviciu încă. Adaugă primul serviciu mai jos.');
    expect(screen.getByRole('button', { name: 'Adaugă serviciul' })).toBeInTheDocument();
  });

  it('says so when the services cannot be loaded, and tries again', async () => {
    fakeServer({ [SERVICES_GET]: [NETWORK_DOWN, ok(ADMIN_SERVICES)] });
    const user = renderAdmin();

    expect(await screen.findByRole('alert')).toHaveTextContent(NETWORK_ERROR);
    await user.click(screen.getByRole('button', { name: 'Încearcă din nou' }));

    expect(await screen.findByText('A · Recoltare analize')).toBeInTheDocument();
  });

  it('adds a service with the duration sent in seconds, then shows it', async () => {
    const added = { id: 's4', letter: 'D', name: 'Programări', initialDurationSec: 240, active: true };
    const fetchMock = fakeServer({
      [SERVICES_GET]: [ok(ADMIN_SERVICES), ok([...ADMIN_SERVICES, added])],
      'POST /api/admin/services': [{ status: 201, body: added }],
    });
    const user = renderAdmin();
    await screen.findByText('A · Recoltare analize');

    await user.type(screen.getByLabelText('Litera'), 'D');
    await user.type(screen.getByLabelText('Nume'), 'Programări');
    await user.type(screen.getByLabelText('Durată inițială (minute)'), '4');
    await user.click(screen.getByRole('button', { name: 'Adaugă serviciul' }));

    expect(await screen.findByText('D · Programări')).toBeInTheDocument();
    expect(bodyOf(fetchMock, 'POST /api/admin/services')).toEqual({ letter: 'D', name: 'Programări', initialDurationSec: 240 });
    expect(screen.getByLabelText('Nume')).toHaveValue('');
  });

  it('refuses a duration that is not a whole number of minutes, without asking the server', async () => {
    const fetchMock = fakeServer({ [SERVICES_GET]: [ok(ADMIN_SERVICES)] });
    const user = renderAdmin();
    await screen.findByText('A · Recoltare analize');

    await user.type(screen.getByLabelText('Litera'), 'D');
    await user.type(screen.getByLabelText('Nume'), 'Programări');
    await user.type(screen.getByLabelText('Durată inițială (minute)'), '2,5');
    await user.click(screen.getByRole('button', { name: 'Adaugă serviciul' }));

    expect(screen.getByText('Scrie durata în minute: un număr întreg între 1 și 240.')).toBeInTheDocument();
    expect(screen.getByLabelText('Durată inițială (minute)')).toHaveAttribute('aria-invalid', 'true');
    expect(callsTo(fetchMock, 'POST /api/admin/services')).toBe(0);
  });

  it('shows the server refusal and keeps what was typed', async () => {
    fakeServer({
      [SERVICES_GET]: [ok(ADMIN_SERVICES)],
      'POST /api/admin/services': [{ status: 409, body: { statusCode: 409, message: 'Litera A este deja folosită.' } }],
    });
    const user = renderAdmin();
    await screen.findByText('A · Recoltare analize');

    await user.type(screen.getByLabelText('Litera'), 'A');
    await user.type(screen.getByLabelText('Nume'), 'Analize urgente');
    await user.type(screen.getByLabelText('Durată inițială (minute)'), '4');
    await user.click(screen.getByRole('button', { name: 'Adaugă serviciul' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Litera A este deja folosită.');
    expect(screen.getByLabelText('Nume')).toHaveValue('Analize urgente');
  });

  it('keeps what was typed and says so when the server cannot be reached', async () => {
    fakeServer({ [SERVICES_GET]: [ok(ADMIN_SERVICES)], 'POST /api/admin/services': [NETWORK_DOWN] });
    const user = renderAdmin();
    await screen.findByText('A · Recoltare analize');

    await user.type(screen.getByLabelText('Litera'), 'D');
    await user.type(screen.getByLabelText('Nume'), 'Programări');
    await user.type(screen.getByLabelText('Durată inițială (minute)'), '4');
    await user.click(screen.getByRole('button', { name: 'Adaugă serviciul' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(NETWORK_ERROR);
    expect(screen.getByLabelText('Litera')).toHaveValue('D');
    expect(screen.getByLabelText('Durată inițială (minute)')).toHaveValue('4');
  });

  it('edits the name and duration of a service; Renunță sends nothing', async () => {
    const fetchMock = fakeServer({
      [SERVICES_GET]: [ok(ADMIN_SERVICES)],
      'PATCH /api/admin/services/s1': [ok(ADMIN_SERVICES[0])],
    });
    const user = renderAdmin();

    await user.click(within(await rowOf('A · Recoltare analize')).getByRole('button', { name: 'Editează' }));
    await user.click(screen.getByRole('button', { name: 'Renunță' }));
    expect(callsTo(fetchMock, 'PATCH /api/admin/services/s1')).toBe(0);

    await user.click(within(await rowOf('A · Recoltare analize')).getByRole('button', { name: 'Editează' }));
    const edit = screen.getByRole('form', { name: 'Serviciul A' });
    expect(within(edit).getByLabelText('Nume')).toHaveValue('Recoltare analize');
    expect(within(edit).getByLabelText('Durată inițială (minute)')).toHaveValue('5');
    await user.clear(within(edit).getByLabelText('Nume'));
    await user.type(within(edit).getByLabelText('Nume'), 'Recoltare sânge');
    await user.clear(within(edit).getByLabelText('Durată inițială (minute)'));
    await user.type(within(edit).getByLabelText('Durată inițială (minute)'), '6');
    await user.click(within(edit).getByRole('button', { name: 'Salvează' }));

    await screen.findByText('A · Recoltare analize');
    expect(bodyOf(fetchMock, 'PATCH /api/admin/services/s1')).toEqual({ name: 'Recoltare sânge', initialDurationSec: 360 });
  });

  it('shows how long an online appointment lasts, and sends a new length (D-031)', async () => {
    const fetchMock = fakeServer({
      [SERVICES_GET]: [ok(ADMIN_SERVICES)],
      'PATCH /api/admin/services/s1': [{ status: 400, body: { statusCode: 400, message: ['O programare durează între 15 și 30 de minute.'] } }],
    });
    const user = renderAdmin();
    const row = await rowOf('A · Recoltare analize');
    expect(within(row).getByText(/Programare 15 min/)).toBeInTheDocument();

    await user.click(within(row).getByRole('button', { name: 'Editează' }));
    const edit = screen.getByRole('form', { name: 'Serviciul A' });
    await user.clear(within(edit).getByLabelText('Programare (minute)'));
    await user.type(within(edit).getByLabelText('Programare (minute)'), '45');
    await user.click(within(edit).getByRole('button', { name: 'Salvează' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('O programare durează între 15 și 30 de minute.');
    expect(bodyOf(fetchMock, 'PATCH /api/admin/services/s1')).toEqual({ name: 'Recoltare analize', initialDurationSec: 300, appointmentMin: 45 });
  });

  it('deactivates and activates a service', async () => {
    const fetchMock = fakeServer({
      [SERVICES_GET]: [ok(ADMIN_SERVICES)],
      'PATCH /api/admin/services/s1': [ok({ ...ADMIN_SERVICES[0], active: false })],
      'PATCH /api/admin/services/s3': [ok({ ...ADMIN_SERVICES[2], active: true })],
    });
    const user = renderAdmin();

    await user.click(within(await rowOf('A · Recoltare analize')).getByRole('button', { name: 'Dezactivează' }));
    await user.click(within(await rowOf('C · Eliberare documente')).getByRole('button', { name: 'Activează' }));

    expect(bodyOf(fetchMock, 'PATCH /api/admin/services/s1')).toEqual({ active: false });
    expect(bodyOf(fetchMock, 'PATCH /api/admin/services/s3')).toEqual({ active: true });
  });
});

describe('AdminPage (DS-004): counters', () => {
  it('lists the counters, open or closed in words, with the services they serve', async () => {
    fakeServer({ [SERVICES_GET]: [ok(ADMIN_SERVICES)], [COUNTERS_GET]: [ok(COUNTERS)] });
    const user = renderAdmin();
    await screen.findByText('A · Recoltare analize');
    await openCounters(user);

    const first = await rowOf('Ghișeul 1');
    expect(within(first).getByText('Deschis')).toBeInTheDocument();
    expect(within(first).getByText('Servește: A · Recoltare analize')).toBeInTheDocument();
    expect(within(first).getByRole('button', { name: 'Închide' })).toBeInTheDocument();
    const closed = await rowOf('Ghișeul 2');
    expect(within(closed).getByText('Închis')).toBeInTheDocument();
    expect(within(closed).getByRole('button', { name: 'Deschide' })).toBeInTheDocument();
  });

  it('says what to do when there is no counter yet', async () => {
    fakeServer({ [SERVICES_GET]: [ok(ADMIN_SERVICES)], [COUNTERS_GET]: [ok([])] });
    const user = renderAdmin();
    await screen.findByText('A · Recoltare analize');
    await openCounters(user);

    expect(await screen.findByRole('status')).toHaveTextContent('Niciun ghișeu încă. Adaugă primul ghișeu mai jos.');
  });

  it('adds a counter, and shows the refusal of a name already used', async () => {
    const added = { id: 'c4', name: 'Ghișeul 4', active: true, serviceIds: [] };
    const fetchMock = fakeServer({
      [SERVICES_GET]: [ok(ADMIN_SERVICES)],
      [COUNTERS_GET]: [ok(COUNTERS), ok([...COUNTERS, added])],
      'POST /api/admin/counters': [
        { status: 201, body: added },
        { status: 409, body: { statusCode: 409, message: 'Ghișeul Ghișeul 1 există deja.' } },
      ],
    });
    const user = renderAdmin();
    await screen.findByText('A · Recoltare analize');
    await openCounters(user);
    await screen.findByText('Ghișeul 1');

    await user.type(screen.getByLabelText('Nume'), 'Ghișeul 4');
    await user.click(screen.getByRole('button', { name: 'Adaugă ghișeul' }));
    expect(await screen.findByText('Ghișeul 4')).toBeInTheDocument();
    expect(bodyOf(fetchMock, 'POST /api/admin/counters')).toEqual({ name: 'Ghișeul 4' });

    await user.type(screen.getByLabelText('Nume'), 'Ghișeul 1');
    await user.click(screen.getByRole('button', { name: 'Adaugă ghișeul' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ghișeul Ghișeul 1 există deja.');
  });

  it('renames a counter, and opens or closes one', async () => {
    const fetchMock = fakeServer({
      [SERVICES_GET]: [ok(ADMIN_SERVICES)],
      [COUNTERS_GET]: [ok(COUNTERS)],
      'PATCH /api/admin/counters/c1': [ok(COUNTERS[0])],
      'PATCH /api/admin/counters/c2': [ok(COUNTERS[1])],
      'PATCH /api/admin/counters/c3': [ok(COUNTERS[2])],
    });
    const user = renderAdmin();
    await screen.findByText('A · Recoltare analize');
    await openCounters(user);

    await user.click(within(await rowOf('Ghișeul 3')).getByRole('button', { name: 'Redenumește' }));
    const name = screen.getByLabelText('Numele ghișeului');
    expect(name).toHaveValue('Ghișeul 3');
    await user.clear(name);
    await user.type(name, 'Recepție');
    await user.click(screen.getByRole('button', { name: 'Salvează' }));
    await screen.findByText('Ghișeul 3');
    expect(bodyOf(fetchMock, 'PATCH /api/admin/counters/c3')).toEqual({ name: 'Recepție' });

    await user.click(within(await rowOf('Ghișeul 1')).getByRole('button', { name: 'Închide' }));
    await user.click(within(await rowOf('Ghișeul 2')).getByRole('button', { name: 'Deschide' }));
    expect(bodyOf(fetchMock, 'PATCH /api/admin/counters/c1')).toEqual({ active: false });
    expect(bodyOf(fetchMock, 'PATCH /api/admin/counters/c2')).toEqual({ active: true });
  });

  it('sets the services a counter serves to exactly the checked ones', async () => {
    const fetchMock = fakeServer({
      [SERVICES_GET]: [ok(ADMIN_SERVICES)],
      [COUNTERS_GET]: [ok(COUNTERS)],
      'PUT /api/admin/counters/c1/services': [ok({ counterId: 'c1', serviceIds: ['s3'] })],
    });
    const user = renderAdmin();
    await screen.findByText('A · Recoltare analize');
    await openCounters(user);

    await user.click(within(await rowOf('Ghișeul 1')).getByRole('button', { name: 'Servicii' }));
    const group = screen.getByRole('group', { name: 'Serviciile ghișeului Ghișeul 1' });
    expect(within(group).getByLabelText('A · Recoltare analize')).toBeChecked();
    expect(within(group).getByLabelText('C · Eliberare documente (inactiv)')).not.toBeChecked();
    await user.click(within(group).getByLabelText('A · Recoltare analize'));
    await user.click(within(group).getByLabelText('C · Eliberare documente (inactiv)'));
    await user.click(screen.getByRole('button', { name: 'Salvează' }));

    await screen.findByText('Ghișeul 1');
    expect(bodyOf(fetchMock, 'PUT /api/admin/counters/c1/services')).toEqual({ serviceIds: ['s3'] });
  });
});

describe('AdminPage (DS-004): tabs and footer', () => {
  it('moves between the tabs with the arrow keys', async () => {
    fakeServer({ [SERVICES_GET]: [ok(ADMIN_SERVICES)], [COUNTERS_GET]: [ok(COUNTERS)] });
    const user = renderAdmin();
    await screen.findByText('A · Recoltare analize');

    const services = screen.getByRole('tab', { name: 'Servicii' });
    expect(services).toHaveAttribute('aria-selected', 'true');
    services.focus();
    await user.keyboard('{ArrowRight}');
    const counters = screen.getByRole('tab', { name: 'Ghișee' });
    expect(counters).toHaveAttribute('aria-selected', 'true');
    expect(counters).toHaveFocus();
    expect(await screen.findByText('Ghișeul 1')).toBeInTheDocument();

    await user.keyboard('{ArrowLeft}');
    expect(services).toHaveAttribute('aria-selected', 'true');
    expect(services).toHaveFocus();
  });

  it('opens the console, and logs out', async () => {
    fakeServer({ [SERVICES_GET]: [ok(ADMIN_SERVICES)], 'POST /api/auth/logout': [{ status: 204 }] });
    const onConsole = vi.fn();
    const onLoggedOut = vi.fn();
    const user = renderAdmin({ onConsole, onLoggedOut });
    await screen.findByText('A · Recoltare analize');

    await user.click(screen.getByRole('button', { name: 'Consola ghișeului' }));
    expect(onConsole).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Ieși din cont' }));
    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledOnce());
  });
});
