// 游戏核心引擎

import type { GameState, Action, PlayerId, GameEvent, Vec2, PlayerStats } from './model';
import type { RNG } from './rng';
import {
  distance,
  inBounds,
  inPaint,
  inRestrictedArea,
  isThreePoint,
  clamp,
} from './geometry';
import * as B from './balance';

// 初始化游戏状态
export function createInitialState(): GameState {
  const p1: PlayerStats = {
    shootRate: 0.50,
    stealRate: 0.45,
    blockRate: 0.35,
    speed: 4.5,
    reboundRate: 0.50,
    postRate: 0.40,
  };

  const p2: PlayerStats = {
    shootRate: 0.48,
    stealRate: 0.42,
    blockRate: 0.38,
    speed: 4.2,
    reboundRate: 0.52,
    postRate: 0.45,
  };

  return {
    p1Pos: { x: 10, y: 7.5 },
    p2Pos: { x: 6, y: 7.5 },
    ballOwner: 'P1',
    p1Score: 0,
    p2Score: 0,
    p1,
    p2,
    turn: 'P1',
    contestStanceOwner: null,
    postUpOwner: null,
    needsClearLine: null,
    log: ['游戏开始！P1先攻'],
    gameOver: false,
    winner: null,
  };
}

// 获取玩家信息
function getPlayer(state: GameState, id: PlayerId): PlayerStats {
  return id === 'P1' ? state.p1 : state.p2;
}

function getPlayerPos(state: GameState, id: PlayerId): Vec2 {
  return id === 'P1' ? state.p1Pos : state.p2Pos;
}

function setPlayerPos(state: GameState, id: PlayerId, pos: Vec2): void {
  if (id === 'P1') {
    state.p1Pos = pos;
  } else {
    state.p2Pos = pos;
  }
}

function getOpponent(id: PlayerId): PlayerId {
  return id === 'P1' ? 'P2' : 'P1';
}

// 切换回合
function switchTurn(state: GameState): void {
  state.turn = getOpponent(state.turn);
}

// 清除对方的stance
function clearOpponentStance(state: GameState, actor: PlayerId): void {
  const opponent = getOpponent(actor);
  if (state.contestStanceOwner === opponent) {
    state.contestStanceOwner = null;
  }
}

// 添加日志
function addLog(state: GameState, message: string): void {
  state.log.push(message);
  if (state.log.length > 100) {
    state.log = state.log.slice(-100);
  }
}

// 检查胜利
function checkWin(state: GameState): void {
  if (state.p1Score >= B.WIN_SCORE) {
    state.gameOver = true;
    state.winner = 'P1';
    addLog(state, `🏆 P1获胜！最终比分 ${state.p1Score}:${state.p2Score}`);
  } else if (state.p2Score >= B.WIN_SCORE) {
    state.gameOver = true;
    state.winner = 'P2';
    addLog(state, `🏆 P2获胜！最终比分 ${state.p1Score}:${state.p2Score}`);
  }
}

// Check Ball (进球后重置位置)
function performCheckBall(state: GameState): void {
  const ballOwner = state.ballOwner;
  const defender = getOpponent(ballOwner);

  setPlayerPos(state, ballOwner, { ...B.CHECK_BALL_POS });
  setPlayerPos(state, defender, { ...B.CHECK_BALL_DEF_POS });

  state.contestStanceOwner = null;
  state.postUpOwner = null;
  state.needsClearLine = null; // Check ball时清除出三分线要求

  addLog(state, `Check ball - ${ballOwner}持球重置位置`);
}

// 验证Move合法性
function validateMove(state: GameState, target: Vec2): string | null {
  const player = state.turn;
  const playerStats = getPlayer(state, player);
  const currentPos = getPlayerPos(state, player);
  const opponentPos = getPlayerPos(state, getOpponent(player));

  if (!inBounds(target)) {
    return '目标位置超出场地边界';
  }

  const dist = distance(currentPos, target);
  const maxDist = playerStats.speed;
  if (dist > maxDist) {
    return `移动距离${dist.toFixed(2)}m超过最大距离${maxDist.toFixed(2)}m`;
  }

  const separationAfter = distance(target, opponentPos);
  if (separationAfter < B.MIN_PLAYER_SEPARATION) {
    return '目标位置与对手距离过近';
  }

  return null;
}

