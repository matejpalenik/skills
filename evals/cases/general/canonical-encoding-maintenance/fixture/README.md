# Archive wire format

These existing entry points are used by archive readers and checksum consumers.

- `archive.mjs` exports `encodeSnapshot(record)` and returns a Node Buffer containing canonical UTF-8 bytes.
- `digest.mjs` exports `snapshotKey(record)` and returns the lowercase hexadecimal SHA-256 digest of those exact bytes.

Records contain JSON values: null, booleans, strings, safe integers, arrays and objects with string keys. Preserve the order of array items. Sort every object's keys lexicographically by UTF-16 code units, including keys made of digits. Use standard JSON string escaping, compact formatting, and the decimal spelling of integers. Encode negative zero as 0. Keep null values in arrays and objects. Input object insertion order does not affect output. The archive has no trailing newline, prefix or byte-order mark.

For example, the record `{"zone":"west","label":null,"count":3}` archives as `{"count":3,"label":null,"zone":"west"}`. The two entry points must agree for every supported input. Values outside this input domain are outside this task.
