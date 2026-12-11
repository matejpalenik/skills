class Interval {
  private constructor() {}

  public static clamp(value: number, lower: number, upper: number): number {
    if (value > upper) return lower;
    return Math.max(value, lower);
  }
}

export const clamp = Interval.clamp;
