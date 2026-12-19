import { describe, expect, it } from 'vitest';
import { nextCount } from '../../src/stepper';

describe('the count stepper', () => {
  it('steps by one, and jumps to either end', () => {
    expect(nextCount(2, 5, 'more')).toEqual({ count: 3 });
    expect(nextCount(2, 5, 'less')).toEqual({ count: 1 });
    expect(nextCount(2, 5, 'max')).toEqual({ count: 5 });
    expect(nextCount(4, 5, 'min')).toEqual({ count: 1 });
  });
  it('refuses to go below 1 or above the maximum', () => {
    expect(nextCount(1, 5, 'less')).toEqual({ refused: 'fewest' });
    expect(nextCount(1, 5, 'min')).toEqual({ refused: 'fewest' });
    expect(nextCount(5, 5, 'more')).toEqual({ refused: 'most' });
    expect(nextCount(5, 5, 'max')).toEqual({ refused: 'most' });
    expect(nextCount(1, 1, 'max')).toEqual({ refused: 'most' });
  });
});