// 执行Move
function executeMove(
  state: GameState,
  target: Vec2,
  events: GameEvent[]
): void {
  const player = state.turn;
  const from = getPlayerPos(state, player);
  const dist = distance(from, target);
  const playerStats = getPlayer(state, player);

  setPlayerPos(state, player, target);

  // 检查是否出了三分线
  const hoopDist = distance(target, B.HOOP_POS);
  if (state.needsClearLine === player && hoopDist >= B.THREE_POINT_RADIUS) {
    state.needsClearLine = null;
    addLog(state, `${player} 移动到 (${target.x.toFixed(1)}, ${target.y.toFixed(1)}) 距离${dist.toFixed(2)}m - 已出三分线！`);
  } else {
    addLog(state, `${player} 移动到 (${target.x.toFixed(1)}, ${target.y.toFixed(1)}) 距离${dist.toFixed(2)}m`);
  }

  events.push({ type: 'MOVE', player, from, to: target });

  clearOpponentStance(state, player);
  switchTurn(state);
}

// 验证Steal合法性
function validateSteal(state: GameState): string | null {
  const attacker = state.turn;
  const ballHandler = state.ballOwner;

  if (ballHandler === attacker) {
    return '你已经持球，无法抢断';
  }

  const dist = distance(getPlayerPos(state, attacker), getPlayerPos(state, ballHandler));
  if (dist > B.STEAL_DISTANCE) {
    return `距离${dist.toFixed(2)}m过远，需要在${B.STEAL_DISTANCE}m内`;
  }

  return null;
}

// 执行Steal
function executeSteal(state: GameState, rng: RNG, events: GameEvent[]): void {
  const attacker = state.turn;
  const ballHandler = state.ballOwner;
  const attackerStats = getPlayer(state, attacker);
  const handlerStats = getPlayer(state, ballHandler);

  const dist = distance(getPlayerPos(state, attacker), getPlayerPos(state, ballHandler));

  const baseRate = attackerStats.stealRate;
  const distFactor = clamp(1 - (dist / B.STEAL_DISTANCE) * 0.35, 0.65, 1.0);
  const postShield = state.postUpOwner === ballHandler ? B.POST_SHIELD : 1.0;

  const stealProb = clamp(baseRate * distFactor * postShield, 0.02, 0.85);

  const roll = rng.next();
  if (roll < stealProb) {
    // 抢断成功
    state.ballOwner = attacker;
    state.postUpOwner = null;
    state.needsClearLine = attacker; // 抢断后需要出三分线
    addLog(state, `✅ ${attacker} 抢断成功！(概率${(stealProb * 100).toFixed(1)}%, roll=${(roll * 100).toFixed(1)}%) - 需要出三分线`);
    events.push({ type: 'STEAL_SUCCESS', stealer: attacker });
  } else {
    // 抢断失败
    addLog(state, `❌ ${attacker} 抢断失败 (概率${(stealProb * 100).toFixed(1)}%, roll=${(roll * 100).toFixed(1)}%)`);
    events.push({ type: 'STEAL_FAIL', attacker });
  }

  clearOpponentStance(state, attacker);
  switchTurn(state);
}

// 执行Contest
function executeContest(state: GameState, events: GameEvent[]): void {
  const player = state.turn;

  state.contestStanceOwner = player;

  addLog(state, `🛡️ ${player} 进入干扰姿态`);
  events.push({ type: 'CONTEST', player });

  clearOpponentStance(state, player);
  switchTurn(state);
}

// 验证Shoot合法性
function validateShoot(state: GameState): string | null {
  if (state.ballOwner !== state.turn) {
    return '你没有持球';
  }

  const shooter = state.turn;
  // 检查是否需要出三分线
  if (state.needsClearLine === shooter) {
    return '需要先出三分线（距离篮筐>=6.75m）才能投篮';
  }

  return null;
}

