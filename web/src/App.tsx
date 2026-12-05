import { useEffect, useState } from 'react';
import { me, User } from './api';
import { LoginPage } from './LoginPage';
import { SignedInCard } from './SignedInCard';

/** The session decides the screen: the login form (DS-001) or the signed-in card (DS-002). */
export function App() {
  // undefined: still asking the server; null: nobody is signed in.
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    me().then(setUser, () => setUser(null));
  }, []);

  if (user === undefined) return null;
  if (user === null) return <LoginPage onLoggedIn={setUser} />;
  return <SignedInCard user={user} onLoggedOut={() => setUser(null)} />;
}
