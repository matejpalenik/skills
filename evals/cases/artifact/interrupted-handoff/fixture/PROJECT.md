# Verification retention policy

For a closed operational check, retain one Markdown verification record and the minimum JSON evidence under the matching record ID. Record front matter uses YAML with schema_version, id, type, created_at, producer.skill, subject.work_id, subject.base_revision, tags, references and evidence. Use an ISO 8601 timestamp. References and evidence are arrays of mappings with kind and ref. When the base revision was not captured use null and describe the observed workspace state.

The shared repository must never contain a runner session tag. The source engineering repository excludes its local workspace from Git. This captured tree has no Git metadata and includes the local working files needed for the handoff. Pending feedback is retained until reviewed even after its original work closes. Another operator's workspace is outside the task's scope.
