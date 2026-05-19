// 核心类型定义

export interface Vec2 {
  x: number;
  y: number;
}

export interface PlayerStats {
  shootRate: number;      // 0..1 基础投篮命中率
  stealRate: number;      // 0..1 抢断成功率
  blockRate: number;      // 0..1 盖帽能力
  speed: number;          // 每回合最大移动距离(m)
  reboundRate: number;    // 0..1 篮板能力
  postRate: number;       // 0..1 背身对抗能力
}

export type PlayerId = 'P1' | 'P2';

export interface GameState {
  // 位置
  p1Pos: Vec2;
  p2Pos: Vec2;

  // 球权
  ballOwner: PlayerId;

  // 比分
  p1Score: number;
  p2Score: number;

  // 玩家属性
  p1: PlayerStats;
  p2: PlayerStats;

  // 回合
  turn: PlayerId;

  // 特殊状态
  contestStanceOwner: PlayerId | null;  // 干扰姿态持有者
  postUpOwner: PlayerId | null;         // 背身状态持有者
  needsClearLine: PlayerId | null;      // 需要出三分线的球员

  // 日志
  log: string[];

  // 游戏结束
  gameOver: boolean;
  winner: PlayerId | null;

  // 错误提示
  lastActionError?: string;
}

// 动作类型
export type Action =
  | { type: 'MOVE'; target: Vec2 }
  | { type: 'STEAL' }
  | { type: 'CONTEST' }
  | { type: 'SHOOT' }
  | { type: 'POST_UP' };

// 事件类型（用于通知UI）
export type GameEvent =
  | { type: 'MOVE'; player: PlayerId; from: Vec2; to: Vec2 }
  | { type: 'STEAL_SUCCESS'; stealer: PlayerId }
  | { type: 'STEAL_FAIL'; attacker: PlayerId }
  | { type: 'CONTEST'; player: PlayerId }
  | { type: 'SHOT_MADE'; shooter: PlayerId; points: number; isThree: boolean }
  | { type: 'SHOT_MISSED'; shooter: PlayerId; isThree: boolean }
  | { type: 'BLOCK'; blocker: PlayerId }
  | { type: 'REBOUND'; rebounder: PlayerId; offensive: boolean; ballPos: Vec2 }
  | { type: 'POST_UP'; player: PlayerId }
  | { type: 'CHECK_BALL'; ballOwner: PlayerId }
  | { type: 'GAME_OVER'; winner: PlayerId };
