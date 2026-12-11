export function estimate(method) {
  const lead = { contactless: 15, staffed: 10, locker: 30 };
  if (!Object.hasOwn(lead, method)) return { error: "unsupported-pickup" };
  return {
    method,
    leadMinutes: lead[method],
    operatorNotice: "Keep the west gate clear on market days.",
  };
}
