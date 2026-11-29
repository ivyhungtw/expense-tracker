# R3 · Scheduler and MongoDB support (proposal)

## Which scheduler

**Proposal: `node-cron`, running inside the app, plus a one-off script for production.**

- One function, `processDueSchedules(now)`, holds all the logic (B7). It can be called from anywhere and tested on its own.
- **Development:** `app.js` starts a `node-cron` job that calls it every hour (for example `5 * * * *`), and once when the app starts so missed runs are caught up.
- **Production (Heroku, see `Procfile`):** free and eco dynos sleep, so an in-app timer is not reliable. Add `npm run recurring:run`, a script that connects to MongoDB, calls `processDueSchedules` once and exits. Run it daily with Heroku Scheduler. Keep the in-app job off in production with an env variable such as `RECURRING_CRON=off`.
- Running both at once is safe because generation is idempotent (below).

Alternatives considered: `agenda` or `bull` (job queues). They need extra collections or Redis queues and are more than this feature needs.

## MongoDB transactions

- Mongoose 5.11 supports sessions and transactions, **but MongoDB only allows multi-document transactions on a replica set or sharded cluster**. A default local `mongod` is a standalone server, so transactions will fail there. Hosted Atlas clusters are replica sets and do support them.
- So the design must **not depend on transactions**.

## Safe, idempotent generation without transactions (for B7 and B8)

1. Each generated Record stores `recurringScheduleId` and `scheduledFor` (the occurrence date).
2. Add a **unique index** on `{ recurringScheduleId: 1, scheduledFor: 1 }` with a partial filter so it only applies to generated records (`partialFilterExpression: { recurringScheduleId: { $exists: true } }`).
3. For each due occurrence, insert the Record. If the insert fails with duplicate key error `11000`, that occurrence was already created, so treat it as done.
4. Then move the schedule forward with a conditional update: `updateOne({ _id, nextRunDate: <old date> }, { nextRunDate: <new date>, lastGeneratedAt: <date> })`. If another run already moved it, this matches nothing, which is fine.

If the process crashes between steps 3 and 4, the next run tries the same occurrence again, the unique index blocks the duplicate, and step 4 completes.
