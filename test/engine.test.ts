// engine测试

import { describe, it, expect } from 'vitest';
import { createInitialState, applyAction } from '../src/game/engine';
import { FixedRNG } from '../src/game/rng';
import { distance } from '../src/game/geometry';
import * as B from '../src/game/balance';

describe('Engine', () => {
  describe('createInitialState', () => {
    it('should create valid initial state', () => {
      const state = createInitialState();

      expect(state.ballOwner).toBe('P1');
      expect(state.turn).toBe('P1');
      expect(state.p1Score).toBe(0);
      expect(state.p2Score).toBe(0);
      expect(state.gameOver).toBe(false);
      expect(state.p1.stamina).toBe(state.p1.staminaMax);
      expect(state.p2.stamina).toBe(state.p2.staminaMax);
    });
  });

  describe('Move action', () => {
    it('should move player within speed limit', () => {
      const state = createInitialState();
      const rng = new FixedRNG([0.5]);

      const target = { x: state.p1Pos.x + 2, y: state.p1Pos.y };
      const result = applyAction(state, { type: 'MOVE', target }, rng);

      expect(result.state.p1Pos).toEqual(target);
      expect(result.state.turn).toBe('P2');
      expect(result.state.p1.stamina).toBeLessThan(state.p1.staminaMax);
    });

    it('should reject move beyond speed limit', () => {
      const state = createInitialState();
      const rng = new FixedRNG([0.5]);

      const target = { x: state.p1Pos.x + 10, y: state.p1Pos.y };
      const result = applyAction(state, { type: 'MOVE', target }, rng);

      expect(result.state.lastActionError).toBeDefined();
      expect(result.state.p1Pos).toEqual(state.p1Pos);
      expect(result.state.turn).toBe('P1');
    });

    it('should reject move out of bounds', () => {
      const state = createInitialState();
      const rng = new FixedRNG([0.5]);

      const target = { x: -1, y: 7.5 };
      const result = applyAction(state, { type: 'MOVE', target }, rng);

      expect(result.state.lastActionError).toContain('边界');
      expect(result.state.p1Pos).toEqual(state.p1Pos);
    });

    it('should reject move too close to opponent', () => {
      const state = createInitialState();
      state.p1Pos = { x: 5, y: 7.5 };
      state.p2Pos = { x: 6, y: 7.5 };

      const rng = new FixedRNG([0.5]);

      const target = { x: 5.9, y: 7.5 };
      const result = applyAction(state, { type: 'MOVE', target }, rng);

      expect(result.state.lastActionError).toContain('过近');
    });
  });

  describe('Steal action', () => {
    it('should succeed with high roll', () => {
      const state = createInitialState();
      state.ballOwner = 'P2';
      state.turn = 'P1';
      state.p1Pos = { x: 5, y: 7.5 };
      state.p2Pos = { x: 5.5, y: 7.5 };

      const rng = new FixedRNG([0.01]); // 很低的roll，几乎必定成功

      const result = applyAction(state, { type: 'STEAL' }, rng);

      expect(result.state.ballOwner).toBe('P1');
      expect(result.events.some(e => e.type === 'STEAL_SUCCESS')).toBe(true);
    });

    it('should fail with low roll', () => {
      const state = createInitialState();
      state.ballOwner = 'P2';
      state.turn = 'P1';
      state.p1Pos = { x: 5, y: 7.5 };
      state.p2Pos = { x: 5.5, y: 7.5 };

      const rng = new FixedRNG([0.99]); // 很高的roll，几乎必定失败

      const result = applyAction(state, { type: 'STEAL' }, rng);

      expect(result.state.ballOwner).toBe('P2');
      expect(result.events.some(e => e.type === 'STEAL_FAIL')).toBe(true);
    });

    it('should reject steal when too far', () => {
      const state = createInitialState();
      state.ballOwner = 'P2';
      state.turn = 'P1';
      state.p1Pos = { x: 5, y: 7.5 };
      state.p2Pos = { x: 10, y: 7.5 };

      const rng = new FixedRNG([0.5]);

      const result = applyAction(state, { type: 'STEAL' }, rng);

      expect(result.state.lastActionError).toContain('过远');
    });

    it('should reject steal when player has ball', () => {
      const state = createInitialState();
      state.ballOwner = 'P1';
      state.turn = 'P1';

      const rng = new FixedRNG([0.5]);

      const result = applyAction(state, { type: 'STEAL' }, rng);

      expect(result.state.lastActionError).toContain('持球');
    });
  });

  describe('Contest action', () => {
    it('should set contest stance', () => {
      const state = createInitialState();
      state.turn = 'P2';

      const rng = new FixedRNG([0.5]);

      const result = applyAction(state, { type: 'CONTEST' }, rng);

      expect(result.state.contestStanceOwner).toBe('P2');
      expect(result.state.turn).toBe('P1');
    });
  });

  describe('Shoot action', () => {
    it('should score on successful shot', () => {
      const state = createInitialState();
      state.p1Pos = { x: 3, y: 7.5 };

      const rng = new FixedRNG([0.5, 0.01]); // 不被帽，且命中

      const result = applyAction(state, { type: 'SHOOT' }, rng);

      expect(result.state.p1Score).toBeGreaterThan(0);
      expect(result.state.ballOwner).toBe('P2');
    });

    it('should miss on unsuccessful shot', () => {
      const state = createInitialState();
      state.p1Pos = { x: 3, y: 7.5 };

      const rng = new FixedRNG([0.99, 0.5]); // 打铁(roll很高)，篮板归P2

      const result = applyAction(state, { type: 'SHOOT' }, rng);

      expect(result.state.p1Score).toBe(0);
      expect(result.events.some(e => e.type === 'SHOT_MISSED')).toBe(true);
    });

    it('should be blocked with contest stance', () => {
      const state = createInitialState();
      state.p1Pos = { x: 3, y: 7.5 };
      state.p2Pos = { x: 3.5, y: 7.5 };
      state.contestStanceOwner = 'P2';

      const rng = new FixedRNG([0.01, 0.5, 0.5]); // 被帽(roll很低)，篮板

      const result = applyAction(state, { type: 'SHOOT' }, rng);

      expect(result.events.some(e => e.type === 'BLOCK')).toBe(true);
      expect(result.state.p1Score).toBe(0);
    });

    it('should score 3 points from three-point range', () => {
      const state = createInitialState();
      state.p1Pos = { x: B.HOOP_POS.x + 7, y: B.HOOP_POS.y };

      const rng = new FixedRNG([0.01]); // 命中(roll很低)

      const result = applyAction(state, { type: 'SHOOT' }, rng);

      expect(result.state.p1Score).toBe(3);
    });

    it('should reject shoot when not holding ball', () => {
      const state = createInitialState();
      state.ballOwner = 'P2';
      state.turn = 'P1';

      const rng = new FixedRNG([0.5]);

      const result = applyAction(state, { type: 'SHOOT' }, rng);

      expect(result.state.lastActionError).toContain('没有持球');
    });
  });

  describe('PostUp action', () => {
    it('should set post-up state when valid', () => {
      const state = createInitialState();
      state.p1Pos = { x: 3, y: 7.5 };
      state.p2Pos = { x: 3.8, y: 7.5 };

      const rng = new FixedRNG([0.5]);

      const result = applyAction(state, { type: 'POST_UP' }, rng);

      expect(result.state.postUpOwner).toBe('P1');
      expect(result.state.turn).toBe('P2');
    });

    it('should reject post-up when too far from hoop', () => {
      const state = createInitialState();
      state.p1Pos = { x: 12, y: 7.5 };
      state.p2Pos = { x: 12.5, y: 7.5 };

      const rng = new FixedRNG([0.5]);

      const result = applyAction(state, { type: 'POST_UP' }, rng);

      expect(result.state.lastActionError).toBeDefined();
    });

    it('should reject post-up when defender too far', () => {
      const state = createInitialState();
      state.p1Pos = { x: 3, y: 7.5 };
      state.p2Pos = { x: 7, y: 7.5 };

      const rng = new FixedRNG([0.5]);

      const result = applyAction(state, { type: 'POST_UP' }, rng);

      expect(result.state.lastActionError).toContain('过远');
    });
  });

  describe('Rebound system', () => {
    it('should trigger rebound on missed shot', () => {
      const state = createInitialState();
      state.p1Pos = { x: 5, y: 7.5 };

      const rng = new FixedRNG([0.99, 0.5]); // 打铁(roll很高)，篮板归某方

      const result = applyAction(state, { type: 'SHOOT' }, rng);

      expect(result.events.some(e => e.type === 'REBOUND')).toBe(true);
      expect(result.state.ballOwner).toBeDefined();
    });
  });

  describe('Stamina system', () => {
    it('should consume stamina on actions', () => {
      const state = createInitialState();
      const initialStamina = state.p1.stamina;

      const rng = new FixedRNG([0.5]);

      const target = { x: state.p1Pos.x + 2, y: state.p1Pos.y };
      const result = applyAction(state, { type: 'MOVE', target }, rng);

      expect(result.state.p1.stamina).toBeLessThan(initialStamina);
    });

    it('should affect speed when fatigued', () => {
      const state = createInitialState();
      state.p1.stamina = 30; // 低体力

      const maxSpeed = state.p1.speed;
      const target = { x: state.p1Pos.x + maxSpeed, y: state.p1Pos.y };

      const rng = new FixedRNG([0.5]);

      const result = applyAction(state, { type: 'MOVE', target }, rng);

      // 应该移动失败，因为疲劳降低了有效速度
      expect(result.state.lastActionError).toBeDefined();
    });
  });

  describe('Game over', () => {
    it('should end game when reaching win score', () => {
      const state = createInitialState();
      state.p1Score = B.WIN_SCORE - 2;
      state.p1Pos = { x: 2, y: 7.5 };

      const rng = new FixedRNG([0.5, 0.01]); // 命中

      const result = applyAction(state, { type: 'SHOOT' }, rng);

      expect(result.state.gameOver).toBe(true);
      expect(result.state.winner).toBe('P1');
    });
  });
});
