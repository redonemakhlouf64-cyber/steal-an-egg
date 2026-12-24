import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Icon } from '../ui/Icon';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

/** Friendly fallback when a page throws during rendering. Remounted per route. */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Page render failed:', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <section className="error-state container" role="alert">
        <div className="error-state__card">
          <span className="empty-state__icon" aria-hidden="true">
            <Icon name="alert" size={26} />
          </span>
          <h1>Something went wrong</h1>
          <p>This page hit an unexpected error. Try reloading, or head back to the catalog and keep browsing.</p>
          <div className="empty-state__actions">
            <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
              Reload page
            </button>
            <a className="btn btn--ghost" href="/">
              <Icon name="home" size={17} />
              Back to home
            </a>
          </div>
        </div>
      </section>
    );
  }
}
