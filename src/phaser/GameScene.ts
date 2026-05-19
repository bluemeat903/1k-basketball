// Phaser游戏场景

import Phaser from 'phaser';
import type { GameState, Action, Vec2, GameEvent } from '../game/model';
import { createInitialState, applyAction, canMove } from '../game/engine';
import { SeededRNG } from '../game/rng';
import { chooseAIAction } from '../game/ai';
import * as B from '../game/balance';
import { inBounds, distance } from '../game/geometry';

export class GameScene extends Phaser.Scene {
  private state!: GameState;
  private rng!: SeededRNG;
  private aiEnabled: boolean = false;

  // Graphics
  private courtGraphics!: Phaser.GameObjects.Graphics;
  private p1Sprite!: Phaser.GameObjects.Arc;
  private p2Sprite!: Phaser.GameObjects.Arc;
  private ballIndicator1!: Phaser.GameObjects.Arc;
  private ballIndicator2!: Phaser.GameObjects.Arc;
  private moveRangeCircle!: Phaser.GameObjects.Arc;
  private movePreview!: Phaser.GameObjects.Arc;

  // 动画层
  private animationContainer!: Phaser.GameObjects.Container;

  // 持续效果
  private contestRangeCircle?: Phaser.GameObjects.Arc;
  private shotRangeIndicators: Phaser.GameObjects.Arc[] = [];

  // 移动模式
  private moveMode: boolean = false;

  constructor() {
    super({ key: 'GameScene' });
  }

  create() {
    // 初始化游戏状态
    this.state = createInitialState();
    this.rng = new SeededRNG(Date.now());

    // 创建场地（确保在最底层）
    this.courtGraphics = this.add.graphics();
    this.courtGraphics.setDepth(-1000);
    this.courtGraphics.setVisible(true);
    this.drawCourt();

    console.log('Court graphics created and visible:', this.courtGraphics.visible);

    // 创建玩家精灵（设置深度）
    this.p1Sprite = this.add.circle(0, 0, 15, 0x3f51b5);
    this.p1Sprite.setStrokeStyle(3, 0xffffff);
    this.p1Sprite.setDepth(100);

    this.p2Sprite = this.add.circle(0, 0, 15, 0xf44336);
    this.p2Sprite.setStrokeStyle(3, 0xffffff);
    this.p2Sprite.setDepth(100);

    // 球权指示器
    this.ballIndicator1 = this.add.circle(0, -25, 8, 0xff9800);
    this.ballIndicator1.setStrokeStyle(2, 0xffffff);
    this.ballIndicator1.setDepth(200);

    this.ballIndicator2 = this.add.circle(0, -25, 8, 0xff9800);
    this.ballIndicator2.setStrokeStyle(2, 0xffffff);
    this.ballIndicator2.setDepth(200);

    // 移动范围和预览
    this.moveRangeCircle = this.add.circle(0, 0, 100, 0x00ff00, 0.1);
    this.moveRangeCircle.setStrokeStyle(2, 0x00ff00, 0.5);
    this.moveRangeCircle.setVisible(false);
    this.moveRangeCircle.setDepth(50);

    this.movePreview = this.add.circle(0, 0, 10, 0x00ff00, 0.5);
    this.movePreview.setStrokeStyle(2, 0xffffff);
    this.movePreview.setVisible(false);
    this.movePreview.setDepth(150);

    // 动画容器
    this.animationContainer = this.add.container(0, 0);
    this.animationContainer.setDepth(300);

    // 更新渲染
    this.updateRender();

    // 监听输入
    this.input.on('pointermove', this.onPointerMove, this);
    this.input.on('pointerdown', this.onPointerDown, this);

    // 向外发送初始状态
    this.emitStateUpdate();
  }

