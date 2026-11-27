import { describe, it, expect } from 'vitest';
import { pairKey, isBlockedPair } from './blocks';

describe('blocks', () => {
  it('a block works in both directions', () => {
    const pairs = new Set([pairKey(7, 3)]);
    expect(isBlockedPair(pairs, 3, 7)).toBe(true);
    expect(isBlockedPair(pairs, 7, 3)).toBe(true);
    expect(isBlockedPair(pairs, 3, 8)).toBe(false);
  });
  it('unknown or identical users are never "blocked"', () => {
    const pairs = new Set([pairKey(3, 3)]);
    expect(isBlockedPair(pairs, 3, 3)).toBe(false);
    expect(isBlockedPair(pairs, null, 3)).toBe(false);
  });
});
