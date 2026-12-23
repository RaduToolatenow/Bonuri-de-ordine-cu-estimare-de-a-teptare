import { KeyboardEvent, useRef, useState } from 'react';
import { logout, User } from './api';
import { CategoriesTab } from './CategoriesTab';
import { CountersTab } from './CountersTab';
import { ErrorMessage } from './Message';
import { ROLE_LABELS } from './roles';
import { ServicesTab } from './ServicesTab';
import { LOGOUT_FAILED } from './SignedInCard';

const TABS = [
  { id: 'services', label: 'Servicii' },
  { id: 'counters', label: 'Ghișee' },
  { id: 'categories', label: 'Categorii' },
] as const;
type TabId = (typeof TABS)[number]['id'];

interface AdminPageProps {
  user: User;
  onLoggedOut: () => void;
  onConsole: () => void;
}

/** DS-004: an admin sets up the services, the counters (R-01) and the priority categories (DS-010); the server checks the role. */
export function AdminPage({ user, onLoggedOut, onConsole }: AdminPageProps) {
  const [tab, setTab] = useState<TabId>('services');
  const [leaving, setLeaving] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  async function leave() {
    setLeaving(true);
    setLogoutError(null);
    try {
      await logout();
      onLoggedOut();
    } catch {
      setLogoutError(LOGOUT_FAILED);
      setLeaving(false);
    }
  }

  return (
    <main className="page-center">
      <div className="card console admin">
        <p className="brand">Bonuri de ordine</p>
        <h1>Administrare</h1>
        <p className="subtitle">
          {user.fullName} · {ROLE_LABELS[user.role]}
        </p>
        <Tabs selected={tab} onSelect={setTab} />
        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === 'services' && <ServicesTab />}
          {tab === 'counters' && <CountersTab />}
          {tab === 'categories' && <CategoriesTab />}
        </div>
        {logoutError && <ErrorMessage text={logoutError} />}
        <div className="footer-actions">
          <button className="button button-secondary" type="button" onClick={onConsole} disabled={leaving}>
            Consola ghișeului
          </button>
          <button className="button button-secondary" type="button" onClick={leave} disabled={leaving}>
            {leaving ? 'Se închide sesiunea…' : 'Ieși din cont'}
          </button>
        </div>
      </div>
    </main>
  );
}

/** WAI-ARIA tabs: the arrow keys move the selection and the focus; only the selected tab is in the tab order. */
function Tabs({ selected, onSelect }: { selected: TabId; onSelect: (tab: TabId) => void }) {
  const refs = useRef<Record<TabId, HTMLButtonElement | null>>({ services: null, counters: null, categories: null });

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const index = TABS.findIndex((tab) => tab.id === selected);
    const next = TABS[(index + step + TABS.length) % TABS.length].id;
    onSelect(next);
    refs.current[next]?.focus();
  }

  return (
    <div className="tabs" role="tablist" aria-label="Administrare" onKeyDown={handleKeyDown}>
      {TABS.map((tab) => (
        <button
          key={tab.id}
          ref={(element) => {
            refs.current[tab.id] = element;
          }}
          className="tab"
          role="tab"
          type="button"
          id={`tab-${tab.id}`}
          aria-selected={tab.id === selected}
          aria-controls={tab.id === selected ? `panel-${tab.id}` : undefined}
          tabIndex={tab.id === selected ? 0 : -1}
          onClick={() => onSelect(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