  private drawCourt() {
    const g = this.courtGraphics;
    g.clear();

    console.log('Drawing court:', B.COURT_LENGTH * B.RENDER_SCALE, B.COURT_WIDTH * B.RENDER_SCALE);

    // 背景
    g.fillStyle(0x1a472a, 1);
    g.fillRect(0, 0, B.COURT_LENGTH * B.RENDER_SCALE, B.COURT_WIDTH * B.RENDER_SCALE);

    // 边界线
    g.lineStyle(3, 0xffffff, 1);
    g.strokeRect(0, 0, B.COURT_LENGTH * B.RENDER_SCALE, B.COURT_WIDTH * B.RENDER_SCALE);

    // 禁区
    g.lineStyle(2, 0xffffff, 0.8);
    g.strokeRect(
      B.PAINT_RECT.xMin * B.RENDER_SCALE,
      B.PAINT_RECT.yMin * B.RENDER_SCALE,
      (B.PAINT_RECT.xMax - B.PAINT_RECT.xMin) * B.RENDER_SCALE,
      (B.PAINT_RECT.yMax - B.PAINT_RECT.yMin) * B.RENDER_SCALE
    );

    // 受限区
    g.lineStyle(2, 0xff0000, 0.6);
    g.strokeCircle(
      B.HOOP_POS.x * B.RENDER_SCALE,
      B.HOOP_POS.y * B.RENDER_SCALE,
      B.RESTRICTED_RADIUS * B.RENDER_SCALE
    );

    // 三分线（半圆弧）
    g.lineStyle(2, 0xffff00, 0.7);
    g.beginPath();
    g.arc(
      B.HOOP_POS.x * B.RENDER_SCALE,
      B.HOOP_POS.y * B.RENDER_SCALE,
      B.THREE_POINT_RADIUS * B.RENDER_SCALE,
      -Math.PI / 2,
      Math.PI / 2,
      false
    );
    g.strokePath();

    // 篮筐
    g.fillStyle(0xff6600, 1);
    g.fillCircle(B.HOOP_POS.x * B.RENDER_SCALE, B.HOOP_POS.y * B.RENDER_SCALE, 8);
    g.lineStyle(2, 0xffffff, 1);
    g.strokeCircle(B.HOOP_POS.x * B.RENDER_SCALE, B.HOOP_POS.y * B.RENDER_SCALE, 8);
  }

  private toScreen(pos: Vec2): Vec2 {
    return {
      x: pos.x * B.RENDER_SCALE,
      y: pos.y * B.RENDER_SCALE,
    };
  }

  private toWorld(screenPos: Vec2): Vec2 {
    return {
      x: screenPos.x / B.RENDER_SCALE,
      y: screenPos.y / B.RENDER_SCALE,
    };
  }

  private updateRender(skipPositionUpdate = false) {
    // 获取屏幕坐标
    const p1Screen = this.toScreen(this.state.p1Pos);
    const p2Screen = this.toScreen(this.state.p2Pos);

    // 更新玩家位置（如果不跳过）
    if (!skipPositionUpdate) {
      this.p1Sprite.setPosition(p1Screen.x, p1Screen.y);
      this.p2Sprite.setPosition(p2Screen.x, p2Screen.y);
    }

    // 更新防守范围圈位置
    if (this.contestRangeCircle && this.state.contestStanceOwner) {
      const defenderPos = this.toScreen(
        this.state.contestStanceOwner === 'P1' ? this.state.p1Pos : this.state.p2Pos
      );
      this.contestRangeCircle.setPosition(defenderPos.x, defenderPos.y);
    }

    // 更新球权指示器（带动画）
    this.ballIndicator1.setPosition(p1Screen.x, p1Screen.y - 25);
    const p1HasBall = this.state.ballOwner === 'P1';
    if (p1HasBall !== this.ballIndicator1.visible) {
      this.ballIndicator1.setVisible(p1HasBall);
      if (p1HasBall) {
        this.ballIndicator1.setScale(0);
        this.tweens.add({
          targets: this.ballIndicator1,
          scale: 1,
          duration: 200,
          ease: 'Back.easeOut',
        });
      }
    }

    this.ballIndicator2.setPosition(p2Screen.x, p2Screen.y - 25);
    const p2HasBall = this.state.ballOwner === 'P2';
    if (p2HasBall !== this.ballIndicator2.visible) {
      this.ballIndicator2.setVisible(p2HasBall);
      if (p2HasBall) {
        this.ballIndicator2.setScale(0);
        this.tweens.add({
          targets: this.ballIndicator2,
          scale: 1,
          duration: 200,
          ease: 'Back.easeOut',
        });
      }
    }

    // 更新回合高亮（带脉动效果）
    if (this.state.turn === 'P1') {
      this.p1Sprite.setStrokeStyle(4, 0xffff00);
      this.p2Sprite.setStrokeStyle(3, 0xffffff);

      // 脉动效果
      this.tweens.add({
        targets: this.p1Sprite,
        scale: { from: 1, to: 1.1 },
        duration: 300,
        yoyo: true,
      });
    } else {
      this.p1Sprite.setStrokeStyle(3, 0xffffff);
      this.p2Sprite.setStrokeStyle(4, 0xffff00);

      // 脉动效果
      this.tweens.add({
        targets: this.p2Sprite,
        scale: { from: 1, to: 1.1 },
        duration: 300,
        yoyo: true,
      });
    }

    // 显示投篮距离圈（仅当持球时）
    this.updateShotRangeIndicators();
  }

