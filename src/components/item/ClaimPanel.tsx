import type { RewardItem } from '../../data/catalog';
import { ContentLockerPlaceholder } from '../locker/ContentLockerPlaceholder';

interface ClaimPanelProps {
  item: RewardItem;
}

/**
 * The claim area on an item page. The reserved ContentLockerPlaceholder is the
 * only thing rendered inside it until the locker specification is provided.
 */
export function ClaimPanel({ item }: ClaimPanelProps) {
  return (
    <section className="claim-panel" id="claim" aria-labelledby="claim-panel-title">
      <div className="claim-panel__head">
        <div>
          <p className="eyebrow">Reward claim</p>
          <h2 id="claim-panel-title">Claim {item.name}</h2>
        </div>
        <span className="status-pill">Not available yet</span>
      </div>
      <ContentLockerPlaceholder />
    </section>
  );
}
