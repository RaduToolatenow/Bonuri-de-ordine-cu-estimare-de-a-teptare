import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LoginPage } from '../src/LoginPage';
import { fakeServer, OPERATOR } from './fake-server';

const LOGIN = 'POST /api/auth/login';

async function fillAndSubmit(email: string, password = 'o-parola-lunga') {
  const user = userEvent.setup();
  if (email) await user.type(screen.getByLabelText('Email'), email);
  if (password) await user.type(screen.getByLabelText('Parolă'), password);
  await user.click(screen.getByRole('button', { name: 'Intră în cont' }));
}

describe('LoginPage (DS-001)', () => {
  it('ties each label to its input and starts empty', () => {
    render(<LoginPage onLoggedIn={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Autentificare' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('');
    expect(screen.getByLabelText('Parolă')).toHaveValue('');
  });

  it('leads to sign-up (D-032)', () => {
    render(<LoginPage onLoggedIn={vi.fn()} />);

    expect(screen.getByRole('link', { name: 'Creează cont' })).toHaveAttribute('href', '/cont/nou');
  });

  it('shows the invalid email message under the field and sends nothing', async () => {
    const fetchMock = fakeServer({});
    render(<LoginPage onLoggedIn={vi.fn()} />);

    await fillAndSubmit('operator@');

    const email = screen.getByLabelText('Email');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription('Scrie o adresă de email validă.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('disables the button with "Se verifică…" while the server answers', async () => {
    let answer: (value: Response) => void = () => undefined;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
    render(<LoginPage onLoggedIn={vi.fn()} />);

    await fillAndSubmit('operator@bonuri.test');

    expect(screen.getByRole('button', { name: 'Se verifică…' })).toBeDisabled();
    answer(new Response(JSON.stringify(OPERATOR), { status: 200 }));
  });

  it('shows "Email sau parolă greșite." on a 401', async () => {
    fakeServer({ [LOGIN]: [{ status: 401, body: { statusCode: 401, message: 'Email sau parolă greșite.' } }] });
    render(<LoginPage onLoggedIn={vi.fn()} />);

    await fillAndSubmit('operator@bonuri.test');

    expect(await screen.findByRole('alert')).toHaveTextContent('Email sau parolă greșite.');
    expect(screen.getByRole('button', { name: 'Intră în cont' })).toBeEnabled();
  });

  it("shows the server's message on a 429 (D-006)", async () => {
    const blocked = 'Prea multe încercări. Mai încearcă peste 12 min.';
    fakeServer({ [LOGIN]: [{ status: 429, body: { statusCode: 429, message: blocked } }] });
    render(<LoginPage onLoggedIn={vi.fn()} />);

    await fillAndSubmit('operator@bonuri.test');

    expect(await screen.findByRole('alert')).toHaveTextContent(blocked);
  });

  it('hands the signed-in user to the app on success', async () => {
    fakeServer({ [LOGIN]: [{ status: 200, body: OPERATOR }] });
    const onLoggedIn = vi.fn();
    render(<LoginPage onLoggedIn={onLoggedIn} />);

    await fillAndSubmit('operator@bonuri.test');

    await vi.waitFor(() => expect(onLoggedIn).toHaveBeenCalledWith(OPERATOR));
  });
});
