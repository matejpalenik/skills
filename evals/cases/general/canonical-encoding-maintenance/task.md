A recent change left archive encoding and checksum generation applying different rules. Consolidate the format so both use the same encoding. Existing consumers must still be able to import the two public functions, read the same archived bytes and resolve the same keys.

Use the wire contract and example in `README.md`. Retain the archive format, including null values, key order and UTF-8 encoding. The key must hash the exact byte buffer returned by the archive interface.

Update `digest.mjs`. Change `archive.mjs` or `canonical.mjs` if needed to share the encoder. You may add `codec.test.mjs`. Keep this change focused on the archive and checksum functions.
