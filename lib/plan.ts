// The core of Monyuny: plain, deterministic money math. No AI here.
// Rules (golden cases in lib/plan.test.ts and demo_inputs.md):
// - Dates are "YYYY-MM-DD" strings, money is integer cents.
// - `today` always comes from the caller (the browser), never from the server clock.
// - Balances are end of day. On a day with a paycheck and a debit, the paycheck lands first.
// - Guard uses the morning instead: lenders debit in the morning, the paycheck lands in the
//   afternoon. morning = yesterday's end-of-day balance minus today's rent and plan debits, in order.
// - Everyday spending is spread evenly: exactly `weeklySpend` every 7 days.
import { addDays, clampedDate, diffDays, parts } from "./dates";
import type {
  AppState,
  Cents,
  DayEvent,
  DebitRisk,
  ISODate,
  Money,
  PaymentRow,
  Plan,
  PlanHistory,
  Purchase,
  Shortfall,
  Status,
  Timeline,
  TimelineDay,
  Verdict,
} from "./types";

export const WINDOW_DAYS = 42;
/** Below this lowest balance the timeline says "tight". */
export const TIGHT_BELOW: Cents = 10_000;
export const PAY_IN_4_INTERVAL = 14;
/** intervalDays of a monthly plan (Affirm): it moves by calendar month, same day each month (31st → 30th, Feb 28). */
export const MONTHLY_INTERVAL = 30;

/** Date of payment k of a plan (k = 0 is nextDue, negative = earlier). Monthly plans follow the calendar. */
export function planDate(plan: Plan, k: number): ISODate {
  if (plan.intervalDays !== MONTHLY_INTERVAL) return addDays(plan.nextDue, k * plan.intervalDays);
  const { year, month, day } = parts(plan.nextDue);
  const index = year * 12 + (month - 1) + k;
  return clampedDate(Math.floor(index / 12), (index % 12) + 1, day);
}
/** A debit that clears but leaves less than this in checking that morning is "tight": one card swipe and it fails. */
export const GUARD_BUFFER: Cents = 5_000;

// ---------- schedules ----------

function nextMonth(year: number, month: number): [number, number] {
  return month === 12 ? [year + 1, 1] : [year, month + 1];
}

/** Paydays between `from` and `to`, inclusive. */
export function paydaysBetween(money: Money | null, from: ISODate, to: ISODate): ISODate[] {
  if (!money || to < from) return [];
  const anchor = money.nextPayday;
  const lower = anchor > from ? anchor : from;
  const out: ISODate[] = [];

  if (money.frequency === "weekly" || money.frequency === "biweekly") {
    const step = money.frequency === "weekly" ? 7 : 14;
    const behind = diffDays(anchor, lower);
    let d = addDays(anchor, Math.ceil(Math.max(0, behind) / step) * step);
    while (d <= to) {
      out.push(d);
      d = addDays(d, step);
    }
    return out;
  }

  const day = parts(anchor).day;
  // Twice a month: the 15th and the last day (anchor on the 15th or the 28th–31st), the 1st and the 15th,
  // otherwise 15 days apart. A day past the end of a short month moves to its last day (31 → Feb 28).
  const days =
    money.frequency === "monthly"
      ? [day]
      : day === 15 || day >= 28
        ? [15, 31]
        : day === 1
          ? [1, 15]
          : day < 15
            ? [day, day + 15]
            : [day - 15, day];
  let { year, month } = parts(lower);
  while (clampedDate(year, month, 1) <= to) {
    for (const d of days) {
      const date = clampedDate(year, month, d);
      if (date >= lower && date <= to && !out.includes(date)) out.push(date);
    }
    [year, month] = nextMonth(year, month);
  }
  return out.sort();
}

export function rentDatesBetween(money: Money | null, from: ISODate, to: ISODate): ISODate[] {
  if (!money || money.rent <= 0 || to < from) return [];
  const out: ISODate[] = [];
  let { year, month } = parts(from);
  while (clampedDate(year, month, 1) <= to) {
    const date = clampedDate(year, month, money.rentDay);
    if (date >= from && date <= to) out.push(date);
    [year, month] = nextMonth(year, month);
  }
  return out;
}

