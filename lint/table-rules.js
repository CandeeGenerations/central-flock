// Local oxlint rule for docs/conventions/tables.md: a page's table is the shared DataTable
// (src/components/ui/data-table.tsx, TanStack Table), never the raw shadcn Table primitives. Registered in
// .oxlintrc.json (jsPlugins); off only inside src/components/ui. A grid that is not a list (grouped headers,
// multi-cell editors) disables it on the import line with a reason.

const SEE = 'See docs/conventions/tables.md.'
const BANNED = new Map([
  [
    '@/components/ui/table',
    'Build tables with DataTable from @/components/ui/data-table, not the raw Table primitives.',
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
    // A hand-built <table> skips DataTable the same way the raw primitives would. Print layouts and grids that
    // are not lists (fair booth grids, printed sheets) disable it at the top of the file with a reason.
    'no-raw-table': {
      create(context) {
        return {
          JSXOpeningElement(node) {
            if (node.name.type === 'JSXIdentifier' && node.name.name === 'table')
              context.report({
                node,
                message: `Build tables with DataTable from @/components/ui/data-table, not a raw <table>. ${SEE}`,
              })
          },
        }
      },
    },
    // Every paged list offers the page-size picker and remembers its page (Tyler, Dec 2026). useTablePaging
    // (src/hooks/use-table-paging.ts) gives both: spread its `paging` into DataTable's paging prop.
    'paging-size-picker': {
      create(context) {
        return {
          JSXAttribute(node) {
            if (node.name.type !== 'JSXIdentifier' || node.name.name !== 'paging') return
            const owner = node.parent
            if (!owner || owner.name?.type !== 'JSXIdentifier' || owner.name.name !== 'DataTable') return
            const value = node.value?.type === 'JSXExpressionContainer' ? node.value.expression : null
            if (!value || value.type !== 'ObjectExpression') return
            const ok = value.properties.some(
              (p) =>
                p.type === 'SpreadElement' ||
                (p.type === 'Property' && p.key.type === 'Identifier' && p.key.name === 'sizeOptions'),
            )
            if (!ok)
              context.report({
                node,
                message: `A paged DataTable offers the page-size picker and remembers its page: spread useTablePaging's paging (src/hooks/use-table-paging.ts). ${SEE}`,
              })
          },
        }
      },
    },
  },
}
