import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './ui/ErrorBoundary';

const params = new URLSearchParams(location.search);
const Board = lazy(async () => {
  await import('./debug/debug.css');
  return { default: (await import('./debug/DebugBoard')).DebugBoard };
});
const App = lazy(async () => {
  await import('./index.css');
  return import('./ui/App');
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <Suspense fallback={<div style={{ height: '100%', background: '#bfe6f5' }} />}>{params.has('board') ? <Board /> : <App />}</Suspense>
    </ErrorBoundary>
  </StrictMode>,
);
