export const FEATURED_REWARD_SLUG = 'aurora-gragon';

export const SITE = {
  name: 'Steal An Egg',
  tagline: 'Official Item Distribution Center 2026',
  referenceUrl: 'https://lionrblx.blogspot.com/?m=1',
  referenceHost: 'lionrblx.blogspot.com',
  serverStatus: 'ONLINE (US-East-1)',
  onlineCount: '1,842',
  eventDrop: {
    label: "TODAY'S EVENT DROP",
    remaining: '14 ITEMS',
  },
  /** Search placeholder copied verbatim from the reference website. */
  searchPlaceholder: 'Search rewards (e.g. Aurora Gragon, Alien Trail)...',
  trustBadges: [
    { icon: 'shield', label: 'No Password Needed' },
    { icon: 'bolt', label: 'Instant Delivery' },
    { icon: 'checkCircle', label: '100% Free' },
  ],
  /** Footer disclosure shown next to the reference link. */
  buildNote: 'Fan-made catalog recreation. Reward delivery is not configured in this build.',
} as const;

export const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/rewards', label: 'All Rewards' },
  { to: '/category/pets', label: 'Pets' },
  { to: '/category/trails', label: 'Trails' },
  { to: '/category/eggs', label: 'Eggs' },
  { to: '/servers', label: 'Servers' },
] as const;
