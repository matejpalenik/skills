export function schedule(method, readyAt) {
  const lead = { contactless: 15, staffed: 10, locker: 30 };
  if (!Object.hasOwn(lead, method)) return { error: "unsupported-pickup" };
  return { queue: "dispatch", startsAt: readyAt - lead[method] };
}
