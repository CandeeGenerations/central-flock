// Local oxlint rules for docs/conventions/ui-components.md. Registered in .oxlintrc.json (jsPlugins); off only
// inside src/components/ui, where the shared pickers and Button themselves live.

const SEE = 'See docs/conventions/ui-components.md.'
const PICKERS = new Map([
  ['date', 'Pick a date with DatePicker from @/components/ui/date-time-picker (or a form DateField)'],
  ['datetime-local', 'Pick a date and time with DateTimePicker from @/components/ui/date-time-picker'],
  ['month', 'Pick a month with the shared pickers in @/components/ui'],
  ['week', 'Pick a week with the shared pickers in @/components/ui'],
])
const TIME = 'Pick a time with TimePicker from @/components/ui/time-picker (or a form TimeField)'
const FILE =
  'Open the file chooser with FilePickerButton or useFilePicker from @/components/ui/file-picker, not a hand-wired hidden'
// `underline` or `hover:underline` (any variant prefix) as a whole class name.
const UNDERLINE = /(^|[\s:])underline(\s|$)/

/** The literal value of a JSX attribute (`type="date"` or `type={'date'}`), or null. */
function literalValue(attribute) {
  const value = attribute.value
  if (!value) return null
  if (value.type === 'Literal') return value.value
  if (value.type === 'JSXExpressionContainer' && value.expression.type === 'Literal') return value.expression.value
  return null
}

/** The `type` attribute's literal value on a JSX element, or null. */
function typeOf(node) {
  for (const attribute of node.attributes) {
    if (attribute.type === 'JSXAttribute' && attribute.name.name === 'type')
      return {attribute, value: literalValue(attribute)}
  }
  return null
}

/** Every string literal inside an expression (`"a b"`, `cn('a', x && 'b')`, a template's fixed parts). */
function strings(node, out = []) {
  if (!node || typeof node !== 'object') return out
  if (node.type === 'Literal' && typeof node.value === 'string') out.push(node.value)
  else if (node.type === 'TemplateElement') out.push(node.value.cooked ?? node.value.raw)
  for (const key of Object.keys(node)) {
    if (key === 'parent') continue
    const child = node[key]
    if (Array.isArray(child)) for (const c of child) strings(c, out)
    else if (child && typeof child === 'object' && typeof child.type === 'string') strings(child, out)
  }
  return out
}

export default {
  meta: {name: 'central-flock-ui'},
  rules: {
    // A native date box (<input type="date">, <Input type="date">, a TextField with type="date") looks different
    // in every browser and skips the shared picker's typing, presets and dark mode.
    'use-date-picker': {
      create(context) {
        return {
          JSXOpeningElement(node) {
            for (const attribute of node.attributes) {
              if (attribute.type !== 'JSXAttribute' || attribute.name.name !== 'type') continue
              const message = PICKERS.get(literalValue(attribute))
              if (message) context.report({node: attribute, message: `${message}, not a native input. ${SEE}`})
            }
          },
        }
      },
    },
    // A native time box looks different in every browser (and on iOS opens a wheel with no typing).
    'use-time-picker': {
      create(context) {
        return {
          JSXOpeningElement(node) {
            const type = typeOf(node)
            if (type?.value === 'time')
              context.report({node: type.attribute, message: `${TIME}, not a native input. ${SEE}`})
          },
        }
      },
    },
    // Each page wired its own hidden <input type="file"> to a ref and a button, and half forgot to clear it so the
    // same file could be picked twice.
    'use-file-picker': {
      create(context) {
        return {
          JSXOpeningElement(node) {
            const type = typeOf(node)
            if (type?.value === 'file')
              context.report({node: type.attribute, message: `${FILE} <input type="file">. ${SEE}`})
          },
        }
      },
    },
    // An underlined raw <button> is a text link drawn by hand: use Button variant="link" (size="inline" inside a
    // sentence), which brings the focus ring and disabled look.
    'no-link-button': {
      create(context) {
        return {
          JSXOpeningElement(node) {
            if (node.name.type !== 'JSXIdentifier' || node.name.name !== 'button') return
            const className = node.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === 'className')
            if (className && strings(className.value).some((s) => UNDERLINE.test(s)))
              context.report({
                node,
                message: `A link-styled button is Button variant="link" from @/components/ui/button, not a raw <button>. ${SEE}`,
              })
          },
        }
      },
    },
  },
}
