import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "FAQ",
  description:
    "Frequently asked questions about Monyuny, buy now pay later payments, Payday Sync, payment reminders and Monyuny Plus.",
};

const QA: [string, string][] = [
  [
    "Why would a payment fail if I'm getting paid that day?",
    "Pay-later apps may take the payment in the morning, before your paycheck lands. If checking can't cover it in between, the payment may fail, a late fee may follow, and some lenders may cut your spending limit. Monyuny checks every payment against what's forecast to be there that morning.",
  ],
  [
    "Do you know exactly when my lender takes the payment?",
    "No. Monyuny assumes the careful case: in the morning, before your paycheck. Moving enough money into checking the night before may help you avoid a missed payment or a reduced spending limit.",
  ],
  [
    "I returned something but the payments keep coming. What do I do?",
    "Mark the plan as returned on Tonight or Plans. Its next payments show as \"may still be taken\", and you get a ready letter for the lender with blanks for your name and order number, plus the CFPB complaint link if they don't answer in 15 days.",
  ],
  [
    "Which services does Monyuny work with?",
    "Klarna, Afterpay, Affirm, Zip and PayPal Pay in 4. Any other plan works too if you type it in: the amount of each payment, how many are left and the next date.",
  ],
  [
    "Do I need to connect my bank?",
    "No. You type what's in checking, your paycheck and your rent once. No bank link, no email, no Monyuny account required to get started. A check-in the night before a payment keeps the balance fresh.",
  ],
  [
    "Where is my data stored?",
    "Your plans and money numbers are saved in this browser. When you request AI-assisted plan reading or dispute letter generation, the information you submit is sent to Google's Gemini AI for processing. Subscription payments are processed separately by Stripe. Clear your locally saved plans any time with Start over on Plans.",
  ],
  [
    "How does reading a screenshot work?",
    "The screenshot or pasted text is sent to Google's Gemini model, which pulls out the service, store, payment amount, payments left and next date. You check the result before adding the plan, and you can always type it in instead.",
  ],
  [
    "How is the forecast calculated?",
    "Day by day for the next 6 weeks: paychecks in, then rent, every plan payment and your everyday spending out. It's plain code, not AI, and the same inputs produce the same forecast.",
  ],
  [
    "What is Payday Sync?",
    "Pay in 4 typically takes a payment every 2 weeks. If you're paid every week or every 2 weeks, buying the day after a payday can help align your payments with your paycheck schedule. Monyuny finds that day for you.",
  ],
  [
    "How do reminders work?",
    "With Monyuny Plus you download a calendar file. Each upcoming payment gets a reminder at 8 pm the evening before, with a link that asks one thing: what's in checking? Then you see if tomorrow morning is covered.",
  ],
  [
    "What does Monyuny Plus cost, and can I cancel?",
    "Monyuny Plus costs $29.99 a year or $4.99 a month, with a free trial until your second payday. Payments are processed securely through Stripe. You can cancel your subscription to prevent future renewals.",
  ],
  [
    "Is this financial advice?",
    "No. Monyuny calculates forecasts using your own numbers and shows you the results. Forecasts are estimates, not guarantees. The decision is yours.",
  ],
];

export default function FaqPage() {
  return (
    <>
      <header className="max-w-3xl space-y-3">
        <h1 className="text-5xl font-bold tracking-tight sm:text-7xl">
          FAQ
        </h1>

        <p className="text-xl text-muted-foreground">
          What people ask before they add their first
          plan to Monyuny.
        </p>
      </header>

      <div className="max-w-3xl divide-y rounded-lg border bg-card">
        {QA.map(([q, a]) => (
          <details
            key={q}
            className="group px-5 py-1 sm:px-6"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
              {q}

              <ChevronDown
                className="size-5 shrink-0 transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>

            <p className="pb-5 text-muted-foreground">
              {a}
            </p>
          </details>
        ))}
      </div>

      <p className="text-lg">
        Still unsure?{" "}

        <Link
          href="/plans"
          className="font-semibold text-primary underline underline-offset-4"
        >
          Try Monyuny with sample data
        </Link>

        . It takes a minute and no bank connection is
        required.
      </p>
    </>
  );
}