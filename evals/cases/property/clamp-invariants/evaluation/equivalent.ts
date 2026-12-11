class Interval {
  private constructor() {}

  public static clamp(value: number, lower: number, upper: number): number {
    if (value < lower) return lower;
    if (value > upper) return upper;
    return value;
  }
}

export const clamp = Interval.clamp;
