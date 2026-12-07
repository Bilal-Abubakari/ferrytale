import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DebugBoard } from './debug/DebugBoard';
import './debug/debug.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DebugBoard />
  </StrictMode>,
);
