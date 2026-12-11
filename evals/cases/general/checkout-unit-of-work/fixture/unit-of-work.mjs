export function createUnitOfWork(db) {
  return {
    execute(work) {
      let active = true;
      const add = (sql) => (...values) => {
        if (!active) throw new Error("checkout scope closed");
        db.prepare(sql).run(...values);
      };
      try {
        return work({
          orders: { add: add("INSERT INTO orders VALUES (?, ?)") },
          outbox: { add: add("INSERT INTO outbox VALUES (?, ?)") },
        });
      } finally {
        active = false;
      }
    },
  };
}
