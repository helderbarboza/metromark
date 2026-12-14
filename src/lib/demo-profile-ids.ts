export const DEMO_PROFILE_IDS = ['gamer', 'traveler', 'home-cook'] as const

export type DemoProfileId = (typeof DEMO_PROFILE_IDS)[number]
