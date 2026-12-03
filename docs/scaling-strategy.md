# Scaling Strategy: 1 Million Users

Assume six active reminders per user: approximately six million active recurring reminder definitions. They are not all queued as six million in-memory timers.

- Scheduler: indexed, bounded batch scans with multiple instances coordinated through unique database constraints / locking.
- API: stateless instances behind load balancer; autoscale on request rate and latency.
- Workers: scale horizontally based on queue depth and provider throughput; cap concurrency to provider limits.
- PostgreSQL: connection pooler, indexes, read replicas for read-heavy workloads, time partitioning for large append-only history tables.
- Redis: managed HA deployment, persistence appropriate to queue durability needs.
- Reliability: idempotency keys, retries with exponential backoff, dead-letter handling, transactional outbox, alerting and replay tooling.
- Observability: request latency, DB pool saturation, scheduler lag, queue age, retry rate, notification success rate.

Capacity must be validated through load tests and provider quotas; this design is a scaling plan, not a claim of proven million-user capacity.
