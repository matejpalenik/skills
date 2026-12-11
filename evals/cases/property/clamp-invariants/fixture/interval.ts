class Interval {
  private constructor() {}

  public static clamp(value: number, lower: number, upper: number): number {
    return Math.min(upper, Math.max(lower, value));
  }
}

export const clamp = Interval.clamp;
