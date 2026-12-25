import { useId } from 'react';
import { Icon } from '../ui/Icon';

export interface LockerIdentityRowProps {
  kind: 'reward' | 'server';
  name: string;
  /** Real local artwork of the selected catalog reward, when available. */
  image?: string | null;
  /** Real Roblox username confirmed by the profile lookup. */
  username: string;
  /** Real Roblox avatar thumbnail URL, when available. */
  avatarUrl?: string | null;
  avatarFailed?: boolean;
  onAvatarError?: () => void;
}

/**
 * Single compact top row of the Content Locker: the real Roblox profile on the
 * left and the selected reward/server (artwork + name) on the right. A thin
 * SVG energy thread arches above the row from the reward toward the avatar
 * with a small moving light pulse. The avatar, artwork and text never move;
 * the thread sits in reserved padding so it cannot shift layout or overlap
 * the username, avatar, artwork or reward title.
 */
export function LockerIdentityRow({
  kind,
  name,
  image,
  username,
  avatarUrl,
  avatarFailed = false,
  onAvatarError,
}: LockerIdentityRowProps) {
  const isReward = kind === 'reward';
  const gradientId = `locker-thread-gradient-${useId().replace(/:/g, '')}`;
  const threadPath = 'M 300 10 C 232 1, 68 1, 0 10';

  return (
    <div className="locker-identity" data-component="LockerIdentityRow" data-kind={kind}>
      <svg
        className="locker-thread"
        viewBox="0 0 300 10"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
        data-component="RewardTransferThread"
      >
        <defs>
          <linearGradient id={gradientId} x1="300" y1="0" x2="0" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#d7ffe7" />
            <stop offset="48%" stopColor="#7bdc9f" />
            <stop offset="100%" stopColor="#c8a96a" />
          </linearGradient>
        </defs>
        <path
          className="locker-thread__base"
          d={threadPath}
          pathLength={100}
          stroke={`url(#${gradientId})`}
          vectorEffect="non-scaling-stroke"
        />
        <path
          className="locker-thread__pulse"
          d={threadPath}
          pathLength={100}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="locker-identity__profile">
        <span className="locker-identity__avatar" aria-hidden="true">
          {avatarUrl && !avatarFailed ? (
            <img
              src={avatarUrl}
              alt=""
              width={34}
              height={34}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={onAvatarError}
            />
          ) : (
            <Icon name="user" size={16} />
          )}
        </span>
        <span className="locker-identity__copy">
          <span className="locker-identity__meta">Roblox</span>
          <strong className="locker-identity__name">{username}</strong>
        </span>
      </div>

      <div
        className="locker-identity__reward"
        aria-label={`${isReward ? 'Selected reward' : 'Selected server'}: ${name}`}
      >
        <span className="locker-identity__copy locker-identity__copy--item">
          <span className="locker-identity__meta">{isReward ? 'Reward' : 'Server'}</span>
          <strong className="locker-identity__name">{name}</strong>
        </span>
        <span className="locker-identity__art" aria-hidden="true">
          <span className="locker-identity__art-float">
            {image ? (
              <img
                src={image}
                alt=""
                width={38}
                height={38}
                loading="eager"
                decoding="async"
                draggable={false}
              />
            ) : (
              <span className="locker-identity__art-fallback">
                <Icon name={isReward ? 'gift' : 'server'} size={20} />
              </span>
            )}
          </span>
        </span>
      </div>
    </div>
  );
}
