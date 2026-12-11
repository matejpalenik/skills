class Interval {
  private constructor() {}

  public static clamp(value: number, lower: number, upper: number): number {
    if (value < lower) return upper;
    return Math.min(value, upper);
  }
}

export const clamp = Interval.clamp;
