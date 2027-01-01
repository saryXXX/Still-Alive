/** What others think of the player, from -100 (war) to 100 (united). Only what the player really does changes it. Starting values, to be tuned in playtests. */
export const TRUST = {
  /** Before the difficulty multiplies them. */
  changes: {
    /** Gave what somebody asked for. Medicine counts more. */
    helped: 16, healed: 24,
    /** Had it, was asked, and let them go without. */
    refused: -9,
    /** Stood close to somebody with something like a weapon in the hand. */
    armed: -7,
    /** Coughed at somebody from close by, without anything over the mouth. */
    coughed: -5,
    /** Kept coming closer although they asked for distance. */
    crowded: -4,
    /** Saw or heard the player break something open. */
    broke: -12,
  },
  /** Share of each change that the whole street hears about, and the most that this can be. */
  talk: 0.3, mostTalk: 40,
  /** Metres at which a weapon frightens, at which a cough does, and at which somebody wary feels crowded. */
  near: { armed: 4.5, coughed: 2.6, crowded: 1.5 },
  /** Metres from which people hear something being broken, and from which they notice when they can see it as well. */
  notices: { force: [5, 14], glass: [22, 40], chain: [10, 24], alarm: [60, 60] },
  /** From here somebody keeps away and asks for nothing, tells their name, and shares what they have. */
  avoids: -26, friendly: 25, shares: 50,
  /** Chance that somebody who comes is somebody the player has met before, and how many the game remembers. */
  returns: 0.45, remembers: 24,
  /** Hours until somebody who was helped may need something again, and days between two presents. */
  needsAgain: 20, giftDays: 2,
  /** Chance that a present is a recipe, as long as there is one to learn. */
  sharesRecipe: 0.4,
} as const;

export type TrustReason = keyof typeof TRUST.changes;
/** Names for the steps, and the lowest value of each. */
export const TRUST_LEVELS = [['united', 100], ['trusted', 75], ['allied', 50], ['friendly', 25], ['neutral', -25], ['distrustful', -50], ['hostile', -75], ['war', -100]] as const;
export type TrustLevel = (typeof TRUST_LEVELS)[number][0];
export const trustLevel = (trust: number): TrustLevel => (TRUST_LEVELS.find(([, least]) => trust >= least) ?? TRUST_LEVELS.at(-1)!)[0];
