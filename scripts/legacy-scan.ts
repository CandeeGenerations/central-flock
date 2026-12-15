// Fails when the modern-web-guidance legacy scan finds anything (`pnpm lint` runs it, so CI does too).
// The CLI itself always exits 0, so this reads its JSON count and prints the readable report on failure.
// The version is pinned in package.json: a new release can add rules, so bump it on purpose and fix
// what the new version finds in the same PR. See docs/conventions/modern-web.md.
import {execFileSync} from 'node:child_process'

const cli = ['exec', 'modern-web-guidance', 'legacy-scan', '.']
const run = (args: string[]) => execFileSync('pnpm', [...cli, ...args], {encoding: 'utf8'})

const {totalFindings} = JSON.parse(run(['--json'])) as {totalFindings: number}
if (totalFindings > 0) {
  console.error(run([]))
  console.error(`legacy-scan: ${totalFindings} finding(s). Fix them; see docs/conventions/modern-web.md.`)
  process.exit(1)
}
console.log('legacy-scan: 0 findings')