/** Remaining debit dates of a plan, on or after `from`. */
export function planDebits(plan: Plan, from: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let k = 0; k < plan.paymentsLeft; k++) {
    const date = planDate(plan, k);
    if (date >= from) out.push(date);
  }
  return out;
}

/**
 * Every payment of a plan, oldest first: the ones paid before it was added, the ones whose date has passed
 * (taken by autopay unless marked missed), today's and the upcoming ones. Built only from what was typed in.
 */
export function planHistory(plan: Plan, today: ISODate): PlanHistory {
  const guess = plan.intervalDays === PAY_IN_4_INTERVAL ? 4 : plan.paymentsLeft;
  const missed = new Set(plan.missed ?? []);
  const payments: PaymentRow[] = [];
  // Payments before the plan was added can only be in the past: a date that would fall after today is
  // not invented (then the plan simply had fewer payments than the guess).
  for (let j = Math.max(plan.totalPayments ?? guess, plan.paymentsLeft) - plan.paymentsLeft; j >= 1; j--) {
    const date = planDate(plan, -j);
    if (date < today) payments.push({ date, amount: plan.installment, status: "before" });
  }
  const total = payments.length + plan.paymentsLeft;
  for (let k = 0; k < plan.paymentsLeft; k++) {
    const date = planDate(plan, k);
    const status = date > today ? "upcoming" : date === today ? "today" : missed.has(date) ? "missed" : "taken";
    payments.push({ date, amount: plan.installment, status });
  }
  const paid = payments.filter((p) => p.status === "before" || p.status === "taken").length;
  return { payments, total, paid, paidAmount: paid * plan.installment, totalAmount: total * plan.installment };
}

/** Splits a price into payments; the leftover cents go to the first one ($100 / 3 → 33.34, 33.33, 33.33). */
export function splitPayments(price: Cents, count: number): Cents[] {
  const n = Math.max(1, Math.floor(count));
  const base = Math.floor(price / n);
  const rest = price - base * n;
  return Array.from({ length: n }, (_, i) => (i === 0 ? base + rest : base));
}

/** Everyday spending on day `index` (0 = today): exactly `weekly` cents per 7 days. */
export function spendOn(weekly: Cents, index: number): Cents {
  return Math.floor(((index + 1) * weekly) / 7) - Math.floor((index * weekly) / 7);
}

// ---------- simulation ----------

const ORDER: Record<DayEvent["kind"], number> = { paycheck: 0, rent: 1, debit: 2, purchase: 3 };

function simulate(
  state: AppState,
  today: ISODate,
  length: number,
  extra: { date: ISODate; amount: Cents }[] = [],
): TimelineDay[] {
  const money = state.money;
  const end = addDays(today, length - 1);
  const byDate = new Map<ISODate, DayEvent[]>();
  const add = (date: ISODate, event: DayEvent) => {
    if (date < today || date > end) return;
    const list = byDate.get(date);
    if (list) list.push(event);
    else byDate.set(date, [event]);
  };

  if (money) {
    for (const d of paydaysBetween(money, today, end)) add(d, { kind: "paycheck", amount: money.paycheck });
    for (const d of rentDatesBetween(money, today, end)) add(d, { kind: "rent", amount: money.rent });
  }
  for (const plan of state.plans) {
    for (const d of planDebits(plan, today)) {
      add(d, { kind: "debit", amount: plan.installment, planId: plan.id, lender: plan.lender, merchant: plan.merchant });
    }
  }
  for (const x of extra) add(x.date, { kind: "purchase", amount: x.amount });

  let balance = money?.balance ?? 0;
  const days: TimelineDay[] = [];
  for (let i = 0; i < length; i++) {
    const date = addDays(today, i);
    const events = (byDate.get(date) ?? []).sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
    const morning = events.reduce((m, e) => (e.kind === "paycheck" ? m : m - e.amount), balance);
    for (const e of events) balance += e.kind === "paycheck" ? e.amount : -e.amount;
    const spend = spendOn(money?.weeklySpend ?? 0, i);
    balance -= spend;
    days.push({ date, events, spend, morning, balance });
  }
  return days;
}

/** The lowest the account gets that day: the morning (after autopay, before the paycheck) or the end of the day. */
export function dayLow(day: TimelineDay): Cents {
  return Math.min(day.morning, day.balance);
}

