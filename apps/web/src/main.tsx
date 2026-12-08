import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { connectAnalytics, initMonitoring } from './lib/monitor';
import { initPwa } from './pwa';
import { ErrorBoundary } from './ui/ErrorBoundary';

initMonitoring();
initPwa();

const params = new URLSearchParams(location.search);
const Board = lazy(async () => {
  await import('./debug/debug.css');
  return { default: (await import('./debug/DebugBoard')).DebugBoard };
});
const App = lazy(async () => {
  const [{ initLocale }] = await Promise.all([import('./i18n/init'), import('./index.css')]);
  await initLocale(params.get('lang'));
  return import('./ui/App');
});

// The online layer (anonymous account, cloud save, remote config) loads after the game, off the critical path.
if (!params.has('board')) {
  setTimeout(async () => {
    const [{ initCloud, flushScores, track }, { loadRemoteConfig }] = await Promise.all([import('./meta/cloud'), import('./meta/remoteConfig')]);
    connectAnalytics((name, props) => track(name, undefined, props));
    await Promise.all([initCloud(), loadRemoteConfig()]);
    flushScores();
  }, 1200);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <Suspense fallback={<div style={{ height: '100%', background: '#bfe6f5' }} />}>{params.has('board') ? <Board /> : <App />}</Suspense>
    </ErrorBoundary>
  </StrictMode>,
);
