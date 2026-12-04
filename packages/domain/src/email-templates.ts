import type { EmailMessage } from "@vaportown/contracts";

export interface MagicLinkEmailInput {
  readonly to: string;
  readonly from: string;
  readonly verifyUrl: string;
  readonly expiresInMinutes: number;
  readonly appOrigin: string;
  readonly appName?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderMagicLinkEmail(input: MagicLinkEmailInput): EmailMessage {
  const appName = input.appName ?? "VaporTown";
  const minutes = Math.max(1, Math.round(input.expiresInMinutes));
  const safeAppName = escapeHtml(appName);
  const safeVerifyUrl = escapeHtml(input.verifyUrl);
  const safeOrigin = escapeHtml(input.appOrigin);
  const subject = `Sign in to ${appName}`;

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeAppName} — Sign in</title>
  </head>
  <body style="margin:0;padding:0;background-color:#ededeb;color:#232323;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#ededeb;padding:40px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #d6d6d2;">
            <tr>
              <td style="padding:28px 32px 20px 32px;border-bottom:1px solid #e5e5e1;">
                <p style="margin:0;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#666662;font-weight:600;">
                  ${safeAppName} &middot; Magic Link
                </p>
                <h1 style="margin:10px 0 0 0;font-size:22px;line-height:1.25;font-weight:600;color:#232323;letter-spacing:-0.01em;">
                  Sign in to your account
                </h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 32px;">
                <p style="margin:0 0 20px 0;font-size:15px;line-height:1.6;color:#232323;">
                  Use the single-use link below to sign in to <strong>${safeAppName}</strong>. This link expires in ${minutes} ${minutes === 1 ? "minute" : "minutes"} and can only be used once.
                </p>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;">
                  <tr>
                    <td style="background-color:#232323;">
                      <a href="${safeVerifyUrl}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#ededeb;text-decoration:none;letter-spacing:0.01em;">
                        Sign in to ${safeAppName} &rarr;
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 8px 0;font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#666662;font-weight:600;">
                  Direct link
                </p>
                <pre style="margin:0 0 20px 0;padding:14px 16px;background-color:#ededeb;border:1px solid #d6d6d2;color:#232323;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:12px;line-height:1.5;white-space:pre-wrap;word-break:break-all;">${safeVerifyUrl}</pre>
                <p style="margin:0;font-size:13px;line-height:1.55;color:#555552;">
                  If you did not request this email, you can safely ignore it. No session will be created unless this link is opened.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 32px;background-color:#f7f7f5;border-top:1px solid #e5e5e1;">
                <p style="margin:0;font-size:12px;color:#666662;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;">
                  ${safeOrigin}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `${appName} — Sign in`,
    "",
    `Use this single-use magic link to sign in to ${appName} (expires in ${minutes} ${minutes === 1 ? "minute" : "minutes"}):`,
    "",
    input.verifyUrl,
    "",
    "If you did not request this email, you can safely ignore it.",
    `Origin: ${input.appOrigin}`,
  ].join("\n");

  return {
    to: input.to,
    from: input.from,
    subject,
    html,
    text,
  };
}
