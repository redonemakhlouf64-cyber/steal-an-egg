import { Outlet, useLocation } from 'react-router-dom';
import { AppErrorBoundary } from './AppErrorBoundary';
import { BackToTop } from './BackToTop';
import { Footer } from './Footer';
import { Header } from './Header';
import { ScrollManager } from './ScrollManager';
import { TickerBar } from './TickerBar';

export function Layout() {
  const location = useLocation();
  return (
    <div className="site">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <TickerBar />
      <Header />
      <ScrollManager />
      <main id="main-content" className="site-main" tabIndex={-1}>
        <AppErrorBoundary key={location.pathname}>
          <Outlet />
        </AppErrorBoundary>
      </main>
      <Footer />
      <BackToTop />
    </div>
  );
}
