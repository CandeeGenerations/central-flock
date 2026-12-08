import {readFileSync} from 'node:fs'
import path from 'node:path'
import type {Plugin} from 'vite'
import {defineConfig} from 'vitest/config'

/**
 * Tests run without TanStack Start's compiler, so a `*.functions.ts` module would load its server code
 * (and the database) in a frontend test. Each becomes a stub whose exports reject: a test that needs
 * one mocks the `*-api.ts` function that calls it.
 */
function stubServerFunctions(): Plugin {
  return {
    name: 'central-flock:stub-server-functions',
    enforce: 'pre',
    load(id) {
      const file = id.split('?')[0]
      if (!file.endsWith('.functions.ts')) return null
      const names = [...readFileSync(file, 'utf8').matchAll(/^export const (\w+)/gm)].map((m) => m[1])
      const stub = (name: string) =>
        `export const ${name} = () => Promise.reject(new Error('${name} is a server function; it needs the TanStack Start build'))`
      return names.map(stub).join('\n')
    },
  }
}

// Offline unit tests. The live AI smoke tests (*.ai.test.ts) run via vitest.ai.config.ts.
export default defineConfig({
  plugins: [stubServerFunctions()],
  resolve: {
    // Same `@` alias as vite.config.ts, so frontend modules can be unit-tested.
    alias: {'@': path.resolve(import.meta.dirname, './src')},
  },
  test: {
    include: ['server/**/*.test.ts', 'src/**/*.test.ts'],
    exclude: ['**/node_modules/**', 'server/**/*.ai.test.ts'],
    environment: 'node',
    setupFiles: ['server/test/unit-setup.ts'],
  },
})
