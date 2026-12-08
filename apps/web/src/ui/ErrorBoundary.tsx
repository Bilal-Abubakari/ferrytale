import { t } from '../i18n/i18n';
import { Component, type ReactNode } from 'react';

/** Optional Sentry-compatible hook: set window.__ferrytaleReport = (err) => … (Phase 6 wires a DSN). */
declare global {
  interface Window {
    __ferrytaleReport?: (error: unknown, info?: unknown) => void;
  }
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override componentDidCatch(error: Error, info: unknown) {
    window.__ferrytaleReport?.(error, info);
    console.error(error);
  }
  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" style={{ height: '100%', display: 'grid', placeItems: 'center', background: '#bfe6f5', fontFamily: 'ui-rounded, system-ui', padding: 24, textAlign: 'center' }}>
        <div style={{ background: '#fffaf0', borderRadius: 28, padding: 28, maxWidth: 360 }}>
          <div style={{ fontSize: 56 }}>🌊🛶</div>
          <h1 style={{ margin: '8px 0', color: '#24323b' }}>{t('error.title')}</h1>
          <p style={{ color: '#46555f' }}>{t('error.body')}</p>
          <button onClick={() => location.reload()} style={{ marginTop: 12, font: 'inherit', fontWeight: 700, fontSize: 18, padding: '12px 28px', borderRadius: 20, border: 0, background: '#1f6f8a', color: 'white' }}>
            {t('error.reload')}
          </button>
        </div>
      </div>
    );
  }
}
