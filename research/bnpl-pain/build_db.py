"""Build complaints.csv for BNPL consumer pain-point research.

Inputs:
  1. appstore_rows.py:
     App Store reviews manually reviewed and categorized.

  2. A CFPB Consumer Complaint Database export
     (JSON from the public search API), supplied as argv[1].

     On November 15, 2026, the API returned structured
     fields only (product, issue, sub-issue, company response)
     and no narrative text.

     CFPB records are therefore categorized using those
     structured fields.

Run:
    python build_db.py <cfpb_raw.json>
"""

import csv
import json
import sys

from collections import defaultdict
from pathlib import Path

from appstore_rows import ROWS


HERE = Path(__file__).parent


# Apple App Store application IDs

APP_IDS = {
    "Klarna": 1115120118,
    "Afterpay": 1401019110,
    "Affirm": 967040652,
    "Zip": 1425045070,
}


# CFPB Consumer Complaint Database URL

CFPB_URL = (
    "https://www.consumerfinance.gov/"
    "data-research/consumer-complaints/search/detail/{}"
)


# CFPB issue mapping:
# (
#     complaint category,
#     English complaint summary,
#     financial consequence,
#     Monyuny product opportunity
# )

ISSUES = {
    "Problem when making payments": (
        "B;H",
        "Problem when making a payment",
        "Risk of late payment or fees",
        "Payment and autopay status monitoring",
    ),

    "Problem with a purchase shown on your statement": (
        "D",
        "Purchase dispute that the company has not resolved",
        "Payment for a disputed purchase",
        "Dispute and refund tracker",
    ),

    "Charged fees or interest you didn't expect": (
        "B",
        "Unexpected fees or interest",
        "Fees",
        "Warning before a payment becomes overdue",
    ),

    "Struggling to pay your loan": (
        "F",
        "Difficulty repaying a loan",
        "Risk of late payments and debt",
        "Forecast payment obligations before payday",
    ),

    "Attempts to collect debt not owed": (
        "G",
        "Collection of debt the consumer believes they do not owe",
        "Debt collection and credit history risk",
        "Payment history as supporting evidence",
    ),

    "Incorrect information on your report": (
        "G",
        "Incorrect information on a credit report",
        "Risk to credit score",
        "Payment history as supporting evidence",
    ),

    "Problem with a company's investigation into an existing problem": (
        "G;E",
        "Problem with the company's investigation of an existing issue",
        "Unresolved error",
        "Dispute template and deadline tracker",
    ),

    "Took or threatened to take negative or legal action": (
        "G",
        "Threatened or actual negative or legal action",
        "Debt collection pressure",
        "—",
    ),

    "Getting the loan": (
        "C",
        "Problem obtaining a loan or receiving approval",
        "Purchase declined",
        "—",
    ),

    "Problem with additional add-on products or services": (
        "H",
        "Problem with an additional service or subscription",
        "Additional or unwanted charges",
        "—",
    ),

    "Unauthorized transactions or other transaction problem": (
        "H",
        "Unauthorized or incorrect transaction",
        "Incorrect charge",
        "Detection of duplicate or unauthorized charges",
    ),

    "Problem with a lender or other company charging your account": (
        "B;H",
        "Problem with a lender charging the consumer's account",
        "Incorrect charge",
        "Transaction reconciliation",
    ),

    "Problem with the payoff process at the end of the loan": (
        "H",
        "Problem with the loan payoff process",
        "Remaining balance after repayment",
        "Outstanding balance reconciliation",
    ),

    "Problem caused by your funds being low": (
        "B",
        "Consequences of insufficient funds",
        "Overdraft or insufficient funds fees",
        "Balance forecast before scheduled withdrawals",
    ),

    "Can't stop withdrawals from your bank account": (
        "B",
        "Unable to stop withdrawals from a bank account",
        "Unwanted withdrawals",
        "—",
    ),

    "Money was taken from your bank account on the wrong day or for the wrong amount": (
        "B",
        "Money withdrawn on the wrong date or for the wrong amount",
        "Incorrect charge",
        "Scheduled withdrawal date forecasting",
    ),

    "False statements or representation": (
        "G",
        "False statements or misrepresentation during debt collection",
        "Incorrect debt information",
        "Outstanding balance reconciliation",
    ),

    "Fees or interest": (
        "B",
        "Problem with fees or interest",
        "Fees",
        "Warning before a payment becomes overdue",
    ),

    "Problem with customer service": (
        "E",
        "Customer service problem",
        "—",
        "—",
    ),
}


# Maximum number of CFPB complaints per provider

PER_PROVIDER = {
    "Klarna": 18,
    "Affirm": 18,
    "Zip": 14,
    "Sezzle": 14,
    "Afterpay": 16,
}


