import { z } from "zod";
import { withApi, ok } from "@/server/api/guard";
import { subscribeToNewsletter } from "@/server/repos/newsletter";
import { enqueue } from "@/server/jobs";

const bodySchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(200),
});

/** POST /api/v1/newsletter/subscribe — storefront "Stay Updated" signups. */
export const POST = withApi(
  { rateLimit: { limit: 10, windowMs: 60 * 60 * 1000, key: "newsletter" } },
  async ({ request, meta }) => {
    const body = bodySchema.parse(await request.json());

    const { outcome } = await subscribeToNewsletter(body.email, "homepage-newsletter");

    // Acknowledgement rides the existing outbox — recorded even when no
    // email provider is configured (RESEND_API_KEY absent).
    await enqueue("email.send", {
      to: body.email,
      subject:
        outcome === "already-subscribed"
          ? "You're already on the TereaCOD list"
          : "Welcome to the TereaCOD list",
      text:
        outcome === "already-subscribed"
          ? "This email address is already subscribed to TereaCOD updates."
          : "Thanks for subscribing — we'll email you the latest offers, drops and delivery news.",
    }).catch(() => undefined);

    return ok({
      subscribed: true,
      outcome,
      message:
        outcome === "already-subscribed"
          ? "This email address is already on our list."
          : "You're on the list — watch your inbox for the next drop.",
    });
  }
);
