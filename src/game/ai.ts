// 简单AI实现

import type { GameState, Action, PlayerId, Vec2 } from './model';
import { distance, inBounds, vecAdd, vecNormalize, vecScale } from './geometry';
import { canSteal, canPostUp, canMove } from './engine';
import * as B from './balance';

function getPlayer(state: GameState, id: PlayerId) {
  return id === 'P1' ? state.p1 : state.p2;
}

function getPlayerPos(state: GameState, id: PlayerId): Vec2 {
  return id === 'P1' ? state.p1Pos : state.p2Pos;
}

function getOpponent(id: PlayerId): PlayerId {
  return id === 'P1' ? 'P2' : 'P1';
}

// 估算投篮命中率（简化版）
function estimateShotProb(state: GameState, shooter: PlayerId): number {
  const shooterStats = getPlayer(state, shooter);
  const shooterPos = getPlayerPos(state, shooter);
  const defenderPos = getPlayerPos(state, getOpponent(shooter));

  const shotDist = distance(shooterPos, B.HOOP_POS);
  let prob = shooterStats.shootRate;

  // 距离修正
  if (shotDist < 2.0) prob += 0.10;
  else if (shotDist < 4.0) prob += 0.05;
  else if (shotDist < 6.75) prob -= 0.03;
  else prob -= 0.10;

  // 干扰修正
  const defenderDist = distance(defenderPos, shooterPos);
  if (defenderDist <= 2.0) {
    prob -= 0.15;
  }

  return Math.max(0.02, Math.min(0.95, prob));
}

// 估算抢断成功率（简化版）
function estimateStealProb(state: GameState, attacker: PlayerId): number {
  const attackerStats = getPlayer(state, attacker);
  const ballHandler = state.ballOwner;
  const dist = distance(getPlayerPos(state, attacker), getPlayerPos(state, ballHandler));

  if (dist > B.STEAL_DISTANCE) return 0;

  const baseRate = attackerStats.stealRate;
  const distFactor = Math.max(0.65, Math.min(1.0, 1 - (dist / B.STEAL_DISTANCE) * 0.35));
  const postShield = state.postUpOwner === ballHandler ? B.POST_SHIELD : 1.0;

  return Math.max(0.02, Math.min(0.85, baseRate * distFactor * postShield));
}

// 在圆形范围内寻找朝向目标的移动点
function findMoveToward(
  state: GameState,
  player: PlayerId,
  target: Vec2,
  avoidOverlap: boolean = true
): Vec2 | null {
  const currentPos = getPlayerPos(state, player);
  const opponentPos = getPlayerPos(state, getOpponent(player));
  const playerStats = getPlayer(state, player);
  const maxDist = playerStats.speed;

  // 计算方向
  const dir = vecNormalize({ x: target.x - currentPos.x, y: target.y - currentPos.y });

  // 尝试移动到最大距离
  let newPos = vecAdd(currentPos, vecScale(dir, maxDist));

  // 确保在边界内
  newPos.x = Math.max(0, Math.min(B.COURT_LENGTH, newPos.x));
  newPos.y = Math.max(0, Math.min(B.COURT_WIDTH, newPos.y));

  // 检查与对手的距离
  if (avoidOverlap) {
    const distToOpponent = distance(newPos, opponentPos);
    if (distToOpponent < B.MIN_PLAYER_SEPARATION) {
      // 尝试绕开对手：垂直方向偏移
      const perpDir = { x: -dir.y, y: dir.x };
      const offset1 = vecAdd(currentPos, vecAdd(vecScale(dir, maxDist * 0.7), vecScale(perpDir, maxDist * 0.5)));
      const offset2 = vecAdd(currentPos, vecAdd(vecScale(dir, maxDist * 0.7), vecScale(perpDir, -maxDist * 0.5)));

      offset1.x = Math.max(0, Math.min(B.COURT_LENGTH, offset1.x));
      offset1.y = Math.max(0, Math.min(B.COURT_WIDTH, offset1.y));
      offset2.x = Math.max(0, Math.min(B.COURT_LENGTH, offset2.x));
      offset2.y = Math.max(0, Math.min(B.COURT_WIDTH, offset2.y));

      if (distance(offset1, opponentPos) >= B.MIN_PLAYER_SEPARATION && inBounds(offset1)) {
        newPos = offset1;
      } else if (distance(offset2, opponentPos) >= B.MIN_PLAYER_SEPARATION && inBounds(offset2)) {
        newPos = offset2;
      } else {
        // 无法移动到理想位置，尝试向后移动
        const backPos = vecAdd(currentPos, vecScale(dir, maxDist * 0.3));
        backPos.x = Math.max(0, Math.min(B.COURT_LENGTH, backPos.x));
        backPos.y = Math.max(0, Math.min(B.COURT_WIDTH, backPos.y));
        if (distance(backPos, opponentPos) >= B.MIN_PLAYER_SEPARATION) {
          newPos = backPos;
        } else {
          return null; // 实在没办法了
        }
      }
    }
  }

  // 最后验证
  if (!inBounds(newPos)) return null;
  if (distance(newPos, currentPos) > maxDist + 0.01) return null;
  if (avoidOverlap && distance(newPos, opponentPos) < B.MIN_PLAYER_SEPARATION) return null;

  return newPos;
}

