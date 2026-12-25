import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { NETWORK_ERROR } from '../src/api';
import { TicketPage } from '../src/TicketPage';
import { fakeServer, FakeResponse, liveStream, NETWORK_DOWN } from './fake-server';

const TOKEN = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const ROUTE = `GET /api/tickets/${TOKEN}`;

/** A GET /api/tickets/:token answer (docs/API.md). */
function publicTicket(
  status: string,
  extra: { ahead?: number | null; counterName?: string | null; estimate?: { lowMin: number; highMin: number } | null; late?: boolean } = {},
): FakeResponse {
  return {
    status: 200,
    body: {
      code: 'A047',
      serviceName: 'Recoltare analize',
      status,
      ahead: extra.ahead ?? null,
      counterName: extra.counterName ?? null,
      estimate: extra.estimate ?? null,
      late: extra.late ?? false,
    },
  };
}

function renderTicket() {
  render(<TicketPage token={TOKEN} />);
  return userEvent.setup();
}

describe('TicketPage (DS-005): the client follows their ticket (R-04)', () => {
  it('shows the code, the service and how many people are ahead while waiting', async () => {
    fakeServer({ [ROUTE]: [publicTicket('WAITING', { ahead: 2 })] });
    renderTicket();

    expect(screen.getByText('Se încarcă bonul…')).toBeInTheDocument();
    expect(await screen.findByText('A047')).toBeInTheDocument();
    expect(screen.getByText('Recoltare analize')).toBeInTheDocument();
    expect(screen.getByText('În așteptare')).toBeInTheDocument();
    expect(screen.getByText('Mai sunt 2 persoane înaintea ta.')).toBeInTheDocument();
  });

  it('says it in words when one or nobody is ahead, and from 20 with "de"', async () => {
    fakeServer({ [ROUTE]: [publicTicket('WAITING', { ahead: 1 }), publicTicket('WAITING', { ahead: 0 }), publicTicket('WAITING', { ahead: 21 })] });
    renderTicket();

    expect(await screen.findByText('Mai este o persoană înaintea ta.')).toBeInTheDocument();
    await liveStream.send('changed');
    expect(await screen.findByText('Nu mai este nimeni înaintea ta. Urmezi.')).toBeInTheDocument();
    await liveStream.send('changed');
    expect(await screen.findByText('Mai sunt 21 de persoane înaintea ta.')).toBeInTheDocument();
  });

  it('shows the estimated wait as an interval while waiting, and says so when there is none (D-021)', async () => {
    fakeServer({
      [ROUTE]: [
        publicTicket('WAITING', { ahead: 2, estimate: { lowMin: 8, highMin: 15 } }),
        publicTicket('WAITING', { ahead: 1, estimate: { lowMin: 4, highMin: 4 } }),
        publicTicket('WAITING', { ahead: 0, estimate: { lowMin: 0, highMin: 0 } }),
        publicTicket('WAITING', { ahead: 0, estimate: null }),
        publicTicket('CALLED', { counterName: 'Ghișeul 1' }),
      ],
    });
    renderTicket();

    expect(await screen.findByText('Timp estimat de așteptare: 8–15 min')).toBeInTheDocument();
    await liveStream.send('changed');
    expect(await screen.findByText('Timp estimat de așteptare: circa 4 min')).toBeInTheDocument();
    await liveStream.send('changed');
    expect(await screen.findByText('Timp estimat de așteptare: sub un minut')).toBeInTheDocument();
    await liveStream.send('changed');
    expect(await screen.findByText('Nu putem estima timpul acum: niciun ghișeu deschis nu servește acest serviciu.')).toBeInTheDocument();
    await liveStream.send('changed');
    expect(await screen.findByText('Ești chemat la Ghișeul 1.')).toBeInTheDocument();
    expect(screen.queryByText(/Timp estimat|Nu putem estima/)).not.toBeInTheDocument();
  });

  it('says why a late appointment waits in the normal line, until that is no longer so (D-028)', async () => {
    fakeServer({ [ROUTE]: [publicTicket('WAITING', { ahead: 2, late: true }), publicTicket('WAITING', { ahead: 0 })] });
    renderTicket();

    expect(await screen.findByText(/Ai venit după ora programării, așa că intri la rând cu ceilalți\./)).toBeInTheDocument();
    await liveStream.send('changed');
    expect(await screen.findByText('Nu mai este nimeni înaintea ta. Urmezi.')).toBeInTheDocument();
    expect(screen.queryByText(/Ai venit după ora programării/)).not.toBeInTheDocument();
  });

  it('names the counter when the ticket is called, and while it is served', async () => {
    fakeServer({ [ROUTE]: [publicTicket('CALLED', { counterName: 'Ghișeul 1' }), publicTicket('SERVING', { counterName: 'Ghișeul 1' })] });
    renderTicket();

    expect(await screen.findByText('Ești chemat la Ghișeul 1.')).toBeInTheDocument();
    expect(screen.getByText('Chemat')).toBeInTheDocument();
    await liveStream.send('changed');
    expect(await screen.findByText('Ești la Ghișeul 1.')).toBeInTheDocument();
    expect(screen.getByText('În servire')).toBeInTheDocument();
  });

  it('says when the ticket was served, marked absent or cancelled', async () => {
    fakeServer({ [ROUTE]: [publicTicket('DONE'), publicTicket('ABSENT'), publicTicket('CANCELLED')] });
    renderTicket();

    expect(await screen.findByText('Ai fost servit. Bonul nu mai este în coadă.')).toBeInTheDocument();
    expect(screen.getByText('Servit')).toBeInTheDocument();
    await liveStream.send('changed');
    expect(await screen.findByText('Ai pierdut rândul: ai fost chemat și nu ai venit. Întreabă la ghișeu.')).toBeInTheDocument();
    await liveStream.send('changed');
    expect(await screen.findByText('Bonul a fost anulat.')).toBeInTheDocument();
    expect(screen.getByText('Anulat')).toBeInTheDocument();
  });

  it('shows the server message for an unknown ticket or a bad link, without a retry', async () => {
    fakeServer({ [ROUTE]: [{ status: 404, body: { statusCode: 404, message: 'Bonul nu există.' } }] });
    renderTicket();

    expect(await screen.findByRole('alert')).toHaveTextContent('Bonul nu există.');
    expect(screen.queryByRole('button', { name: 'Încearcă din nou' })).not.toBeInTheDocument();
    expect(liveStream.urls()).toEqual([]);
  });

  it('says so when the server cannot be reached, and tries again', async () => {
    fakeServer({ [ROUTE]: [NETWORK_DOWN, publicTicket('WAITING', { ahead: 2 })] });
    const user = renderTicket();

    expect(await screen.findByRole('alert')).toHaveTextContent(NETWORK_ERROR);
    await user.click(screen.getByRole('button', { name: 'Încearcă din nou' }));

    expect(await screen.findByText('Mai sunt 2 persoane înaintea ta.')).toBeInTheDocument();
  });

  it('follows the live stream: reloads on a change, and says when the connection is lost until it is back', async () => {
    fakeServer({ [ROUTE]: [publicTicket('WAITING', { ahead: 2 }), publicTicket('WAITING', { ahead: 1 }), publicTicket('CALLED', { counterName: 'Ghișeul 3' })] });
    renderTicket();
    expect(await screen.findByText('Mai sunt 2 persoane înaintea ta.')).toBeInTheDocument();
    await waitFor(() => expect(liveStream.urls()).toEqual(['/api/stream']));

    await liveStream.send('changed');
    expect(await screen.findByText('Mai este o persoană înaintea ta.')).toBeInTheDocument();

    await liveStream.send('error');
    expect(screen.getByRole('status')).toHaveTextContent('Reconectare… Ce vezi poate fi vechi.');
    expect(screen.getByText('Mai este o persoană înaintea ta.')).toBeInTheDocument();

    await liveStream.send('open');
    expect(await screen.findByText('Ești chemat la Ghișeul 3.')).toBeInTheDocument();
    expect(screen.queryByText('Reconectare… Ce vezi poate fi vechi.')).not.toBeInTheDocument();
  });

  it('keeps the last state when a reload fails', async () => {
    const fetchMock = fakeServer({ [ROUTE]: [publicTicket('WAITING', { ahead: 2 }), NETWORK_DOWN] });
    renderTicket();
    expect(await screen.findByText('Mai sunt 2 persoane înaintea ta.')).toBeInTheDocument();

    await liveStream.send('changed');

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Mai sunt 2 persoane înaintea ta.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