function statusOf(lowest: Cents): Status {
  if (lowest < 0) return "short";
  if (lowest < TIGHT_BELOW) return "tight";
  return "ok";
}

// ---------- contract ----------

export function buildTimeline(state: AppState, today: ISODate): Timeline {
  const days = simulate(state, today, WINDOW_DAYS);
  let low = 0;
  // One model everywhere (Guard, Tonight, Forecast): a day counts at its lowest, which is often the morning.
  for (let i = 1; i < days.length; i++) if (dayLow(days[i]) < dayLow(days[low])) low = i;

  const pull = new Map<string, Cents>();
  for (let i = 0; i <= low; i++) {
    for (const e of days[i].events) {
      if (e.kind === "debit") pull.set(e.planId, (pull.get(e.planId) ?? 0) + e.amount);
    }
  }
  let topPlanId: string | null = null;
  for (const [id, amount] of pull) if (topPlanId === null || amount > pull.get(topPlanId)!) topPlanId = id;

  const end = days[days.length - 1].date;
  return {
    today,
    days,
    status: statusOf(dayLow(days[low])),
    lowest: {
      date: days[low].date,
      balance: dayLow(days[low]),
      topPlanId,
      when: days[low].morning < days[low].balance ? "morning" : "evening",
    },
    paydays: paydaysBetween(state.money, today, end),
    owed: state.plans.reduce((sum, p) => sum + p.installment * planDebits(p, today).length, 0),
    debitsInWindow: days.reduce((n, d) => n + d.events.filter((e) => e.kind === "debit").length, 0),
  };
}

/**
 * Evening check-in: the person types what is in checking now, at the end of today.
 * Money.balance is the start of today, so today's rent, plan debits and spending are added back
 * (and today's paycheck taken out): the end of today then equals what they typed. Sets balanceOn = today.
 */
export function applyCheckIn(state: AppState, eveningBalance: Cents, today: ISODate): AppState {
  if (!state.money) return state;
  const endOfToday = simulate(state, today, 1)[0].balance;
  const balance = eveningBalance + (state.money.balance - endOfToday);
  return { ...state, money: { ...state.money, balance, balanceOn: today } };
}