// AI选择动作
export function chooseAIAction(state: GameState, aiPlayer: PlayerId): Action {
  const aiPos = getPlayerPos(state, aiPlayer);
  const opponentPos = getPlayerPos(state, getOpponent(aiPlayer));
  const hasBall = state.ballOwner === aiPlayer;

  if (hasBall) {
    // 持球决策

    // 如果需要出三分线，优先移动到三分线外
    if (state.needsClearLine === aiPlayer) {
      const hoopDist = distance(aiPos, B.HOOP_POS);
      if (hoopDist < B.THREE_POINT_RADIUS) {
        // 向远离篮筐的方向移动
        const awayFromHoop = {
          x: aiPos.x + (aiPos.x - B.HOOP_POS.x) * 0.5,
          y: aiPos.y + (aiPos.y - B.HOOP_POS.y) * 0.5,
        };
        const moveTarget = findMoveToward(state, aiPlayer, awayFromHoop);
        if (moveTarget && canMove(state, moveTarget)) {
          return { type: 'MOVE', target: moveTarget };
        }
      }
    }

    // 1. 空位投篮
    const opponentDist = distance(aiPos, opponentPos);
    const shotProb = estimateShotProb(state, aiPlayer);
    if (opponentDist > 2.0 && shotProb > 0.45) {
      return { type: 'SHOOT' };
    }

    // 2. 近筐且对手贴防，尝试背身（但不要在已经背身时重复背身）
    const hoopDist = distance(aiPos, B.HOOP_POS);
    if (
      state.postUpOwner !== aiPlayer && // 避免重复背身
      hoopDist <= 4.0 &&
      opponentDist <= B.POSTUP_DISTANCE &&
      canPostUp(state)
    ) {
      return { type: 'POST_UP' };
    }

    // 2.5. 如果已经背身，优先投篮
    if (state.postUpOwner === aiPlayer && hoopDist <= B.POST_SHOT_DISTANCE) {
      return { type: 'SHOOT' };
    }

    // 3. 向篮筐移动（寻找更好的出手位置）
    const moveTarget = findMoveToward(state, aiPlayer, B.HOOP_POS);
    if (moveTarget && canMove(state, moveTarget)) {
      return { type: 'MOVE', target: moveTarget };
    }

    // 4. 如果无法移动，尝试投篮（即使命中率不高）
    if (shotProb > 0.25) {
      return { type: 'SHOOT' };
    }

    // 5. 最后手段：原地不动（返回一个很小的移动）
    const tinyMove = { x: aiPos.x + 0.01, y: aiPos.y };
    if (inBounds(tinyMove)) {
      return { type: 'MOVE', target: tinyMove };
    }

    return { type: 'SHOOT' }; // 实在没办法就投
  } else {
    // 无球防守决策

    // 1. 抢断
    if (canSteal(state)) {
      const stealProb = estimateStealProb(state, aiPlayer);
      if (stealProb > 0.35) {
        return { type: 'STEAL' };
      }
    }

    // 2. 靠近对手进入干扰姿态
    const opponentDist = distance(aiPos, opponentPos);
    if (opponentDist <= B.CONTEST_RANGE) {
      return { type: 'CONTEST' };
    }

    // 3. 向对手移动（贴防）
    const moveTarget = findMoveToward(state, aiPlayer, opponentPos);
    if (moveTarget && canMove(state, moveTarget)) {
      return { type: 'MOVE', target: moveTarget };
    }

    // 4. 向篮筐移动（协防）
    const hoopTarget = findMoveToward(state, aiPlayer, B.HOOP_POS);
    if (hoopTarget && canMove(state, hoopTarget)) {
      return { type: 'MOVE', target: hoopTarget };
    }

    // 5. 最后手段：Contest
    return { type: 'CONTEST' };
  }
}
