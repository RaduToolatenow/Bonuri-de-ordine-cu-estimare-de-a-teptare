import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PushOptIn } from '../src/PushOptIn';
import { TicketPage } from '../src/TicketPage';
import { fakeServer, FakeResponse, NETWORK_DOWN } from './fake-server';

const TOKEN = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const PUT_ROUTE = `PUT /api/tickets/${TOKEN}/push`;
// base64url of the bytes 1, 2, 3: what the browser gets as the server's key.
const CONFIG: FakeResponse = { status: 200, body: { publicKey: 'AQID', ahead: 3 } };
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc';
const SAVED = { endpoint: ENDPOINT, keys: { p256dh: 'cheie-p256dh', auth: 'cheie-auth' } };
const OFF_NOTE = 'Primești o notificare când mai sunt 3 persoane înaintea ta și când e rândul tău.';
const ON_TEXT = 'Te anunțăm pe telefon când mai sunt 3 persoane înaintea ta și când e rândul tău.';
const BUTTON = 'Anunță-mă pe telefon';

/** The browser parts Web Push uses (D-027): Notification, the service worker and the PushManager. */
function fakeBrowser(options: { permission?: NotificationPermission; answer?: NotificationPermission; subscribed?: boolean } = {}) {
  const subscription = { endpoint: ENDPOINT, toJSON: () => ({ endpoint: ENDPOINT, expirationTime: null, keys: SAVED.keys }) };
  const pushManager = {
    getSubscription: vi.fn(async () => (options.subscribed ? subscription : null)),
    subscribe: vi.fn(async () => subscription),
  };
  const registration = { pushManager };
  const serviceWorker = { register: vi.fn(async () => registration), ready: Promise.resolve(registration), getRegistration: vi.fn(async () => registration) };
  const notification = {
    permission: options.permission ?? 'default',
    requestPermission: vi.fn(async () => {
      notification.permission = options.answer ?? 'granted';
      return notification.permission;
    }),
  };
  vi.stubGlobal('Notification', notification);
  vi.stubGlobal('PushManager', function PushManager() {});
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker });
  return { notification, serviceWorker, pushManager };
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'serviceWorker');
  Reflect.deleteProperty(navigator, 'userAgent');
});

function sentBody(fetchMock: ReturnType<typeof fakeServer>) {
  const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT');
  return call && JSON.parse(String(call[1]?.body));
}

