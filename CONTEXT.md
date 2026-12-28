# Central Flock

Central Flock manages church contacts and bulk SMS. This glossary covers the domain language
used across its features. New feature areas add their terms here as they are designed.

## Language

### Messaging

**Draft**:
A message deliberately parked to finish later. Created only by an explicit _Save Draft_, and owns a
`drafts` row plus its `draft_groups`. A first-class artifact: it appears in the Drafts tab and its
count badge, the dashboard Drafts stat, the Home **Needs Attention** strip once it is two days old,
and the command palette. Deleted automatically when its message sends.
_Avoid_: Autosave, Unsaved message.

**Unsent Message**:
The compose form's contents, captured while typing so that a reload cannot lose them. Lives only in
one device's local storage, keyed to the thing being composed — a new message, a **Prayer Request**, a
**Draft**, or a scheduled message — and appears in none of the **Draft** surfaces. Restores silently when you return
to the same compose context, and is offered once on the Home **Needs Attention** strip after a cold
launch. Becomes a **Draft** only if you press _Save Draft_. _Discard_ clears it and returns the page to a
blank new compose, detached from whatever it was editing; the **Draft** behind it is left untouched. In a
**Prayer Request**, Discard starts a fresh Prayer Request instead.
_Avoid_: Draft, Autosaved draft, Recovery buffer.

