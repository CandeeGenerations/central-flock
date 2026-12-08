import path from 'node:path'
import {describe, expect, it} from 'vitest'

import {resolveUpload} from './uploads.js'

describe('resolveUpload', () => {
  const root = '/srv/uploads'

  it('maps a /uploads URL to the file under the folder', () => {
    expect(resolveUpload('/uploads/nursery/logo.png', root)).toBe(path.join(root, 'nursery/logo.png'))
    expect(resolveUpload('/uploads/music%20scans/a.jpg', root)).toBe(path.join(root, 'music scans/a.jpg'))
  })

  it('refuses anything that would leave the folder', () => {
    for (const url of ['/uploads/../secret', '/uploads/a/%2e%2e/%2e%2e/etc/passwd', '/uploads/..%5c..%5cx']) {
      expect(resolveUpload(url, root)).toBeNull()
    }
  })

  it('refuses dotfiles, bad escapes and the folder itself', () => {
    for (const url of ['/uploads/.env', '/uploads/a/.hidden/b.png', '/uploads/%E0%A4%A', '/uploads/', '/other/x.png']) {
      expect(resolveUpload(url, root)).toBeNull()
    }
  })
})
