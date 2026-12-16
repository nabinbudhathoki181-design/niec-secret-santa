import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/caprasimo/400.css';
import '@fontsource-variable/figtree';
import './index.css';
import App from './App';
import { isConfigured } from './lib/api';

// The admin page is loaded only when Nabin opens /admin.
const Admin = lazy(() => import('./Admin'));
const isAdmin = window.location.pathname.replace(/\/+$/, '') === '/admin';

function NotConfigured() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 text-center">
      <h1 className="foil font-display text-4xl">Almost there</h1>
      <p className="mt-4 text-lg text-snow/85">
        The database is not connected yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then build again.
      </p>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {!isConfigured ? (
      <NotConfigured />
    ) : isAdmin ? (
      <Suspense fallback={null}>
        <Admin />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
