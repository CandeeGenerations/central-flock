# Modern web platform (legacy scan)

Code uses current web platform and JavaScript features rather than the older patterns they replace.
Google Chrome's **modern-web-guidance** legacy scan (`modern-web-guidance`, pinned to an exact version)
checks for those patterns, and `pnpm lint` fails on any finding (`pnpm legacy-scan`,
`scripts/legacy-scan.ts`). Docs and test files aren't scanned.

## Use

- **Enter to submit, add or commit in an input:** `isEnterKey(e)` from `src/lib/keyboard.ts`, which leaves
  the Enter that confirms a word in an IME (Chinese, Japanese, Korean typing) alone.

  ```tsx
  // src/pages/templates-page.tsx
  onKeyDown={(e) => {
    if (isEnterKey(e)) handleUpdate()
    if (e.key === 'Escape') setEditingId(null)
  }}
  ```

- **A sorted or reversed copy of an array:** `arr.toSorted(...)` / `arr.toReversed()`. For a `Set` or
  `Map`, `Array.from(set).sort()`.
- **Grouping into an object of arrays:** `Object.groupBy(items, (x) => x.key)`. Its values can be
  `undefined`, so read them with `?? []`.
- **A promise resolved from outside:** `Promise.withResolvers()`.
- **Wrapping an error:** `new Error(message, {cause: err})`.
- **Theme:** the theme provider sets `<meta name="color-scheme">` alongside the `.dark` class.

TypeScript's `lib` is ES2024 in both configs, so these type-check; Node 24 and current browsers have them.

## Don't

- Check `e.key === 'Enter'` in an `onKeyDown` that submits or commits.
- Copy an array just to sort or reverse it (`[...arr].sort()`, `arr.slice().reverse()`).
- Group with a `reduce` into `{}`, or keep `resolve` in an outer `let`.
- Bump `modern-web-guidance` without running `pnpm legacy-scan`: a new version can add rules, so fix what
  it finds in the same PR. A finding that is a false positive gets reworded code, not a skip.

To see what a rule wants: `pnpm exec modern-web-guidance retrieve <guide-id>`.
