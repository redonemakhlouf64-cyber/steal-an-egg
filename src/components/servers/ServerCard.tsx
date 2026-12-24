import { useEffect, useRef, useState } from 'react';
import type { PrivateServer } from '../../data/catalog';
import { serverClaimTarget, useClaimDialog } from '../ui/ClaimDialog';
import { Icon } from '../ui/Icon';

interface ServerCardProps {
  server: PrivateServer;
  /** Slim two-column variant used on the landing page. */
  compact?: boolean;
}

/** Private server listing with a real Copy ID action and a Join button that opens the claim popup. */
export function ServerCard({ server, compact = false }: ServerCardProps) {
  const { openClaim } = useClaimDialog();
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const timeoutRef = useRef<number | null>(null);
  const nameId = `${server.id}-name`;

  useEffect(
    () => () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    },
    [],
  );

  async function handleCopy(): Promise<void> {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText(server.serverId);
      setCopyState('copied');
    } catch {
      setCopyState('error');
    }
    timeoutRef.current = window.setTimeout(() => setCopyState('idle'), 2400);
  }

  function handleJoin(): void {
    openClaim(serverClaimTarget(server));
  }

  const actions = (
    <div className="server-card__actions">
      <button type="button" className="btn btn--primary server-card__join" onClick={handleJoin} aria-label={`Join ${server.name}`}>
        Join
      </button>
      <button type="button" className="btn btn--ghost server-card__copy" onClick={handleCopy} aria-label={`Copy server ID ${server.serverId}`}>
        <Icon name={copyState === 'copied' ? 'check' : copyState === 'error' ? 'alert' : 'copy'} size={compact ? 13 : 15} />
        <span>{copyState === 'copied' ? 'Copied' : copyState === 'error' ? 'Copy failed' : 'Copy ID'}</span>
      </button>
    </div>
  );

  const status = (
    <p className="sr-only" role="status" aria-live="polite">
      {copyState === 'copied'
        ? `Server ID ${server.serverId} copied to clipboard.`
        : copyState === 'error'
          ? 'Could not copy automatically. Select the ID and copy it manually.'
          : ''}
    </p>
  );

  if (compact) {
    return (
      <article className="server-card server-card--compact" aria-labelledby={nameId}>
        <span className="server-card__badge">
          <span className="pulse-dot pulse-dot--small" aria-hidden="true" />
          {server.badge}
        </span>
        <h3 className="server-card__name" id={nameId}>
          {server.name}
        </h3>
        <p className="server-card__capacity">{server.capacity}</p>
        <p className="server-card__id">
          ID: <strong>{server.serverId}</strong>
        </p>
        {actions}
        {status}
      </article>
    );
  }

  return (
    <article className="server-card" aria-labelledby={nameId}>
      <div className="server-card__info">
        <span className="server-card__badge">
          <span className="pulse-dot pulse-dot--small" aria-hidden="true" />
          {server.badge}
        </span>
        <h3 className="server-card__name" id={nameId}>
          {server.name}
        </h3>
        <dl className="server-card__meta">
          <div>
            <dt className="sr-only">Capacity</dt>
            <dd className="server-card__capacity">{server.capacity}</dd>
          </div>
          <div>
            <dt className="sr-only">Server ID</dt>
            <dd className="server-card__id">
              ID: <strong>{server.serverId}</strong>
            </dd>
          </div>
        </dl>
      </div>
      {actions}
      {status}
    </article>
  );
}
