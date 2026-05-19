// geometry测试

import { describe, it, expect } from 'vitest';
import { distance, inBounds, inPaint, isThreePoint, clamp } from '../src/game/geometry';
import * as B from '../src/game/balance';

describe('Geometry', () => {
  describe('distance', () => {
    it('should calculate correct distance', () => {
      expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
      expect(distance({ x: 1, y: 1 }, { x: 1, y: 1 })).toBe(0);
    });
  });

  describe('clamp', () => {
    it('should clamp values correctly', () => {
      expect(clamp(5, 0, 10)).toBe(5);
      expect(clamp(-5, 0, 10)).toBe(0);
      expect(clamp(15, 0, 10)).toBe(10);
    });
  });

  describe('inBounds', () => {
    it('should return true for positions inside court', () => {
      expect(inBounds({ x: 7, y: 7.5 })).toBe(true);
      expect(inBounds({ x: 0, y: 0 })).toBe(true);
      expect(inBounds({ x: B.COURT_LENGTH, y: B.COURT_WIDTH })).toBe(true);
    });

    it('should return false for positions outside court', () => {
      expect(inBounds({ x: -1, y: 7.5 })).toBe(false);
      expect(inBounds({ x: 7, y: -1 })).toBe(false);
      expect(inBounds({ x: B.COURT_LENGTH + 1, y: 7.5 })).toBe(false);
      expect(inBounds({ x: 7, y: B.COURT_WIDTH + 1 })).toBe(false);
    });
  });

  describe('inPaint', () => {
    it('should return true for positions inside paint', () => {
      expect(inPaint({ x: 3, y: 7.5 })).toBe(true);
    });

    it('should return false for positions outside paint', () => {
      expect(inPaint({ x: 10, y: 7.5 })).toBe(false);
    });
  });

  describe('isThreePoint', () => {
    it('should return true for three-point distance', () => {
      const pos = { x: B.HOOP_POS.x + 6.8, y: B.HOOP_POS.y };
      expect(isThreePoint(pos)).toBe(true);
    });

    it('should return false for two-point distance', () => {
      const pos = { x: B.HOOP_POS.x + 3, y: B.HOOP_POS.y };
      expect(isThreePoint(pos)).toBe(false);
    });
  });
});
