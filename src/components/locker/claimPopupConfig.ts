/* -------------------------------------------------------------------------- */
/* Claim popup copy and username validation                                   */
/* -------------------------------------------------------------------------- */

export interface UsernameValidationConfig {
  label: string;
  placeholder: string;
  helper: string;
  privacyNote: string;
  minLength: number;
  maxLength: number;
  /** Allowed characters; Roblox usernames use letters, numbers and underscores. */
  pattern: string;
  autoComplete: string;
  submitLabel: string;
  errors: {
    required: string;
    short: string;
    long: string;
    characters: string;
  };
}

export interface ClaimPopupConfig {
  username: UsernameValidationConfig;
  reward: {
    eyebrow: string;
    title: (name: string) => string;
    description: (name: string) => string;
  };
  server: {
    eyebrow: string;
    title: (name: string) => string;
    description: (name: string) => string;
  };
  lookup: {
    eyebrow: string;
    title: string;
    description: (username: string) => string;
    status: string;
    privacyNote: string;
  };
  review: {
    brandLabel: string;
    foundLabel: string;
    title: string;
    description: string;
    usernameLabel: string;
    displayNameLabel: string;
    userIdLabel: string;
    avatarAlt: (username: string) => string;
    avatarUnavailable: string;
    verifiedBadgeLabel: string;
    itemLabel: string;
    itemLabelServer: string;
    imageAlt: (name: string) => string;
    verifyLabel: string;
    verifyJoinLabel: string;
    backLabel: string;
    errors: {
      invalid_username: string;
      not_found: string;
      rate_limited: string;
      unavailable: string;
      invalid_response: string;
    };
  };
  verification: {
    claimVerb: string;
    joinVerb: string;
    lockerTitle: string;
    waitingReward: string;
    waitingServer: string;
    progressLabel: string;
    progressAccount: string;
    progressOffer: string;
    progressUnlock: string;
    description: string;
    stepsLabel: string;
    usernameTitle: string;
    pendingTitle: string;
    usernameDetail: (username: string) => string;
    pendingDetail: string;
    backLabel: string;
    disclaimer: string;
  };
  closeLabel: string;
}

export const claimPopupConfig: ClaimPopupConfig = {
  username: {
    label: 'Roblox username',
    placeholder: 'Roblox Username',
    helper: '3–20 characters. Letters, numbers and underscores only.',
    privacyNote: 'We only ask for your username. Never enter a password, PIN or verification code.',
    minLength: 3,
    maxLength: 20,
    pattern: '^[A-Za-z0-9_]+$',
    autoComplete: 'username',
    submitLabel: 'Continue',
    errors: {
      required: 'Enter your Roblox username to continue.',
      short: 'Username must be at least 3 characters.',
      long: 'Username must be 20 characters or fewer.',
      characters: 'Use only letters, numbers and underscores.',
    },
  },
  reward: {
    eyebrow: 'Reward claim',
    title: (name) => `Claim ${name}`,
    description: (name) => `Enter your Roblox username to find your public profile, confirm it, then select Verify for ${name}.`,
  },
  server: {
    eyebrow: 'Private server',
    title: (name) => `Join ${name}`,
    description: (name) =>
      `Enter your Roblox username to find your public profile, confirm it, then select Verify for ${name}.`,
  },
  lookup: {
    eyebrow: 'Roblox account lookup',
    title: 'Looking up your Roblox account',
    description: (username) => `Fetching the public Roblox profile for @${username}.`,
    status: 'Fetching public Roblox profile',
    privacyNote: 'Only public profile information is requested. Never enter a Roblox password, .ROBLOSECURITY cookie or verification code.',
  },
  review: {
    brandLabel: 'Roblox',
    foundLabel: 'Account found',
    title: 'Confirm your Roblox account',
    description: 'Check that this public Roblox profile and your selected item match before you continue to verification.',
    usernameLabel: 'Roblox username',
    displayNameLabel: 'Display name',
    userIdLabel: 'Roblox User ID',
    avatarAlt: (username) => `Roblox avatar of ${username}`,
    avatarUnavailable: 'Avatar unavailable',
    verifiedBadgeLabel: 'Roblox verified account',
    itemLabel: 'Selected item',
    itemLabelServer: 'Selected private server',
    imageAlt: (name) => `${name} artwork`,
    verifyLabel: 'Verify',
    verifyJoinLabel: 'Verify',
    backLabel: 'Change username',
    errors: {
      invalid_username: 'Enter a valid Roblox username (3–20 letters, numbers or underscores).',
      not_found: 'No Roblox account was found with that username. Check the spelling and try again.',
      rate_limited: 'Roblox is rate-limiting lookups right now. Please wait a moment and try again.',
      unavailable: 'Roblox profile lookup is temporarily unavailable. Please try again.',
      invalid_response: 'Roblox returned an unexpected profile response. Please try again.',
    },
  },
  verification: {
    claimVerb: 'Claiming',
    joinVerb: 'Joining',
    lockerTitle: 'Unlock Your Reward',
    waitingReward: 'Your reward is waiting!',
    waitingServer: 'Your private server is waiting!',
    progressLabel: 'Claim progress',
    progressAccount: 'Roblox account confirmed',
    progressOffer: 'Complete an offer below',
    progressUnlock: 'Completion confirmed by the provider',
    description:
      'Your public Roblox profile is confirmed. Choose an eligible offer below and complete it; AdBlueMedia must confirm completion before this step unlocks.',
    stepsLabel: 'Claim progress',
    usernameTitle: 'Username entered',
    pendingTitle: 'AdBlueMedia verification',
    usernameDetail: (username) => `Entered as ${username}`,
    pendingDetail: 'No offers loaded · nothing unlocked or delivered',
    backLabel: 'Change username',
    disclaimer: 'No password, PIN or verification code is requested.',
  },
  closeLabel: 'Close claim popup',
};

export type UsernameValidation = { ok: true; value: string } | { ok: false; error: string };

export function validateUsername(
  input: string,
  config: UsernameValidationConfig = claimPopupConfig.username,
): UsernameValidation {
  const value = input.trim();
  if (!value) return { ok: false, error: config.errors.required };
  if (value.length < config.minLength) return { ok: false, error: config.errors.short };
  if (value.length > config.maxLength) return { ok: false, error: config.errors.long };
  if (!new RegExp(config.pattern).test(value)) return { ok: false, error: config.errors.characters };
  return { ok: true, value };
}

export function isUsernameValid(input: string): boolean {
  return validateUsername(input).ok;
}