describe('PushOptIn (DS-005, D-027): the client asks for phone notifications', () => {
  it('offers the button with the number the admin set, and asks nothing before a tap', async () => {
    fakeServer({ 'GET /api/push': [CONFIG] });
    const browser = fakeBrowser();
    render(<PushOptIn token={TOKEN} />);

    expect(await screen.findByRole('button', { name: BUTTON })).toBeInTheDocument();
    expect(screen.getByText(OFF_NOTE)).toBeInTheDocument();
    expect(browser.notification.requestPermission).not.toHaveBeenCalled();
  });

  it('on a tap asks for permission, subscribes with the server key and saves the subscription', async () => {
    const fetchMock = fakeServer({ 'GET /api/push': [CONFIG], [PUT_ROUTE]: [{ status: 204 }] });
    const browser = fakeBrowser();
    render(<PushOptIn token={TOKEN} />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: BUTTON }));

    expect(await screen.findByRole('status')).toHaveTextContent(ON_TEXT);
    expect(screen.queryByRole('button', { name: BUTTON })).not.toBeInTheDocument();
    expect(browser.serviceWorker.register).toHaveBeenCalledWith('/sw.js');
    expect(browser.pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: new Uint8Array([1, 2, 3]) });
    expect(sentBody(fetchMock)).toEqual(SAVED);
  });

  it('shows the button as busy while the notifications start', async () => {
    fakeServer({ 'GET /api/push': [CONFIG], [PUT_ROUTE]: [{ status: 204 }] });
    const browser = fakeBrowser();
    let allow: (answer: NotificationPermission) => void = () => {};
    browser.notification.requestPermission.mockImplementation(() => new Promise((resolve) => (allow = resolve)));
    render(<PushOptIn token={TOKEN} />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: BUTTON }));

    expect(screen.getByRole('button', { name: 'Se pornesc notificările…' })).toBeDisabled();
    allow('denied');
    expect(await screen.findByRole('status')).toHaveTextContent('Ai blocat notificările pentru această pagină.');
  });

  it('says the notifications are blocked when the client refuses, or had refused before', async () => {
    fakeServer({ 'GET /api/push': [CONFIG] });
    fakeBrowser({ answer: 'denied' });
    const first = render(<PushOptIn token={TOKEN} />);
    await userEvent.setup().click(await screen.findByRole('button', { name: BUTTON }));
    expect(await screen.findByRole('status')).toHaveTextContent('Ai blocat notificările pentru această pagină. Le poți permite din setările browserului.');
    first.unmount();

    fakeBrowser({ permission: 'denied' });
    render(<PushOptIn token={TOKEN} />);
    expect(await screen.findByText(/Ai blocat notificările/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: BUTTON })).not.toBeInTheDocument();
  });

  it('keeps the button when the client closes the permission prompt without an answer', async () => {
    fakeServer({ 'GET /api/push': [CONFIG] });
    fakeBrowser({ answer: 'default' });
    render(<PushOptIn token={TOKEN} />);

    await userEvent.setup().click(await screen.findByRole('button', { name: BUTTON }));

    expect(await screen.findByRole('button', { name: BUTTON })).toBeEnabled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('says so when the browser cannot get notifications, and asks the server nothing', () => {
    const fetchMock = fakeServer({});
    render(<PushOptIn token={TOKEN} />);

    expect(screen.getByText('Browserul tău nu poate primi notificări de la această pagină. Ține pagina deschisă: se actualizează singură.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('tells an iPhone user to add the page to the home screen first', () => {
    fakeServer({});
    Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' });
    render(<PushOptIn token={TOKEN} />);

    expect(
      screen.getByText('Pe iPhone, adaugă pagina pe ecranul principal (Partajează → Adaugă pe ecranul principal) și deschide-o de acolo ca să primești notificări.'),
    ).toBeInTheDocument();
  });

  it("shows the server's message when it refuses, and a general one when it cannot be reached, with the button again", async () => {
    fakeServer({ 'GET /api/push': [CONFIG], [PUT_ROUTE]: [{ status: 409, body: { message: 'Bonul nu mai este în coadă.' } }, NETWORK_DOWN] });
    fakeBrowser();
    render(<PushOptIn token={TOKEN} />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: BUTTON }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bonul nu mai este în coadă.');

    await user.click(screen.getByRole('button', { name: BUTTON }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Nu am putut porni notificările. Încearcă din nou.'));
    expect(screen.getByRole('button', { name: BUTTON })).toBeEnabled();
  });

  it('shows the general error with the button when the settings cannot be loaded', async () => {
    fakeServer({ 'GET /api/push': [NETWORK_DOWN] });
    fakeBrowser();
    render(<PushOptIn token={TOKEN} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Nu am putut porni notificările. Încearcă din nou.');
    expect(screen.getByRole('button', { name: BUTTON })).toBeInTheDocument();
  });

  it('on a phone already subscribed, saves the subscription again and shows them on, without asking', async () => {
    const fetchMock = fakeServer({ 'GET /api/push': [CONFIG], [PUT_ROUTE]: [{ status: 204 }] });
    const browser = fakeBrowser({ permission: 'granted', subscribed: true });
    render(<PushOptIn token={TOKEN} />);

    expect(await screen.findByText(ON_TEXT)).toBeInTheDocument();
    expect(browser.notification.requestPermission).not.toHaveBeenCalled();
    expect(sentBody(fetchMock)).toEqual(SAVED);
  });
});

describe('TicketPage (DS-005): where the opt-in shows', () => {
  const ticketAnswer = (status: string): FakeResponse => ({
    status: 200,
    body: { code: 'A047', serviceName: 'Recoltare analize', status, ahead: status === 'WAITING' ? 5 : null, counterName: 'Ghișeul 1', estimate: null },
  });

  it('shows it while the ticket waits, and not once it is called', async () => {
    fakeServer({ [`GET /api/tickets/${TOKEN}`]: [ticketAnswer('WAITING')], 'GET /api/push': [CONFIG] });
    fakeBrowser();
    const first = render(<TicketPage token={TOKEN} />);
    expect(await screen.findByRole('button', { name: BUTTON })).toBeInTheDocument();
    first.unmount();

    fakeServer({ [`GET /api/tickets/${TOKEN}`]: [ticketAnswer('CALLED')], 'GET /api/push': [CONFIG] });
    render(<TicketPage token={TOKEN} />);
    expect(await screen.findByText('Ești chemat la Ghișeul 1.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: BUTTON })).not.toBeInTheDocument();
  });
});
