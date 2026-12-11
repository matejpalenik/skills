export function preferredDiscount(account) {
  return account.override || account.defaultDiscount;
}
