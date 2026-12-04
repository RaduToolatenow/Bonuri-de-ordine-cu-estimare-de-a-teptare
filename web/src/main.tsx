import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Placeholder until the login screen (DS-001) is designed and confirmed.
function App() {
  return (
    <main>
      <h1>Bonuri de ordine</h1>
      <p>Aplicația este live. Ecranele vin după confirmarea designului.</p>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
