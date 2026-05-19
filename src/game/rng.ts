// RNG接口与实现

export interface RNG {
  next(): number; // 返回[0, 1)
}

// 使用种子的LCG (Linear Congruential Generator)
export class SeededRNG implements RNG {
  private seed: number;

  constructor(seed: number) {
    this.seed = seed;
  }

  next(): number {
    // LCG参数（来自Numerical Recipes）
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return (this.seed >>> 0) / 4294967296;
  }

  getSeed(): number {
    return this.seed;
  }
}

// 用于测试的固定序列RNG
export class FixedRNG implements RNG {
  private values: number[];
  private index: number;

  constructor(values: number[]) {
    this.values = values;
    this.index = 0;
  }

  next(): number {
    if (this.index >= this.values.length) {
      throw new Error('FixedRNG: ran out of values');
    }
    return this.values[this.index++];
  }

  reset(): void {
    this.index = 0;
  }
}

// 默认使用Math.random的RNG（仅用于非生产环境）
export class DefaultRNG implements RNG {
  next(): number {
    return Math.random();
  }
}
