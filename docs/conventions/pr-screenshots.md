# PR screenshots

A PR that changes anything a person sees shows it in its description: a screenshot of the new state
(and the old one, when something changed rather than appeared), in light and dark mode.

## Use

- **Host the images on the `pr-screenshots` branch**, in a folder named after the PR number
  (`104/sidebar-version-light.png`). The branch has no app code and never merges, so images stay out
  of `staging` and `main`. Add a folder with a commit on top; never force-push the branch.
- **Embed them with the blob URL and `?raw=true`**, which renders for anyone who can see the
  repository (it's private, so `raw.githubusercontent.com` links don't work without a token):

  ```md
  ![Light](https://github.com/CandeeGenerations/central-flock/blob/pr-screenshots/104/sidebar-version-light.png?raw=true)
  ```

- **Take them with Playwright** at `deviceScaleFactor: 2`, cropped to the part that changed, on the
  dev server (`CENTRAL_FLOCK_SANDBOX=1 pnpm dev`) or the PR environment. Seed data only: never real
  names or numbers.
- Open the PR first if needed, so the folder can carry its number, then edit the description.

## Don't

- Commit screenshots to a feature branch: they would land in `staging` and `main`.
- Screenshot staging or production: they hold real people's data.
- Skip them for a visible change. A change with nothing to see (server code, CI, docs) needs none.
