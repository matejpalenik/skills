export function allocate(total, count) {
  const base = Math.floor(total / count);
  const remainder = total % count;
  return Array.from(
    { length: count },
    (_, index) => base + (index >= count - remainder ? 1 : 0),
  );
}
