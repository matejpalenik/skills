export function classify(record) {
  const km = record.distanceMeters / 100;
  return km <= 10 ? "standard" : "extended";
}
