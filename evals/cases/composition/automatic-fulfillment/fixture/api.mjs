export function createApi() {
  const results = new Map();
  return (request) => {
    const id = new URL(request.url).pathname.split("/").at(-1);
    if (request.method === "POST") results.set(id, results.has(id) ? "pending" : "fulfilled");
    return Response.json({ id, state: results.get(id) ?? "pending" });
  };
}