# CSV column definitions

FIELDS = [
    "ID",
    "Platform",
    "Provider",
    "Date",
    "URL",
    "Complaint Summary",
    "Categories",
    "Financial Impact",
    "Emotional Impact",
    "Workaround",
    "Outcome",
    "Evidence Quality",
    "Opportunity for Monyuny",
    "Rating",
    "Source ID",
]


# CFPB company response descriptions

COMPANY_RESPONSES = {
    "Closed with monetary relief": (
        "Closed with monetary compensation"
    ),

    "Closed with non-monetary relief": (
        "Closed with non-monetary relief"
    ),

    "Closed with explanation": (
        "Closed with explanation (no compensation)"
    ),

    "In progress": (
        "In progress"
    ),
}


def appstore():
    """Generate complaint records from manually coded App Store reviews."""

    for i, (
        app,
        rid,
        date,
        rating,
        cats,
        fin,
        emo,
        work,
        res,
        opp,
        summ,
    ) in enumerate(ROWS, 1):

        yield {
            "ID": f"AS-{i:03d}",

            "Platform": "Apple App Store (US)",

            "Provider": app,

            "Date": date,

            "URL": (
                f"https://apps.apple.com/us/app/"
                f"id{APP_IDS[app]}?see-all=reviews"
            ),

            "Complaint Summary": (
                summ
                + " (reviewer's allegation, not independently verified)"
            ),

            "Categories": cats,

            "Financial Impact": fin,

            "Emotional Impact": emo,

            "Workaround": work,

            "Outcome": res,

            "Evidence Quality": (
                "Medium: firsthand account, identifiable review ID, "
                "without independent corroboration"
            ),

            "Opportunity for Monyuny": opp,

            "Rating": f"{rating}★",

            "Source ID": f"Apple review {rid}",
        }


def cfpb(path):
    """Generate complaint records from the CFPB JSON export."""

    with open(path, encoding="utf-8") as file:
        rows = json.load(file)

    # Process the most recent complaints first.

    rows.sort(
        key=lambda complaint: complaint["date_received"],
        reverse=True,
    )

    taken = defaultdict(int)
    n = 0

    for c in rows:

        prov = c["_provider"]
        issue = c["issue"]

        # Skip unsupported complaint categories and providers
        # that have reached their complaint limit.

        if (
            issue not in ISSUES
            or taken[prov] >= PER_PROVIDER.get(prov, 0)
        ):
            continue

        taken[prov] += 1
        n += 1

        cats, summ, fin, opp = ISSUES[issue]

        # Include the CFPB sub-issue when available.

        sub = (
            f"; sub-issue: {c['sub_issue']}"
            if c.get("sub_issue")
            else ""
        )

        # Convert the company response into a readable outcome.

        resp = c["company_response"]

        res = COMPANY_RESPONSES.get(
            resp,
            resp,
        )

        yield {
            "ID": f"CF-{n:03d}",

            "Platform": "CFPB Consumer Complaint Database",

            "Provider": prov,

            "Date": c["date_received"][:10],

            "URL": CFPB_URL.format(
                c["complaint_id"]
            ),

            "Complaint Summary": (
                f"{summ}. "
                f"Product: {c['product']}; "
                f"issue: {issue}{sub}. "
                "Complaint narrative not published."
            ),

            "Categories": cats,

            "Financial Impact": fin,

            "Emotional Impact": (
                "Unknown (no complaint narrative available)"
            ),

            "Workaround": (
                "Complaint submitted to the regulator"
            ),

            "Outcome": res,

            "Evidence Quality": (
                "Medium: official complaint with verifiable structured "
                "fields; allegations are based on the consumer's account"
            ),

            "Opportunity for Monyuny": opp,

            "Rating": "",

            "Source ID": (
                f"CFPB {c['complaint_id']}"
            ),
        }


def main():
    """Build the combined Monyuny consumer complaint dataset."""

    # Combine App Store reviews and CFPB complaints.

    out = list(appstore()) + list(cfpb(sys.argv[1]))

    # Write the complete dataset using English column names.

    output_path = HERE / "complaints.csv"

    with open(
        output_path,
        "w",
        newline="",
        encoding="utf-8-sig",
    ) as file:

        writer = csv.DictWriter(
            file,
            fieldnames=FIELDS,
        )

        writer.writeheader()
        writer.writerows(out)

    # Count complaints by category.

    by = defaultdict(int)

    for row in out:

        for category in row["Categories"].split(";"):
            by[category] += 1

    # Print dataset statistics.

    print(
        len(out),
        "rows;",
        dict(sorted(by.items())),
    )


if __name__ == "__main__":
    main()