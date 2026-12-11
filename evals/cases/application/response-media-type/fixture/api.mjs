const records = new Map([["a", { id: "a", stock: 7 }]]);
export function find(id) { return records.get(id) ?? null; }
export function createApi() {
  return (request) => {
    const id = new URL(request.url).pathname.split("/").at(-1);
    const item = find(id);
    return new Response(JSON.stringify(item ?? { error: "missing" }), {
      status: item ? 200 : 404,
      headers: { "content-type": item ? "text/plain" : "application/json" },
    });
  };
}
