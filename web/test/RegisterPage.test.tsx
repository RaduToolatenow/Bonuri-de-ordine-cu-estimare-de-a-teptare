import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RegisterPage } from '../src/RegisterPage';
import { CLIENT, fakeServer } from './fake-server';

const REGISTER = 'POST /api/auth/register';

async function fillAndSubmit(name: string, email: string, password: string) {
  const user = userEvent.setup();
  if (name) await user.type(screen.getByLabelText('Nume'), name);
  if (email) await user.type(screen.getByLabelText('Email'), email);
  if (password) await user.type(screen.getByLabelText('Parolă'), password);
  await user.click(screen.getByRole('button', { name: 'Creează contul' }));
}

describe('RegisterPage (DS-014, D-032)', () => {
  it('says what the account is for, and leads back to login', () => {
    render(<RegisterPage onRegistered={vi.fn()} />);

    expect(screen.getByText('Ai nevoie de cont doar ca să faci o programare. Pentru un bon nu ai nevoie.')).toBeInTheDocument();
    expect(screen.getByLabelText('Parolă')).toHaveAccessibleDescription('Cel puțin 10 caractere.');
    expect(screen.getByRole('link', { name: 'Intră în cont' })).toHaveAttribute('href', '/cont');
  });

  it('creates the account and hands over the client', async () => {
    const fetchMock = fakeServer({ [REGISTER]: [{ status: 201, body: CLIENT }] });
    const onRegistered = vi.fn();
    render(<RegisterPage onRegistered={onRegistered} />);

    await fillAndSubmit(' Client Exemplu ', 'client@exemplu.ro', 'o-parola-lunga');

    expect(onRegistered).toHaveBeenCalledWith(CLIENT);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ fullName: 'Client Exemplu', email: 'client@exemplu.ro', password: 'o-parola-lunga' });
  });

  it('shows what is wrong under each field, and sends nothing', async () => {
    const fetchMock = fakeServer({});
    render(<RegisterPage onRegistered={vi.fn()} />);

    await fillAndSubmit('', 'client@', 'scurta');

    expect(screen.getByLabelText('Nume')).toHaveAccessibleDescription('Scrie numele tău.');
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Scrie o adresă de email validă.');
    expect(screen.getByLabelText('Parolă')).toHaveAccessibleDescription('Parola are cel puțin 10 caractere.');
    expect(screen.getByLabelText('Nume')).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [409, 'Există deja un cont cu acest email. Intră în cont.'],
    [429, 'Prea multe conturi create de aici. Mai încearcă peste 42 min.'],
  ])('shows the refusal of the server (%i) and keeps what was typed', async (status, message) => {
    fakeServer({ [REGISTER]: [{ status, body: { statusCode: status, message } }] });
    render(<RegisterPage onRegistered={vi.fn()} />);

    await fillAndSubmit('Client Exemplu', 'client@exemplu.ro', 'o-parola-lunga');

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('Email')).toHaveValue('client@exemplu.ro');
    expect(screen.getByRole('button', { name: 'Creează contul' })).toBeEnabled();
  });
});
