/**
 * TereaCOD — newsletter repository.
 *
 * The storefront "Stay Updated" band writes signups straight into the
 * `newsletter_subscribers` table (migration 0001) — the honest store owner
 * workflow: one row per email, status-tracked (pending → confirmed),
 * sourced, idempotent. No email-sending is required for a signup to
 * succeed; the acknowledgement rides the existing job outbox.
 */

import { getDb } from "@/server/db/client";
import { newId } from "@/server/ids";

export type SubscribeOutcome = "subscribed" | "already-subscribed" | "resubscribed";

export async function subscribeToNewsletter(
  email: string,
  source: string
): Promise<{ outcome: SubscribeOutcome; id: string }> {
  const db = await getDb();
  const normalized = email.trim().toLowerCase();
  const now = new Date().toISOString();

  const existing = await db.get<{ id: string; status: string }>(
    `SELECT id, status FROM newsletter_subscribers WHERE email = ?`,
    [normalized]
  );

  if (existing) {
    // Re-activating a previously unsubscribed address restores the pending
    // state; an active subscriber is a no-op success.
    if (existing.status === "unsubscribed") {
      await db.run(
        `UPDATE newsletter_subscribers
         SET status = 'pending', source = ?, created_at = ?, confirmed_at = NULL
         WHERE id = ?`,
        [source, now, existing.id]
      );
      return { outcome: "resubscribed", id: existing.id };
    }
    return { outcome: "already-subscribed", id: existing.id };
  }

  const id = newId("nls");
  await db.run(
    `INSERT INTO newsletter_subscribers (id, email, status, source, created_at)
     VALUES (?, ?, 'pending', ?, ?)`,
    [id, normalized, source, now]
  );
  return { outcome: "subscribed", id };
}
