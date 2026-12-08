import { useEffect, useState } from 'react';
import { me, User } from './api';
import { ConsolePage } from './ConsolePage';
import { LoginPage } from './LoginPage';
import { SignedInCard } from './SignedInCard';

/**
 * The session decides the screen: the login form (DS-001), the counter console for staff
 * (DS-003), or the signed-in card for a client (DS-002). The server checks every role again.
 */
export function App() {
  // undefined: still asking the server; null: nobody is signed in.
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    me().then(setUser, () => setUser(null));
  }, []);

  if (user === undefined) return null;
  if (user === null) return <LoginPage onLoggedIn={setUser} />;
  if (user.role === 'CLIENT') return <SignedInCard user={user} onLoggedOut={() => setUser(null)} />;
  return <ConsolePage user={user} onLoggedOut={() => setUser(null)} />;
}
