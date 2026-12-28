import { ITEMS } from '../../balance/items';
import type { Stack } from '../../inventory/Store';

/** Metres: how tall a new candle stands, up to the tip of its wick, and its flame. */
export const CANDLE = { size: 0.1, wick: 0.097, flame: 0.046 } as const;
/** How much of its height is left. The last of it is a stub. */
export const candleScale = (left = ITEMS.candle.portions!): number => 0.36 + 0.64 * (left / ITEMS.candle.portions!);
export const candleHeight = ({ left }: Pick<Stack, 'left'>): number => CANDLE.wick * candleScale(left);
