// 主入口

import Phaser from 'phaser';
import { GameScene } from './phaser/GameScene';
import type { GameState } from './game/model';
import * as B from './game/balance';
import { distance } from './game/geometry';
import { HOOP_POS, THREE_POINT_RADIUS } from './game/balance';

// Phaser配置
const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: B.COURT_LENGTH * B.RENDER_SCALE,
  height: B.COURT_WIDTH * B.RENDER_SCALE,
  parent: 'game-container',
  backgroundColor: '#000000',
  scene: [GameScene],
};

const game = new Phaser.Game(config);

// UI元素
const scoreP1El = document.getElementById('score-p1')!;
const scoreP2El = document.getElementById('score-p2')!;
const currentTurnEl = document.getElementById('current-turn')!;
const ballOwnerEl = document.getElementById('ball-owner')!;
const logEl = document.getElementById('log')!
const actionHintEl = document.getElementById('action-hint')!;

// 添加投篮信息显示
function updateShootInfo(state: GameState) {
  if (state.ballOwner !== state.turn || state.turn !== 'P1') {
    btnShoot.title = '';
    return;
  }

  const playerPos = state.p1Pos;
  const dist = distance(playerPos, HOOP_POS);
  const isThree = dist >= THREE_POINT_RADIUS;

  btnShoot.title = `距离: ${dist.toFixed(1)}m | ${isThree ? '三分球' : '两分球'}`;
}
const gameOverSection = document.getElementById('game-over-section')!;
const winnerTextEl = document.getElementById('winner-text')!;

const btnMove = document.getElementById('btn-move')! as HTMLButtonElement;
const btnSteal = document.getElementById('btn-steal')! as HTMLButtonElement;
const btnContest = document.getElementById('btn-contest')! as HTMLButtonElement;
const btnShoot = document.getElementById('btn-shoot')! as HTMLButtonElement;
const btnPostup = document.getElementById('btn-postup')! as HTMLButtonElement;
const btnRestart = document.getElementById('btn-restart')! as HTMLButtonElement;
const aiToggle = document.getElementById('ai-toggle')! as HTMLInputElement;

// 获取场景引用（使用定时器确保场景已创建）
let scene: GameScene | null = null;

// 延迟获取场景
setTimeout(() => {
  scene = game.scene.getScene('GameScene') as GameScene;
  console.log('Game scene ready:', scene);

  if (scene) {
    // 场景准备好后，立即触发一次状态更新
    window.dispatchEvent(new CustomEvent('game-scene-ready'));
  }
}, 100);

// 监听游戏状态更新
window.addEventListener('game-state-update', ((e: CustomEvent<GameState>) => {
  updateUI(e.detail);
}) as EventListener);

function updateUI(state: GameState) {
  // 更新比分
  scoreP1El.textContent = `P1: ${state.p1Score}`;
  scoreP2El.textContent = `P2: ${state.p2Score}`;

  // 更新回合和球权
  currentTurnEl.textContent = state.turn;
  ballOwnerEl.textContent = state.ballOwner;

  // 更新日志（只显示最近10条）
  const recentLogs = state.log.slice(-10).reverse();
  logEl.innerHTML = recentLogs.map(msg => `<div class="log-entry">${msg}</div>`).join('');

  // 更新按钮状态
  const isP1Turn = state.turn === 'P1';
  const aiControlled = aiToggle.checked && state.turn === 'P2';

  btnMove.disabled = !isP1Turn || state.gameOver || aiControlled;
  btnSteal.disabled = !isP1Turn || state.gameOver || aiControlled;
  btnContest.disabled = !isP1Turn || state.gameOver || aiControlled;
  btnShoot.disabled = !isP1Turn || state.gameOver || aiControlled;
  btnPostup.disabled = !isP1Turn || state.gameOver || aiControlled;

  // 显示动作提示
  if (state.lastActionError) {
    actionHintEl.textContent = `❌ ${state.lastActionError}`;
    actionHintEl.style.color = '#f44336';
  } else {
    actionHintEl.textContent = '';
  }

  // 游戏结束
  if (state.gameOver) {
    gameOverSection.style.display = 'block';
    winnerTextEl.textContent = `${state.winner} 获胜！`;
  } else {
    gameOverSection.style.display = 'none';
  }

  // 更新投篮信息
  updateShootInfo(state);
}

// 按钮事件
btnMove.addEventListener('click', () => {
  if (!scene) {
    console.error('Scene not ready');
    return;
  }
  scene.enterMoveMode();
  actionHintEl.textContent = '👆 点击场地选择移动位置（右键取消）';
  actionHintEl.style.color = '#4caf50';
});

btnSteal.addEventListener('click', () => {
  if (!scene) return;
  scene.exitMoveMode();
  scene.executeAction({ type: 'STEAL' });
});

btnContest.addEventListener('click', () => {
  if (!scene) return;
  scene.exitMoveMode();
  scene.executeAction({ type: 'CONTEST' });
});

btnShoot.addEventListener('click', () => {
  if (!scene) return;
  scene.exitMoveMode();
  scene.executeAction({ type: 'SHOOT' });
});

btnPostup.addEventListener('click', () => {
  if (!scene) return;
  scene.exitMoveMode();
  scene.executeAction({ type: 'POST_UP' });
});

btnRestart.addEventListener('click', () => {
  if (!scene) return;
  scene.restart();
});

aiToggle.addEventListener('change', () => {
  if (!scene) return;
  scene.setAIEnabled(aiToggle.checked);
});

// 右键取消移动模式
document.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (scene) {
    scene.exitMoveMode();
    actionHintEl.textContent = '';
  }
});

// ESC取消移动模式
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && scene) {
    scene.exitMoveMode();
    actionHintEl.textContent = '';
  }
});
