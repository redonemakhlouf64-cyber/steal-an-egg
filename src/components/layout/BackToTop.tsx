import { useEffect, useState } from 'react';
import { scrollToTop } from '../../lib/a11y';
import { Icon } from '../ui/Icon';

/** Floating "Back to top" control that appears once the visitor has scrolled a while. */
export function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 560);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <button
      type="button"
      className={`back-to-top${visible ? ' is-visible' : ''}`}
      onClick={scrollToTop}
      aria-label="Back to top"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      title="Back to top"
    >
      <Icon name="arrowUp" size={20} />
    </button>
  );
}
