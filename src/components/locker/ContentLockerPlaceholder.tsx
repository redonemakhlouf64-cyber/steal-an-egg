import type { CSSProperties, ReactNode } from 'react';
import { Icon } from '../ui/Icon';
import { contentLockerConfig, type ContentLockerConfig } from './lockerConfig';

export interface ContentLockerPlaceholderProps extends Partial<ContentLockerConfig> {
  id?: string;
  className?: string;
  children?: ReactNode;
}

/**
 * ContentLockerPlaceholder
 * ------------------------
 * RESERVED. This is an isolated placeholder only — it does not verify users,
 * unlock anything, load third-party scripts, or collect any data.
 *
 * Position and dimensions are configurable through props (width / height /
 * position) or globally through lockerConfig.ts. `hidden` removes it entirely;
 * `showMessage` hides the copy while keeping the reserved box.
 */
export function ContentLockerPlaceholder({
  hidden = contentLockerConfig.hidden,
  showMessage = contentLockerConfig.showMessage,
  position = contentLockerConfig.position,
  width = contentLockerConfig.width,
  height = contentLockerConfig.height,
  eyebrow = contentLockerConfig.eyebrow,
  title = contentLockerConfig.title,
  message = contentLockerConfig.message,
  note = contentLockerConfig.note,
  id,
  className,
  children,
}: ContentLockerPlaceholderProps) {
  if (hidden) return null;

  const style = {
    '--locker-width': width,
    '--locker-height': height,
  } as CSSProperties;

  return (
    <section
      id={id}
      className={`locker-placeholder locker-placeholder--${position} ${className ?? ''}`}
      style={style}
      aria-label="Content Locker placeholder"
      data-component="ContentLockerPlaceholder"
      data-position={position}
    >
      <div className="locker-placeholder__bar">
        <span>{eyebrow}</span>
        <span>ContentLockerPlaceholder</span>
      </div>
      {showMessage && (
        <div className="locker-placeholder__body">
          <span className="locker-placeholder__icon" aria-hidden="true">
            <Icon name="lock" size={24} />
          </span>
          <h3 className="locker-placeholder__title">{title}</h3>
          <p className="locker-placeholder__message">{message}</p>
          {note && <p className="locker-placeholder__note">{note}</p>}
          {children}
        </div>
      )}
    </section>
  );
}
