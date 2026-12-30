import { useEffect, useState } from 'react';
import { me, User } from './api';
import { AppointmentsPage } from './AppointmentsPage';
import { AdminPage } from './AdminPage';
import { DisplayPage } from './DisplayPage';
import { ConsolePage } from './ConsolePage';
import { HomePage } from './HomePage';
import { LoginPage } from './LoginPage';
import { MyAppointmentsPage } from './MyAppointmentsPage';
import { RegisterPage } from './RegisterPage';
import { ReportsPage } from './ReportsPage';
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

/** The public pages answer by address and need no session; every other address, /cont first, is the staff and client app (D-033). */
function Screen() {
  if (window.location.pathname === '/') return <HomePage />;
  if (window.location.pathname === '/chiosc') return <TakeTicketPage mode="kiosk" />;
  if (window.location.pathname === '/bon') return <TakeTicketPage mode="phone" />;
  const ticketToken = /^\/bon\/([^/]+)$/.exec(window.location.pathname)?.[1];
  // The token goes to the server as written; a malformed one answers 400 "Linkul bonului nu este valid."
  if (ticketToken) return <TicketPage token={ticketToken} />;
  return <SessionApp />;
}

/**
 * The session decides the screen: the login form (DS-001) or sign-up at /cont/nou (DS-014), the admin screen for an admin
 * (DS-004), the counter console for other staff (DS-003), or a client's appointments
 * (DS-015). From the console, staff open the appointments (DS-011), and an admin the admin screen;
 * a supervisor opens the reports (DS-012) from the console, an admin from the admin screen.
 * The server checks every role again.
 */
function SessionApp() {
  // undefined: still asking the server; null: nobody is signed in.
  const [user, setUser] = useState<User | null | undefined>(undefined);
  // Where staff went from their first screen; null: the admin screen for an admin, else the console.
  const [opened, setOpened] = useState<'console' | 'appointments' | 'reports' | null>(null);

  useEffect(() => {
    me().then(setUser, () => setUser(null));
  }, []);

  function loggedOut() {
    setUser(null);
    setOpened(null);
  }

  function registered(client: User) {
    // So that a reload, or logging out, does not open sign-up again.
    window.history.replaceState(null, '', '/cont');
    setUser(client);
  }

  if (user === undefined) return null;
  if (user === null && window.location.pathname === '/cont/nou') return <RegisterPage onRegistered={registered} />;
  if (user === null) return <LoginPage onLoggedIn={setUser} />;
  if (user.role === 'CLIENT') return <MyAppointmentsPage user={user} onLoggedOut={loggedOut} />;
  if (opened === 'appointments') {
    return <AppointmentsPage user={user} onLoggedOut={loggedOut} onConsole={() => setOpened('console')} />;
  }
  const openReports = () => setOpened('reports');
  if (opened === 'reports') return <ReportsPage user={user} onLoggedOut={loggedOut} onBack={() => setOpened(null)} />;
  if (user.role === 'ADMIN' && opened === null) {
    return <AdminPage user={user} onLoggedOut={loggedOut} onConsole={() => setOpened('console')} onReports={openReports} />;
  }
  const onAdmin = user.role === 'ADMIN' ? () => setOpened(null) : undefined;
  const onReports = user.role === 'SUPERVISOR' ? openReports : undefined;
  return (
    <ConsolePage user={user} onLoggedOut={loggedOut} onAppointments={() => setOpened('appointments')} onReports={onReports} onAdmin={onAdmin} />
  );
}