  // 更新投篮距离指示器
  private updateShotRangeIndicators() {
    // 清除旧的指示器
    this.shotRangeIndicators.forEach(circle => circle.destroy());
    this.shotRangeIndicators = [];

    // 只在P1持球时显示
    if (this.state.ballOwner === 'P1' && this.state.turn === 'P1') {
      const hoopScreen = this.toScreen(B.HOOP_POS);

      // 三分线圈（黄色）
      const threePointCircle = this.add.circle(
        hoopScreen.x,
        hoopScreen.y,
        B.THREE_POINT_RADIUS * B.RENDER_SCALE,
        0xffff00,
        0
      );
      threePointCircle.setStrokeStyle(2, 0xffff00, 0.3);
      threePointCircle.setDepth(10);
      this.shotRangeIndicators.push(threePointCircle);

      // 中距离圈（绿色）
      const midRangeCircle = this.add.circle(
        hoopScreen.x,
        hoopScreen.y,
        4.0 * B.RENDER_SCALE,
        0x00ff00,
        0
      );
      midRangeCircle.setStrokeStyle(2, 0x00ff00, 0.3);
      midRangeCircle.setDepth(10);
      this.shotRangeIndicators.push(midRangeCircle);

      // 近距离圈（白色）
      const closeRangeCircle = this.add.circle(
        hoopScreen.x,
        hoopScreen.y,
        2.0 * B.RENDER_SCALE,
        0xffffff,
        0
      );
      closeRangeCircle.setStrokeStyle(2, 0xffffff, 0.3);
      closeRangeCircle.setDepth(10);
      this.shotRangeIndicators.push(closeRangeCircle);

      // 脉动效果
      this.shotRangeIndicators.forEach(circle => {
        this.tweens.add({
          targets: circle,
          alpha: { from: 0.3, to: 0.6 },
          duration: 1000,
          yoyo: true,
          repeat: -1,
        });
      });
    }
  }

  private emitStateUpdate() {
    // 发送状态给外部UI
    window.dispatchEvent(new CustomEvent('game-state-update', { detail: this.state }));
  }

  private onPointerMove(pointer: Phaser.Input.Pointer) {
    if (!this.moveMode) return;

    const worldPos = this.toWorld({ x: pointer.x, y: pointer.y });

    if (inBounds(worldPos)) {
      const screenPos = this.toScreen(worldPos);
      this.movePreview.setPosition(screenPos.x, screenPos.y);
      this.movePreview.setVisible(true);

      // 改变颜色表示是否合法
      if (canMove(this.state, worldPos)) {
        this.movePreview.setFillStyle(0x00ff00, 0.5);
      } else {
        this.movePreview.setFillStyle(0xff0000, 0.5);
      }
    } else {
      this.movePreview.setVisible(false);
    }
  }

  private onPointerDown(pointer: Phaser.Input.Pointer) {
    if (!this.moveMode) return;

    const worldPos = this.toWorld({ x: pointer.x, y: pointer.y });

    if (canMove(this.state, worldPos)) {
      this.executeAction({ type: 'MOVE', target: worldPos });
      this.exitMoveMode();
    }
  }

  // 公共接口：进入移动模式
  public enterMoveMode() {
    console.log('Entering move mode');
    if (this.state.gameOver) {
      console.log('Game is over, cannot move');
      return;
    }

    this.moveMode = true;

    const currentPlayer = this.state.turn;
    const playerPos = currentPlayer === 'P1' ? this.state.p1Pos : this.state.p2Pos;
    const playerStats = currentPlayer === 'P1' ? this.state.p1 : this.state.p2;

    // 计算有效速度
    const fatigue = Math.max(0, Math.min(0.8, 1 - playerStats.stamina / playerStats.staminaMax));
    const effectiveSpeed = playerStats.speed * (1 - B.FATIGUE_SPEED_PENALTY * fatigue);

    const screenPos = this.toScreen(playerPos);
    this.moveRangeCircle.setPosition(screenPos.x, screenPos.y);
    this.moveRangeCircle.setRadius(effectiveSpeed * B.RENDER_SCALE);
    this.moveRangeCircle.setVisible(true);
  }

