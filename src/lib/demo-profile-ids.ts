/**
 * Seeded demo profile ids. Single source for `demo-profiles.ts` and
 * `scripts/screenshot-profiles.mjs`, which imports this file directly with
 * plain Node (no aliases), so keep it dependency-free and type-only.
 */
export const DEMO_PROFILE_IDS = ['gamer', 'traveler', 'home-cook'] as const

export type DemoProfileId = (typeof DEMO_PROFILE_IDS)[number]
