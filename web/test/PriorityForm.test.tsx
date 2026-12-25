import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { NETWORK_ERROR } from '../src/api';
import { ConsolePage } from '../src/ConsolePage';
import { fakeServer, FakeResponse, NETWORK_DOWN, OPERATOR, overview } from './fake-server';

const CATEGORIES_GET = 'GET /api/console/priority-categories';
const MARK_A012 = 'PUT /api/console/tickets/A012/priority';
const CATEGORIES = [
  { id: 'k1', name: 'Copii mici' },
  { id: 'k2', name: 'Gravide' },
];
const ok = (body: unknown): FakeResponse => ({ status: 200, body });

function bodyOf(fetchMock: ReturnType<typeof fakeServer>, key: string): unknown {
  const call = fetchMock.mock.calls.find(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}` === key);
  return call?.[1]?.body === undefined ? undefined : JSON.parse(String(call[1].body));
}

async function openPanel(routes: Record<string, FakeResponse[]>) {
  const fetchMock = fakeServer({ 'GET /api/console': [overview(null, 3)], ...routes });
  render(<ConsolePage user={OPERATOR} onLoggedOut={vi.fn()} onAppointments={vi.fn()} />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Bon prioritar' }));
  const panel = await screen.findByRole('form', { name: 'Bon prioritar' });
  return { fetchMock, user, panel };
}

const optionNames = (panel: HTMLElement) =>
  within(within(panel).getByLabelText('Prioritate')).getAllByRole('option').map((option) => option.textContent);

describe('PriorityForm (DS-009, D-026): marking a ticket at the console', () => {
  it('opens under Cheamă următorul with no priority, Urgență, then the active categories, and closes again', async () => {
    const { user, panel } = await openPanel({ [CATEGORIES_GET]: [ok(CATEGORIES)] });

    expect(await within(panel).findByRole('option', { name: 'Gravide' })).toBeInTheDocument();
    expect(optionNames(panel)).toEqual(['Fără prioritate', 'Urgență', 'Copii mici', 'Gravide']);
    expect(within(panel).getByLabelText('Codul bonului')).toHaveAttribute('placeholder', 'de exemplu A012');

    await user.click(within(panel).getByRole('button', { name: 'Închide' }));

    expect(screen.queryByRole('form', { name: 'Bon prioritar' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bon prioritar' })).toBeInTheDocument();
  });

  it('marks a ticket urgent with its code in capitals, then says so and clears the form for the next one', async () => {
    const { fetchMock, user, panel } = await openPanel({
      [CATEGORIES_GET]: [ok(CATEGORIES)],
      [MARK_A012]: [ok({ code: 'A012', urgent: true, priorityCategoryId: null })],
    });
    await within(panel).findByRole('option', { name: 'Gravide' });

    await user.type(within(panel).getByLabelText('Codul bonului'), 'a012');
    await user.selectOptions(within(panel).getByLabelText('Prioritate'), 'Urgență');
    await user.click(within(panel).getByRole('button', { name: 'Salvează' }));

    expect(await within(panel).findByRole('status')).toHaveTextContent('A012 este acum: Urgență.');
    expect(bodyOf(fetchMock, MARK_A012)).toEqual({ urgent: true, priorityCategoryId: null });
    expect(within(panel).getByLabelText('Codul bonului')).toHaveValue('');
    expect(within(panel).getByLabelText('Prioritate')).toHaveValue('none');
  });

  it('sends the chosen category, and no priority clears both marks', async () => {
    const { fetchMock, user, panel } = await openPanel({
      [CATEGORIES_GET]: [ok(CATEGORIES)],
      [MARK_A012]: [ok({ code: 'A012', urgent: false, priorityCategoryId: 'k2' }), ok({ code: 'A012', urgent: false, priorityCategoryId: null })],
    });
    await within(panel).findByRole('option', { name: 'Gravide' });

    await user.type(within(panel).getByLabelText('Codul bonului'), 'A012');
    await user.selectOptions(within(panel).getByLabelText('Prioritate'), 'Gravide');
    await user.click(within(panel).getByRole('button', { name: 'Salvează' }));
    expect(await within(panel).findByRole('status')).toHaveTextContent('A012 este acum: Gravide.');
    expect(bodyOf(fetchMock, MARK_A012)).toEqual({ urgent: false, priorityCategoryId: 'k2' });

    await user.type(within(panel).getByLabelText('Codul bonului'), 'A012');
    await user.click(within(panel).getByRole('button', { name: 'Salvează' }));
    expect(await within(panel).findByText('A012 este acum: Fără prioritate.')).toBeInTheDocument();
    const last = fetchMock.mock.calls.filter(([input]) => String(input).endsWith('/A012/priority')).at(-1);
    expect(JSON.parse(String(last?.[1]?.body))).toEqual({ urgent: false, priorityCategoryId: null });
  });

  it("shows the server's refusal and keeps what was typed", async () => {
    const { user, panel } = await openPanel({
      [CATEGORIES_GET]: [ok(CATEGORIES)],
      'PUT /api/console/tickets/A099/priority': [{ status: 404, body: { statusCode: 404, message: 'Bonul A099 nu există azi.' } }],
    });
    await within(panel).findByRole('option', { name: 'Gravide' });

    await user.type(within(panel).getByLabelText('Codul bonului'), 'A099');
    await user.selectOptions(within(panel).getByLabelText('Prioritate'), 'Gravide');
    await user.click(within(panel).getByRole('button', { name: 'Salvează' }));

    expect(await within(panel).findByRole('alert')).toHaveTextContent('Bonul A099 nu există azi.');
    expect(within(panel).getByLabelText('Codul bonului')).toHaveValue('A099');
    expect(within(panel).getByLabelText('Prioritate')).toHaveValue('k2');
  });

  it('asks for the code instead of sending an empty one', async () => {
    const { fetchMock, user, panel } = await openPanel({ [CATEGORIES_GET]: [ok(CATEGORIES)] });
    await within(panel).findByRole('option', { name: 'Gravide' });

    await user.click(within(panel).getByRole('button', { name: 'Salvează' }));

    expect(await within(panel).findByRole('alert')).toHaveTextContent('Scrie codul bonului, de exemplu A012.');
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);
  });

  it('offers only no priority and Urgență when no category is configured', async () => {
    const first = await openPanel({ [CATEGORIES_GET]: [ok([])] });
    await within(first.panel).findByRole('option', { name: 'Urgență' });
    expect(optionNames(first.panel)).toEqual(['Fără prioritate', 'Urgență']);
  });

  it('says so when the categories cannot be loaded, and still allows Urgență', async () => {
    const { panel } = await openPanel({ [CATEGORIES_GET]: [NETWORK_DOWN] });

    expect(await within(panel).findByRole('alert')).toHaveTextContent(NETWORK_ERROR);
    expect(optionNames(panel)).toEqual(['Fără prioritate', 'Urgență']);
  });
});
