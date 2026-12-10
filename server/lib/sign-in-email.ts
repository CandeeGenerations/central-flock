// The Sign-in Code email (ADR 0046): a plain-text body and an HTML one in Central Flock's colours.
// Mail clients strip <style>, so every rule is inline and the layout is tables. The HTML pins a light
// colour scheme so dark-mode clients don't invert the code box.

const PRIMARY = '#7008e7' // --primary (Tailwind violet-700)
const PRIMARY_TINT = '#ddd6ff' // violet-200
const PRIMARY_WASH = '#f5f3ff' // violet-50

export interface SignInCodeEmail {
  subject: string
  text: string
  html: string
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

export function signInCodeEmail(code: string, ttlMinutes: number): SignInCodeEmail {
  const safeCode = escapeHtml(code)
  const lasts = `${ttlMinutes} minutes`
  const subject = `Your Central Flock sign-in code: ${code}`
  const text =
    `Your Central Flock sign-in code is ${code}\n\n` +
    `It works once, for the next ${lasts}. If you didn't ask for it, you can ignore this email: ` +
    `nobody can sign in without the code.`

  const row = (label: string, value: string, first = false) => {
    const border = first ? '' : 'border-top:1px solid #e4e7ec;'
    return `<tr>
                        <td style="padding:10px 0;${border}width:110px;vertical-align:top;font-size:13px;color:#667085;">${label}</td>
                        <td style="padding:10px 0;${border}vertical-align:top;font-size:14px;color:#101828;font-weight:600;word-break:break-word;">${value}</td>
                      </tr>`
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f5f6f8;-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">Your code is ${safeCode}. It works once, for the next ${lasts}.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f5f6f8;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
          <tr>
            <td style="background:${PRIMARY};border-radius:12px 12px 0 0;padding:28px 32px;">
              <div style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:${PRIMARY_TINT};font-weight:600;">Sign-in code</div>
              <div style="font-size:22px;line-height:1.3;color:#ffffff;font-weight:700;padding-top:6px;">Central Flock</div>
            </td>
          </tr>
          <tr>
            <td style="background:#ffffff;padding:28px 32px 32px;border-radius:0 0 12px 12px;">
              <p style="margin:0;font-size:16px;line-height:1.6;color:#101828;">Enter this code on the sign-in page to finish signing in.</p>
              <div style="margin-top:20px;padding:20px 16px;border:1px solid ${PRIMARY_TINT};border-radius:10px;background:${PRIMARY_WASH};text-align:center;">
                <div style="font-family:'SF Mono',SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace;font-size:34px;line-height:1.2;letter-spacing:8px;font-weight:700;color:${PRIMARY};">${safeCode}</div>
              </div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:20px;background:#f9fafb;border:1px solid #e4e7ec;border-radius:10px;">
                <tr>
                  <td style="padding:6px 20px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      ${row('Works for', `The next ${lasts}`, true)}
                      ${row('Use', 'Once. Asking for a new code doesn&#39;t cancel this one.')}
                    </table>
                  </td>
                </tr>
              </table>
              <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#667085;">Didn&#39;t ask for this? You can ignore it: nobody can sign in without the code. Once you&#39;re in, add a passkey in Settings &rarr; Sign-in to skip codes next time.</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:20px 16px 0;font-size:12px;line-height:1.5;color:#98a2b3;">
              Sent by Central Flock to the Owner of this copy.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
  return {subject, text, html}
}