  // 公共接口：退出移动模式
  public exitMoveMode() {
    this.moveMode = false;
    this.moveRangeCircle.setVisible(false);
    this.movePreview.setVisible(false);
  }

  // 清除投篮指示器
  private clearShotIndicators() {
    this.shotRangeIndicators.forEach(circle => circle.destroy());
    this.shotRangeIndicators = [];
  }

  // 公共接口：执行动作
  public executeAction(action: Action) {
    if (this.state.gameOver) return;

    // 保存旧状态（深拷贝位置信息）
    const oldState = {
      p1Pos: { ...this.state.p1Pos },
      p2Pos: { ...this.state.p2Pos },
      ballOwner: this.state.ballOwner,
      turn: this.state.turn,
    };

    console.log('执行动作前 - P1位置:', oldState.p1Pos, 'P2位置:', oldState.p2Pos);

    const result = applyAction(this.state, action, this.rng);
    this.state = result.state;

    console.log('执行动作后 - P1位置:', this.state.p1Pos, 'P2位置:', this.state.p2Pos);

    // 检查是否有移动事件
    const hasMoveEvent = result.events.some(e => e.type === 'MOVE');

    // 播放事件动画（传入旧状态）
    this.playEventAnimations(result.events, oldState);

    // 如果有移动事件或投篮事件，延迟更新渲染（让动画完成）
    const hasShotEvent = result.events.some(e => e.type === 'SHOT_MADE' || e.type === 'SHOT_MISSED');

    if (hasMoveEvent || hasShotEvent) {
      this.time.delayedCall(hasShotEvent ? 800 : 350, () => {
        this.updateRender(false);
        this.emitStateUpdate();
      });
    } else {
      this.updateRender(false);
      this.emitStateUpdate();
    }

    // 如果开启AI且现在轮到P2
    if (this.aiEnabled && this.state.turn === 'P2' && !this.state.gameOver) {
      this.time.delayedCall(hasMoveEvent ? 1000 : 800, () => {
        this.executeAITurn();
      });
    }
  }

  // 播放事件动画
  private playEventAnimations(events: GameEvent[], oldState: { p1Pos: Vec2; p2Pos: Vec2; ballOwner: string; turn: string }) {
    // 清除旧的防守范围圈
    if (this.contestRangeCircle) {
      this.contestRangeCircle.destroy();
      this.contestRangeCircle = undefined;
    }

    // 清除投篮指示器
    this.clearShotIndicators();

    for (const event of events) {
      switch (event.type) {
        case 'MOVE':
          this.animateMove(event.player, event.from, event.to);
          break;
        case 'STEAL_SUCCESS':
          this.animateStealSuccess(event.stealer);
          break;
        case 'STEAL_FAIL':
          this.animateStealFail(event.attacker);
          break;
        case 'CONTEST':
          this.animateContest(event.player);
          break;
        case 'SHOT_MADE':
          this.animateShot(event.shooter, true, event.points, oldState);
          break;
        case 'SHOT_MISSED':
          this.animateShot(event.shooter, false, 0, oldState);
          break;
        case 'BLOCK':
          this.animateBlock(event.blocker);
          break;
        case 'REBOUND':
          this.animateRebound(event.rebounder, event.ballPos);
          break;
        case 'POST_UP':
          this.animatePostUp(event.player);
          break;
      }
    }
  }

