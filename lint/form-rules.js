// Local oxlint rules for docs/conventions/forms.md. Registered in .oxlintrc.json (jsPlugins).
//
// - no-legacy-form-hooks: the pre-Form hooks (useAutosave, useUnsavedChanges) are reached through
//   the form layer (useFormAutosave, useFormUnsavedChanges). Type-only imports are fine. A page that
//   keeps one on purpose (the music service editor's autosave channels) disables it with a reason.
// - no-field-state-in-form: inside a <form>, a control bound with onChange={(e) => setX(e.target.value)}
//   is per-field useState, which the form should hold: render it through form.AppField instead.

const SEE = 'See docs/conventions/forms.md.'
const LEGACY = new Map([
  ['@/hooks/use-autosave', 'Autosave a form with useFormAutosave from @/hooks/use-form-autosave.'],
  [
    '@/hooks/use-unsaved-changes',
    'Hold a page for a form with useFormUnsavedChanges from @/hooks/use-form-unsaved-changes.',
  ],
])

/** `e.target.value` or `e.target.checked`, for any parameter name. */
function isTargetValue(node) {
  return (
    node?.type === 'MemberExpression' &&
    node.object?.type === 'MemberExpression' &&
    node.object.property?.name === 'target' &&
    (node.property?.name === 'value' || node.property?.name === 'checked')
  )
}

/** The arrow's body is a call `setSomething(e.target.value)` (or the block's only statement is). */
function settsFieldState(fn) {
  if (fn?.type !== 'ArrowFunctionExpression' && fn?.type !== 'FunctionExpression') return false
  let body = fn.body
  if (body?.type === 'BlockStatement') {
    if (body.body.length !== 1 || body.body[0].type !== 'ExpressionStatement') return false
    body = body.body[0].expression
  }
  return (
    body?.type === 'CallExpression' &&
    body.callee?.type === 'Identifier' &&
    /^set[A-Z]/.test(body.callee.name) &&
    isTargetValue(body.arguments[0])
  )
}

function insideForm(node) {
  for (let n = node.parent; n; n = n.parent) {
    if (
      n.type === 'JSXElement' &&
      n.openingElement?.name?.type === 'JSXIdentifier' &&
      n.openingElement.name.name === 'form'
    )
      return true
  }
  return false
}

export default {
  meta: {name: 'central-flock-forms'},
  rules: {
    'no-legacy-form-hooks': {
      create(context) {
        return {
          ImportDeclaration(node) {
            const message = LEGACY.get(node.source.value)
            if (!message || node.importKind === 'type') return
            if (node.specifiers.length > 0 && node.specifiers.every((s) => s.importKind === 'type')) return
            context.report({node, message: `${message} ${SEE}`})
          },
        }
      },
    },
    'no-field-state-in-form': {
      create(context) {
        return {
          JSXAttribute(node) {
            if (node.name?.name !== 'onChange') return
            const fn = node.value?.type === 'JSXExpressionContainer' ? node.value.expression : null
            if (!settsFieldState(fn) || !insideForm(node)) return
            context.report({
              node,
              message: `A field inside a <form> belongs to the form: render it through form.AppField rather than a useState setter. ${SEE}`,
            })
          },
        }
      },
    },
  },
}
