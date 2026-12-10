---
status: accepted
---

# Special Music History stores the Specials each Change touched, not whole snapshots

Bots can now switch and replace **Specials** (plans/central-flock-mcp.md, decisions 22 and 31), so
Special Music gets a **History** with the same model as Calendar Print's (ADR 0041): one linear
timeline for every Special, undo the latest, redo, and **Restore to here**. Unlike Calendar Print, a
Change stores the before-and-after rows (with performers) of only the Specials it touched, and
undo and Restore reverse later Changes newest first, instead of putting a whole-table snapshot back.

Calendar Print can afford whole snapshots: a year is about 100 Events. `special_music` goes back
years and grows every week, so a snapshot per Change would grow without limit and make every save
slower. Row-level Changes stay small, and reversal is still never ambiguous because the timeline is
linear and every write is recorded.

## Considered options

- **Whole snapshots, as Calendar Print.** Rejected for size: every Change would copy years of
  Specials to record one switch.
- **One History per Special Music Schedule.** Rejected: schedules are date-range views over
  `special_music` (ADR 0006) and can overlap, so one Special can belong to two schedules' timelines.

## Consequences

- Every write to `special_music` and `special_music_performers` goes through History — the Specials
  pages, the schedule editor and Bots alike. A write that skips it would be clobbered or wrongly
  kept by a later undo.
- The nightly will-perform → needs-review roll-over is the one exception: it is never recorded, and
  status is re-derived from the date after an undo or Restore, so reversing a Change never puts a
  stale status back.
