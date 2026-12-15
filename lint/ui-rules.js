// Local oxlint rules for docs/conventions/ui-components.md. Registered in .oxlintrc.json (jsPlugins); off only
// inside src/components/ui, where the shared pickers themselves live.

const SEE = 'See docs/conventions/ui-components.md.'
const PICKERS = new Map([
  ['date', 'Pick a date with DatePicker from @/components/ui/date-time-picker (or a form DateField)'],
  ['datetime-local', 'Pick a date and time with DateTimePicker from @/components/ui/date-time-picker'],
  ['month', 'Pick a month with the shared pickers in @/components/ui'],
  ['week', 'Pick a week with the shared pickers in @/components/ui'],
])

/** The literal value of a JSX attribute (`type="date"` or `type={'date'}`), or null. */
function literalValue(attribute) {
  const value = attribute.value
  if (!value) return null
  if (value.type === 'Literal') return value.value
  if (value.type === 'JSXExpressionContainer' && value.expression.type === 'Literal') return value.expression.value
  return null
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
  },
}
