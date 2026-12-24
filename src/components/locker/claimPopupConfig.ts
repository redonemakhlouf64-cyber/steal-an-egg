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
  review: {
    eyebrow: string;
    title: string;
    description: string;
    itemLabel: string;
    itemLabelServer: string;
    usernameLabel: string;
    imageAlt: (name: string) => string;
    verifyLabel: string;
    verifyJoinLabel: string;
    backLabel: string;
  };
  verification: {
    claimVerb: string;
    joinVerb: string;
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
    description: (name) => `Enter your Roblox username, then select Verify to continue to AdnMedia verification for ${name}.`,
  },
  server: {
    eyebrow: 'Private server',
    title: (name) => `Join ${name}`,
    description: (name) => `Enter your Roblox username, then select Verify to continue to AdnMedia verification for ${name}.`,
  },
  review: {
    eyebrow: 'Final check',
    title: 'Confirm your claim',
    description: 'Make sure the selected item and Roblox username are correct, then select Verify to open the AdnMedia Content Locker.',
    itemLabel: 'Selected item',
    itemLabelServer: 'Selected private server',
    usernameLabel: 'Roblox username',
    imageAlt: (name) => `${name} artwork`,
    verifyLabel: 'Verify',
    verifyJoinLabel: 'Verify',
    backLabel: 'Back',
  },
  verification: {
    claimVerb: 'Claiming',
    joinVerb: 'Joining',
    description: 'The username is recorded. The AdnMedia Content Locker below loads eligible offers once the official integration is connected.',
    stepsLabel: 'Claim progress',
    usernameTitle: 'Username entered',
    pendingTitle: 'AdnMedia verification pending',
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
