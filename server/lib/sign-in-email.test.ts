import {describe, expect, it} from 'vitest'

import {signInCodeEmail} from './sign-in-email.js'

describe('signInCodeEmail', () => {
  const email = signInCodeEmail('042917', 10)

  it('puts the code in the subject, the text and the HTML', () => {
    expect(email.subject).toBe('Your Central Flock sign-in code: 042917')
    expect(email.text).toContain('042917')
    expect(email.text).toContain('10 minutes')
    expect(email.html).toContain('>042917</div>')
  })

  it('previews the code in the inbox and keeps a light colour scheme', () => {
    expect(email.html).toContain('Your code is 042917. It works once, for the next 10 minutes.')
    expect(email.html).toContain('<meta name="color-scheme" content="light">')
  })

  it('escapes what it puts in the HTML', () => {
    expect(signInCodeEmail('<b>', 10).html).not.toContain('<b>')
  })
})