  // 移动动画
  private animateMove(player: string, from: Vec2, to: Vec2) {
    const sprite = player === 'P1' ? this.p1Sprite : this.p2Sprite;
    const ballIndicator = player === 'P1' ? this.ballIndicator1 : this.ballIndicator2;
    const fromScreen = this.toScreen(from);
    const toScreen = this.toScreen(to);
    const color = player === 'P1' ? 0x3f51b5 : 0xf44336;

    // 起点爆发效果
    const startBurst = this.add.circle(fromScreen.x, fromScreen.y, 20, color, 0.4);
    this.tweens.add({
      targets: startBurst,
      scale: 2.5,
      alpha: 0,
      duration: 300,
      ease: 'Power3',
      onComplete: () => startBurst.destroy(),
    });

    // 主移动动画（带缩放效果）
    this.tweens.add({
      targets: sprite,
      x: toScreen.x,
      y: toScreen.y,
      scale: { from: 1.2, to: 1 },
      duration: 300,
      ease: 'Power2',
    });

    // 球权指示器跟随
    this.tweens.add({
      targets: ballIndicator,
      x: toScreen.x,
      y: toScreen.y - 25,
      duration: 300,
      ease: 'Power2',
    });

    // 移动轨迹粒子效果（更多粒子）
    const numParticles = 8;
    for (let i = 0; i < numParticles; i++) {
      this.time.delayedCall(i * 40, () => {
        const progress = i / numParticles;
        const x = fromScreen.x + (toScreen.x - fromScreen.x) * progress;
        const y = fromScreen.y + (toScreen.y - fromScreen.y) * progress;

        const particle = this.add.circle(x, y, 6, color, 0.6);
        this.tweens.add({
          targets: particle,
          alpha: 0,
          scale: 2,
          duration: 400,
          ease: 'Power2',
          onComplete: () => particle.destroy(),
        });
      });
    }

    // 目标点冲击波
    const wave = this.add.circle(toScreen.x, toScreen.y, 15, color, 0);
    wave.setStrokeStyle(4, color, 0.8);
    this.tweens.add({
      targets: wave,
      scale: 3,
      alpha: 0,
      duration: 400,
      ease: 'Power2',
      onComplete: () => wave.destroy(),
    });

    // 移动箭头指示
    const arrow = this.add.triangle(
      (fromScreen.x + toScreen.x) / 2,
      (fromScreen.y + toScreen.y) / 2 - 20,
      0, 0,
      -10, 15,
      10, 15,
      color,
      0.6
    );
    const angle = Math.atan2(toScreen.y - fromScreen.y, toScreen.x - fromScreen.x);
    arrow.setRotation(angle + Math.PI / 2);

    this.tweens.add({
      targets: arrow,
      alpha: 0,
      y: arrow.y + 20,
      duration: 300,
      ease: 'Power2',
      onComplete: () => arrow.destroy(),
    });
  }

