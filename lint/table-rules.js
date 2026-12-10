// Local oxlint rule for docs/conventions/tables.md: a page's table is the shared DataTable
// (src/components/ui/data-table.tsx, TanStack Table), never the raw shadcn Table primitives or the old
// hand-rolled sort header. Registered in .oxlintrc.json (jsPlugins). Pages not yet converted are listed in
// the override that turns it off; the list shrinks as Phase 6 converts each section.

const SEE = 'See docs/conventions/tables.md.'
const BANNED = new Map([
  [
    '@/components/ui/table',
    'Build tables with DataTable from @/components/ui/data-table, not the raw Table primitives.',
  ],
  [
    '@/components/ui/sortable-table-head',
    'Sorting is built into DataTable (@/components/ui/data-table): give the column an accessor and a sortFn.',
  ],
])

export default {
  meta: {name: 'central-flock-tables'},
  rules: {
    'use-data-table': {
      create(context) {
        return {
          ImportDeclaration(node) {
            const message = BANNED.get(node.source.value)
            if (message) context.report({node, message: `${message} ${SEE}`})
          },
        }
      },
    },
  },
}
