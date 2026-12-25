import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AdminPage } from '../src/AdminPage';
import { ADMIN, ADMIN_SERVICES, fakeServer, FakeResponse } from './fake-server';

const CATEGORIES_GET = 'GET /api/admin/priority-categories';
const CATEGORIES = [
  { id: 'k1', name: 'Copii mici', active: true },
  { id: 'k2', name: 'Gravide', active: true },
  { id: 'k3', name: 'Persoane în vârstă', active: false },
];
const ok = (body: unknown): FakeResponse => ({ status: 200, body });

function bodyOf(fetchMock: ReturnType<typeof fakeServer>, key: string): unknown {
  const call = fetchMock.mock.calls.find(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}` === key);
  return call?.[1]?.body === undefined ? undefined : JSON.parse(String(call[1].body));
}

async function openCategories(routes: Record<string, FakeResponse[]>) {
  const fetchMock = fakeServer({ 'GET /api/admin/services': [ok(ADMIN_SERVICES)], ...routes });
  render(<AdminPage user={ADMIN} onLoggedOut={vi.fn()} onConsole={vi.fn()} onReports={vi.fn()} />);
  const user = userEvent.setup();
  // Synchronous, so the loading text is still there to be checked.
  fireEvent.click(screen.getByRole('tab', { name: 'Categorii' }));
  return { fetchMock, user };
}

const rowOf = async (text: string) => (await screen.findByText(text)).closest('li') as HTMLElement;

describe('CategoriesTab (DS-010, D-026): the priority categories', () => {
  it('lists every category with its status in words, after a line on what categories do', async () => {
    await openCategories({ [CATEGORIES_GET]: [ok(CATEGORIES)] });

    expect(screen.getByText('Se încarcă categoriile…')).toBeInTheDocument();
    const active = await rowOf('Gravide');
    expect(within(active).getByText('Activă')).toBeInTheDocument();
    expect(within(active).getByRole('button', { name: 'Dezactivează' })).toBeInTheDocument();
    const inactive = await rowOf('Persoane în vârstă');
    expect(within(inactive).getByText('Inactivă')).toBeInTheDocument();
    expect(within(inactive).getByRole('button', { name: 'Activează' })).toBeInTheDocument();
    expect(screen.getByText(/Bonurile dintr-o categorie activă sunt chemate printre cele normale/)).toBeInTheDocument();
  });

  it('says that only Urgență can be marked while there is no category', async () => {
    await openCategories({ [CATEGORIES_GET]: [ok([])] });

    expect(await screen.findByRole('status')).toHaveTextContent('Nu există nicio categorie. Fără categorii, la consolă se poate marca doar Urgență.');
  });

  it('adds a category, then shows it', async () => {
    const added = { id: 'k4', name: 'Persoane cu dizabilități', active: true };
    const { fetchMock, user } = await openCategories({
      [CATEGORIES_GET]: [ok(CATEGORIES), ok([...CATEGORIES, added])],
      'POST /api/admin/priority-categories': [{ status: 201, body: added }],
    });
    await rowOf('Gravide');

    await user.type(screen.getByLabelText('Nume'), '  Persoane cu dizabilități ');
    await user.click(screen.getByRole('button', { name: 'Adaugă categoria' }));

    expect(await screen.findByText('Persoane cu dizabilități')).toBeInTheDocument();
    expect(bodyOf(fetchMock, 'POST /api/admin/priority-categories')).toEqual({ name: 'Persoane cu dizabilități' });
    expect(screen.getByLabelText('Nume')).toHaveValue('');
  });

  it("shows the server's refusal and keeps what was typed", async () => {
    const { user } = await openCategories({
      [CATEGORIES_GET]: [ok(CATEGORIES)],
      'POST /api/admin/priority-categories': [{ status: 409, body: { statusCode: 409, message: 'Categoria Gravide există deja.' } }],
    });
    await rowOf('Gravide');

    await user.type(screen.getByLabelText('Nume'), 'Gravide');
    await user.click(screen.getByRole('button', { name: 'Adaugă categoria' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Categoria Gravide există deja.');
    expect(screen.getByLabelText('Nume')).toHaveValue('Gravide');
  });

  it('renames a category and turns one off', async () => {
    const { fetchMock, user } = await openCategories({
      [CATEGORIES_GET]: [ok(CATEGORIES)],
      'PATCH /api/admin/priority-categories/k2': [ok({ ...CATEGORIES[1], name: 'Femei însărcinate' })],
      'PATCH /api/admin/priority-categories/k1': [ok({ ...CATEGORIES[0], active: false })],
    });

    await user.click(within(await rowOf('Gravide')).getByRole('button', { name: 'Redenumește' }));
    const form = screen.getByRole('form', { name: 'Redenumește Gravide' });
    await user.clear(within(form).getByLabelText('Nume'));
    await user.type(within(form).getByLabelText('Nume'), 'Femei însărcinate');
    await user.click(within(form).getByRole('button', { name: 'Salvează' }));
    expect(bodyOf(fetchMock, 'PATCH /api/admin/priority-categories/k2')).toEqual({ name: 'Femei însărcinate' });

    await user.click(within(await rowOf('Copii mici')).getByRole('button', { name: 'Dezactivează' }));
    expect(bodyOf(fetchMock, 'PATCH /api/admin/priority-categories/k1')).toEqual({ active: false });
  });
});
