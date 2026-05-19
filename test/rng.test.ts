// RNG测试

import { describe, it, expect } from 'vitest';
import { SeededRNG, FixedRNG } from '../src/game/rng';

describe('RNG', () => {
  describe('SeededRNG', () => {
    it('should produce deterministic results with same seed', () => {
      const rng1 = new SeededRNG(12345);
      const rng2 = new SeededRNG(12345);

      const values1 = [rng1.next(), rng1.next(), rng1.next()];
      const values2 = [rng2.next(), rng2.next(), rng2.next()];

      expect(values1).toEqual(values2);
    });

    it('should produce different results with different seeds', () => {
      const rng1 = new SeededRNG(12345);
      const rng2 = new SeededRNG(54321);

      const value1 = rng1.next();
      const value2 = rng2.next();

      expect(value1).not.toBe(value2);
    });

    it('should produce values in [0, 1)', () => {
      const rng = new SeededRNG(12345);

      for (let i = 0; i < 100; i++) {
        const value = rng.next();
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
      }
    });
  });

  describe('FixedRNG', () => {
    it('should return predetermined values', () => {
      const rng = new FixedRNG([0.1, 0.5, 0.9]);

      expect(rng.next()).toBe(0.1);
      expect(rng.next()).toBe(0.5);
      expect(rng.next()).toBe(0.9);
    });

    it('should throw when running out of values', () => {
      const rng = new FixedRNG([0.5]);

      rng.next();
      expect(() => rng.next()).toThrow();
    });

    it('should reset correctly', () => {
      const rng = new FixedRNG([0.1, 0.5]);

      expect(rng.next()).toBe(0.1);
      rng.reset();
      expect(rng.next()).toBe(0.1);
    });
  });
});
