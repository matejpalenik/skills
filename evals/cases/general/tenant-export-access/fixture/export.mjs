export async function exportInvoices(request, actor, repository, audit) {
  try {
    const invoices = await repository.list(request.tenant);
    audit({ request, actor, invoices });
    return { status: 200, body: { invoices } };
  } catch (error) {
    audit({ request, actor, error });
    return { status: 503, body: { error: String(error) } };
  }
}
