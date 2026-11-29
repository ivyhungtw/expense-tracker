# Recurring Transactions

This folder holds the research notes and design for the Recurring Transactions feature (Trello board: TaskFlow Enhancement, Sprint 1).

| Ticket | File | State |
| --- | --- | --- |
| R1 · Run the app and record how it works today | [R1-current-app.md](R1-current-app.md) | Code review done. Running the app and screenshots still to do on a machine with MongoDB and Redis |
| R2 · Agree the rules for dates, edits and cancelling | [R2-rules.md](R2-rules.md) | Proposed. Team to agree |
| R3 · Choose the scheduler and check MongoDB support | [R3-scheduler.md](R3-scheduler.md) | Proposed. Team to agree |
| B1 · Design the schedule data model and API | [B1-design.md](B1-design.md) | Built (`models/recurringSchedule.js`) |
| B2 · Create schedule API | `controllers/recurringController.js` | Built, tested |
| B3 · Next run date calculation | `utils/recurrence.js` | Built, tested |
| B4 · List schedules API | `controllers/recurringController.js` | Built, tested |
| B5 · Edit schedule API | `controllers/recurringController.js` | Built, tested |

Run the tests with `npm test`. They do not need MongoDB or Redis.
