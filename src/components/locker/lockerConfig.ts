/**
 * Content Locker — reserved integration point (NOT implemented).
 * -----------------------------------------------------------------
 * The reference website loads a third-party CPA locker and runs a fake
 * "Roblox verification" / "delivery" flow. None of that is reproduced here.
 *
 * These values only control how the isolated ContentLockerPlaceholder looks
 * while the real locker is pending. When the locker specification is provided:
 *   1. Replace the placeholder body inside ContentLockerPlaceholder.tsx with
 *      the approved integration (or swap the component at its two call sites:
 *      components/item/ClaimPanel.tsx and components/ui/ClaimDialog.tsx).
 *   2. Keep visitor data collection, verification, and unlocking logic inside
 *      this folder so it stays easy to audit and disable.
 */
export type LockerPosition = 'inline' | 'sticky' | 'overlay';

export interface ContentLockerConfig {
  /** Hide the whole placeholder without deleting the integration point. */
  hidden: boolean;
  /** Hide only the message text while keeping the reserved box visible. */
  showMessage: boolean;
  /** Layout mode of the reserved panel inside its host card. */
  position: LockerPosition;
  /** Any valid CSS length (e.g. "100%", "420px", "min(100%, 480px)"). */
  width: string;
  /** Any valid CSS length for the reserved panel's minimum height. */
  height: string;
  eyebrow: string;
  title: string;
  message: string;
  note: string;
}

export const contentLockerConfig: ContentLockerConfig = {
  hidden: false,
  showMessage: true,
  position: 'inline',
  width: '100%',
  height: '270px',
  eyebrow: 'Reserved area',
  title: 'Reward delivery is not available yet',
  message:
    'This panel is reserved for the Content Locker, which has not been configured in this build. No verification, unlock step, or reward delivery is active.',
  note: 'A future locker can be connected here once its specifications are provided.',
};
