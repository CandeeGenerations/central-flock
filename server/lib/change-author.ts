import {AsyncLocalStorage} from 'node:async_hooks'

// Who is making the History Changes recorded inside `byBot` (plans/central-flock-mcp.md decisions 24
// and 31): a Bot's Changes end "(by Grok)", so each History says which edits a Bot made. Your own
// Changes carry no suffix. Shared by every History (Calendar Print, Special Music).
const changeAuthor = new AsyncLocalStorage<string>()

/** Runs `fn` with every Change it records worded as the named Bot's. */
export function byBot<T>(botName: string, fn: () => T): T {
  return changeAuthor.run(botName, fn)
}

/** A Change's description, with "(by <Bot>)" when a Bot is making it. */
export function authored(description: string): string {
  const author = changeAuthor.getStore()
  return author ? `${description} (by ${author})` : description
}
