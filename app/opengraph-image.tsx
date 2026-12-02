// Monyuny — Open Graph and Twitter social sharing image.
//
// The only file where colors are written as hex:
// this image is rendered outside the page, so it
// cannot read the theme's CSS variables.
//
// All colors are synchronized with app/globals.css.
// Brand palette: Forest Green × Electric Lime × Soft Lavender.

import { ImageResponse } from "next/og";

export const alt =
  "Monyuny: know tonight if tomorrow's payment will clear";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

/* Monyuny brand colors */

const INK = "#10251c"; // --foreground
const PAPER = "#f8f9f2"; // --background
const GREEN = "#07543d"; // --primary
const LIME = "#d4fa65"; // --lime
const WHITE = "#ffffff"; // --card

/* Financial status colors */

const PAYDAY = "#6844c4"; // --payday
const PAYDAY_SOFT = "#eae4ff"; // --payday-soft

const SHORT = "#c52e48"; // --short
const SHORT_SOFT = "#ffe3e8"; // --short-soft

const MUTED = "#526258"; // --muted-foreground

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: PAPER,
          color: INK,
        }}
      >
        {/* Monyuny brand identity */}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 20,
          }}
        >
          {/* The mark from components/logo.tsx */}

          <svg
            width="72"
            height="72"
            viewBox="0 0 32 32"
          >
            <rect
              width="32"
              height="32"
              rx="8"
              fill={GREEN}
            />

            <path
              d="M16 6.5 6.5 19h20M16 6.5v19"
              fill="none"
              stroke={WHITE}
              strokeWidth="3.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            <path
              d="M19 17.4a4 4 0 0 1 8 0z"
              fill={LIME}
            />
          </svg>

          {/* Monyuny wordmark */}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              fontSize: 52,
              fontWeight: 700,
              letterSpacing: -2,
              color: GREEN,
            }}
          >
            monyuny.
          </div>
        </div>

        {/* Main headline */}

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: 84,
            fontWeight: 700,
            lineHeight: 1.08,
            letterSpacing: -3,
            maxWidth: 1056,
          }}
        >
          <div
            style={{
              display: "flex",
              color: INK,
            }}
          >
            Know tonight if
          </div>

          <div
            style={{
              display: "flex",
              color: INK,
            }}
          >
            tomorrow’s payment
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
            }}
          >
            <span
              style={{
                display: "flex",
                background: LIME,
                color: GREEN,
                padding: "0px 18px 8px",
                borderRadius: 16,
              }}
            >
              will clear.
            </span>
          </div>
        </div>

        {/* Financial status indicators */}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            fontSize: 26,
          }}
        >
          {/* Payment risk */}

          <div
            style={{
              display: "flex",
              padding: "12px 22px",
              borderRadius: 999,
              background: SHORT_SOFT,
              color: SHORT,
              fontWeight: 600,
            }}
          >
            Autopay at 6 am
          </div>

          {/* Payday */}

          <div
            style={{
              display: "flex",
              padding: "12px 22px",
              borderRadius: 999,
              background: PAYDAY_SOFT,
              color: PAYDAY,
              fontWeight: 600,
            }}
          >
            Paycheck at 3 pm
          </div>

          {/* Supported BNPL providers */}

          <div
            style={{
              display: "flex",
              marginLeft: 8,
              color: MUTED,
              fontSize: 24,
            }}
          >
            Klarna, Afterpay, Affirm, Zip
          </div>
        </div>
      </div>
    ),
    size,
  );
}