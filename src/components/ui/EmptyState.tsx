import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

interface EmptyStateProps {
  title: string;
  message: ReactNode;
  icon?: IconName;
  children?: ReactNode;
}

export function EmptyState({ title, message, icon = 'search', children }: EmptyStateProps) {
  return (
    <div className="empty-state" role="status">
      <span className="empty-state__icon" aria-hidden="true">
        <Icon name={icon} size={26} />
      </span>
      <h3>{title}</h3>
      <p>{message}</p>
      {children && <div className="empty-state__actions">{children}</div>}
    </div>
  );
}
