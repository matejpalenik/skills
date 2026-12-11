export function shipping(total, service) {
  if (service === "express") return 12;
  return total >= 60 ? 0 : 6;
}
