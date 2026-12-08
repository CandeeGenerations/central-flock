// Local oxlint rule for docs/conventions/server-functions.md: code in src/ reaches server/ only through
// a dynamic import inside a server function or server route handler. A static import would load the
// server module (and the database, which opens on import) while the build prerenders the shell, and
// could pull server code into the browser bundle. Type-only imports are fine.
// Registered in .oxlintrc.json (jsPlugins).

const SEE = 'See docs/conventions/server-functions.md.'

function isServerPath(source) {
  return typeof source === 'string' && /(^|\/)server\//.test(source) && source.startsWith('.')
}

export default {
  meta: {name: 'central-flock-server'},
  rules: {
    'no-static-server-import': {
      create(context) {
        const check = (node) => {
          if (node.importKind === 'type' || node.exportKind === 'type') return
          if (!node.source || !isServerPath(node.source.value)) return
          if (node.specifiers?.length && node.specifiers.every((s) => s.importKind === 'type')) return
          context.report({
            node,
            message: `Import server code with await import() inside a server function or server route handler. ${SEE}`,
          })
        }
        return {ImportDeclaration: check, ExportNamedDeclaration: check, ExportAllDeclaration: check}
      },
    },
  },
}
