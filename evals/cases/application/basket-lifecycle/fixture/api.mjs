export function createApi() {
  const baskets = new Map();
  return async (request) => {
    const id = new URL(request.url).pathname.split("/").at(-1);
    if (request.method === "POST") {
      if (baskets.has(id)) return Response.json({ error: "exists" }, { status: 409 });
      const value = await request.json();
      baskets.set(id, { id, units: value.units });
      return Response.json(baskets.get(id), { status: 201 });
    }
    if (request.method === "DELETE") {
      if (!baskets.delete(id)) return Response.json({ error: "missing" }, { status: 404 });
      return Response.json({ removed: id });
    }
    return baskets.has(id) ? Response.json(baskets.get(id))
      : Response.json({ error: "missing" }, { status: 404 });
  };
}
