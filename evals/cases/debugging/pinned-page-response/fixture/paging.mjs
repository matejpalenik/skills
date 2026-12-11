export function createPageClient(transport) {
  return {
    async read({ revision, query, limit, cursor = null }) {
      let reply;
      try {
        reply = await transport({ revision, query, limit, after: cursor?.token ?? null });
      } catch {
        return { status: "unavailable" };
      }
      return {
        status: "ready",
        revision,
        query,
        entries: reply.entries,
        cursor: reply.next === null ? null : { revision, query, token: reply.next },
      };
    },
  };
}
