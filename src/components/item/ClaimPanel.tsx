import type { RewardItem } from '../../data/catalog';
import { rewardClaimTarget, useClaimDialog } from '../ui/ClaimDialog';
import { Icon } from '../ui/Icon';

interface ClaimPanelProps {
  item: RewardItem;
}

/**
 * Claim area on an item page. The Claim button opens the centered claim popup,
 * whose verification stage hosts the isolated ContentLockerIntegration.
 */
export function ClaimPanel({ item }: ClaimPanelProps) {
  const { openClaim } = useClaimDialog();

  return (
    <section className="claim-panel" id="claim" aria-labelledby="claim-panel-title">
      <div className="claim-panel__head">
        <div>
          <p className="eyebrow">Reward claim</p>
          <h2 id="claim-panel-title">Claim {item.name}</h2>
        </div>
        <span className="status-pill">AdBlueMedia Content Locker</span>
      </div>
      <p className="claim-panel__lead">
        Open the claim window to enter a Roblox username, confirm the public profile and load eligible offers from
        AdBlueMedia. No password is ever requested.
      </p>
      <div className="claim-panel__actions">
        <button type="button" className="btn btn--claim" onClick={() => openClaim(rewardClaimTarget(item))}>
          <Icon name="gift" size={17} />
          Claim {item.name}
        </button>
        <span className="claim-panel__meta">
          <Icon name="lock" size={14} />
          Completion is confirmed only by AdBlueMedia.
        </span>
      </div>
    </section>
  );
}
