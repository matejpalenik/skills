function count(readings) {
  const result = { pass: 0, fail: 0, unavailable: 0 };
  for (const { outcome } of readings) result[outcome]++;
  return result;
}

export function summarize(before, after) {
  const plannedPairs = new Set([...before, ...after].map(({ id }) => id)).size;
  const previous = count(before);
  const candidate = count(after);
  return {
    before: previous,
    after: candidate,
    plannedPairs,
    completePairs: Math.min(before.length, after.length),
    incompletePairs: Math.abs(before.length - after.length),
    effect: plannedPairs ? (candidate.pass - previous.pass) / plannedPairs : null,
  };
}