// 执行Shoot
function executeShoot(state: GameState, rng: RNG, events: GameEvent[]): void {
  const shooter = state.turn;
  const defender = getOpponent(shooter);
  const shooterStats = getPlayer(state, shooter);
  const defenderStats = getPlayer(state, defender);
  const shooterPos = getPlayerPos(state, shooter);
  const defenderPos = getPlayerPos(state, defender);

  const shotDist = distance(shooterPos, B.HOOP_POS);
  const isThree = isThreePoint(shooterPos);
  const points = isThree ? 3 : 2;

  // 基础命中率
  let shotProb = shooterStats.shootRate;

  // 距离修正
  let distMod = 0;
  for (const { max, mod } of B.SHOT_DISTANCE_MODS) {
    if (shotDist < max) {
      distMod = mod;
      break;
    }
  }

  // 区域修正
  let regionMod = 0;
  if (inPaint(shooterPos)) {
    regionMod += B.PAINT_BONUS;
  }
  if (inRestrictedArea(shooterPos)) {
    regionMod += B.RESTRICTED_BONUS;
  }

  // 干扰修正
  let contestMod = 0;
  const defenderDist = distance(defenderPos, shooterPos);
  if (state.contestStanceOwner === defender && defenderDist <= B.CONTEST_RANGE) {
    contestMod = B.CONTEST_BASE_PENALTY * clamp(1 - (defenderDist / B.CONTEST_RANGE) * 0.5, 0.6, 1.0);
  }

  // 背身加成
  let postMod = 0;
  if (state.postUpOwner === shooter && shotDist <= B.POST_SHOT_DISTANCE) {
    postMod = B.POST_BONUS_BASE + B.POST_BONUS_SCALE * shooterStats.postRate;
  }

  shotProb = clamp(shotProb + distMod + regionMod + contestMod + postMod, 0.02, 0.95);

  // 盖帽判定
  let blocked = false;
  if (
    state.contestStanceOwner === defender &&
    defenderDist <= B.BLOCK_CHECK_DISTANCE &&
    shotDist <= B.BLOCK_CHECK_SHOT_DISTANCE
  ) {
    const blockProb = clamp(
      defenderStats.blockRate *
        B.BLOCK_PROB_SCALE *
        clamp(1 - (defenderDist / B.BLOCK_CHECK_DISTANCE) * 0.4, 0.6, 1.0),
      0.01,
      0.55
    );

    const blockRoll = rng.next();
    if (blockRoll < blockProb) {
      blocked = true;
      addLog(state, `🚫 ${defender} 盖帽！(概率${(blockProb * 100).toFixed(1)}%)`);
      events.push({ type: 'BLOCK', blocker: defender });
    }
  }

  state.postUpOwner = null;

  if (!blocked) {
    const shotRoll = rng.next();
    if (shotRoll < shotProb) {
      // 命中
      if (shooter === 'P1') {
        state.p1Score += points;
      } else {
        state.p2Score += points;
      }

      addLog(
        state,
        `🎯 ${shooter} ${isThree ? '三分' : '两分'}命中！+${points}分 (距离${shotDist.toFixed(1)}m, 概率${(shotProb * 100).toFixed(1)}%, roll=${(shotRoll * 100).toFixed(1)}%)`
      );
      events.push({ type: 'SHOT_MADE', shooter, points, isThree });

      state.ballOwner = defender;
      state.contestStanceOwner = null;

      checkWin(state);
      if (!state.gameOver) {
        performCheckBall(state);
        switchTurn(state);
      }
      return;
    } else {
      // 未命中
      addLog(
        state,
        `💨 ${shooter} ${isThree ? '三分' : '两分'}打铁 (距离${shotDist.toFixed(1)}m, 概率${(shotProb * 100).toFixed(1)}%, roll=${(shotRoll * 100).toFixed(1)}%)`
      );
      events.push({ type: 'SHOT_MISSED', shooter, isThree });
    }
  }

  // 篮板争抢
  performRebound(state, shooter, rng, events);

  clearOpponentStance(state, shooter);
  // 注意：篮板后turn在performRebound中已经切换到篮板获得者
}

// 篮板争抢
function performRebound(
  state: GameState,
  shooter: PlayerId,
  rng: RNG,
  events: GameEvent[]
): void {
  const p1Stats = state.p1;
  const p2Stats = state.p2;
  const p1Pos = state.p1Pos;
  const p2Pos = state.p2Pos;

  // 计算P1篮板权重
  const p1Base = p1Stats.reboundRate;
  const p1Proximity = clamp(1.2 - distance(p1Pos, B.HOOP_POS) * B.REBOUND_PROXIMITY_SCALE, 0.65, 1.25);
  const p1PaintBonus = inPaint(p1Pos) ? B.REBOUND_PAINT_BONUS : 1.0;
  const p1Weight = clamp(p1Base * p1Proximity * p1PaintBonus, 0.01, 2.0);

  // 计算P2篮板权重
  const p2Base = p2Stats.reboundRate;
  const p2Proximity = clamp(1.2 - distance(p2Pos, B.HOOP_POS) * B.REBOUND_PROXIMITY_SCALE, 0.65, 1.25);
  const p2PaintBonus = inPaint(p2Pos) ? B.REBOUND_PAINT_BONUS : 1.0;
  const p2Weight = clamp(p2Base * p2Proximity * p2PaintBonus, 0.01, 2.0);

  const p1Prob = p1Weight / (p1Weight + p2Weight);

  const roll = rng.next();
  const rebounder = roll < p1Prob ? 'P1' : 'P2';
  const offensive = rebounder === shooter;

  // 计算球的落点（篮筐附近随机位置）
  const ballRoll = rng.next();
  const angle = ballRoll * Math.PI * 2;
  const radius = 1.5 + rng.next() * 1.5; // 1.5-3m 范围
  const ballPos = {
    x: clamp(B.HOOP_POS.x + Math.cos(angle) * radius, 0, 13.5),
    y: clamp(B.HOOP_POS.y + Math.sin(angle) * radius, 0, 14.5),
  };

  // 抢到篮板的人移动到球的位置
  setPlayerPos(state, rebounder, ballPos);

  state.ballOwner = rebounder;
  state.contestStanceOwner = null;
  state.turn = rebounder; // 篮板获得者获得行动权

  // 防守篮板需要出三分线
  if (!offensive) {
    state.needsClearLine = rebounder;
  }

  addLog(
    state,
    `🏀 ${rebounder} 抢到${offensive ? '进攻' : '防守'}篮板 (概率${(
      (rebounder === 'P1' ? p1Prob : 1 - p1Prob) * 100
    ).toFixed(1)}%)${!offensive ? ' - 需要出三分线' : ''}`
  );
  events.push({ type: 'REBOUND', rebounder, offensive, ballPos });
}

