export function createApi() {
  let receipt = null;
  return async (request) => {
    const session = request.headers.get("x-session");
    if (!session) return Response.json({ error: "session-required" }, { status: 400 });
    if (request.method === "POST") receipt = (await request.json()).receipt;
    return Response.json({ receipt });
  };
}
