export function refundFee(channel, amountCents) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) throw new Error("invalid amount");
  if (channel === "cash") return 0;
  if (channel === "card") return 125;
  throw new Error("unsupported channel");
}