  // 抢断成功动画
  private animateStealSuccess(stealer: string) {
    const pos = this.toScreen(stealer === 'P1' ? this.state.p1Pos : this.state.p2Pos);

    // 闪光效果
    const flash = this.add.circle(pos.x, pos.y, 30, 0x00ff00, 0.8);
    this.tweens.add({
      targets: flash,
      scale: 2.5,
      alpha: 0,
      duration: 400,
      ease: 'Power2',
      onComplete: () => flash.destroy(),
    });

    // 文字提示
    const text = this.add.text(pos.x, pos.y - 40, '抢断成功!', {
      fontSize: '20px',
      color: '#00ff00',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.tweens.add({
      targets: text,
      y: pos.y - 80,
      alpha: 0,
      duration: 800,
      ease: 'Power2',
      onComplete: () => text.destroy(),
    });
  }

  // 抢断失败动画
  private animateStealFail(attacker: string) {
    const pos = this.toScreen(attacker === 'P1' ? this.state.p1Pos : this.state.p2Pos);

    // 失败标记
    const cross = this.add.circle(pos.x, pos.y, 20, 0xff0000, 0.5);
    this.tweens.add({
      targets: cross,
      scale: 1.5,
      alpha: 0,
      duration: 400,
      onComplete: () => cross.destroy(),
    });
  }

  // 干扰姿态动画
  private animateContest(player: string) {
    const pos = this.toScreen(player === 'P1' ? this.state.p1Pos : this.state.p2Pos);

    // 多层防守圈
    for (let i = 0; i < 3; i++) {
      this.time.delayedCall(i * 100, () => {
        const circle = this.add.circle(pos.x, pos.y, 30 + i * 20, 0xffa500, 0);
        circle.setStrokeStyle(3 - i, 0xffa500);

        this.tweens.add({
          targets: circle,
          scale: 1.5,
          alpha: { from: 0.7, to: 0 },
          duration: 600,
          ease: 'Power2',
          onComplete: () => circle.destroy(),
        });
      });
    }

    // 文字提示
    const text = this.add.text(pos.x, pos.y + 40, '防守!', {
      fontSize: '18px',
      color: '#ffa500',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.tweens.add({
      targets: text,
      y: pos.y + 60,
      alpha: 0,
      duration: 800,
      ease: 'Power2',
      onComplete: () => text.destroy(),
    });

    // 防守者周围的警戒范围可视化（持续显示）
    if (this.state.contestStanceOwner === player) {
      const rangeCircle = this.add.circle(pos.x, pos.y, 120, 0xffa500, 0.1);
      rangeCircle.setStrokeStyle(2, 0xffa500, 0.5);

      // 脉动效果
      this.tweens.add({
        targets: rangeCircle,
        scale: { from: 0.95, to: 1.05 },
        duration: 1000,
        yoyo: true,
        repeat: -1,
      });

      // 存储引用以便后续清除
      (this as any).contestRangeCircle = rangeCircle;
    }
  }

  // 投篮动画
  private animateShot(shooter: string, made: boolean, points: number, oldState: { p1Pos: Vec2; p2Pos: Vec2 }) {
    // 使用投篮前的位置（旧状态）
    const shooterWorldPos = shooter === 'P1' ? oldState.p1Pos : oldState.p2Pos;
    const shooterPos = this.toScreen(shooterWorldPos);
    const hoopPos = this.toScreen(B.HOOP_POS);

    console.log(`投篮动画 - 玩家: ${shooter}, 世界坐标:`, shooterWorldPos, '屏幕坐标:', shooterPos);

    // 计算投篮信息
    const shotDist = distance(shooterWorldPos, B.HOOP_POS);
    const isThree = shotDist >= B.THREE_POINT_RADIUS;

    // 显示投篮信息
    const infoText = this.add.text(
      shooterPos.x,
      shooterPos.y - 50,
      `${isThree ? '三分!' : '两分'} ${shotDist.toFixed(1)}m`,
      {
        fontSize: '16px',
        color: isThree ? '#ffff00' : '#ffffff',
        fontStyle: 'bold',
        backgroundColor: '#000000',
        padding: { x: 6, y: 4 },
      }
    ).setOrigin(0.5);

    this.tweens.add({
      targets: infoText,
      alpha: 0,
      y: shooterPos.y - 80,
      duration: 800,
      ease: 'Power2',
      onComplete: () => infoText.destroy(),
    });

    // 投篮准备动画（玩家闪烁）
    const shooterSprite = shooter === 'P1' ? this.p1Sprite : this.p2Sprite;
    this.tweens.add({
      targets: shooterSprite,
      scale: { from: 1, to: 1.3 },
      duration: 150,
      yoyo: true,
      ease: 'Power2',
    });

    // 篮球
    const ball = this.add.circle(shooterPos.x, shooterPos.y, 8, 0xff6600);
    ball.setStrokeStyle(2, 0x000000);
    ball.setDepth(500);

    // 计算抛物线路径（距离越远，弧线越高）
    const duration = 600 + shotDist * 20; // 远距离飞行时间更长
    const midX = (shooterPos.x + hoopPos.x) / 2;
    const arcHeight = 100 + shotDist * 8; // 远距离弧线更高
    const midY = Math.min(shooterPos.y, hoopPos.y) - arcHeight;

    // 投篮轨迹
    this.tweens.add({
      targets: ball,
      x: hoopPos.x,
      y: hoopPos.y,
      duration: duration,
      ease: 'Quad.easeInOut',
      onUpdate: (tween) => {
        const t = tween.progress;
        // 贝塞尔曲线模拟抛物线
        const x = (1 - t) * (1 - t) * shooterPos.x + 2 * (1 - t) * t * midX + t * t * hoopPos.x;
        const y = (1 - t) * (1 - t) * shooterPos.y + 2 * (1 - t) * t * midY + t * t * hoopPos.y;
        ball.setPosition(x, y);
      },
      onComplete: () => {
        if (made) {
          // 命中效果
          const splash = this.add.circle(hoopPos.x, hoopPos.y, 20, 0xffff00, 0.8);
          this.tweens.add({
            targets: splash,
            scale: 2,
            alpha: 0,
            duration: 300,
            onComplete: () => splash.destroy(),
          });

          // 得分文字
          const scoreText = this.add.text(hoopPos.x, hoopPos.y - 30, `+${points}`, {
            fontSize: '32px',
            color: '#ffff00',
            fontStyle: 'bold',
          }).setOrigin(0.5);

          this.tweens.add({
            targets: scoreText,
            y: hoopPos.y - 70,
            alpha: 0,
            duration: 1000,
            ease: 'Power2',
            onComplete: () => scoreText.destroy(),
          });
        } else {
          // 打铁效果
          const miss = this.add.circle(hoopPos.x + 20, hoopPos.y - 20, 10, 0x888888, 0.6);
          this.tweens.add({
            targets: miss,
            y: hoopPos.y + 30,
            alpha: 0,
            duration: 300,
            ease: 'Bounce',
            onComplete: () => miss.destroy(),
          });
        }
        ball.destroy();
      },
    });
  }

  // 盖帽动画
  private animateBlock(blocker: string) {
    const pos = this.toScreen(blocker === 'P1' ? this.state.p1Pos : this.state.p2Pos);

    // 盖帽标记
    const block = this.add.circle(pos.x, pos.y - 30, 25, 0xff0000, 0.7);
    this.tweens.add({
      targets: block,
      scale: 2,
      alpha: 0,
      duration: 500,
      ease: 'Power3',
      onComplete: () => block.destroy(),
    });

    // 文字
    const text = this.add.text(pos.x, pos.y - 50, '盖帽!', {
      fontSize: '24px',
      color: '#ff0000',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.tweens.add({
      targets: text,
      y: pos.y - 90,
      alpha: 0,
      duration: 800,
      onComplete: () => text.destroy(),
    });
  }

  // 篮板动画
  private animateRebound(rebounder: string, ballPos: Vec2) {
    const p1Pos = this.toScreen(this.state.p1Pos);
    const p2Pos = this.toScreen(this.state.p2Pos);
    const hoopPos = this.toScreen(B.HOOP_POS);
    // 使用旧位置（篮板前的位置）
    const oldP1Pos = p1Pos;
    const oldP2Pos = p2Pos;

    const ballScreenPos = this.toScreen(ballPos); // 使用引擎计算的球位置
    const winnerFinalPos = ballScreenPos; // 获胜者最终移动到球的位置
    const loserPos = this.toScreen(rebounder === 'P1' ? this.state.p2Pos : this.state.p1Pos);
    const winner = rebounder;
    const loser = rebounder === 'P1' ? 'P2' : 'P1';

    // 第一阶段：篮球从篮筐掉落/弹出
    const ball = this.add.circle(hoopPos.x, hoopPos.y, 8, 0xff6600);
    ball.setStrokeStyle(2, 0x000000);
    ball.setDepth(500);

    // 球弹到计算好的位置
    const bounceX = ballScreenPos.x;
    const bounceY = ballScreenPos.y;

    // 球弹出动画
    this.tweens.add({
      targets: ball,
      x: bounceX,
      y: bounceY,
      duration: 300,
      ease: 'Bounce.easeOut',
    });

    // 第二阶段：两个玩家都向球移动（争抢）
    const p1Sprite = this.p1Sprite;
    const p2Sprite = this.p2Sprite;

    // 显示争抢箭头
    const arrow1 = this.add.triangle(
      p1Pos.x, p1Pos.y - 30,
      0, -10, -8, 5, 8, 5,
      0x3f51b5, 0.7
    );
    arrow1.setDepth(300);

    const arrow2 = this.add.triangle(
      p2Pos.x, p2Pos.y - 30,
      0, -10, -8, 5, 8, 5,
      0xf44336, 0.7
    );
    arrow2.setDepth(300);

    // 箭头指向球
    const angle1 = Math.atan2(bounceY - p1Pos.y, bounceX - p1Pos.x);
    const angle2 = Math.atan2(bounceY - p2Pos.y, bounceX - p2Pos.x);
    arrow1.setRotation(angle1 + Math.PI / 2);
    arrow2.setRotation(angle2 + Math.PI / 2);

    // 箭头跳跃动画
    this.tweens.add({
      targets: [arrow1, arrow2],
      y: '-=15',
      duration: 200,
      yoyo: true,
      repeat: 2,
      onComplete: () => {
        arrow1.destroy();
        arrow2.destroy();
      }
    });

    // 玩家轻微移动（争抢动作）
    this.tweens.add({
      targets: p1Sprite,
      scale: { from: 1, to: 1.2 },
      duration: 200,
      yoyo: true,
      repeat: 2,
    });

    this.tweens.add({
      targets: p2Sprite,
      scale: { from: 1, to: 1.2 },
      duration: 200,
      yoyo: true,
      repeat: 2,
    });

    // 第三阶段：获胜者抢到球
    this.time.delayedCall(600, () => {
      // 获胜者精灵移动到球的位置
      const winnerSprite = winner === 'P1' ? this.p1Sprite : this.p2Sprite;
      const winnerBallIndicator = winner === 'P1' ? this.ballIndicator1 : this.ballIndicator2;

      this.tweens.add({
        targets: winnerSprite,
        x: ballScreenPos.x,
        y: ballScreenPos.y,
        duration: 300,
        ease: 'Power2',
      });

      this.tweens.add({
        targets: winnerBallIndicator,
        x: ballScreenPos.x,
        y: ballScreenPos.y - 25,
        duration: 300,
        ease: 'Power2',
      });

      // 球被抓住（消失）
      this.time.delayedCall(300, () => {
        ball.destroy();

        // 获胜者爆发效果
        for (let i = 0; i < 8; i++) {
          const angle = (Math.PI * 2 * i) / 8;
          const particle = this.add.circle(
            ballScreenPos.x,
            ballScreenPos.y,
            4,
            0x00ffff,
            0.8
          );
          particle.setDepth(400);

          this.tweens.add({
            targets: particle,
            x: ballScreenPos.x + Math.cos(angle) * 50,
            y: ballScreenPos.y + Math.sin(angle) * 50,
            alpha: 0,
            duration: 400,
            ease: 'Power2',
            onComplete: () => particle.destroy(),
          });
        }

        // 获胜者闪光
        const flash = this.add.circle(ballScreenPos.x, ballScreenPos.y, 40, 0x00ffff, 0.6);
        flash.setDepth(350);
        this.tweens.add({
          targets: flash,
          scale: 2,
          alpha: 0,
          duration: 400,
          onComplete: () => flash.destroy(),
        });

        // 获胜者文字
        const text = this.add.text(ballScreenPos.x, ballScreenPos.y - 50, '抢到篮板!', {
          fontSize: '20px',
          color: '#00ffff',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 3,
        }).setOrigin(0.5).setDepth(500);

        this.tweens.add({
          targets: text,
          y: ballScreenPos.y - 90,
          alpha: 0,
          duration: 1000,
          ease: 'Power2',
          onComplete: () => text.destroy(),
        });

        // 失败者失望动作
        const loserSprite = loser === 'P1' ? p1Sprite : p2Sprite;
        this.tweens.add({
          targets: loserSprite,
          alpha: { from: 1, to: 0.5 },
          duration: 200,
          yoyo: true,
        });

        // 失败者头顶 X
        const failMark = this.add.text(loserPos.x, loserPos.y - 40, '✗', {
          fontSize: '24px',
          color: '#888888',
          fontStyle: 'bold',
        }).setOrigin(0.5).setDepth(400);

        this.tweens.add({
          targets: failMark,
          alpha: 0,
          duration: 600,
          delay: 200,
          onComplete: () => failMark.destroy(),
        });
      });
    });
  }

  // 背身动画
  private animatePostUp(player: string) {
    const pos = this.toScreen(player === 'P1' ? this.state.p1Pos : this.state.p2Pos);

    // 力量波纹
    for (let i = 0; i < 3; i++) {
      this.time.delayedCall(i * 150, () => {
        const wave = this.add.circle(pos.x, pos.y, 20, 0xff00ff, 0.4);
        this.tweens.add({
          targets: wave,
          scale: 2,
          alpha: 0,
          duration: 400,
          onComplete: () => wave.destroy(),
        });
      });
    }

    // 文字
    const text = this.add.text(pos.x, pos.y + 40, '背身!', {
      fontSize: '16px',
      color: '#ff00ff',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.tweens.add({
      targets: text,
      alpha: 0,
      duration: 1000,
      delay: 300,
      onComplete: () => text.destroy(),
    });
  }

  // AI回合
  private executeAITurn() {
    if (this.state.turn !== 'P2' || this.state.gameOver) return;

    const action = chooseAIAction(this.state, 'P2');
    this.executeAction(action);
  }

  // 公共接口：重启游戏
  public restart() {
    this.state = createInitialState();
    this.rng = new SeededRNG(Date.now());
    this.updateRender();
    this.emitStateUpdate();
    this.exitMoveMode();
  }

  // 公共接口：设置AI
  public setAIEnabled(enabled: boolean) {
    this.aiEnabled = enabled;

    // 如果启用AI且当前是P2回合，立即执行
    if (enabled && this.state.turn === 'P2' && !this.state.gameOver) {
      this.time.delayedCall(500, () => {
        this.executeAITurn();
      });
    }
  }
}
