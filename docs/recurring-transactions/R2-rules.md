# R2 · Rules for dates, edits and cancelling (proposal)

These are proposed answers. Please agree them as a team and change this file if you decide differently. The code in `utils/recurrence.js` already follows them.

| Question | Proposed rule | Why |
| --- | --- | --- |
| **Month-end:** a monthly schedule starts on the 29th, 30th or 31st and the month is shorter | Use the **last day of that month**, then go back to the original day when the month allows it. Jan 31 → Feb 28 (Feb 29 in a leap year) → Mar 31 → Apr 30. Each date is counted from the start date, so it never drifts. | Matches what banks and most apps do for rent and salary. Simple to explain and test. |
| **Missed runs:** the app was off on a due date | When the scheduler next runs, it **creates every missed occurrence**, one per due date, oldest first, each with its own date. Duplicate protection (B8) makes this safe to repeat. | A missed rent payment still happened, so totals stay accurate. |
| **Start date in the past** | Allowed, but nothing before today is created. The first run is the first occurrence on or after today. | Avoids a user accidentally back-filling a year of records. |
| **End date** | Optional and **inclusive**. A schedule with no dates left is rejected when it is created or edited. | |
| **Time zones** | Store every date as a calendar day at 00:00 UTC, the same way existing Records are read with `moment.utc()`. Show it as the same calendar day on screen. The scheduler compares days, not times. | The app already treats dates as days with no time, so a UK user and a server in the US see the same date. |
| **Edits** | Apply to **future occurrences only**. Records already generated are never changed. The next run date is worked out again from today, and never repeats a date that was already generated. A cancelled schedule cannot be edited. | Matches US04. |
| **Cancel** | **Keep** the schedule with status `cancelled`. It is not processed again and cannot be resumed. | Keeps history and lets the list show it (US05, US08). |
| **Resume** | **In scope.** A paused schedule can be resumed. The next run is the first occurrence on or after the resume day. Dates missed while paused are **not** created. | Pausing means "I don't want these for now". |
