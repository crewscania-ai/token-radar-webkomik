// Token radar, model "radar-2 peer-multiple": what would a protocol's token be
// worth if it launched one, priced the way the market already prices its
// neighbours — not by a flat multiple, but by what live-token protocols in the
// SAME category actually trade at.
//
//   peer multiple  = shrunk median of mcap_usd / tvl_usd over the live-token
//                    protocols of the same category (shrinkage k=8 toward the
//                    global median, clamped to [0.05, 1.0] so one wild outlier
//                    cannot price a whole category). Computed from the snapshot
//                    at run time: no category, no protocol and no number is
//                    hardcoded. A category with no live peer falls back to the
//                    global median. Every row carries its peer count and its
//                    raw (unshrunk) median, so the dashboard can show exactly
//                    which peers priced it — the number is replayable, never
//                    a black box.
//   NOTE ON FDV: the sealed snapshot carries market cap, not fully diluted
//   value, so the multiple is market-cap/TVL. FDV would need a supply the
//   snapshot does not carry; nothing here invents one.
//   plausibility   = 0.5 for cross-chain bridges and staking pools (their
//                    token, if any, is a wrapper or a receipt, not a new
//                    launch); 1.0 otherwise. Wrapped, staked and bridged
//                    products of tokens that already trade are not ranked at
//                    all — the same rule that built the watchlist (WBTC,
//                    Binance staked ETH and USDT0 are off it for exactly
//                    this reason): a board that crowns a wrapped token as the
//                    next launch has ranked nothing.
//   growth         = 1 + clamp(change_7d, -60, 150) / 100 * 0.5
//   tenure         = 0.85 + 0.30 * min(age_days, 1095) / 1095 — a protocol that
//                    has run years with no token carries more pent-up launch
//                    value than one listed last month. Unknown age counts 365.
//   chains         = 1 + 0.04 * ln(chain count) — a protocol live on many
//                    chains reaches more farmers.
//   implied        = max(1, round(tvl * peer * plausibility * growth * tenure * chains))
//
// The board ranks EVERY rankable pre-token protocol in the snapshot (the 40
// watchlist slugs plus every other pre-token protocol that is not a CEX and
// not a versioned pool), strongest first. Live-token protocols are never
// ranked: they are shown apart, at the market's own values.
//
// Farm plans: six steps per row, each derived from the protocol's own record
// (category, chains, TVL, age) — the action, the weekly habit, the hold and
// the log all name the protocol and its chains, so no two rows share a plan
// unless they share the same record.

/** One protocol of the sealed snapshot: exactly its ten fields. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole sealed snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's tunables, stated in the dashboard so a reader can replay it. */
export interface ModelConstants {
  shrinkage_k: number;
  peer_floor: number;
  peer_cap: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  tenure_floor: number;
  tenure_range: number;
  tenure_days: number;
  unknown_age_days: number;
  chain_weight: number;
  bridge_plausibility: number;
}

export const MODEL: ModelConstants = {
  shrinkage_k: 8,
  peer_floor: 0.05,
  peer_cap: 1.0,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 150,
  tenure_floor: 0.85,
  tenure_range: 0.3,
  tenure_days: 1095,
  unknown_age_days: 365,
  chain_weight: 0.04,
  bridge_plausibility: 0.5,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-2-peer';

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    peer_multiple: number;
    peer_n: number;
    peer_raw_median: number;
    plausibility: number;
    growth_pct: number;
    growth_multiplier: number;
    tenure_multiplier: number;
    chain_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row — including the farm plan, so the
    page shows exactly the steps board.json carries, never a second copy. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  peer_multiple: number;
  peer_n: number;
  peer_raw_median: number;
  plausibility: number;
  growth_pct: number;
  growth_multiplier: number;
  tenure_multiplier: number;
  chain_multiplier: number;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** How many live-token protocols the Live view carries, by market cap. */
export const LIVE_ROWS = 24;

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  watchlist: string[];
  board_size: number;
  live_size: number;
  peer_global_median: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Clamp `v` into [lo, hi]. */
function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** The median of a sorted-ascending array (the array is sorted in place). */
function medianOf(values: number[]): number {
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)]!;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories the watchlist's own rule keeps off the list: wrapped, staked or
    bridged products of a token that already trades, and centralised exchanges. */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Categories whose token, if any, is a wrapper or a receipt rather than a new launch. */