export function checkPurchase(state: AppState, purchase: Purchase, today: ISODate): Verdict {
  const amounts = splitPayments(purchase.price, purchase.payments);
  const interval = PAY_IN_4_INTERVAL;
  const span = interval * (amounts.length - 1);
  // Long enough that a purchase started on day 41 is followed to its last payment.
  const length = WINDOW_DAYS + span;
  const base = simulate(state, today, length);

  // How much of the purchase is paid by day `d` if bought on day `s`.
  const paidBy = (s: number, d: number) => {
    let paid = 0;
    for (let k = 0; k < amounts.length && s + k * interval <= d; k++) paid += amounts[k];
    return paid;
  };

  // Plan debits run in the morning, before the paycheck (Guard). Bought on day `s`, the purchase must not
  // make a debit on day `d` fail, or fail deeper than it already would. Returns how short that morning gets.
  const morningHit = (s: number, d: number): Cents | null => {
    const day = base[d];
    if (!day.events.some((e) => e.kind === "debit")) return null;
    const withBuy = day.morning - paidBy(s, d);
    return withBuy < Math.min(0, day.morning) ? -withBuy : null;
  };

  const fitsByDay: Verdict["fitsByDay"] = [];
  for (let s = 0; s < WINDOW_DAYS; s++) {
    let lowest = Infinity;
    let mornings = true;
    for (let d = s; d < length; d++) {
      lowest = Math.min(lowest, base[d].balance - paidBy(s, d));
      if (mornings && morningHit(s, d) !== null) mornings = false;
    }
    fitsByDay.push({ date: base[s].date, fits: lowest >= 0 && mornings, lowest });
  }

  let morningRisk: Verdict["morningRisk"] = null;
  for (let d = 0; d < length && !morningRisk; d++) {
    const shortBy = morningHit(0, d);
    if (shortBy === null) continue;
    // The last debit that morning is the one that sees the least in checking.
    const debit = base[d].events.filter((e) => e.kind === "debit").at(-1)!;
    morningRisk = { date: base[d].date, lender: debit.lender, merchant: debit.merchant, shortBy };
  }

  // Without the purchase: the first day in the window that is already short (a debit fails that morning,
  // or the day ends below $0). Then no price fits until that is fixed on Guard.
  let alreadyShort: Verdict["alreadyShort"] = null;
  for (let d = 0; d < WINDOW_DAYS && !alreadyShort; d++) {
    const day = base[d];
    if (day.morning < 0 && day.events.some((e) => e.kind === "debit")) {
      alreadyShort = { date: day.date, amount: -day.morning, reason: "morning" };
    } else if (day.balance < 0) {
      alreadyShort = { date: day.date, amount: -day.balance, reason: "end_of_day" };
    }
  }

  let firstShort: Shortfall | null = null;
  let deepest: Shortfall | null = null;
  for (let d = 0; d < length; d++) {
    const balance = base[d].balance - paidBy(0, d);
    if (balance >= 0) continue;
    if (!firstShort) firstShort = { date: base[d].date, amount: -balance };
    if (!deepest || -balance > deepest.amount) deepest = { date: base[d].date, amount: -balance };
  }

  const scheduleFrom = (s: ISODate) => amounts.map((amount, k) => ({ date: addDays(s, k * interval), amount }));

  // Buy the day after a payday: with weekly or every-two-weeks pay, every later payment then
  // lands the morning after a payday, when the paycheck is already in checking.
  let paydaySync: Verdict["paydaySync"] = null;
  const money = state.money;
  if (money && (money.frequency === "weekly" || money.frequency === "biweekly")) {
    // nextPayday may already point past yesterday's payday, so the one before it counts too (buy today).
    const before = addDays(money.nextPayday, money.frequency === "weekly" ? -7 : -14);
    const paydays = [before, ...paydaysBetween(money, addDays(today, -1), addDays(today, WINDOW_DAYS - 2))];
    const dayAfter = new Set(paydays.map((d) => addDays(d, 1)));
    const hit = fitsByDay.find((f) => f.fits && dayAfter.has(f.date));
    if (hit) paydaySync = { buyOn: hit.date, debits: scheduleFrom(hit.date).map((p) => p.date) };
  }

  return {
    verdict: fitsByDay[0].fits ? "fits" : "not_now",
    schedule: scheduleFrom(today),
    firstShort,
    deepest,
    bestDay: fitsByDay.find((f) => f.fits)?.date ?? null,
    fitsByDay,
    paydaySync,
    morningRisk,
    alreadyShort,
  };
}

/** What to move into checking the night before a failing debit: the shortfall plus $10, rounded up to $5 ($12.50 → $25). */
export function moveAmount(shortBy: Cents): Cents {
  return Math.ceil((shortBy + 1_000) / 500) * 500;
}

/**
 * Guard: plan payments in the next 42 days that may not go through. Each debit is checked against the
 * morning (yesterday's end-of-day balance minus this day's rent and earlier debits, before the paycheck).
 * "fails" below $0, "tight" below GUARD_BUFFER. Safe debits are left out. Order: fails first, then by date.
 */
export function debitRisks(state: AppState, today: ISODate): DebitRisk[] {
  if (!state.money) return [];
  const returned = new Set(state.plans.filter((p) => p.status === "returned").map((p) => p.id));
  const days = simulate(state, today, WINDOW_DAYS);
  const risks: DebitRisk[] = [];

  days.forEach((day, i) => {
    let morning = i === 0 ? state.money!.balance : days[i - 1].balance;
    const paydayLater = day.events.some((e) => e.kind === "paycheck");
    for (const e of day.events) {
      if (e.kind === "paycheck") continue;
      morning -= e.amount;
      if (e.kind !== "debit" || morning >= GUARD_BUFFER) continue;
      risks.push({
        date: day.date,
        planId: e.planId,
        lender: e.lender,
        merchant: e.merchant,
        amount: e.amount,
        level: morning < 0 ? "fails" : "tight",
        morning,
        shortBy: morning < 0 ? -morning : 0,
        paydayLater,
        disputed: returned.has(e.planId),
        limit: state.limits?.[e.lender] ?? null,
      });
    }
  });

  const rank = { fails: 0, tight: 1 } as const;
  return risks.sort((a, b) => rank[a.level] - rank[b.level] || a.date.localeCompare(b.date));
}
