import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

interface SectionHeadingProps {
  id?: string;
  as?: 'h2' | 'h3';
  icon?: IconName;
  title: string;
  count?: number;
  countUnit?: string;
  action?: ReactNode;
  className?: string;
}

export function SectionHeading({
  id,
  as: Heading = 'h2',
  icon,
  title,
  count,
  countUnit = 'rewards',
  action,
  className,
}: SectionHeadingProps) {
  return (
    <div className={`section-heading ${className ?? ''}`}>
      <div className="section-heading__main">
        {icon && (
          <span className="section-heading__icon" aria-hidden="true">
            <Icon name={icon} size={19} />
          </span>
        )}
        <Heading id={id}>{title}</Heading>
        {typeof count === 'number' && (
          <span className="section-heading__count" aria-label={`${count} ${count === 1 ? countUnit.replace(/s$/, '') : countUnit}`}>
            {count}
          </span>
        )}
      </div>
      {action && <div className="section-heading__action">{action}</div>}
    </div>
  );
}