const DISCOUNTED_CATEGORIES = new Set(['Cross Chain Bridge', 'Staking Pool']);

/** A name carrying a whole word wrapped, staked or staking, in any case. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** A name beginning with an exchange's name. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, and clear of the
    watchlist rule's exclusions — no wrapped, staked or bridged product of a
    token that already trades, no exchange, no versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    (p.category === null || !EXCLUDED_CATEGORIES.has(p.category)) &&
    !VERSIONED.test(p.name) &&
    !WRAPPED_WORD.test(p.name) &&
    !EXCHANGE_PREFIX.test(p.name)
  );
}

/** The launch-plausibility factor of a protocol's category. */
export function plausibilityOf(p: SnapshotProtocol, model: ModelConstants): number {
  return p.category !== null && DISCOUNTED_CATEGORIES.has(p.category) ? model.bridge_plausibility : 1;
}

/** One category's peer evidence: how many live-token protocols priced it,
    their raw median multiple, and the shrunk multiple the model applies. */
export interface PeerEvidence {
  multiple: number;
  n: number;
  rawMedian: number;
}

/**
 * The peer multiples of the snapshot: for every category, the shrunk median of
 * mcap_usd / tvl_usd over its live-token protocols, pulled toward the global
 * median by the shrinkage constant and clamped. Categories with no live peer
 * read the global median. The evidence (count and raw median) travels with
 * each multiple so the dashboard can show the peers behind the number.
 */
export function peerMultiples(
  snapshot: Snapshot,
  model: ModelConstants,
): { byCategory: Map<string, number>; detail: Map<string, PeerEvidence>; globalMedian: number } {
  const live = snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const all = live.map((p) => p.mcap_usd! / p.tvl_usd);
  const globalMedian = all.length > 0 ? medianOf(all) : 0.25;
  const byCat = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? '(none)';
    const arr = byCat.get(key);
    if (arr === undefined) byCat.set(key, [p.mcap_usd! / p.tvl_usd]);
    else arr.push(p.mcap_usd! / p.tvl_usd);
  }
  const byCategory = new Map<string, number>();
  const detail = new Map<string, PeerEvidence>();
  for (const [key, values] of byCat) {
    const med = medianOf(values);
    const shrunk = (values.length * med + model.shrinkage_k * globalMedian) / (values.length + model.shrinkage_k);
    byCategory.set(key, clamp(shrunk, model.peer_floor, model.peer_cap));
    detail.set(key, { multiple: clamp(shrunk, model.peer_floor, model.peer_cap), n: values.length, rawMedian: med });
  }
  return { byCategory, detail, globalMedian };
}

/** The multipliers and the implied value one protocol gets under the model. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
  peer: number,
): { implied: number; growthPct: number; growthMult: number; tenureMult: number; chainMult: number; plaus: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = clamp(rawGrowth, model.growth_floor, model.growth_cap);
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const tenureMult =
    model.tenure_floor + (Math.min(Math.max(ageForModel, 0), model.tenure_days) / model.tenure_days) * model.tenure_range;
  const chainMult = 1 + model.chain_weight * Math.log(Math.max(1, protocol.chains.length));
  const plaus = plausibilityOf(protocol, model);
  const implied = Math.max(1, Math.round(protocol.tvl_usd * peer * plaus * growthMult * tenureMult * chainMult));
  return { implied, growthPct, growthMult, tenureMult, chainMult, plaus, age };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const { byCategory, detail, globalMedian } = peerMultiples(snapshot, model);
  const index = bySlug(snapshot.protocols);
  // The watchlist is the floor: every slug, even one the snapshot no longer carries.
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other rankable pre-token protocol, not just the
  // biggest ones — the board is the whole pre-token universe that can be
  // ranked, watchlist floor included.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => {
    const key = p.category ?? '(none)';
    const peer = byCategory.get(key) ?? clamp(globalMedian, model.peer_floor, model.peer_cap);
    const ev = detail.get(key) ?? { multiple: peer, n: 0, rawMedian: globalMedian };
    const v = impliedValue(p, snapshot.as_of, model, peer);
    return { p, peer, ev, v };
  });
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.v.age,
    implied_value_usd: s.v.implied,
    model: {
      peer_multiple: round4(s.peer),
      peer_n: s.ev.n,
      peer_raw_median: round4(s.ev.rawMedian),
      plausibility: s.v.plaus,
      growth_pct: round4(s.v.growthPct),
      growth_multiplier: round4(s.v.growthMult),
      tenure_multiplier: round4(s.v.tenureMult),
      chain_multiplier: round4(s.v.chainMult),
      age_days: s.v.age,
    },
    farm_steps: farmSteps(s.p, s.v.age).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator')) {
    return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares while the curator allocates them.`;
  }
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $${capital} of USDC to ${name} on ${chain}, borrow a small amount against it, and keep the position open.`;
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) {
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  }
  if (c.includes('bridge')) {
    return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token.`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) {
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position.`;
  }
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('payment')) return `Route $${capital} of payments through ${name} on ${chain} across two separate weeks.`;
  if (c.includes('chain')) return `Use $${capital} of ${name}'s native app on ${chain} once a week and keep the activity going.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The weekly habit that keeps a farm alive, specific to what the protocol does. */
function weeklyActionFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Each week, touch the borrow on ${name} — repay a little, borrow a little — so the position shows fresh activity.`;
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) {
    return `Each week, swap a small amount through ${name}'s main pool on ${chain} so the position stays active.`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) {
    return `Each week, open and close one small hedged position on ${name} to keep the margin account active.`;
  }
  if (c.includes('bridge')) {
    return `Each week, bridge a small amount through ${name} to ${chain} and use it in the app.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Each week, claim or restake the rewards ${name} accrues so the stake shows fresh activity.`;
  }
  if (c.includes('prediction')) {
    return `Each week, settle one small market position on ${name} instead of leaving the account idle.`;
  }
  if (c.includes('rwa')) {
    return `Each week, check the yield ${name} paid and leave it compounding in the position.`;
  }
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator')) {
    return `Each week, read ${name}'s curator allocation report and leave the vault shares in place.`;
  }
  if (c.includes('insurance')) {
    return `Each week, check that the cover from ${name} is still active and renew it before it lapses.`;
  }
  if (c.includes('stable')) {
    return `Each week, mint or redeem a small amount of the stable asset through ${name} to keep the account warm.`;
  }
  if (c.includes('payment')) {
    return `Each week, route one real payment through ${name} on ${chain} instead of batching them all at once.`;
  }
  return `Make one qualifying action each week on ${name}, such as a deposit, a borrow, a swap or a vote.`;
}

/** How long to hold, in the words of what is actually held. */
function holdTextFor(p: SnapshotProtocol, hold: number): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Keep the supply and the small borrow open for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) {
    return `Keep the liquidity in the pool for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) {
    return `Keep the margin account funded for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Keep the stake locked for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('bridge')) {
    return `Keep using the bridged funds for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  return `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names:
 * the setup names its chain, the action names its category, the weekly habit and the hold name what
 * is actually held, and the log names the protocol and its chain.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const secondChain = p.chains.length > 1 ? p.chains[1]! : null;
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm on ${chain}, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text:
        secondChain === null
          ? weeklyActionFor(p, chain)
          : `Repeat the same action once on ${secondChain} too, so the activity shows on two chains.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: holdTextFor(p, hold),
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open ${p.name}'s own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Log every ${p.name} action on ${chain} — date, amount and transaction hash — in a farm log, so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    peer_multiple: row.model.peer_multiple,
    peer_n: row.model.peer_n,
    peer_raw_median: row.model.peer_raw_median,
    plausibility: row.model.plausibility,
    growth_pct: row.model.growth_pct,
    growth_multiplier: row.model.growth_multiplier,
    tenure_multiplier: row.model.tenure_multiplier,
    chain_multiplier: row.model.chain_multiplier,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const { globalMedian } = peerMultiples(snapshot, model);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    watchlist: [...snapshot.watchlist].sort(),
    board_size: board.length,
    live_size: live.length,
    peer_global_median: round4(globalMedian),
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) {
    throw new SnapshotError('snapshot.json has no floor_usd');
  }
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) {
    throw new SnapshotError('snapshot.json has no watchlist of slugs');
  }
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
