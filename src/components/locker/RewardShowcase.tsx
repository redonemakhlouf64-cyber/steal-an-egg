import { Icon } from '../ui/Icon';

/**
 * Visual tiers are derived only from the tag already attached to the selected
 * catalog item. They change presentation, never catalog or offer data.
 */
export type RewardTier = 'mythic' | 'legendary' | 'epic' | 'uncommon' | 'standard' | 'server';

export function rewardTierFor(tag: string | null | undefined, kind: 'reward' | 'server' = 'reward'): RewardTier {
  if (kind === 'server') return 'server';
  const value = (tag ?? '').toUpperCase();
  if (/MYTHIC|ONLY 1 LEFT|ONLY 2 LEFT/.test(value)) return 'mythic';
  if (/EXCLUSIVE|LIMITED/.test(value)) return 'legendary';
  if (/HOT|RARE|EVENT|SPECIAL/.test(value)) return 'epic';
  if (/NEW|FREE DROP/.test(value)) return 'uncommon';
  return 'standard';
}

export interface RewardShowcaseProps {
  kind: 'reward' | 'server';
  name: string;
  /** Real catalog slug for rewards or server ID for private servers. */
  selectionId: string;
  /** Real local artwork for the selected catalog reward, when available. */
  image?: string | null;
  /** Catalog tag attached to the selected reward. */
  tag?: string | null;
  /** Category label for rewards or server capacity line for servers. */
  detail?: string | null;
}

/**
 * Selected-reward showcase at the top of the Content Locker.
 *
 * Artwork, name, tag and category are always taken from the visitor's actual
 * selection. The CSS-only motion lifts the item, draws it toward the unlock
 * glow and reveals "Your reward is waiting!" without ever claiming delivery.
 */
export function RewardShowcase({ kind, name, selectionId, image, tag, detail }: RewardShowcaseProps) {
  const tier = rewardTierFor(tag, kind);
  const isReward = kind === 'reward';
  const headingLabel = isReward ? 'Selected Reward' : 'Selected Server';

  return (
    <section
      className="reward-showcase"
      aria-label={`${headingLabel}: ${name}`}
      data-component="RewardShowcase"
      data-kind={kind}
      data-tier={tier}
      data-selection-id={selectionId}
    >
      <div className="reward-showcase__ambient" aria-hidden="true">
        <span className="reward-showcase__halo" />
        <span className="reward-showcase__ring" />
        <span className="reward-showcase__portal" />
        <span className="reward-showcase__particle reward-showcase__particle--1" />
        <span className="reward-showcase__particle reward-showcase__particle--2" />
        <span className="reward-showcase__particle reward-showcase__particle--3" />
        <span className="reward-showcase__particle reward-showcase__particle--4" />
        <span className="reward-showcase__particle reward-showcase__particle--5" />
        <span className="reward-showcase__particle reward-showcase__particle--6" />
      </div>

      <div className="reward-showcase__top">
        <span className="reward-showcase__eyebrow">
          <Icon name={isReward ? 'sparkles' : 'server'} size={14} />
          {headingLabel}
        </span>
        {tag && <span className="reward-showcase__tag">{tag}</span>}
      </div>

      <div className="reward-showcase__body">
        <div className="reward-showcase__stage">
          <div className="reward-showcase__float">
            <div className="reward-showcase__art">
              {image ? (
                <img
                  src={image}
                  alt={`${name} artwork`}
                  width={320}
                  height={320}
                  loading="eager"
                  decoding="async"
                  draggable={false}
                />
              ) : (
                <span className="reward-showcase__fallback">
                  <Icon name={isReward ? 'gift' : 'server'} size={54} />
                </span>
              )}
            </div>
          </div>
          <span className="reward-showcase__beam" aria-hidden="true" />
        </div>

        <div className="reward-showcase__caption">
          <h3 className="reward-showcase__name">{name}</h3>
          {detail && <p className="reward-showcase__detail">{detail}</p>}
          <p className="reward-showcase__waiting">
            <Icon name="checkCircle" size={15} />
            <span>{isReward ? 'Your reward is waiting!' : 'Your private server is waiting!'}</span>
          </p>
          <p className="reward-showcase__hint">
            {isReward ? 'Complete an offer below to unlock it.' : 'Complete an offer below to continue.'}
          </p>
        </div>
      </div>
    </section>
  );
}
