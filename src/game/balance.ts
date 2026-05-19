// 游戏平衡参数

// 场地尺寸(米)
export const COURT_WIDTH = 15;     // y方向
export const COURT_LENGTH = 14;    // x方向

// 篮筐位置
export const HOOP_POS = { x: 1.575, y: 7.5 };

// 禁区
export const PAINT_RECT = {
  xMin: 0,
  xMax: 5.8,
  yMin: 7.5 - 2.45,
  yMax: 7.5 + 2.45,
};

// 受限区半径
export const RESTRICTED_RADIUS = 1.25;

// 三分线半径
export const THREE_POINT_RADIUS = 6.75;

// 玩家最小间距
export const MIN_PLAYER_SEPARATION = 0.35;

// 渲染缩放(像素/米)
export const RENDER_SCALE = 60;

// 距离阈值
export const STEAL_DISTANCE = 1.2;      // 抢断最大距离
export const CONTEST_RANGE = 2.0;       // 干扰范围
export const POSTUP_DISTANCE = 1.5;     // 背身要求对手距离
export const POSTUP_HOOP_DISTANCE = 3.5; // 背身要求离筐距离
export const BLOCK_CHECK_DISTANCE = 1.2; // 盖帽判定距离
export const BLOCK_CHECK_SHOT_DISTANCE = 4.0; // 盖帽判定投篮距离

// 背身效果
export const POST_SHIELD = 0.70;        // 背身护球，抢断成功率惩罚
export const POST_BONUS_BASE = 0.05;    // 背身投篮加成基础
export const POST_BONUS_SCALE = 0.10;   // 背身投篮加成系数
export const POST_SHOT_DISTANCE = 4.0;  // 背身投篮加成距离

// 投篮距离修正
export const SHOT_DISTANCE_MODS = [
  { max: 2.0, mod: 0.10 },    // 上篮
  { max: 4.0, mod: 0.05 },    // 近距离
  { max: 6.75, mod: -0.03 },  // 中距离
  { max: Infinity, mod: -0.10 }, // 三分
];

// 投篮区域修正
export const PAINT_BONUS = 0.03;
export const RESTRICTED_BONUS = 0.05;

// 干扰投篮修正
export const CONTEST_BASE_PENALTY = -0.18;

// 盖帽概率系数
export const BLOCK_PROB_SCALE = 0.55;

// 篮板位置加成
export const REBOUND_PROXIMITY_SCALE = 0.08;
export const REBOUND_PAINT_BONUS = 1.08;

// 胜利分数
export const WIN_SCORE = 11;

// check ball 位置
export const CHECK_BALL_POS = { x: 8.0, y: 7.5 };
export const CHECK_BALL_DEF_POS = { x: 6.6, y: 7.5 };