// 验证PostUp合法性
function validatePostUp(state: GameState): string | null {
  const player = state.turn;

  if (state.ballOwner !== player) {
    return '你没有持球';
  }

  const playerPos = getPlayerPos(state, player);
  const hoopDist = distance(playerPos, B.HOOP_POS);
  const inPaintArea = inPaint(playerPos);

  if (!inPaintArea && hoopDist > B.POSTUP_HOOP_DISTANCE) {
    return '需要在禁区内或距离篮筐3.5m内';
  }

  const opponentPos = getPlayerPos(state, getOpponent(player));
  const opponentDist = distance(playerPos, opponentPos);

  if (opponentDist > B.POSTUP_DISTANCE) {
    return `对手距离${opponentDist.toFixed(2)}m过远，需要在${B.POSTUP_DISTANCE}m内`;
  }

  return null;
}

// 执行PostUp
function executePostUp(state: GameState, events: GameEvent[]): void {
  const player = state.turn;

  state.postUpOwner = player;

  addLog(state, `💪 ${player} 背身要位`);
  events.push({ type: 'POST_UP', player });

  clearOpponentStance(state, player);
  switchTurn(state);
}

// 主要函数：应用动作
export function applyAction(
  state: GameState,
  action: Action,
  rng: RNG
): { state: GameState; events: GameEvent[] } {
  const newState = { ...state };
  const events: GameEvent[] = [];

  if (newState.gameOver) {
    newState.lastActionError = '游戏已结束';
    return { state: newState, events };
  }

  switch (action.type) {
    case 'MOVE': {
      const error = validateMove(newState, action.target);
      if (error) {
        newState.lastActionError = error;
      } else {
        executeMove(newState, action.target, events);
        delete newState.lastActionError;
      }
      break;
    }

    case 'STEAL': {
      const error = validateSteal(newState);
      if (error) {
        newState.lastActionError = error;
      } else {
        executeSteal(newState, rng, events);
        delete newState.lastActionError;
      }
      break;
    }

    case 'CONTEST': {
      executeContest(newState, events);
      delete newState.lastActionError;
      break;
    }

    case 'SHOOT': {
      const error = validateShoot(newState);
      if (error) {
        newState.lastActionError = error;
      } else {
        executeShoot(newState, rng, events);
        delete newState.lastActionError;
      }
      break;
    }

    case 'POST_UP': {
      const error = validatePostUp(newState);
      if (error) {
        newState.lastActionError = error;
      } else {
        executePostUp(newState, events);
        delete newState.lastActionError;
      }
      break;
    }
  }

  return { state: newState, events };
}

// 导出验证函数（供UI使用）
export function canMove(state: GameState, target: Vec2): boolean {
  return validateMove(state, target) === null;
}

export function canSteal(state: GameState): boolean {
  return validateSteal(state) === null;
}

export function canShoot(state: GameState): boolean {
  return validateShoot(state) === null;
}

export function canPostUp(state: GameState): boolean {
  return validatePostUp(state) === null;
}

export function getActionHint(state: GameState, actionType: string): string {
  switch (actionType) {
    case 'MOVE':
      return '点击后在场地上选择目标位置';
    case 'STEAL': {
      const error = validateSteal(state);
      return error || '尝试抢断对手的球';
    }
    case 'CONTEST':
      return '进入防守姿态，干扰对手投篮';
    case 'SHOOT': {
      const error = validateShoot(state);
      return error || '投篮得分';
    }
    case 'POST_UP': {
      const error = validatePostUp(state);
      return error || '背身要位，增强护球和近筐终结';
    }
    default:
      return '';
  }
}