**Prayer Request**:
A message asking the Prayer Warriors, the church's worldwide prayer chain, to pray for one or more
needs. Started from a one-press shortcut that opens compose with the configured group (Prayer
Warriors) and template (Prayer Chain) already chosen, so it can go out quickly; everything stays
editable. Its own compose context: a half-written Prayer Request is kept as its own **Unsent
Message**, apart from a plain new message. Describes how a message was started, not a stored kind —
once sent (or saved as a **Draft**) it is an ordinary message.
_Avoid_: Prayer Chain (the template's name, and the people are the chain), Prayer message.

### Devotions

**Devotion Slot**:
The durable position/identity of a **Devotion** — its `number` (unique, cited publicly and by
other devotions' chains) and its `date`. Stays fixed when content is swapped.
_Avoid_: Position, Episode.

**Devotion Content**:
Everything in a **Devotion** that isn't the slot — scripture, title, talking points, descriptions,
production/publish flags, notes, type, and chain lineage — plus its linked generated passages.
The part that moves in a **Swap**.

**Swap**:
Exchanging the **Devotion Content** of two devotions while each keeps its **Devotion Slot**
(number + date). Linked passages follow the content; other devotions' chain references (by number)
are left pointing at the number/box and are only warned about, not rewritten.
_Avoid_: Reorder, Reschedule (those move the slot, not the content).

**Passage**:
A ready-to-record idea for one of Tyler's own **Devotions** — a title, one KJV reference, three or
four talking points, and optional notes. Waits in the **Passage Pool** until it is given to a
Devotion; its title, reference and points then become that Devotion's content, and it is marked
used. _Recorded_ means the video was already made from it ahead of time.
_Avoid_: Scripture Block (a quotation in a **Gwendolyn Devotional**), Verse, Topic.

**Passage Pool**:
Every **Passage** not yet given to a **Devotion**. When a month's schedule is scanned in, each of
Tyler's Devotions that has no content takes the next Passage from the pool — recorded ones first,
then oldest first — or one picked by hand.
_Avoid_: Backlog, Queue.

**Gwendolyn Devotional**:
A short devotional Gwendolyn writes and texts in — a title, a date, and an ordered run of 📚
points and **Scripture Blocks** — which the church produces into a reel. Her own work, in her own
voice: nothing in the app rewrites her points. Unrelated to a numbered **Devotion**.
_Avoid_: Devotion (that is the numbered daily video), Devotional (bare).

**Original**:
Gwendolyn's text exactly as she sent it, pasted in once and never altered afterwards — the receipt
that edits and fixes are measured against. Editing a **Gwendolyn Devotional** changes its blocks,
never its Original.
_Avoid_: Raw input (the column's name, not the idea), Source.

**Correction Note**:
A suggested text to Gwendolyn listing how her scripture would change — what she sent (her
**Original**, or the current blocks where there is none) against the current **Scripture Blocks**
with every open **Finding**'s fix applied. Ready before anything is edited, so she can be asked
first; still right after the fixes are made. A Finding with no single fix becomes a question ("which
did you mean: …?"), and a dismissed Finding drops out. Derived, never stored, and never sent by the
app: it is offered for copying, and what to tell her is left to whoever talks to her. _Reference
Format_ changes are left out as not worth mentioning.
_Avoid_: Notification, Feedback, Message (means an SMS the app sends).

**Scripture Block**:
One 📖 block of a **Gwendolyn Devotional** — a quotation and the reference it claims to come from.
Gwendolyn quotes selectively, eliding with `…`, so a Scripture Block is usually a string of
**Fragments** rather than a whole verse.
Her `[bracketed glosses]` ("stay [rely] upon his God") explain a word and are hers, not quotation;
the **Scripture Check** skips them.
_Avoid_: Verse (a block often spans several, or part of one), Passage (means a generated devotion
passage).

**Lead-in**:
The 📚 point just before a **Scripture Block** that hands over to it — "God said:", "The Bible
says,", "Proverbs 3:13 reminds us,". Kept as its own point, never folded into the quotation. When
the Lead-in names the reference, the block's own reference stays blank so the caption does not
repeat it, and the **Scripture Check** checks the block against the reference the Lead-in names.
_Avoid_: Intro, Preamble, Heading.

**Fragment**:
One run of a **Scripture Block**'s quotation between ellipses. The unit a **Scripture Check**
locates — each Fragment must appear, word for word, in the **Bible Text** of the cited range; the
gaps between Fragments are Gwendolyn's elision and are never a fault. Their order is not checked. A
wording fix corrects only the differing words inside a Fragment — it never widens, trims, or merges
Fragments, because what she chose to quote is hers.

**Scripture Check**:
The proofread every **Scripture Block** gets when a **Gwendolyn Devotional** is parsed or edited —
does the reference exist, and does every **Fragment** appear in it word for word? Scripture Blocks
only: points and the title are never checked. It reports every **Finding** a block has at once,
worst first; a block with no open Finding _Matches_. It flags everything, including a single-word
difference, and blocks nothing: saving with an open Finding asks for confirmation instead of
refusing. The **Bible Text** decides; the AI is consulted only when that lookup cannot place a
Fragment, and what it proposes is looked up in the Bible Text before it is offered — an AI
suggestion the Bible Text cannot confirm is shown as a labelled guess with no one-click fix.
When it searches for where a block really comes from, a location must contain every **Fragment** to
be offered as a one-click fix; if several do, all are listed with their text for a person to choose
— it never picks among ties. Fragments under about four words are too common to search by, though
they must still appear in whichever verse is chosen.
Findings are recomputed every time, never stored, because the Bible Text never changes.
_Avoid_: Validation (implies blocking), Spot check, Fact check (points are out of scope).

**Finding**:
One problem a **Scripture Check** reports on a **Scripture Block**, most severe first: _Missing
Reference_ (none given — the Bible Text is searched for one), _Invalid Reference_ (no such verse),
_Wrong Reference_ (the words are found elsewhere), _Out of Range_ (partly just outside the cited
verses), _Wording Differs_, _Not Found_, and _Reference Format_ (right verse, written
non-canonically — the canonical form is the full AKJV book name, `Chapter:Verse`, a hyphen for
ranges, and "Psalm" for one psalm). A block can carry several at once — "Isa. 41:9" quoting 41:10
with a changed word is Wrong Reference, Wording Differs, and Reference Format together — and each
has its own fix and its own **Dismissal**.
_Avoid_: Verdict (a block has several Findings, not one verdict), Error, Warning.

**Dismissal**:
A person's decision that one **Finding** is fine as written — "that's how she meant it." The only
part of a **Scripture Check** that is stored. Bound to exactly what its Finding is about: a wording
Finding to the quotation and the verses it was checked against, a reference Finding to the
reference as written. Editing that retires it and the Finding returns; editing the other side
leaves it standing, so fixing "Isa." to "Isaiah" does not revive a dismissed paraphrase. A
dismissed Finding shows as dismissed, never as _Matches_.
_Avoid_: Override, Ignore, Approval (that is the devotional's status).

### Scripture

**Bible Text**:
The app's own copy of the **AKJV**, held locally and looked up in code — the ground truth any
feature checks scripture against. Shared across features rather than owned by devotions. Matching
against it ignores case, punctuation, and British/American spelling (honour/honor).
_Avoid_: Bible API, KJV (the church's version is the **AKJV**).

### Fair Booth

**Slot**:
The fixed structural division of a fair day — Sat/Sun/Tue are two slots (2-6, 6-10), the other
six days are one slot (5-10). Data-shaped, not a day-of-week rule the volunteer thinks about.
_Avoid_: Shift, Period.

**Signup**:
One stored `fair_booth_signups` row — a person, a day, a start/end minute, and a shift role.
Created per **Slot** by the day editor, so a volunteer working 3-7 PM on a two-slot day has two
Signups. The unit the roster counts and `minSignupsForBold` measures.
_Avoid_: Shift, Assignment, Entry.

**Shift**:
The person-facing unit: one contiguous run of one person's **Signups** on one day at one shift
role. 3-6 plus 6-7 on the same day is one Shift; a genuine gap or a role change is not. One
Shift is one bullet on a **Shifts Card**. Derived at render time — never stored.
_Avoid_: Signup, Block.

**Grid Half**:
One of the two stacked bands of day-columns the schedule grid renders as — days 1-5 (Fri-Tue)
and days 6-9 (Wed-Sat) plus one filler column so both bands are the same width. A presentation
unit, not data: it's what the split PDF export puts on its own sheet.
_Avoid_: Row (rows are hours, days are columns), Page, Slot, Week.

**Shifts Card**:
A single 1080×1920 image of one person's **Shifts** for one fair — titled "Your Shifts", with the
person's name, an admin-configured intro line, and the bullets. Exported as JPG or texted to that
person via Messages.
_Avoid_: Schedule, Summary, Story.

**Reminder Run**:
One queued send covering one fair day — "text everyone working Sat Aug 1, the evening before."
Queued ahead of time as a standing instruction (schedule + target day + template), not as rendered
text: it resolves its recipients and their **Shifts** at the moment it fires, so a signup added
after it was queued is still included. A fair produces one Reminder Run per day.
_Avoid_: Blast, Campaign, Batch.

**Shift Reminder**:
The text one person receives from a **Reminder Run** — their **Shift** for the day the Run covers,
rendered through a template. One person with two **Signups** that merge into one **Shift** gets one
Shift Reminder, not two.
_Avoid_: Notification, Alert.

### Nursery

**Nursery Worker**:
A **Person** who staffs the nursery, plus the nursery-specific rules that govern how often she can
be scheduled — her monthly cap, her per-service caps, and whether she may take more than one service
in a day. Always a contact: the link to a Person is required, which is what lets a nursery
assignment be compared against a **Special Music** performance for the same service. Carries an
optional name override for the roster to print (nursery worker "Yuny Mejia" is contact "Juni
Salgado"); with no override the contact's own name prints.
_Avoid_: Volunteer, Helper, Worker (bare — the fair booth has its own workers).

**Double Booking**:
A **Nursery Worker** assigned to the nursery for a service her **Person** is also expected in the
auditorium for — today, that means a **Special Music** performance on the same date and
**Service Time**. Asymmetric by design: a **Nursery Assignment** is _exclusive_ (it removes her
from the service), while singing, preaching, and playing are all _present_ commitments that stack
freely — a man who preaches and sings a solo in the same service is not double booked, and neither
is a woman who sings twice. Derived at read time, never stored, because either side can move at any
moment. Advisory only: it never blocks a save, never blocks marking a schedule final, and never
appears on a printed sheet — it is a tool for whoever is building the schedule, not a fact about
the service. Only Double Bookings dated today or later are surfaced — a past date has
nothing left to fix. A **Special Music** entry with no **Service Time** (a one-off) can never be double
booked, and neither can a **Guest Performer**, who is a loose name rather than a Person.
_Avoid_: Conflict (too generic), Overlap (means the nursery's cross-month carryover — see
docs/adr/0003-nursery-cross-month-overlap.md), Clash, Collision.

### Calendar Print

**Calendar Page**:
One month of the printed church calendar — a grid of the month's days carrying its **Events**, plus
the month's theme, verse and colour. One per (year, month). The planning surface for the church
year; it is never synced to or from Apple Calendar.
_Avoid_: Calendar (ambiguous with the read-only Apple Calendar viewer), Month Sheet.

**Event**:
One dated entry on a **Calendar Page** — a title (any time is part of the title text, e.g. "Fellowship
House Bible Study / 10:30 am") and a bold-or-regular style. A multi-day happening such as the PWC
Fair is one Event per day, not a span.
_Avoid_: Appointment, Entry.

**Unconfirmed Event**:
An **Event** whose title starts with `* `, e.g. `* Youth Saturation`. It is on the calendar but not
yet confirmed. Left out of public-facing outputs such as the **Events Story**.
_Avoid_: Tentative, Draft (a Messaging term).

**Repeat Rule**:
How an **Event** lands in the following year — e.g. "4th Thursday of November", "December 25",
"Easter − 7 days". Stored on the Event, not re-guessed: one year's date can't tell "4th Thursday"
from "last Thursday" (Thanksgiving 2026 is both), so the rule is guessed once from the date, shown
in plain words on the Event's form (where it can be changed, or re-guessed when the date is moved),
and then copied forward with the Event so later years need no re-correction. One of:
fixed date · Nth weekday of month · last weekday of month · offset from an **Anchor** ·
doesn't repeat.
_Avoid_: Recurrence (implies Calendar.app-style repeating series; an Event is still one dated
entry), Pattern.

**Anchor**:
A named date from a built-in list that the app computes for any year — Easter, Thanksgiving,
Memorial Day, Labor Day, Christmas and the like — or any fixed month/day (Dec 25, Jul 4). A
**Repeat Rule** can be "Anchor ± N days", "the <weekday> before/after/nearest Anchor" or "the
<weekday> of Anchor's week" (Sun–Sat; Christmas Candlelight = the Wednesday of Dec 25's week, so
a Monday Christmas puts it on the Wednesday after) (Candlelight Service = Thanksgiving − 1; Grandparents Sunday =
the Sunday after Labor Day). Anchors are never other Events, so deleting or renaming an Event can't
strand a rule. Easter is the reason the list exists: it can't be expressed as any other rule kind.
_Avoid_: Holiday (several Events are literally titled "Holiday"), Reference Event.

**Span**:
A run of **Events** on consecutive days with the same title — the PWC Fair's nine days, the AGM
Conference's three. Not stored: it is recognised whenever a year is copied, and moves as one block,
so only its first day has a **Repeat Rule** and the rest keep their offsets. Without it, per-day
rules scatter the days (Fair 2026 → 2027 would lose a Saturday and gain a stray one a week later).
A Span may cross from one **Calendar Page** into the next.
_Avoid_: Multi-day Event (there is no such record — each day is its own Event), Range.

**Year Copy**:
The one action that builds next year's calendar from this year's: every **Event** whose **Repeat
Rule** repeats is placed on its new date, its **Day Override** travels with it, and ordinary
Sun/Wed/Sat cells get the month's usual Day Override. Destructive for the target year's Events and
Day Overrides — they are deleted first, so re-running it gives a clean result. Page details
(theme, verse, colour, page schedule lines) are left alone where already filled in; colour and the
page's schedule setup copy only into blank pages, and theme and verse never copy. Titles copy
verbatim ("63rd Church Anniversary" is fixed by hand). There is no separate review step — the
copied calendar is reviewed and corrected in the normal editor.
_Avoid_: Rollover, Import, Duplicate Year.

**Change**:
One saved edit to the printed calendar, written in plain words — "Moved Kids & Youth Extravaganza
from Sat Jan 16 to Sat Jan 9", "Year Copy 2026 → 2027". One user action is one Change, however
many rows it touches, so a whole Year Copy is a single Change.
_Avoid_: Edit (too loose), Revision, Version.

**History**:
The ordered list of **Changes** — one for all of Calendar Print (every year, plus the shared Normal
Schedule lines), like a single document's history. **Special Music** keeps its own, one for every
**Special**, in the same shape. Undo reverses only the latest Change (redo re-applies the last
undo); **Restore to here** on any older Change rolls back every Change after it. Never "revert
this one Change" out of the middle — that is what makes later Changes ambiguous. Fixing an older
mistake is just a new Change.
_Avoid_: Audit Log (that is the read-only **Record Edit** kind of trail), Undo Stack.

**Day Override**:
A choice for what one Sun/Wed/Sat cell shows beneath its Events — a subset of the Normal Schedule
lines inline, nothing, or the "Normal Schedule" label — plus the No Kaya flag. Stored per date, but
it really belongs either to the **Event** on that day (Youth Saturation keeps the Saturday times;
Mother's Day gets a short list + No Kaya) or to an ordinary weekday of that month (August Sundays
drop KAYA and Choir). That is how it carries into a new year: with its Event, or as the month's
usual choice for that weekday. One-off choices on ordinary days don't carry.
_Avoid_: Inline Schedule (that is only the items part), Cell Settings.

### Nursery & Special Music Printing

**Nursery Schedule**:
One month's printed nursery roster — a **Nursery Worker** in every slot of every **Service Time**
the month holds, one page, posted on the nursery wall and texted to the workers. Names both the
`schedules` row (`schedule_type='nursery'`) and the sheet it prints; unlike a **Music Schedule**,
one schedule is exactly one page, so there is no separate sheet term.
_Avoid_: Nursery Sheet, Nursery Roster, Nursery Calendar.

**Special Music Schedule**:
One quarter's printed special-music roster — who sings or plays at each **Service Time** on each
Sunday in the quarter, one page, handed to the musicians. As with a **Nursery Schedule**, the term
names both the `schedules` row and the sheet.
_Avoid_: Special Music Sheet, Music Schedule (that is the week's service planning — a different
feature entirely).

**Special**:
One cell of a **Special Music Schedule** — a date and **Service Time**, its kind (Solo, Duet, Men's
Group…), the people or **Guest Performers**, and an optional song. Stored as one `special_music`
row, so the schedule, the weekly alerts and **Double Booking** all read the same thing. Two Specials
can be **switched** (they trade everything but their date and Service Time) or one **replaced**.
_Avoid_: Slot (a Fair Booth term), Cell (in docs), Booking.

**Footer Block**:
One item in the ordered list printed below the table on a **Nursery Schedule** or **Special Music
Schedule** — kind `quote` (centred, serif italic, the scripture), `note` (a bulleted paragraph with
the same `*bold*` / `__italic__` / `_underline_` markup a **Notes Block** uses), or `spacer`.
Stored in **schedules settings per schedule type, never on the schedule**, so editing the Proverbs
22:6 quote changes how every past **Nursery Schedule** re-exports — the opposite of a **Notes
Block**, which belongs to its edition and copies forward. The only unbounded input on either sheet,
and so the usual cause when one overflows its page.
_Avoid_: Notes Block (that belongs to a **Workers' Notes Edition**), Footer Text, Boilerplate.

**Master Copy**:
A page of a **Nursery Schedule** or **Special Music Schedule** printed with nothing highlighted —
the version that goes on the wall. An export produces however many were asked for, ahead of the
**Recipient Copies**.
_Avoid_: Blank copy, Clean copy, Unhighlighted page.

**Recipient Copy**:
A page of the same schedule with one person's — or one household's — cells and dates highlighted,
so they can find themselves at a glance. Households **merge into a single Recipient Copy**: Carissa
and Tyler Candee get one sheet between them, not two. A **Guest Performer**, who is a loose name
rather than a **Person**, still earns their own.
_Avoid_: Highlighted page, Personal copy, Individual schedule.

### Workers' Notes

**Workers' Notes Edition**:
One printed two-page "Four-Month Workers' Notes" document covering one four-month period —
page 1 the yearly theme, chorus, verse and the standing bullet paragraphs; page 2 the monthly
songs/mottos/verses and the Betty Lukens lesson table. Lives in the shared `schedules` envelope
as `schedule_type='workers_notes'` (see docs/adr/0006-multi-type-schedule-envelope.md), so it
inherits draft/final status, the logo, and the JPG/PDF export path.
_Avoid_: Sunday School Schedule (a future teacher roster would want that name), Notes, Handout.

**Yearly Theme**:
The church's theme for one calendar year — theme song title and writer credit, chorus lyrics,
tag lyrics, theme verse and reference, and the year's growth-plan sentence. Stored once per year
and shared by all three **Workers' Notes Editions** of that year, so the chorus is typed once and
an old edition re-exports with the theme it was printed with rather than the current one.
_Avoid_: Theme (the calendar-print page has its own per-month `theme` field), Motto (that is the
per-month line on page 2).

**Term**:
One of the three fixed four-month periods a **Workers' Notes Edition** covers — Jan-Apr, May-Aug,
Sep-Dec. Always inside a single calendar year, which is what lets the edition print one
**Yearly Theme** and derive every month label, box title, and the "Forms for <next Term>" sentence
without them being typed.
_Avoid_: Quarter (it is a third, not a quarter), Period, Trimester.

**Lesson Row**:
One line of the Betty Lukens table on page 2 of a **Workers' Notes Edition** — normally one Sunday
in the **Term**. Its kind decides whether it consumes a number from the running sequence:
`regular` consumes the next one, `special` (an out-of-sequence lesson or range like `151-153`)
consumes none, `combined` (no Sunday School that day) consumes none, and `note` is the italic
parenthetical line with no date or number. Regular numbers are derived from the edition's
starting number plus position, never stored per row.
_Avoid_: Lesson (that is the catalogued **Story**), Entry, Slot.

**Story**:
One entry in the Betty Lukens catalogue — a number (1-182), a title, and a page in the book.
The number is what a **Lesson Row** prints; the title never prints, it only labels the picker and
seeds the **Points to Emphasize**. About fifty are used a year, so the catalogue wraps roughly
every three and a half years.
_Avoid_: Lesson (means the row on the page).

**Points to Emphasize**:
The application sentence printed beside a lesson number — "We'll reap what we sow. (Galatians 6:7)"
— written by the Sunday School director, not taken from the **Story** title. Prefilled from the
last Points written for that Story in any prior edition, falling back to the Story's title, and
always editable.
_Avoid_: Application, Aim, Points (bare).

**Motto**:
The one-sentence line for a month on page 2 ("Rejoice that we're growing in grace!"), printed
verbatim on page 1 as that month's theme. One stored field feeding both pages — no capitalisation
transform; it prints as typed.
_Avoid_: Theme (that is the **Yearly Theme**), Slogan.

**Notes Block**:
One item in the ordered list that makes up the bullet section of page 1. Kind `note` is free text
(with `*bold*`, `__italic__` and `_underline_` inline markup) and copies forward verbatim into the
next edition; kinds
`next_term_forms`, `growth_plan`, and `month_themes` are placeholders that render from the
edition's own **Term**, its **Yearly Theme**, and its **Mottos** respectively, so they can never
go stale when copied forward. `spacer` is a blank gap.
_Avoid_: Footer Block (that is the nursery/special-music footer), Bullet, Paragraph.

### Sunday School Roll

**Sunday School Roll**:
One quarter's blank attendance grids for the whole Sunday School — one **Roll Sheet** per
**Class**, all sharing one derived list of Sundays. A print-only artifact: it leaves the app as
paper, teachers mark it by hand, and nothing is ever captured back. Lives in the shared
`schedules` envelope as `schedule_type='sunday_school_roll'`
(see docs/adr/0006-multi-type-schedule-envelope.md).
_Avoid_: Attendance (that is the usher-entered in-person count — a number, captured digitally,
a different feature entirely), Attendance Sheet, Sunday School Schedule.

**Roll Sheet**:
One printed landscape page of a **Sunday School Roll** — one **Class**, its **Scholars** down the
left, the Roll's Sundays across the top, ruled to the bottom margin. Five of them per Roll,
exported as one PDF so the whole quarter is a single printing action.
_Avoid_: Roll (that is all five together), Page, Tab.

**Class**:
What one **Roll Sheet** is for — "3 yrs – Kindergarten", "1st-5th girls", "6th-12th boys". Not
purely an age band: four of the five split by grade _and_ gender. Deliberately **not** a
configured entity — it is a free-text label on the Roll Sheet, propagated to the next quarter by
copy-forward rather than by a settings list, so there is nothing to maintain between quarters.
_Avoid_: Age Group (two of the five are grade+gender), Department, Grade.

**Scholar**:
One name in the left column of a **Roll Sheet**. Free text, never a **Person** — Sunday School
children are minors and are deliberately kept out of Contacts. Not a row of its own: the whole
roster is one newline-separated field on the Roll Sheet, so line index _is_ row index and a blank
line prints as a deliberate blank row. Owned by the Roll Sheet, not by a **Class**, so the roster
is a snapshot of that quarter: a scholar who ages out simply is not copied forward, and last
quarter's Roll still prints them where they were.
_Avoid_: Student, Pupil, Child, Person (that is a contact), Member.

**Quarter**:
One of the four calendar quarters a **Sunday School Roll** covers — Jan–Mar, Apr–Jun, Jul–Sep,
Oct–Dec. A genuine quarter, unlike the Workers' Notes **Term**, which is a four-month third of the
year; the two sit side by side in the Sunday School area and must not be conflated. The Roll's
date columns are derived from (year, quarter) at render time and never stored — every Sunday in
the quarter gets a column, including one where Sunday School does not meet, which the teacher
strikes through on paper.
_Avoid_: Term (that is the Workers' Notes third), Period, Session.

### Sunday School Stats

**Sunday School Department**:
The age band a **Department Count** is recorded against — "2-5yrs", "1st-5th", "6th-12th". A short,
configured, admin-maintained list that is deliberately _not_ the Roll's **Class**: the Roll has five
free-text Classes split by grade _and_ gender, while a Department is three age bands with gender as
a pair of columns inside each. The two lists overlap without agreeing (the Roll's
"3 yrs - Kindergarten" is the Department "2-5yrs"), and that is fine — they answer different
questions and have different lifecycles. A Department is configured rather than copy-forward
precisely because a chart has to hold its series identity across years, where a Roll Sheet's label
is a per-quarter snapshot that may be retyped at will.
_Avoid_: Class (that is the free-text label on a **Roll Sheet**), Group, Age Group, Grade.

**Department Count**:
The girls and boys counted in one **Sunday School Department** on one Sunday — the cell of the
stats grid, and the only thing this feature stores. Keyed by (Sunday, Department), upserted on
write. Both numbers are nullable, and blank is not zero: a blank means nobody recorded it, a zero
means the class met and no one came.
_Avoid_: Attendance (that is the usher-entered in-person count on a **Service Record** — a different
capture, a different number, and never shown beside this one), Class Count, Tally (that is the
attendance app's ±1), Enrollment.

**Sunday School Stats**:
The whole feature — the weekly grid of **Department Counts** and the charts over them. Data capture
only: it produces no paper, has no draft/final status, and lives outside the `schedules` envelope,
so there is nothing to create before a number can be typed. Deliberately holds no relationship to
the **Sunday School** **Service Time**, whose **Service Records** count the whole room including
adults and teachers; the two numbers are never displayed together and never reconciled.
_Avoid_: Sunday School Roll (that is the print-only quarterly form), Sunday School Attendance.

**Diff**:
The week-over-week change in a **Department**'s total, and in the Sunday's grand total — the column
the Sunday School director actually reads down. Derived at render time against the previous Sunday
that has data, never stored.
_Avoid_: Delta, Trend, Change (bare).

### Music Schedule

**Music Schedule**:
One week's printed service planning, covering the Sunday (Sunday School, Morning, Evening) and the
Wednesday that follows it. Keyed by the week's Sunday date. Prints three pages from one body of
data: the **Music Sheet** for Sunday, the **Music Sheet** for Midweek, and the **Sound Booth Sheet**.
Lives in the shared `schedules` envelope as `schedule_type='music_schedule'`, so it inherits
draft/final status and the fixed-page-box PDF export.
_Avoid_: Special Music (that is the `special_music` feature — a soloist's number, not the run of a
service), Service Schedule (that is the printed title of one of its three pages), Order of Worship.

**Service Order**:
The ordered run of one service inside a **Music Schedule** — every song, every prose line, in the
order they happen. The master: the **Music Sheet** prints it whole, the **Sound Booth Sheet** prints
a selection of it. Seeded from the app's active **Service Times**, so a service carries its Service
Time, its date (derived from the week's Sunday plus day-of-week), and per-week overrides for time
and label. A service can be marked as not meeting that week, and one-off services (a revival night)
can be added without a Service Time.
_Avoid_: Service (means a **Service Time** or a meeting generally), Program, Lineup.

**Order Line**:
One row of a **Service Order**, printed as a row of a two-column table. A _split_ row fills both
cells — a song puts its `hymns` reference left and its title right; a labelled role puts "Choir:"
or "Motto:" left and the value right. A _merged_ row spans the full width, left-aligned on a
**Music Sheet** ("Prayer, Announcements") or centred on the **Sound Booth Sheet** ("Motto, Verse,
Theme Song"). Split-vs-merged and the left cell's text both default from the **Line Role** and are
both overridable, which is what makes a one-off row like "NO CHOIR | Cong. B #324 …" possible.
Carries a whole-line highlight toggle, `*bold*` / `__italic__` / `_underline_` inline markup (the
same markup as a **Notes Block**) — emphasis is per-word, never per-line — and an optional song
suffix — `(x2)`, `(Invitation)`, `(Optional)` —
kept as its own field so it prints unbolded beside a bold title. The unit that gets reordered, and
the unit the **Sound Booth Sheet** lifts.
_Avoid_: Item, Element, Row (bare).

**Line Role**:
What an **Order Line** is for — opening, choir, congregational, motto, verse, theme, pastor's
selection, invitation, special, message, plain. Drives three things: the label the **Sound Booth
Sheet** prints, whether that sheet includes the line by default, and the wording when a role is
_absent_ — no `choir` line prints "Cong. Opener (No Choir)", no `pastor_selection` line prints
"NO Pastor's Selection TODAY". Every line still has an explicit include/exclude override.
_Avoid_: Type (that is song vs prose), Category, Tag.

**Music Sheet**:
The musicians' and song leader's page — one service block after another, each showing its time,
every **Order Line** in order, with the hymn reference in the left column and the title in the
right. Two of them per **Music Schedule**: Sunday (Sunday School, Morning, Evening) and Midweek.
_Avoid_: Music Schedule (that is the whole week's edition).

**Sound Booth Sheet**:
The sound team's single page — all four services, each condensed to its **Title**, its Text, and
the handful of **Order Lines** their **Line Role** marks for the booth. Its label and value columns
share one width across all four service blocks and the whole grid is centred on the page. Its
condensed prose lines ("Motto, Verse, Theme Song"; "Prayer, Announcements, Pastor's Selection") are
drafted from the roles present and then freely editable, and those edits copy forward to the next
week.
_Avoid_: Service Schedule (its printed title, but too generic in code).

**Episode Number**:
The podcast number of a service's recorded message, printed on the **Sound Booth Sheet** as
`Title: (#100)`. Sequential in date order and **reset each calendar year** — the first uploaded
service of a year is #1 — scoped by the year of the service's own date, so a week straddling New
Year's numbers its Sunday from the old year and its Wednesday from the new. Assigned automatically
when a week is created and adjustable per service; Sunday School has none, because it is not
uploaded.
_Avoid_: Number (bare — a **Devotion** has one too), Sermon Number.

**Standalone Service**:
A service in a **Music Schedule** whose **Service Order** belongs to its own week — a **Candlelight
Service**, Thanksgiving testimonies, the church anniversary, a week Tyler runs. Marked per service,
not per week. Creating
the next week never copies from it: that week's service reaches back to the most recent service of
the same **Service Time** that is not Standalone. It is reused only on purpose: _Copy order from…_
on one service replaces its **Order Lines** (songs included) and heading with an earlier service's
— never the title, text or highlights, which belong to that year's sermon — and _Copy week_ still
copies a whole week verbatim. Copying an order from a Standalone service makes the target Standalone
too, so next year's copy doesn't leak into the week after it. A Standalone order is never saved as a
Service Time's default order. Marking a service Standalone after the next week already exists
rewrites nothing there — that week may have been edited since; it is pointed out instead.
Still its **Service Time** on its usual date, so its
**Service Record**, **Sermon**, **Episode Number** and nursery line up as for any other week.
_Avoid_: One-off (that is a service with no **Service Time**), Special (that is a **Line Role**),
Exception.

**Schedule Scan**:
Creating a **Music Schedule** week from photos of the pastor's sheets — the typed Sunday and
Midweek sheets he writes the songs onto, and the handwritten form that carries each service's
Title and Text. The week is created the normal way (copied forward from the last week) and the
scan then fills it in: songs and suffixes into their lines, Title and Text onto each service. A
song is taken by its book and number alone — the hymnal supplies the title, and the title written
beside it is ignored; a number that can't be read or isn't in the book is left for a person. A
service whose sheet shows a different order takes the scanned order — lines that still match keep
their settings — and a note written beside a service's heading becomes its **Occasion** and
suggests **Standalone**. Nothing is saved until the result is reviewed; a review left unfinished
is kept to resume. The photos stay with the week, to check against while reviewing and editing,
for about a month after the week, and are then removed.
_Avoid_: OCR, Import (that is CSV import of contacts), Upload.

**Occasion**:
A few words naming what makes one week's service unusual — "Thanksgiving Eve Candlelight",
"Thanksgiving Testimonies". Printed on the service's heading line on both sheets (right of the
heading on the **Music Sheet**, after the date on the **Sound Booth Sheet**) and never on a line of
its own, because neither sheet may grow: the Sound Booth Sheet is one page, and the Music Sheets are
one page for Sunday School through Sunday Evening and one for Midweek. Belongs to that week only —
it clears when the next week is created, like the Title and Text. A service with an Occasion is
usually **Standalone** too, but the two are set separately.
_Avoid_: Heading (the fixed "EVENING SERVICE" wording, overridable but rarely), Theme (the
**Yearly Theme**), Event (a **Calendar Page** entry).

**Note Line**:
An **Order Line** that is an aside rather than part of the run of service — "Film it all",
"Offline for testimonies". Prints full width, centred and in italics, and is switched on for the
**Music Sheet**, the **Sound Booth Sheet**, or both, independently. Carries forward like any other
line. A **Schedule Scan** never matches one, so it starts kept.
_Avoid_: Occasion (the heading-row wording), Booth note (the small note under a song on the Sound
Booth Sheet).

**Candlelight Service**:
A regular evening service — usually Wednesday Evening, sometimes Sunday Evening — held by
candlelight for Thanksgiving Eve, Christmas or New Year's, with its own song order. A **Standalone
Service** with an **Occasion** ("Thanksgiving Eve Candlelight"); the app has no separate notion of
it.
_Avoid_: Special Service, One-off.

### Service Stats

**Service Time**:
An admin-managed, recurring worship-service slot identified by a name, a day-of-week, and a
time (e.g. "Sunday Evening" / Sunday / 18:30). The configurable list the admin maintains, and the
app's single vocabulary for "which service" — **Service Records**, **Sermons**, **Music Schedules**,
**Nursery Assignments**, and **Special Music** all key off it rather than off their own service
enums. Because it is a mutable row and not a frozen enum, a Service Time is _retired_
(`active = false`) rather than deleted once anything references it; retired Service Times still
render in past schedules and stop being offered on new ones.
_Avoid_: Service, Session, Event.

**Service Record**:
The attendance data captured for one **Service Time** on one specific date. Holds two fixed
numbers — **Attendance** and **Streaming**. Uniquely identified by (Service Time, date).
_Avoid_: Entry, Stat, Metric.

**Attendance**:
The count of people physically present at a service. In-person only.
_Avoid_: In-person count, Headcount.

**Streaming**:
The count of people/households watching the service online. Stored as "Attendance - Streaming"
in the legacy Church Metrics export.

**Total Attendance**:
A computed value, not stored: **Attendance** + **Streaming** for a **Service Record**.

**Recorder**:
A named person authorized to enter attendance from the public app. A lightweight identity
(`name`, `token`, `active`) independent of a contact/**Person**. Their token is their access gate
and the basis for attribution — the public link is per-**Recorder** so we know who entered a number.
_Avoid_: User, Counter, Usher, Contact.

**Tally**:
An _adjustment_ to a **Service Record**'s **Attendance** or **Streaming** — the ±1 an usher enters
by tapping a key in the entry app. Carries a change, never a total, which is what lets two devices
counting the same record both land: tallies from a phone that was offline and a laptop that was not
add together instead of one overwriting the other. A Tally may not take a count below zero, and it
carries the moment it was tapped (see docs/adr/0027-attendance-tally-adjustment-vs-correction.md).
_Avoid_: Tap (the gesture, not the entry), Count (that is the number itself), Increment, Delta.

**Correction**:
An absolute value written over a **Service Record**'s **Attendance** or **Streaming** — typed into
the entry app's Type box or edited on the admin dashboard. Unlike a **Tally** it _does_ override
whatever the number was, deliberately: typing 137 is a statement about the true count, not a
contribution to it. It settles the number as of the moment it was made: a **Tally** tapped earlier
but still queued on some device is discarded when it arrives, while one tapped afterwards applies.
_Avoid_: Edit (that is the log row), Set, Override, Adjustment (that is a **Tally**).

**Record Edit**:
One entry against a **Service Record** — either a **Tally** or a **Correction** — capturing which
**Recorder** made it and when. A Tally stores both its adjustment and the value that adjustment
produced, so the log reads as a ledger ("+1 → 42") and one device's contribution stays legible; a
Correction stores only the value. Every save appends a **Record Edit** (full change log); the
**Service Record** keeps the latest edit's values and recorder for display. An edit made in the
entry app also carries the id that app minted for it, and an id already in the log is a re-send of
a write that landed rather than a second one — which is what keeps a dropped response from counting
twice (see docs/adr/0034-attendance-writes-are-idempotent-by-client-id.md).
_Avoid_: Revision, Log entry.

### Fill America

**Campaign**:
One bounded church-wide tract-and-door-hanger push, identified by a start date and an end date —
"Jun 20 - Jul 4, 2026". Roughly four a year since 2022. Its **Campaign Weeks** are derived from the
range (start, start+7, … through end), never stored as a count, so a four-week campaign needs no
schema change even though every campaign so far has been three weeks. The title is generated from
the dates and stays editable.
_Avoid_: Event (the spreadsheet's word, but this app already uses Event for calendar entries),
Blitz, Push, Reminder Run (that is the fair booth's queued send, whose glossary entry avoids the
word "Campaign" precisely because it belongs here).

**Season**:
Which of the four recurring slots in the year a **Campaign** occupies — Spring (Mar/Apr), Summer
(Jun/Jul), Fall (Aug/Sep), Winter (Dec). The axis every comparison is made along, because the
season dominates the result: Fall campaigns average 2,101 tracts and 38 **Unique Participants**
against Spring's 1,497 and Winter's 25, so a December campaign held up against the August one
before it shows a decline that is purely calendar. Stored on the Campaign and defaulted from the
start month rather than derived at read time, so an off-month campaign can be filed correctly
instead of silently mis-bucketed.
_Avoid_: Quarter (that is the Sunday School's calendar quarter), Term, Cycle, Round.

**Household**:
The durable participant unit — "Candees", "Harrisons", "Neil Tellier", "Unknown". A configured list
reused by every **Campaign**, which is what lets a family's giving be totalled across four years.
Deliberately **not** linked to a **Person**: the roster is kept by family rather than by individual,
half the entries have no single contact behind them, and a contact link would drift from the family
headcount every time someone is added to Contacts. A single adult is a Household of one. Its
**Household Contacts** say who gets its texts, and nothing else.
_Avoid_: Person (that is a contact), Family (a household of one is not a family), Participant (that
is the counted human, not the row), Team.

**Household Contact**:
A **Person** who gets a **Household**'s texts — Tyler and Carissa Candee for "Candees". Any number
per Household, and none is allowed (that Household just can't be texted). Only routes messages: it
never feeds **Size**, **Unique Participants** or any total, so the Household stays unlinked from
Contacts as far as the numbers go.
_Avoid_: Member (implies headcount), Owner.

**Non-Reporter**:
A **Household** on a **Campaign**'s roster whose **Tract Report** for one **Campaign Week** is
blank. A 0 is a report. **Text Non-Reporters** texts their **Household Contacts**, now or at a set
time; a scheduled one checks again when it sends and skips anyone whose Household has reported by
then.
_Avoid_: Missing, Late, Delinquent.

**Roster Entry**:
One **Household**'s participation in one **Campaign** — its **Size** for that campaign and its
optional **Goal**. Copied forward from the previous Campaign when a new one is created, then edited:
a household that sat one out is removed, a new one is added. The unit the campaign grid renders as
a row.
_Avoid_: Signup (that is the fair booth's), Membership, Enrollment.

**Size**:
How many people a **Household** contributed to one **Campaign** — the "x 5" that used to live inside
the spreadsheet's row label. Stored per **Roster Entry**, not on the Household, because families
grow: the Sells were 3 in 2024 and 4 in 2025, and a 2024 report must still say 3. A Household with
no explicit size counts as 1.
_Avoid_: Headcount, Members, Count.

**Campaign Week**:
One week of a **Campaign**, dated start + 7×(n−1). Holds exactly one typed number — **Door
Hangers** — and derives the rest.
_Avoid_: Week (bare), Date, Session.

**Tract Report**:
The number of tracts one **Household** distributed in one **Campaign Week** — the cell of the
roster grid, and the only per-household figure captured. Blank means nothing was reported; the
**Campaign Week**'s tract total is the sum of that week's Tract Reports, never typed.
_Avoid_: Tracts (bare — that is the derived weekly total), Distribution, Entry.

**Door Hangers**:
Door hangers distributed in one **Campaign Week**. Typed at the week level and deliberately never
attributed to a **Household**, unlike a **Tract Report** — the spreadsheet never tracked who hung
them and nobody has asked to. The church says _packets_ for these; the code says Door Hangers
throughout, because the spreadsheet's own column does and because a **Campaign** carries a door
hanger goal that has to sit beside the actual without reading as a second quantity.
_Avoid_: Packet (the church's spoken word, deliberately not the code's), Hangers, Flyers.

**Door Hanger Goal**:
A **Campaign**'s target for **Door Hangers**, measured against the door hangers its Campaign Weeks
record. Distinct from the **Goal** on a **Roster Entry**, which targets tracts: two numbers, two
units, and they are never added together or shown as one.
_Avoid_: Goal (bare — the Roster Entry has one), Packet Goal, Target.

**Unique Participants**:
How many distinct people took part — derived, never stored, at every level. For a **Campaign**, the
sum of **Size** over every **Roster Entry** with a **Tract Report** greater than zero in any week.
For a **Campaign Week**, the same sum restricted to households appearing for the _first time_ that
campaign, so the three weekly figures add up to the campaign figure without double-counting a
family that goes out all three weeks. A household that went out but reported no tracts is invisible
to this count — accepted, because the roster is the only evidence there is.
_Avoid_: Turnout (implies people-weeks), Attendance (that is the usher-entered service count),
Volunteers, Participants (bare).

### Social Media

**Sermon**:
One preached message, recorded in the app by uploading its transcript — by hand, or by the sermon
pipeline handing off a transcribed **Recording** (see `~/repos/cgen/sermon-pipeline/CONTEXT.md`). A
hand-off never replaces an existing Sermon. Identified by its
**Service Time** and date — the same key a **Service Record** uses, so AM and PM on one Sunday are
two Sermons. Owns the raw transcript and everything derived from it — **Social Quotes** and social
posts. Only sermons preached at a regular **Service Time** are recorded; funerals and outside
meetings are out of scope.
_Avoid_: Message (means an SMS in this app), Service, Recording.

**Speaker**:
The **Person** who preached a **Sermon**. Always a contact — guest evangelists and missionaries are
added to Contacts before their sermon is recorded, rather than stored as loose names. Only contacts
flagged `isPreacher` are offered as a Speaker, so the picker lists the handful of men who preach
rather than the whole church directory. The flag is person-level and stable, like `isHispanic` — a
guest evangelist keeps it between visits.
_Avoid_: Preacher (that is the flag, not the role on a given sermon), Author, Presenter.

**Social Quote**:
An excerpt of something the preacher said, lifted out of a **Sermon** transcript for use as a social
media story or post. Never paraphrased or rewritten — it carries the preacher's own words in three
forms (**Verbatim**, **Cleaned**, **Polished**) so the choice of how literal to be stays with him.
Distinct from a **Quote** (`quotes` table), which is a quote by _another author_ captured into the
sermon-prep research corpus.
_Avoid_: Quote (means the research corpus), Pull quote, Soundbite.

**Verbatim**:
The exact transcript span behind a **Social Quote**, character-for-character apart from sentence
spacing. The receipt — what was actually said, always viewable, never posted directly.

**Cleaned**:
The **Social Quote** with disfluencies removed — "uh", stutters, false starts, doubled words. No word
added, substituted, or reordered. The default form, and the one shown first.
_Avoid_: Edited, Corrected.

**Polished**:
An alternative form of the **Social Quote** offered alongside the **Cleaned** one, allowed to fix
grammar and supply elided words so the line stands alone out of context. Still the preacher's words
and meaning — it may repair a sentence, never write one. Offered, never chosen automatically.
_Avoid_: Rewritten, Paraphrased.

**Reflection**:
A short social post (~100-200 words) written from one portion of a **Sermon** — the second thing a
Sermon produces alongside its **Social Quotes**. Unlike a Social Quote it is not the preacher's exact
words: the AI may frame, connect, and write engagingly in order to give people something to sit with
during the week. What it may not do is add doctrine or **Scripture** the sermon did not preach.
A Sermon yields 3-5.
_Avoid_: Blog post (too long), Caption (too short), Devotional (means a Gwendolyn devotional here).

**Scripture Floor**:
The one hard limit on a **Reflection**'s liberty: it may reference only passages the preacher
actually cited in that sermon, and must render them in the **AKJV**. It may never introduce a
passage the sermon did not preach. Matches the existing rule in devotion generation.

**AKJV**:
The Authorized King James Version — the only Bible text this church uses, and the only wording any
generated **Reflection** may quote. Scripture references link to BibleGateway with `version=AKJV`.

**Rank**:
The ordering and `high`/`medium`/`low` tier the AI assigns each **Social Quote** and **Reflection**,
with a one-line reason, so the strongest results sort to the top. Advisory only — nothing is hidden
by a low rank, and the preacher is always the editor. Deliberately a tier and an order rather than a
number, because models rank within a batch far better than they self-score.
_Avoid_: Score, Confidence (imply a calibrated number).

**Favorite**:
A **Social Quote** or **Reflection** the preacher hearted. Outranks **Rank** entirely — a favorite
sorts to the top whatever tier the model gave it, because his judgement beats the model's. Ordering
is favorites, then unused before used, then Rank tier, then the model's within-batch order.

**Big Idea**:
The single statement the preacher wanted people to leave with, extracted as its own field on the
**Sermon** rather than as one more **Social Quote**. Usually said outright ("I want you to leave with
one statement…"). The anchor the week's **Reflections** are written around.
_Avoid_: Theme, Thesis, Takeaway.

**Cited Scripture**:
A passage the preacher actually referenced in a **Sermon**, recorded per sermon so the archive can
answer "have I preached this before, and when?" Also the whitelist the **Scripture Floor** enforces —
a **Reflection** may reference only these.
_Avoid_: Text, Reference (too generic), Passage (means a generated devotion passage here).

**Series**:
An optional name grouping **Sermons** preached as one arc — e.g. "Jesus is the Way, the Truth, and
the Life". Typed by the preacher, not inferred. A Sermon with no Series is normal, not incomplete.

**Quote Context**:
The few sentences on either side of a **Social Quote** in the transcript, shown so the preacher can
widen or narrow the cut to find the right line. Derived from the stored span offsets at render
time — never stored.

**Events Story**:
The weekly "Upcoming events" graphic: one 1080×1920 Canva design showing the next five chosen
**Events** from the printed calendar. Posted as a Facebook and Instagram Story. The same design is
edited each week rather than a new one being made. Nothing in it is saved in Canva until Tyler
approves the draft.
_Avoid_: Graphic, Flyer, **Shifts Card** (another 1080×1920 image).

**Story Line**:
One of the five fixed positions on an **Events Story**: a date block (day number, month) beside a
day/time line ("Saturday @ 4 pm", or just "Thursday" when there is no time) and a two-line title.
Filled top to bottom in date order.
_Avoid_: Slot (a Fair Booth and Devotion term), Row.

**Story Run**:
One pass through the weekly workflow: choose five **Events**, draft the **Events Story** in Canva,
approve the preview, and schedule it as a Story at the chosen post time. Stored, so an unapproved
draft can be picked up again and past weeks can be looked back on.
_Avoid_: Job, Batch.

**Connection**:
A saved sign-in to an outside service that Central Flock acts through, currently Canva and
Metricool. Checked at the start of every **Story Run**. A failed Connection stops the run before
anything is edited and offers Reconnect.
_Avoid_: Integration, Account.

**Bot**:
An outside AI signed in to Central Flock through MCP, such as the Grok devotion bot. It can use
only the **Areas** ticked when it signed in, stays signed in until it is switched off in Settings
or goes 90 days unused, and never sends texts or messages. The screens call the feature "the
Shepherd's Assistant". The reverse of a **Connection**, which is Central Flock signing in elsewhere.
_Avoid_: Connection, Assistant (in code and docs), Agent, Client, Integration.

**Area**:
A group of a **Bot**'s tools that is approved as one, such as "Devotions — read" or "Nursery —
read". Reading and changing the same data are separate Areas.
_Avoid_: Scope, Permission.

### Sign-in

**Owner**:
The one person who signs in to a Central Flock instance. Each church runs its own instance (its
own deployment, database and domain), so an instance has exactly one Owner and no other accounts.
Distinct from a **Recorder**, who only enters attendance through the public app, and from an AI
assistant, which acts through an approved connection.
_Avoid_: User, Admin, Account.

**Passkey**:
A sign-in key the Owner registered with the instance, kept by an authenticator such as iCloud
Keychain or a password manager like Bitwarden, and unlocked with Face ID, Touch ID or the manager's
PIN. An authenticator may sync it to several devices, so a Passkey is named for where it is kept,
not for one device. The Owner may hold several; removing one cuts it off on every device that
syncs it, signs the Owner out everywhere, and leaves the others working.
_Avoid_: Credential, Security key, Token.

**Sign-in Code**:
A short one-time code emailed to the Owner's address, good for a few minutes and a few tries. The
only way in without a **Passkey**: it is how the Owner first signs in to a new instance and how
they get back in after losing every device, and in both cases they are then offered to register a
Passkey. There is no password.
_Avoid_: OTP, Magic link, Password, Verification code.

### Home

**Pin**:
A page of the app the **Owner** chose to keep on Home: its exact address (filters and tabs
included, so it reopens what was pinned) and a label they can rename. Any page can be pinned;
outside websites cannot. A Pin points at an address, not at a record, so deleting what it shows
leaves the Pin in place, opening a "not found" page until it is removed.
_Avoid_: Favorite (a **Social Quote** term), Bookmark, Shortcut.

**Week Ahead**:
Home's list of the next seven days, starting today, grouped by day, with empty days hidden. Each
service on a day (by **Service Time**, or a one-off service) shows its **Service Order** songs, its
**Special** (kind and performers, never the song) and its **Nursery Assignments** together; the day also lists calendar events, scheduled
messages and birthdays and anniversaries. A service drops off once it has started. It reads what
the other features store and owns no data of its own.
_Avoid_: This Week (the church week runs Sunday to Saturday; this does not), Agenda, Upcoming.

### Confirmations

**Confirm Button**:
A button that asks before acting by arming on the first tap: its label changes to name the
consequence ("Delete?", "Replace passage?") and only a second tap acts. The default way to ask
before any destructive or overwriting action.
_Avoid_: Confirm modal, Double-check, Are-you-sure dialog.

**Confirm Dialog**:
A modal kept only where asking means showing something the button can't: a review before acting
(Send to N recipients, Clear empty households), or a consequence that takes a sentence to explain
(removing a Shepherd's Assistant, clearing Calendar Print's inline schedule selections). The
leave-page prompt for unsaved changes is one too.
_Avoid_: Confirm modal (ambiguous), Popup.

## Relationships

- A fair day has one or two **Slots**; a **Signup** is created against exactly one **Slot**
- A person's **Signups** on one day collapse into one or more **Shifts** (contiguous run, single role)
- A **Shifts Card** shows all **Shifts** for exactly one person on exactly one fair
- A fair has one **Reminder Run** per day; a Run covers exactly one day
- A **Reminder Run** produces one **Shift Reminder** per person with a **Signup** on the day it covers
- A **Shift Reminder** describes only the **Shifts** on the Run's day — never the person's whole fair
- A **Service Time** has many **Service Records** (one per date it is held)
- A **Service Record** belongs to exactly one **Service Time** and holds one **Attendance** and one **Streaming** value
- A **Service Record** has many **Record Edits**; its current value is the latest **Record Edit**
- A **Record Edit** is attributed to one **Recorder** (or to the admin, for in-app corrections)
- A **Record Edit** is either a **Tally** (an adjustment) or a **Correction** (an absolute value)
- **Tallies** against one **Service Record** commute — order of arrival cannot change the total
- A **Correction** supersedes every **Tally** tapped before it, even one that arrives later;
  **Tallies** tapped after it apply on top — so a Tally carries the moment it was tapped
- **Total Attendance** is derived, never entered directly
- A **Sermon** belongs to exactly one **Service Time** on exactly one date; that pair is unique
- A **Sermon** has exactly one **Speaker**, who is always a **Person**
- A **Sermon** is created from at most one **Recording**; a **Recording** is the media file, never the Sermon itself
- A **Sermon** and a **Service Record** for the same (**Service Time**, date) describe the same gathering
- A **Sermon** has many **Social Quotes**; each belongs to exactly one Sermon
- Every **Social Quote** has one **Verbatim** span, one **Cleaned** form, and one **Polished** form
- **Quote Context** is derived from a **Social Quote**'s span offsets, never stored
- A **Sermon** has 3-5 **Reflections**; each belongs to exactly one Sermon
- Every **Social Quote** and **Reflection** carries a **Rank**
- A **Reflection** is bound by the **Scripture Floor**; a **Social Quote** is bound by the transcript itself
- Re-uploading a transcript deletes that **Sermon**'s **Social Quotes** and **Reflections** and regenerates
- A **Sermon** has at most one **Big Idea**, many **Cited Scriptures**, and optionally one **Series**
- A **Reflection** may reference only the **Cited Scriptures** of its own **Sermon**
- A **Social Quote** may be promoted into the **Quote** corpus, citing its **Sermon** as the source
- A **Draft** is created only by an explicit save; an **Unsent Message** is created only by typing
- An **Unsent Message** is scoped to one device and one compose context; a **Draft** is server-side
- An **Unsent Message** captured against a **Draft** holds unsaved edits to it, never a second Draft
- Sending, explicitly saving, or discarding retires the **Unsent Message** for that context
- _Discard_ detaches compose from its **Draft**; _Delete_ destroys the **Draft** — never the same act
- A **Nursery Worker** is exactly one **Person**, plus nursery-specific caps and eligibility
- A **Nursery Assignment** places one **Nursery Worker** in one slot of one **Service Time** on one date
- A **Double Booking** is derived from one **Nursery Assignment** and one **Special Music** performance
  sharing a **Person**, a date, and a **Service Time** — never stored
- **Nursery Assignments**, **Special Music**, **Service Records**, **Sermons**, and **Music Schedules**
  all name their service by **Service Time**; none of them keeps its own service enum
- A **Nursery Schedule** covers one month, a **Special Music Schedule** one quarter; each prints as
  exactly one page
- **Footer Blocks** belong to a schedule _type_ in settings, not to a schedule — every
  **Nursery Schedule** ever exported prints the current ones
- One export produces zero or more **Master Copies** followed by one **Recipient Copy** per selected
  person, household, or **Guest Performer**
- The members of one household share a single **Recipient Copy**
- A **Gwendolyn Devotional** has one **Original** and many **Scripture Blocks**; each Scripture
  Block has one or more **Fragments**
- A **Scripture Block** has zero or more **Findings**, derived from the **Bible Text**, never stored
- A **Dismissal** belongs to exactly one **Finding** and is retired by an edit to what that Finding
  is about
- A **Correction Note** is derived from a **Gwendolyn Devotional**'s **Original**, its current
  **Scripture Blocks**, and their open **Findings**

## Example dialogue

> **Dev:** "Becky worked 3-7 on Saturday. Her roster row says 2 signups but her card shows one bullet —
> which number is right?"
> **Domain expert:** "Both. The booth is split 2-6 and 6-10, so she signed up twice; she only showed up
> once. The card is what she experiences, the roster count is what I track."
> **Dev:** "So if she's Worker until 6 and Unit Leader after, is that still one **Shift**?"
> **Domain expert:** "No — she's in charge for the second half. That has to be its own line."

> **Dev:** "You typed 137 on the laptop, but your phone still has three taps it never sent. When
> they finally go through, is it 137 or 140?"
> **Domain expert:** "137. When I type a number I've just counted the room — that's the number.
> Those three taps were part of getting to it."
> **Dev:** "And if you tap once more on the phone after typing 137?"
> **Domain expert:** "Then it's 138. That one's new."

> **Dev:** "Someone signs up for Saturday on Saturday afternoon. Saturday's **Reminder Run** already
> went out Friday night — do they get a **Shift Reminder**?"
> **Domain expert:** "No, and that's fine — they signed up the day of, they know they're working.
> What can't happen is somebody signing up Thursday for Saturday and the Friday night text skipping
> them because I queued it on Wednesday."

## Flagged ambiguities

- "confirm modal" was used for both the new double-tap button and the dialog it replaces — resolved:
  the double-tap button is a **Confirm Button**, the modal is a **Confirm Dialog**.
- "shifts" was used for both stored rows and the merged person-facing unit — resolved: rows are
  **Signups**, the merged unit is a **Shift**. The roster count and `minSignupsForBold` deliberately
  keep counting **Signups**; their labels say "signups" so the two numbers don't get conflated.
- "time slot" is overloaded and deliberately left alone. The printed grid footer tells volunteers to
  "put your initials in the time slot above" — that is a **Slot**. But template 28's `{{timeSlot}}`
  variable renders a **Shift**. The variable name is baked into the template and is not worth a
  migration; the resolver treats `{{timeSlot}}` as "this person's **Shifts** on the Run's day."
  A new variable should be named for what it holds, not copied from this one.
- "real time" for attendance meant two different things — the count on a second screen being
  _current when you look at it_ (what was wanted) versus _pushed the instant it changes_ (what the
  phrase implies). Resolved as polling while a screen is visible plus a refetch on focus/wake, not
  streaming: docs/adr/0028-attendance-live-sync-by-polling.md.
- "Category" (Church Metrics term for a configurable metric with Format/Kind/parent) was
  considered and rejected — for v1 the metrics are the two fixed fields Attendance and Streaming,
  and the configurable entity is the **Service Time** instead.
- "service type" meant three different things — the nursery's `sunday_school|morning|evening|
wednesday_evening` enum, special music's `sunday_am|sunday_pm|wednesday_pm|other` enum, and the
  **Service Time** table that everything newer already used. Resolved: **Service Time** is the only
  vocabulary; both enums migrate to `service_time_id`. Special music's `other` becomes a null
  `service_time_id` with a free-text label, matching what **Music Schedule** already does for a
  one-off service.
- "Footer Block" was cited under **Notes Block** as a term to avoid but was never defined —
  resolved: it is the quote/note/spacer list under the table on a **Nursery Schedule** or
  **Special Music Schedule**, and unlike a **Notes Block** it lives in settings per schedule type
  rather than on the edition.
- "Kim Stewart" existed twice with no link between them — as a `nursery_workers` row and as a
  `people` row — which is what made double booking undetectable. Resolved: a **Nursery Worker** is
  always a **Person**. Note the two names need not match: worker "Yuny Mejia" is contact "Juni
  Salgado", which is why the name override exists and why matching on name string was rejected
  (there are eight Kims in `people`).
- "KJV" and "AKJV" are both used for the church's Bible — the **Reflection** prompt says AKJV, the
  devotion-passage generator says KJV. Resolved: the church's version is the **AKJV**, and the
  **Bible Text** holds it. The two differ in little more than spelling, which the Scripture Check
  ignores anyway; the generator's prompt wording is the stray.

## Prayer Sheet

**Prayer Sheet**:
The weekly half-sheet (5.5×8.5") printed front and back and handed to congregation members.
Front: rolling window of prayer requests grouped by Sunday. Back: the **Ministry List**.
Two copies print side-by-side on one landscape letter page (two-page PDF: page 1 = two fronts,
page 2 = two backs). Not to be confused with a **Prayer Request** (an SMS sent to the Prayer Warriors).

**Edition**:
One versioned print run of the **Prayer Sheet**, covering the most recent N Sundays (default 4,
flexible). Each Edition is a self-contained artifact: it owns its own copies of the **Sunday
Groupings** and **Prayer Entries**, its own **Theme Color**, and its **Column Split**. Editions
are always editable, even after a newer one exists. When a new Edition is created, it auto-copies
all Sundays from the previous Edition and appends one new empty Sunday for the current week.
_Avoid_: Version, Issue, Print run.

**Sunday Grouping**:
One dated section within an **Edition** — a Sunday date heading ("Sunday, October 11") plus its
ordered list of **Prayer Entries**. An Edition holds its own copies of Sunday Groupings; the same
Sunday may appear (with different entry text) in consecutive Editions as entries get updated each
week.
_Avoid_: Week, Section.

**Prayer Entry**:
A single line within a **Sunday Grouping** — a free-text string like "Linda H – lung cancer
surgery". Owned by the Sunday Grouping (not shared across Editions). Edited inline in the editor.
_Avoid_: Request (overloaded with the SMS Prayer Request concept), Item.

**Theme Color**:
The accent color for a given **Edition** — applied to the title, date-range heading, and Ministry
List heading. Auto-assigned from the Edition's Sunday-of-month position (1st–5th Sunday → one of
five configurable colors from the **Color Rotation**). Overridable per Edition from the preset
palette.

**Color Rotation**:
The five-slot mapping stored in **Prayer Sheet Settings** that assigns a color to each Sunday
position in the month (1st through 5th). Each slot picks from the preset palette; a color chosen
in one slot is removed from the other slots' dropdowns (no duplicates). Black is always available.

**Column Split**:
An integer stored on an **Edition** that says "put the first N Sunday Groupings in the left
column, the rest in the right." Null means auto (split at the midpoint). Overridable per Edition
via nudge arrows in the editor.

**Ministry List**:
The global ordered bullet list on the back side of every **Prayer Sheet** (~35 ministry areas).
Shared across all Editions — not snapshotted per Edition. Edited in Prayer Sheet Settings.
_Avoid_: Back side (the physical side), Ministries (the items themselves).

**Prayer Sheet Settings**:
A singleton settings record holding the title ("CBC PRAYER SHEET"), the scripture text and
reference (Isaiah 65:24), the **Color Rotation**, and the **Ministry List**. One record, shared
across all Editions. Edited at `/prayer-sheet/settings`.

**Documents** (nav group):
The sidebar nav group for features that produce a printed or published artifact handed to people.
Replaces the former "Schedules" label. Contains: Special Music, Nursery, Music Schedule, Workers'
Notes, Sunday School Roll, Fair Booth, Calendar Print, Verse Strips, and Prayer Sheet.
_Avoid_: Schedules (the former label).
