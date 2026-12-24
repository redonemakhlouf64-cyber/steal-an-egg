import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { NAV_LINKS } from '../../data/site';
import { prefersReducedMotion } from '../../lib/a11y';
import { Icon } from '../ui/Icon';

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close the mobile menu whenever the route changes.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        toggleRef.current?.focus();
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && !menuRef.current?.contains(target) && !toggleRef.current?.contains(target)) setMenuOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [menuOpen]);

  function focusSearch(): void {
    setMenuOpen(false);
    const input = document.getElementById('catalog-search') as HTMLInputElement | null;
    if (input) {
      input.focus({ preventScroll: true });
      input.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    } else {
      navigate('/rewards?focus=search');
    }
  }

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link to="/" className="brand" aria-label="Steal An Egg — Home">
          <img src="/assets/icons/icon.svg" width={38} height={38} alt="" />
          <span className="brand__text">Steal An Egg</span>
        </Link>

        <nav className="site-nav" aria-label="Primary">
          {NAV_LINKS.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.to === '/'} className={({ isActive }) => `site-nav__link${isActive ? ' is-active' : ''}`}>
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="site-header__actions">
          <button type="button" className="icon-button" onClick={focusSearch} aria-label="Search rewards" title="Search rewards">
            <Icon name="search" size={19} />
          </button>
          <button
            ref={toggleRef}
            type="button"
            className="icon-button site-header__menu-btn"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Icon name={menuOpen ? 'close' : 'menu'} size={20} />
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="mobile-menu" id="mobile-menu" ref={menuRef}>
          <nav className="mobile-menu__nav" aria-label="Mobile primary">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className={({ isActive }) => `mobile-menu__link${isActive ? ' is-active' : ''}`}
                onClick={() => setMenuOpen(false)}
              >
                <span>{link.label}</span>
                <Icon name="chevronRight" size={16} />
              </NavLink>
            ))}
          </nav>
          <button type="button" className="btn btn--ghost btn--block mobile-menu__search" onClick={focusSearch}>
            <Icon name="search" size={17} />
            Search rewards
          </button>
        </div>
      )}
    </header>
  );
}
