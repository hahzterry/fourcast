import { limitAiRoute } from "@/lib/rate-limit";
import {
  stripeClient,
  trialEndUnix,
} from "@/lib/stripe";

export const runtime = "nodejs";

const MAX_TRIAL_DAYS = 65;

/**
 * Production Stripe Checkout.
 *
 * POST {
 *   trialEnds: "YYYY-MM-DD",
 *   plan?: "year" | "month"
 * }
 *
 * Returns:
 * {
 *   url: string
 * }
 *
 * Monyuny Plus:
 * Monthly: $4.99
 * Annual: $29.99
 *
 * Free trial until the user's second payday,
 * subject to the maximum trial duration.
 */

export async function POST(request: Request) {
  // Limit checkout session creation per IP address.
  const limited = await limitAiRoute(
    "checkout",
    request
  );

  if (limited) return limited;

  // Require a production Stripe secret key.
  const secretKey = process.env.STRIPE_SECRET_KEY;

  if (!secretKey || !secretKey.startsWith("sk_live_")) {
    console.error(
      "[checkout] Production Stripe credentials are missing."
    );

    return Response.json(
      {
        error: "Payments are currently unavailable.",
        code: "no_keys",
      },
      { status: 503 },
    );
  }

  const stripe = stripeClient();

  if (!stripe) {
    return Response.json(
      {
        error: "Payments are currently unavailable.",
        code: "no_keys",
      },
      { status: 503 },
    );
  }

  // Read permanent Stripe production Price IDs.
  const monthlyPriceId =
    process.env.STRIPE_PRICE_MONTHLY;

  const yearlyPriceId =
    process.env.STRIPE_PRICE_YEARLY;

  if (
    !monthlyPriceId ||
    !yearlyPriceId ||
    !monthlyPriceId.startsWith("price_") ||
    !yearlyPriceId.startsWith("price_")
  ) {
    console.error(
      "[checkout] Stripe production Price IDs are missing."
    );

    return Response.json(
      {
        error: "Subscription pricing is unavailable.",
        code: "no_prices",
      },
      { status: 503 },
    );
  }

  let body: {
    trialEnds?: unknown;
    plan?: unknown;
  } = {};

  try {
    const raw: unknown = await request.json();

    if (
      raw &&
      typeof raw === "object" &&
      !Array.isArray(raw)
    ) {
      body = raw;
    }
  } catch {
    return Response.json(
      {
        error: "Invalid request body.",
        code: "bad_request",
      },
      { status: 400 },
    );
  }

  const { trialEnds } = body;

  const plan = body.plan ?? "year";

  // Validate the requested subscription plan.
  if (
    typeof trialEnds !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(trialEnds) ||
    Number.isNaN(Date.parse(trialEnds)) ||
    (plan !== "year" && plan !== "month")
  ) {
    return Response.json(
      {
        error:
          'Send { trialEnds: "YYYY-MM-DD", plan: "year" | "month" }.',
        code: "bad_request",
      },
      { status: 400 },
    );
  }

  // Reject invalid calendar dates.
  const trialDate = new Date(
    `${trialEnds}T00:00:00.000Z`
  );

  if (
    Number.isNaN(trialDate.getTime()) ||
    trialDate.toISOString().slice(0, 10) !== trialEnds
  ) {
    return Response.json(
      {
        error: "Invalid trial expiration date.",
        code: "bad_request",
      },
      { status: 400 },
    );
  }

  // Prevent excessively long client-requested trials.
  const nowUnix = Math.floor(Date.now() / 1000);

  const maximumTrialEnd =
    nowUnix + MAX_TRIAL_DAYS * 24 * 60 * 60;

  const requestedTrialEnd =
    trialEndUnix(trialEnds);

  if (
    !Number.isFinite(requestedTrialEnd) ||
    requestedTrialEnd > maximumTrialEnd ||
    requestedTrialEnd < nowUnix + 48 * 60 * 60
  ) {
    return Response.json(
      {
        error: "Invalid subscription trial period.",
        code: "invalid_trial",
      },
      { status: 400 },
    );
  }

  // Select the configured production Stripe Price ID.
  const priceId =
    plan === "month"
      ? monthlyPriceId
      : yearlyPriceId;

  // Use a trusted production domain for redirects.
  const configuredUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://monyuny.com";

  let origin: string;

  try {
    const appUrl = new URL(configuredUrl);

    if (appUrl.protocol !== "https:") {
      throw new Error("HTTPS is required.");
    }

    origin = appUrl.origin;
  } catch {
    console.error(
      "[checkout] Invalid production application URL."
    );

    return Response.json(
      {
        error: "Checkout configuration is unavailable.",
        code: "configuration_error",
      },
      { status: 503 },
    );
  }

  try {
    // Create a live recurring subscription Checkout session.
    const session =
      await stripe.checkout.sessions.create({
        mode: "subscription",

        payment_method_collection: "always",

        line_items: [
          {
            price: priceId,
            quantity: 1,
          },
        ],

        subscription_data: {
          trial_end: requestedTrialEnd,

          metadata: {
            product: "monyuny_plus",
            billing_plan: plan,
            trial_ends: trialEnds,
            environment: "production",
          },

          trial_settings: {
            end_behavior: {
              missing_payment_method: "cancel",
            },
          },
        },

        metadata: {
          product: "monyuny_plus",
          billing_plan: plan,
          trial_ends: trialEnds,
          environment: "production",
        },

        // Monyuny Checkout branding.
        branding_settings: {
          display_name: "Monyuny",
        },

        // Keep subscription pricing in US dollars.
        adaptive_pricing: {
          enabled: false,
        },

        // Display Checkout in English.
        locale: "en",

        // Return the customer after successful Checkout.
        success_url:
          `${origin}/check?session_id={CHECKOUT_SESSION_ID}`,

        // Return the customer if Checkout is canceled.
        cancel_url: `${origin}/check`,
      });

    // Never return a test-mode Checkout session.
    if (
      !session.livemode ||
      !session.id.startsWith("cs_live_")
    ) {
      throw new Error(
        "Stripe returned a non-production Checkout session."
      );
    }

    if (!session.url) {
      throw new Error(
        "Stripe returned no Checkout URL."
      );
    }

    return Response.json({
      url: session.url,
    });

  } catch (err) {
    console.error(
      `[checkout] ${
        err instanceof Error
          ? err.message
          : "Unknown Stripe error"
      }`,
    );

    return Response.json(
      {
        error:
          "Checkout is currently unavailable. Please try again.",
        code: "stripe_error",
      },
      { status: 502 },
    );
  }
}