// Local oxlint rule for docs/conventions/hotkeys.md: keyboard shortcuts are TanStack Hotkeys (useHotkey /
// useHotkeys from @tanstack/react-hotkeys), registered in the component that owns the action, never a
// hand-written keydown listener on window or document. Registered in .oxlintrc.json (jsPlugins).

const SEE = 'See docs/conventions/hotkeys.md.'
const GLOBAL_TARGETS = new Set(['window', 'document'])
const KEY_EVENTS = new Set(['keydown', 'keyup', 'keypress'])

export default {
  meta: {name: 'central-flock-hotkeys'},
  rules: {
    'no-global-key-listener': {
      create(context) {
        return {
          CallExpression(node) {
            const callee = node.callee
            if (callee.type !== 'MemberExpression' || callee.computed) return
            if (callee.property.type !== 'Identifier' || callee.property.name !== 'addEventListener') return
            const target = callee.object
            if (target.type !== 'Identifier' || !GLOBAL_TARGETS.has(target.name)) return
            const event = node.arguments[0]
            if (!event || event.type !== 'Literal' || !KEY_EVENTS.has(event.value)) return
            context.report({
              node,
              message: `Register keyboard shortcuts with useHotkey from @tanstack/react-hotkeys, not a ${event.value} listener on ${target.name}. ${SEE}`,
            })
          },
        }
      },
    },
  },
}
