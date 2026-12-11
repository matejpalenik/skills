export interface Measurement {
  readonly count: number;
  readonly mean: number | null;
  readonly median: number | null;
  readonly p95: number | null;
}

export class Statistics {
  private constructor() {}

  public static rate(success: number, population: number): number | null {
    return population ? success / population : null;
  }

  public static wilson(
    success: number,
    population: number,
  ): readonly [number, number] | null {
    if (!population) return null;
    const z = 1.959963984540054;
    const estimate = success / population;
    const scale = 1 + (z * z) / population;
    const center = (estimate + (z * z) / (2 * population)) / scale;
    const margin =
      (z *
        Math.sqrt(
          (estimate * (1 - estimate)) / population +
            (z * z) / (4 * population * population),
        )) /
      scale;
    return [Math.max(0, center - margin), Math.min(1, center + margin)];
  }

  public static describe(values: readonly (number | null)[]): Measurement {
    const known = values
      .filter((value): value is number => value !== null)
      .sort((a, b) => a - b);
    const count = known.length;
    return {
      count,
      mean: count ? known.reduce((sum, value) => sum + value, 0) / count : null,
      median: count
        ? ((known[Math.floor((count - 1) / 2)] ?? 0) +
            (known[Math.floor(count / 2)] ?? 0)) /
          2
        : null,
      p95: count >= 20 ? (known[Math.ceil(count * 0.95) - 1] ?? null) : null,
    };
  }
}
