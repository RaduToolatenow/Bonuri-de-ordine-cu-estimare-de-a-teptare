import { useEffect, useState } from 'react';
import { me, User } from './api';
import { AdminPage } from './AdminPage';
import { DisplayPage } from './DisplayPage';
import { ConsolePage } from './ConsolePage';
import { LoginPage } from './LoginPage';
import { SignedInCard } from './SignedInCard';
import { TakeTicketPage } from './TakeTicketPage';
import { ThemeSwitch } from './ThemeSwitch';
import { TicketPage } from './TicketPage';

/**
 * Every screen, with the theme switch in its corner (DS-008, D-025). The room display carries
 * it in its header instead, so a 1280x720 screen keeps its full height for the queue.
 */
export function App() {
  if (window.location.pathname === '/afisaj') return <DisplayPage />;
  return (
    <>
      <Screen />
      <ThemeSwitch />
    </>
  );
}

/** The public pages answer by address and need no session; every other address is the staff and client app. */
function Screen() {
  if (window.location.pathname === '/chiosc') return <TakeTicketPage mode="kiosk" />;
  if (window.location.pathname === '/bon') return <TakeTicketPage mode="phone" />;
  const ticketToken = /^\/bon\/([^/]+)$/.exec(window.location.pathname)?.[1];
  // The token goes to the server as written; a malformed one answers 400 "Linkul bonului nu este valid."
  if (ticketToken) return <TicketPage token={ticketToken} />;
  return <SessionApp />;
}

/**
 * The session decides the screen: the login form (DS-001), the admin screen for an admin
 * (DS-004), the counter console for other staff (DS-003), or the signed-in card for a client
 * (DS-002). An admin moves between the admin screen and the console. The server checks every role again.
 */
function SessionApp() {
  // undefined: still asking the server; null: nobody is signed in.
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [adminOnConsole, setAdminOnConsole] = useState(false);

  useEffect(() => {
    me().then(setUser, () => setUser(null));
  }, []);

  function loggedOut() {
    setUser(null);
    setAdminOnConsole(false);
  }

  if (user === undefined) return null;
  if (user === null) return <LoginPage onLoggedIn={setUser} />;
  if (user.role === 'CLIENT') return <SignedInCard user={user} onLoggedOut={loggedOut} />;
  if (user.role === 'ADMIN' && !adminOnConsole) {
    return <AdminPage user={user} onLoggedOut={loggedOut} onConsole={() => setAdminOnConsole(true)} />;
  }
  const onAdmin = user.role === 'ADMIN' ? () => setAdminOnConsole(false) : undefined;
  return <ConsolePage user={user} onLoggedOut={loggedOut} onAdmin={onAdmin} />;
}
