import { Resend } from 'resend';
import { getEmailActions, markEmailActionSent, markEmailActionFailed } from '@/lib/email-actions';
import { getEventRegistrations } from '@/lib/veranstaltungen';
import { buildCustomEmailHtml } from '@/lib/email-veranstaltung';
import { getCurrentTenant } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

const resend = new Resend(process.env.RESEND_API_KEY);

async function sendBulk(
  recipients: { name: string; email: string }[],
  subject: string,
  buildHtml: (name: string) => string,
  from: string,
  replyTo?: string,
): Promise<{ sent: number; errors: string[] }> {
  let sent = 0;
  const errors: string[] = [];
  for (const r of recipients) {
    const result = await resend.emails.send({
      from,
      replyTo: replyTo,
      to: r.email,
      subject,
      html: buildHtml(r.name || 'liebe/r Teilnehmer/in'),
    });
    if (result.error) {
      errors.push(`${r.email}: ${result.error.message}`);
    } else {
      sent++;
    }
  }
  return { sent, errors };
}

export async function GET(request: Request) {
  const auth = request.headers.get('authorization');
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 });
  }

  const now = new Date();
  const results: string[] = [];

  try {
    // ── 1. Pending custom bulk emails past their scheduledAt ─────────────────
    const tenant = await getCurrentTenant();
    const centerName = tenant.center_banner_label ?? `TM Center ${tenant.city}`;
    const contactPhone = tenant.contact_phone || undefined;
    const allActions = await getEmailActions(tenant.tenant);
    const pendingCustom = allActions.filter(
      a => a.status === 'pending' && a.type === 'custom' && a.scheduledAt && new Date(a.scheduledAt) <= now,
    );

    const allRegistrations = pendingCustom.length > 0
      ? await getEventRegistrations(tenant.tenant)
      : [];

    for (const action of pendingCustom) {
      const recipients = allRegistrations.filter(r => r.eventId === action.eventId);
      if (recipients.length === 0) {
        await markEmailActionFailed(tenant.tenant, action.id, 'Keine Anmeldungen.');
        results.push(`custom ${action.id}: no recipients`);
        continue;
      }
      const { sent, errors } = await sendBulk(
        recipients,
        action.subject,
        name => buildCustomEmailHtml(name, action.body, { centerName, contactPhone }),
        tenant.from_email,
        tenant.contact_email || undefined,
      );
      if (sent > 0) {
        await markEmailActionSent(tenant.tenant, action.id, sent);
        results.push(`custom ${action.id}: sent ${sent}`);
      } else {
        await markEmailActionFailed(tenant.tenant, action.id, errors.join('; '));
        results.push(`custom ${action.id}: failed`);
      }
    }

    // Per-registrant reminders are scheduled directly via Resend at signup time
    // (see register-event/route.ts) — this cron only sends admin-composed bulk emails.

    console.log('[send-emails cron]', results);
    return Response.json({ ok: true, results });
  } catch (err) {
    console.error('[send-emails cron] failed:', err);
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
