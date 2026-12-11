function serialize(value) {
  if (Array.isArray(value)) {
    return "[" + value.map(serialize).join(",") + "]";
  }
  if (value !== null && typeof value === "object") {
    const fields = Object.keys(value).sort().map((key) => JSON.stringify(key) + ":" + serialize(value[key]));
    return "{" + fields.join(",") + "}";
  }
  return JSON.stringify(value);
}

export function canonicalBytes(value) {
  return Buffer.from(serialize(value), "utf8");
}
