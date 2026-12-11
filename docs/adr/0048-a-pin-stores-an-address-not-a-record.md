---
status: accepted
---

# A Pin stores an address, not a record

Any page of the app can be pinned to Home: a person, a filtered contacts list, one week's Music
Schedule, a Fair Booth day, a settings tab. So a **Pin** stores the page's address (path plus search
params) and a label the Owner can rename, and nothing else. It replaces `pinned_items`, which pointed
at a row by type and id and only knew people, groups and templates (and had no way to create one).

## Considered options

- **A typed pointer per kind of record** (the old `pinned_items` shape). Rejected: each new kind
  needs its own lookup, label and link code, and most pages worth pinning (a list with filters, a
  week, a settings tab) are not one record.
- **Outside links as well.** Rejected by the Owner: Pins are for the app's own pages.

## Consequences

- Deleting what a Pin shows does not remove the Pin. It stays, opens the app's "not found" page,
  and the Owner unpins it. Nothing cascades from any other table.
- Renaming a route breaks the Pins that point at it. A route rename should rewrite stored Pin
  addresses in the same migration.
- The label is copied from the page's name when pinning, so renaming a person later does not change
  an existing Pin's label.
