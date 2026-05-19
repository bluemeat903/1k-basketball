// 几何计算工具

import type { Vec2 } from './model';
import {
  COURT_WIDTH,
  COURT_LENGTH,
  PAINT_RECT,
  RESTRICTED_RADIUS,
  HOOP_POS,
  THREE_POINT_RADIUS,
} from './balance';

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function distance(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function inBounds(pos: Vec2): boolean {
  return pos.x >= 0 && pos.x <= COURT_LENGTH && pos.y >= 0 && pos.y <= COURT_WIDTH;
}

export function inPaint(pos: Vec2): boolean {
  return (
    pos.x >= PAINT_RECT.xMin &&
    pos.x <= PAINT_RECT.xMax &&
    pos.y >= PAINT_RECT.yMin &&
    pos.y <= PAINT_RECT.yMax
  );
}

export function inRestrictedArea(pos: Vec2): boolean {
  return distance(pos, HOOP_POS) <= RESTRICTED_RADIUS;
}

export function isThreePoint(pos: Vec2): boolean {
  return distance(pos, HOOP_POS) >= THREE_POINT_RADIUS;
}

export function vecAdd(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function vecSub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function vecScale(v: Vec2, s: number): Vec2 {
  return { x: v.x * s, y: v.y * s };
}

export function vecLength(v: Vec2): number {
  return Math.sqrt(v.x * v.x + v.y * v.y);
}

export function vecNormalize(v: Vec2): Vec2 {
  const len = vecLength(v);
  if (len === 0) return { x: 0, y: 0 };
  return { x: v.x / len, y: v.y / len };
}
