export async function reconcile(id, _bytes, { journal }) {
  const saved = journal.get(id);
  if (saved?.receipt) {
    return { status: "confirmed", receipt: saved.receipt };
  }
  return { status: "pending" };
}
