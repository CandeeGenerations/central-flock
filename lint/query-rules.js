// Local oxlint rules for docs/conventions/data-loading.md: every TanStack Query read goes through a
// queryOptions factory in src/lib/queries/, with keys from queryKeys (src/lib/query-keys.ts).
// Registered in .oxlintrc.json (jsPlugins); the factories, the key files and tests are exempt there.

const SEE = 'See docs/conventions/data-loading.md.'

function propName(node) {
  if (node.computed) return null
  if (node.key.type === 'Identifier') return node.key.name
  if (node.key.type === 'Literal') return String(node.key.value)
  return null
}

export default {
  meta: {name: 'central-flock'},
  rules: {
    // `queryKey: ['person', id]` drifts from the real key. Use a queryKeys entry, or extend one:
    // `[...queryKeys.people, 'search-index']`.
    'no-inline-query-key': {
      create(context) {
        return {
          Property(node) {
            if (propName(node) !== 'queryKey' || node.value.type !== 'ArrayExpression') return
            const first = node.value.elements[0]
            if (first && first.type === 'SpreadElement') return
            context.report({node: node.value, message: `Build query keys from queryKeys, not an inline array. ${SEE}`})
          },
        }
      },
    },
    // A queryFn outside src/lib/queries/ means a read that skipped its factory.
    'no-query-fn-outside-factories': {
      create(context) {
        return {
          Property(node) {
            if (propName(node) !== 'queryFn') return
            context.report({
              node,
              message: `Add a queryOptions factory in src/lib/queries/ instead of an inline queryFn. ${SEE}`,
            })
          },
        }
      },
    },
  },
}
