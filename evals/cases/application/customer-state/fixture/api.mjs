export function createApi() {
  let total = 0;
  return async (request) => {
    const owner = request.headers.get("x-customer");
    if (!owner) return Response.json({ error: "customer-required" }, { status: 400 });
    if (request.method === "POST") total += (await request.json()).units;
    return Response.json({ owner, total });
  };
}
