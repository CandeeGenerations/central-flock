import {readFileSync, readdirSync} from 'node:fs'
import path from 'node:path'
import {describe, expect, it} from 'vitest'

// The top bar names every page from its route's `staticData.pageName` (src/lib/page-name.ts), and a Pin
// starts with that name as its label. A new page without one would show "Central Flock".
const ROUTES = path.resolve(__dirname, '../routes/_app')

function routeFiles(dir: string): string[] {
  return readdirSync(dir, {withFileTypes: true}).flatMap((e) =>
    e.isDirectory() ? routeFiles(path.join(dir, e.name)) : e.name.endsWith('.tsx') ? [path.join(dir, e.name)] : [],
  )
}

describe('page names', () => {
  const files = routeFiles(ROUTES)

  it('finds the app routes', () => {
    expect(files.length).toBeGreaterThan(50)
  })

  it.each(files.map((f) => [path.relative(ROUTES, f), f]))('%s declares staticData.pageName', (_, file) => {
    expect(readFileSync(file, 'utf8')).toMatch(/staticData: \{pageName: '[^']+'\}/)
  })
})
