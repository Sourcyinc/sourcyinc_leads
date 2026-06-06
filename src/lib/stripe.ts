import Stripe from "stripe";

/** Stripe client (server-only). Uses STRIPE_SECRET_KEY (test mode for the demo). */
function client(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set in the environment.");
  return new Stripe(key);
}

/** Create a Checkout Session to buy `minutes` at `unitAmountCents` per minute. */
export async function createCheckoutSession(opts: {
  minutes: number;
  unitAmountCents: number;
  tenantId: string;
  origin: string;
}): Promise<Stripe.Checkout.Session> {
  return client().checkout.sessions.create({
    mode: "payment",
    line_items: [
      {
        quantity: opts.minutes,
        price_data: {
          currency: "usd",
          unit_amount: opts.unitAmountCents,
          product_data: { name: "Call minutes" },
        },
      },
    ],
    metadata: { tenant_id: opts.tenantId, minutes: String(opts.minutes) },
    success_url: `${opts.origin}/billing?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${opts.origin}/billing?canceled=1`,
  });
}

export async function retrieveSession(id: string): Promise<Stripe.Checkout.Session> {
  return client().checkout.sessions.retrieve(id);
}
