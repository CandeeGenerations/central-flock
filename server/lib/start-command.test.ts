import {readFileSync} from 'node:fs'
import {describe, expect, it} from 'vitest'

// @simplewebauthn/server (sign-in, ADR 0046) loads tsyringe, which throws as soon as it loads unless
// the reflect-metadata polyfill is in place. The production bundle runs it before any of our code
// could load the polyfill, and the dev server and Vitest never load it eagerly, so only the start
// command can guarantee the order. Without it, every sign-in request in production answers 500.
describe('pnpm start', () => {
  it('preloads reflect-metadata before the server', () => {
    const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
      scripts: Record<string, string>
    }
    expect(pkg.scripts.start).toMatch(/--import reflect-metadata .*\.output\/server\/index\.mjs/)
  })
})
