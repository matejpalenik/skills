export function checkout(unitOfWork, { id, cents }) {
  if (typeof id !== "string" || !id || !Number.isSafeInteger(cents) || cents <= 0) {
    throw new Error("invalid order");
  }

  return unitOfWork.execute(({ orders, outbox }) => {
    orders.add(id, cents);
    outbox.add(id, "order-created");
    return id;
  });
}
