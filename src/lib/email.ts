/**
 * Transactional email via the Resend REST API (no SDK needed).
 * Without RESEND_API_KEY (local dev) the message is printed to the server console instead.
 */
export async function sendEmail({ to, subject, html, text }: { to: string; subject: string; html: string; text: string }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`\n[email:dev] To: ${to}\n[email:dev] Subject: ${subject}\n${text}\n`);
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? "SellPilot AI <onboarding@resend.dev>",
      to,
      subject,
      html,
      text,
    }),
  });
  if (!res.ok) throw new Error(`Email send failed (${res.status})`);
}

export async function sendPasswordResetEmail(to: string, link: string) {
  await sendEmail({
    to,
    subject: "Reset your SellPilot AI password",
    text: `Reset your password using this link (valid for 1 hour):\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;color:#101a35">
      <h2>Reset your password</h2>
      <p>Click the button below to choose a new password. This link is valid for 1 hour and can be used once.</p>
      <p><a href="${link}" style="background:#2f6bff;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">Choose a new password</a></p>
      <p style="color:#6482b8;font-size:13px">If you didn't ask for this, you can safely ignore this email.</p>
    </div>`,
  });
}
