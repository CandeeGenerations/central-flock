import {spawn} from 'child_process'

import {processState} from '../lib/process-state.js'

// pbcopy, pbpaste and osascript decode their stdin using the locale's text encoding. The
// launchd service runs with no LANG, and __CF_USER_TEXT_ENCODING then falls back to MacRoman,
// so a UTF-8 emoji (😘 = f0 9f 98 98) reaches Messages as "üòò". A terminal sets LANG, which is
// why this only ever bites in production. See memory/deployment.md.
const UTF8_ENV = {...process.env, LANG: process.env.LANG || 'en_US.UTF-8'}

function spawnStdin(command: string, args: string[], input: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, {env: UTF8_ENV})
    let stdout = ''
    let stderr = ''
    proc.stdout.on('data', (data) => (stdout += data))
    proc.stderr.on('data', (data) => (stderr += data))
    proc.on('error', reject)
    proc.on('close', (code) => {
      if (code === 0) resolve(stdout)
      else reject(new Error(`${command} exited with code ${code}: ${stderr}`))
    })
    proc.stdin.write(input)
    proc.stdin.end()
  })
}

// Mutex to prevent concurrent sends from corrupting clipboard / UI state. One per process (see
// process-state.ts), so a send started by a server function waits for one started by the scheduler.
const sendLock = processState('applescript-send-lock', () => ({tail: Promise.resolve() as Promise<void>}))

function acquireSendLock(): Promise<() => void> {
  const {promise, resolve: release} = Promise.withResolvers<void>()
  const prev = sendLock.tail
  sendLock.tail = promise
  return prev.then(() => release)
}

function setClipboard(text: string): Promise<string> {
  return spawnStdin('pbcopy', [], text)
}

function getClipboard(): Promise<string> {
  return spawnStdin('pbpaste', [], '')
}

function runAppleScript(script: string): Promise<string> {
  return spawnStdin('osascript', [], script)
}

function runJXA(script: string): Promise<string> {
  return spawnStdin('osascript', ['-l', 'JavaScript'], script)
}

// Replace curly/smart quotes with straight equivalents to avoid encoding issues with osascript
function straightenQuotes(text: string): string {
  return text
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u2014]/g, '--')
    .replace(/[\u2013]/g, '-')
    .replace(/[\u2026]/g, '...')
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
}

export async function sendMessageViaUI(phoneNumber: string, message: string): Promise<void> {
  const release = await acquireSendLock()
  try {
    const escapedPhone = phoneNumber.replace(/"/g, '')

    const script = `
open location "imessage://${escapedPhone}"
delay 1.5

tell application "System Events"
  tell process "Messages"
    set frontmost to true
    delay 0.3
    keystroke "a" using command down
    delay 0.1
    key code 51
    delay 0.2
    keystroke "v" using command down
    delay 0.8
    key code 36
  end tell
end tell
delay 1.5`

    // Set clipboard via pbcopy stdin — avoids AppleScript string escaping issues
    await setClipboard(straightenQuotes(message))
    await runAppleScript(script)

    // Verify the message actually sent. osascript exits 0 once the keystrokes are
    // dispatched, even if Messages swallowed the Return and left the text in the
    // compose box. Confirm by emptying the clipboard, then select-all + copy in the
    // compose field: if it sent, the field is empty and copy is a no-op so the
    // clipboard stays empty; if it didn't, copy pulls the leftover text back.
    await setClipboard('')
    await runAppleScript(`
tell application "System Events"
  tell process "Messages"
    set frontmost to true
    delay 0.2
    keystroke "a" using command down
    delay 0.1
    keystroke "c" using command down
    delay 0.2
  end tell
end tell`)
    const leftover = (await getClipboard()).trim()
    if (leftover.length > 0) {
      throw new Error('message pasted but did not send (compose field still contained text after Return)')
    }
  } catch (error) {
    throw new Error(
      `Failed to send message via UI to ${phoneNumber}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      {cause: error},
    )
  } finally {
    release()
  }
}

export async function sendImageViaUI(phoneNumber: string, imagePath: string, caption?: string): Promise<void> {
  const release = await acquireSendLock()
  try {
    const escapedPhone = phoneNumber.replace(/"/g, '')
    const escapedPath = imagePath.replace(/"/g, '\\"')

    // Copy the image to clipboard, paste into Messages, then optionally type a caption and send
    const captionScript = caption
      ? `
    delay 0.5
    keystroke ${JSON.stringify(straightenQuotes(caption))}
    delay 0.3`
      : ''

    const script = `
set the clipboard to (read (POSIX file "${escapedPath}") as JPEG picture)
delay 0.3
open location "imessage://${escapedPhone}"
delay 1.5

tell application "System Events"
  tell process "Messages"
    set frontmost to true
    delay 0.3
    keystroke "a" using command down
    delay 0.1
    key code 51
    delay 0.2
    keystroke "v" using command down
    delay 0.8${captionScript}
    key code 36
  end tell
end tell
delay 2`

    await runAppleScript(script)
  } catch (error) {
    throw new Error(
      `Failed to send image via UI to ${phoneNumber}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      {cause: error},
    )
  } finally {
    release()
  }
}

export interface MacContact {
  id: string
  firstName: string
  lastName: string
  phones: {label: string; value: string}[]
}

function parseVCard(vcard: string): {
  firstName: string
  lastName: string
  phones: {label: string; value: string}[]
  id: string
} {
  const lines = vcard.split(/\r?\n/)
  let firstName = ''
  let lastName = ''
  let id = ''
  const phones: {label: string; value: string}[] = []

  for (const line of lines) {
    if (line.startsWith('N:') || line.startsWith('N;')) {
      const value = line.slice(line.indexOf(':') + 1)
      const parts = value.split(';')
      lastName = parts[0] || ''
      firstName = parts[1] || ''
    } else if (line.startsWith('TEL')) {
      const colonIdx = line.indexOf(':')
      const value = line.slice(colonIdx + 1).trim()
      const params = line.slice(0, colonIdx)
      const typeMatch = params.match(/type=([^;,:]+)/i)
      const label = typeMatch ? typeMatch[1].replace(/^_\$!</, '').replace(/>!\$_$/, '') : ''
      phones.push({label, value})
    } else if (line.startsWith('X-ABUID:')) {
      id = line.slice(8).trim()
    }
  }

  return {firstName, lastName, phones, id}
}

export async function fetchContacts(): Promise<MacContact[]> {
  // Bulk-fetches vCards via JXA (single Apple Event for all 900+ contacts in ~4s).
  // Parses vCard text in Node.js to extract names, phones, and contact IDs.
  const script = `
const app = Application('Contacts');
const vcards = app.people.vcard();
vcards.join('\\n---SPLIT---\\n');`

  const raw = await runJXA(script)
  if (!raw.trim()) return []

  return raw
    .split('\n---SPLIT---\n')
    .map(parseVCard)
    .filter((c) => c.id)
}

export async function createContact(firstName: string, lastName: string, phoneNumber: string): Promise<void> {
  const escapedFirst = firstName.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  const escapedLast = lastName.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  const escapedPhone = phoneNumber.replace(/"/g, '')

  const script = `
tell application "Contacts"
  set newPerson to make new person with properties {first name:"${escapedFirst}", last name:"${escapedLast}"}
  make new phone at end of phones of newPerson with properties {label:"mobile", value:"${escapedPhone}"}
  save
end tell`

  try {
    await runAppleScript(script)
  } catch (error) {
    throw new Error(
      `Failed to create contact for ${firstName} ${lastName}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      {cause: error},
    )
  }
}
