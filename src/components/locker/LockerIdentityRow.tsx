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
 * left and the selected reward/server (artwork + name) on the right. The
 * artwork uses a subtle CSS float/pickup that never changes layout height.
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

  return (
    <div className="locker-identity" data-component="LockerIdentityRow" data-kind={kind}>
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
