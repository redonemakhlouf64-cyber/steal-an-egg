import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ContentLockerPlaceholder } from '../locker/ContentLockerPlaceholder';
import { Icon } from './Icon';

export interface ClaimTarget {
  title: string;
  subtitle: string;
}

interface ClaimDialogContextValue {
  openClaim: (target: ClaimTarget) => void;
}

const ClaimDialogContext = createContext<ClaimDialogContextValue | null>(null);

/** Lets any button (e.g. a private-server Join button) open the reserved claim panel. */
export function ClaimDialogProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<ClaimTarget | null>(null);
  const openClaim = useCallback((next: ClaimTarget) => setTarget(next), []);
  const close = useCallback(() => setTarget(null), []);
  const value = useMemo(() => ({ openClaim }), [openClaim]);

  return (
    <ClaimDialogContext.Provider value={value}>
      {children}
      <ClaimDialog target={target} onClose={close} />
    </ClaimDialogContext.Provider>
  );
}

export function useClaimDialog(): ClaimDialogContextValue {
  const context = useContext(ClaimDialogContext);
  if (!context) throw new Error('useClaimDialog must be used inside ClaimDialogProvider');
  return context;
}

interface ClaimDialogProps {
  target: ClaimTarget | null;
  onClose: () => void;
}

function ClaimDialog({ target, onClose }: ClaimDialogProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const isOpen = target !== null;

  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="claim-dialog__overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="claim-dialog" role="dialog" aria-modal="true" aria-labelledby="claim-dialog-title" aria-describedby="claim-dialog-subtitle">
        <div className="claim-dialog__head">
          <div>
            <h2 className="claim-dialog__title" id="claim-dialog-title">
              {target.title}
            </h2>
            <p className="claim-dialog__subtitle" id="claim-dialog-subtitle">
              {target.subtitle}
            </p>
          </div>
          <button ref={closeButtonRef} type="button" className="claim-dialog__close" onClick={onClose} aria-label="Close dialog">
            <Icon name="close" size={18} />
          </button>
        </div>
        <ContentLockerPlaceholder height="250px" />
      </div>
    </div>,
    document.body,
  );
}
