export function page(rows, cursor, limit) {
  const values = rows.slice(cursor, cursor + limit + 1);
  return { values, next: cursor + limit };
}
