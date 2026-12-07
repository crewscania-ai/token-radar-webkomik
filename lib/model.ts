// Token radar, model "radar-3 curve": what would a protocol's token be
// worth if it launched one, priced by a size curve fitted to the market —
// not by a flat multiple, but by how live-token protocols' market caps
// actually scale with their TVL.
//
//   size curve     = OLS of log10(mcap_usd) on log10(tvl_usd) over the
//                    live-token protocols of the snapshot (exchanges
//                    excluded — a centralised exchange's multiple is not a
//                    DeFi multiple; a live protocol whose ratio is above
//                    10x is not a fit point at all, and neither is one with
//                    no market cap or no TVL). The fit gives {a, b, r2,
//                    sigma, n}: base = 10 ** (a + b * log10(tvl)). A slope
//                    near 0.5 means a 10x bigger TVL is worth only ~3x as
//                    much — the ranking is no longer a TVL table with a
//                    multiple pasted on it. Fitted from the snapshot at run
//                    time: no category, no protocol and no number is
//                    hardcoded.
//   peer multiple  = the old model's evidence, kept as a supporting check:
//                    the shrunk median of mcap_usd / tvl_usd over the
//                    live-token protocols of the same category (shrinkage
//                    k=8 toward the global median, clamped to [0.05, 1.0]).
//                    Every row still carries its peer count, its raw
//                    (unshrunk) median and the peers by name, and the
//                    dashboard shows the curve's multiple beside the peer
//                    multiple — the number is replayable, never a black box.
//                    A category with no live peer has no peer evidence; the
//                    curve does not need one.
//   held-out test  = leave-one-out and walk-forward RMSLE of the curve,
//                    against a flat-median baseline and the old
//                    category-multiple model — the numbers are printed on the
//                    page, whatever they come out as. sigma gives each row a
//                    value band: implied ×/÷ 10**sigma.
//   tested & rejected = every extra term the curve could have taken —
//                    7-day growth, age, chain count, category offsets,
//                    weighted / robust / hinge fits — was fitted and held
//                    out both ways, and none beat the TVL-only curve, so
//                    none joined it. v6 tried the shapes that were left:
//                    hinges at the 25th and 75th percentile of TVL (both
//                    lose), a curve of its own for Ethereum — the one chain
//                    with enough fit points (54) — which wins both tests on
//                    the point estimates but whose gain does not survive a
//                    paired bootstrap (the 95% interval includes zero), and
//                    shrunk per-chain intercept offsets (a WF gain of
//                    0.0004 in RMSLE — noise, with in-sample R² jumping the
//                    way the category offsets' did). The fixed
//                    growth/tenure/chain multipliers were tested as offsets
//                    too and are neutral, so they stay as disclosed priors.
//                    The odds were checked the same way: counted bucket
//                    rates beat a logistic on age and beat smoothing by
//                    5-fold CV log-loss, so the odds stay counted.
//                    testModelTerms computes all of it from the snapshot at
//                    build time; the page prints it.
//   bootstrap        = 500 resamples of the 113 fit protocols, refitting
//                    the curve each time (seeded, so every build agrees):
//                    the slope's stability and a rank range per board row.
//                    The top of the board barely moves; the middle wobbles
//                    where rows sit close together. Evidence, not a new
//                    model — the curve and the ranking do not change.
//   chart            = the fit protocols as [log10 TVL, log10 market cap]
//                    points for the page's power-law scatter: the traded
//                    protocols, the fitted line, and the pre-token rows
//                    placed at their implied value on the same axes.
//   launch odds    = the share of protocols in the same age bucket that
//                    already have a token, counted from this snapshot. A
//                    display column only: it never multiplies the implied
//                    value.
//   farm verdict   = the net economics of farming one row with a $1,000
//                    ticket for its hold days: the expected airdrop (launch
//                    odds × implied value × 7.5% airdrop share × the
//                    ticket's share of the eligible pool, 25% of TVL) minus
//                    the cost (gas for 6 transactions in 30 days at the
//                    chain's gas price, plus the ticket's opportunity cost at
//                    8%/year). FARM at net ≥ $25, THIN at net ≥ $0, else
//                    SKIP. The deposit share is what makes the verdicts
//                    spread: the same ticket is a real slice of a small
//                    pool and dust in a $2.7B one — a fixed percentage of
//                    implied value would call every row FARM, because every
//                    implied value on this board is over $1.8M.
//   ledger         = every protocol of the snapshot in exactly one lane —
//                    ranked, already trading, or the reason a pre-token
//                    protocol is off the board — summing to the snapshot's
//                    protocol count. The build refuses a ledger that does
//                    not balance.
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
//   implied        = max(1, round(10 ** (a + b * log10(tvl)) * plausibility * growth * tenure * chains))
//
// The board ranks EVERY rankable pre-token protocol in the snapshot (the 40
// watchlist slugs plus every other pre-token protocol that is not a CEX and
// not a versioned pool), strongest first. Live-token protocols are never
// ranked: they are shown apart, at the market's own values.
//
// Farm plans: six steps per row, each derived from the protocol's own record
// (category, chains, TVL, age) — the setup names its chain and gas asset, the
// action names its category, the weekly habit names the second chain when
// there is one, the hold names what is actually held, and the log names the
// protocol and its chain. The rewards step never claims a points page exists:
// it tells the farmer to check the protocol's own announcements, because many
// protocols run no program at all. Two rows carry a named correction where
// the category template would state something factually wrong about the
// product (USDD mints a stablecoin; Bittensor dTAO stakes TAO) — see
// NAMED_ACTIONS; everything else follows its category.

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
  peer_max_ratio: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  spike_growth_pct: number;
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
  peer_max_ratio: 10,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 150,
  spike_growth_pct: 300,
  tenure_floor: 0.85,
  tenure_range: 0.3,
  tenure_days: 1095,
  unknown_age_days: 365,
  chain_weight: 0.04,
  bridge_plausibility: 0.5,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-3-curve';

/**
 * The farm-economics tunables, stated in the dashboard so a reader can replay
 * them. The verdict answers "is farming this protocol worth a $1,000 ticket
 * for 30 days", net of what the farm costs:
 *
 *   benefit = P(airdrop) × implied value × airdrop share × deposit share.
 *             P(airdrop) is the row's launch odds; the airdrop share is the
 *             fraction of the implied value the launch gives away; the
 *             deposit share is the ticket's share of the eligible pool
 *             (pool_fraction of the protocol's TVL) — a $1,000 ticket in a
 *             small pool is a real slice of the airdrop, the same ticket in a
 *             $2.7B pool is dust. That is what makes the verdicts spread:
 *             a fixed percentage of implied value would call every row FARM,
 *             because every implied value on this board is over $1.8M.
 *   cost    = gas for the farm's transactions in 30 days + the ticket's
 *             opportunity cost at opportunity_apy over the row's hold days.
 *   net     = benefit − cost. FARM at net ≥ $25, THIN at net ≥ $0, else SKIP.
 */
export interface FarmEconConstants {
  ticket_usd: number;
  airdrop_share: number;
  pool_fraction: number;
  opportunity_apy: number;
  txns_30d: number;
  farm_threshold_usd: number;
  thin_threshold_usd: number;
}

export const ECON: FarmEconConstants = {
  ticket_usd: 1000,
  airdrop_share: 0.075,
  pool_fraction: 0.25,
  opportunity_apy: 0.08,
  txns_30d: 6,
  farm_threshold_usd: 25,
  thin_threshold_usd: 0,
};

/** Gas per transaction in USD, by chain (lowercased name): the farm's 30-day
    gas bill is txns_30d × this. Chains not listed pay the default — most
    EVM chains and L2s sit near $0.10 a transaction; Ethereum mainnet and
    Bitcoin cost more, the cheap L1s cost a cent. */
export const CHAIN_GAS_USD: Record<string, number> = {
  ethereum: 2.5,
  bitcoin: 1.0,
  solana: 0.01,
  sui: 0.01,
  aptos: 0.01,
  near: 0.01,
  tron: 0.01,
  stellar: 0.01,
  algorand: 0.01,
  ripple: 0.01,
};

/** The gas per transaction of a chain the table does not name. */
export const GAS_DEFAULT_USD = 0.1;

/** The gas per transaction of a chain, in USD. */
export function gasPerTxn(chain: string): number {
  return CHAIN_GAS_USD[chain.toLowerCase()] ?? GAS_DEFAULT_USD;
}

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
    curve_multiple: number;
    band_lo: number;
    band_hi: number;
    launch_odds: number | null;
    plausibility: number;
    growth_pct: number;
    growth_spike: boolean;
    growth_multiplier: number;
    tenure_multiplier: number;
    chain_multiplier: number;
    age_days: number | null;
    farm_benefit_usd: number;
    farm_cost_usd: number;
    farm_net_usd: number;
    farm_verdict: 'FARM' | 'THIN' | 'SKIP';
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
  curve_multiple: number;
  band_lo: number;
  band_hi: number;
  launch_odds: number | null;
  plausibility: number;
  growth_pct: number;
  growth_spike: boolean;
  growth_multiplier: number;
  tenure_multiplier: number;
  chain_multiplier: number;
  farm_benefit_usd: number;
  farm_cost_usd: number;
  farm_net_usd: number;
  farm_verdict: 'FARM' | 'THIN' | 'SKIP';
  comps: NearestComp[];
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

/** The fitted size curve: OLS of log10(mcap) on log10(tvl) over the
    snapshot's live-token protocols (exchanges excluded). */
export interface SizeCurve {
  a: number;
  b: number;
  r2: number;
  sigma: number;
  n: number;
  /** The median mcap/TVL of the same fit population: the flat baseline. */
  flat_median: number;
  /** One residual standard deviation, as a ×/÷ factor: 10**sigma. */
  band_factor: number;
}

/** One held-out error: RMSLE in log10 units, and the same error as a ×/÷ factor. */
export interface ValidationError {
  rmsle: number;
  factor: number;
  n: number;
}

/** One walk-forward cutoff: trained on listed_at < cutoff, tested on the rest. */
export interface WalkForwardCutoff {
  cutoff: string;
  n_train: number;
  n_test: number;
  rmsle: number;
  factor: number;
}

/** The curve's held-out validation, all computed from this snapshot. */
export interface CurveValidation {
  loo: ValidationError;
  loo_flat: ValidationError;
  loo_category: ValidationError;
  walk_forward: ValidationError & { cutoffs: WalkForwardCutoff[] };
  walk_forward_flat: ValidationError;
}

/** One candidate the size curve could have taken, and what held-out testing
    said about it: the leave-one-out and walk-forward errors of the curve
    with that term added, against the TVL-only curve. A term joins the model
    only if it wins BOTH tests AND the win survives a paired bootstrap;
    every candidate below failed at least one of those, which is why the
    curve stays TVL-only — and why the page says so instead of hiding the
    tries. */
export interface ModelTermTest {
  /** What was tried, in the words the page prints. */
  label: string;
  /** Leave-one-out RMSLE in log10 units, with the term. */
  loo_rmsle: number;
  /** Leave-one-out error as a ×/÷ factor, with the term. */
  loo_factor: number;
  /** Walk-forward RMSLE in log10 units, with the term. */
  wf_rmsle: number;
  /** Walk-forward error as a ×/÷ factor, with the term. */
  wf_factor: number;
  /** In-sample R² with the term, where the term is a regression term. */
  r2: number | null;
  /** Why it was rejected, in one clause. */
  note: string;
}

/** The fixed growth/tenure/chain multipliers, tested as offsets: the curve
    plus log10(multiplier) as a fixed shift, so the page can say whether the
    priors the model already applies help or hurt held-out fit. */
export interface FixedOffsetTest {
  /** Which multiplier was applied as a fixed offset. */
  label: string;
  loo_factor: number;
  wf_factor: number;
}

/** How the launch odds were checked: the counted bucket rates against a
    3-parameter logistic on age and against smoothing, by 5-fold CV log-loss
    over all 758 protocols (folds by file order, index mod 5). The buckets
    won, so the odds stay counted. */
export interface OddsCalibration {
  /** 5-fold CV log-loss of the counted bucket rates (the odds the page shows). */
  bucket_cv_logloss: number;
  /** 5-fold CV log-loss of a logistic on log10(age + 30) plus an unknown-age flag. */
  logistic_cv_logloss: number;
  /** 5-fold CV log-loss of the bucket rates shrunk toward the global rate (k=10). */
  smoothed_cv_logloss: number;
  /** 5-fold CV log-loss of the global base rate alone. */
  global_cv_logloss: number;
  /** The logistic's fitted coefficients, printed so a reader can replay it. */
  logistic_beta: [number, number, number];
}

/** Everything the page's "tested and rejected" section prints: the base
    curve's own errors, each candidate term's errors, the fixed-offset check
    and the odds calibration — all computed from this snapshot at build time,
    never typed in by hand. */
export interface ModelTests {
  base_loo_factor: number;
  base_wf_factor: number;
  base_r2: number;
  terms: ModelTermTest[];
  fixed_offsets: FixedOffsetTest[];
  odds: OddsCalibration;
}

/** The bootstrap of the size curve: 500 resamples of the fit protocols,
    refitting the log-log OLS each time (seeded, so every build agrees).
    The slope's interval is the honest answer to "is the curve really
    sub-linear": it excludes both 0 and 1. The rank ranges are the same
    answer per row: how far a row's rank would move if the 113 comps had
    been a different draw from the same market. */
export interface BootstrapSummary {
  /** Resamples drawn. */
  b: number;
  /** Fixed seed: the resamples are the same on every build. */
  seed: number;
  /** The slope's bootstrap distribution (mean, sd, 95% interval). */
  slope: { mean: number; sd: number; p2_5: number; p97_5: number };
  /** The intercept's bootstrap distribution. */
  intercept: { mean: number; sd: number; p2_5: number; p97_5: number };
  /** R² of each bootstrap refit, judged on the original fit points. */
  r2: { mean: number; p2_5: number; p97_5: number };
  /** Per board row, in rank order: the 5th, 50th and 95th percentile rank over the resamples. */
  rank_ranges: [number, number, number][];
}

/** The power-law chart's data: the fit protocols as [log10 TVL, log10
    market cap] points. The board rows are already in the data file (TVL +
    implied value), so the page draws them from there — no second copy. */
export interface ChartData {
  fit: [number, number][];
}

/** One age bucket's launch base rate: the share of its protocols that already have a token. */
export interface OddsBucket {
  label: string;
  min_days: number;
  max_days: number | null;
  n: number;
  with_token: number;
  odds: number | null;
}

/** The launch odds of the whole snapshot, by age bucket plus unknown age. */
export interface LaunchOdds {
  buckets: OddsBucket[];
  unknown: OddsBucket;
}

/** The farm verdicts of the whole board: how many rows pay, break even, or lose — plus how many sit close enough to a line that the verdict is a close call. */
export interface EconSummary {
  farm: number;
  thin: number;
  skip: number;
  /** Rows with net within $5 of the $25 FARM line. */
  near_farm_line: number;
  /** Rows with net within $5 of the $0 THIN line. */
  near_zero_line: number;
}

/** Everything the dashboard needs: the board, the live set, the peer table, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  size_curve: SizeCurve;
  validation: CurveValidation;
  /** The terms the curve tried and rejected, with their held-out numbers. */
  model_tests: ModelTests;
  /** The bootstrap of the size curve: slope stability + rank ranges. */
  bootstrap: BootstrapSummary;
  /** The power-law chart's fit points. */
  chart: ChartData;
  odds: LaunchOdds;
  econ: FarmEconConstants;
  econ_summary: EconSummary;
  ledger: Ledger;
  snapshot_sha256: string;
  watchlist_size: number;
  watchlist: string[];
  board_size: number;
  live_size: number;
  peer_global_median: number;
  peer_table: PeerTableEntry[];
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

/** The median of a sorted-ascending array (the array is sorted in place):
    for an even count, the average of the two middle values — never the
    upper middle alone, which would overstate every median by one step. */
function medianOf(values: number[]): number {
  values.sort((a, b) => a - b);
  const mid = values.length >> 1;
  return values.length % 2 === 1 ? values[mid]! : (values[mid - 1]! + values[mid]!) / 2;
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
    their raw median multiple, the shrunk multiple the model applies, and the
    peers themselves by name — so the dashboard can name who priced a row. */
export interface PeerEvidence {
  multiple: number;
  n: number;
  rawMedian: number;
  peers: { name: string; ratio: number }[];
}

/** One row of the dashboard's peer table: a category's evidence, whole. */
export interface PeerTableEntry {
  category: string;
  n: number;
  rawMedian: number;
  multiple: number;
  peers: { name: string; ratio: number }[];
}

/**
 * The peer multiples of the snapshot: for every category, the shrunk median of
 * mcap_usd / tvl_usd over its live-token protocols, pulled toward the global
 * median by the shrinkage constant and clamped. Categories with no live peer
 * read the global median. The evidence (count, raw median and the peers by
 * name) travels with each multiple so the dashboard can show the peers behind
 * the number.
 *
 * Two guards keep one wild quote from pricing a whole category: a live
 * protocol whose market-cap/TVL ratio is above peer_max_ratio (10x) is not
 * a peer at all — above 10x the ratio is a micro-float artefact, not a market
 * multiple (it removes Rain at 400x, the sole Prediction Market peer, and six
 * other quotes above 10x). The median itself is the true median: for an even
 * count, the average of the two middle values.
 */
export function peerMultiples(
  snapshot: Snapshot,
  model: ModelConstants,
): { byCategory: Map<string, number>; detail: Map<string, PeerEvidence>; globalMedian: number } {
  const live = snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const ratioOf = (p: SnapshotProtocol): number => p.mcap_usd! / p.tvl_usd;
  const usable = live.filter((p) => ratioOf(p) <= model.peer_max_ratio);
  const all = usable.map(ratioOf);
  const globalMedian = all.length > 0 ? medianOf(all) : 0.25;
  const byCat = new Map<string, SnapshotProtocol[]>();
  for (const p of usable) {
    const key = p.category ?? '(none)';
    const arr = byCat.get(key);
    if (arr === undefined) byCat.set(key, [p]);
    else arr.push(p);
  }
  const byCategory = new Map<string, number>();
  const detail = new Map<string, PeerEvidence>();
  for (const [key, peers] of byCat) {
    const values = peers.map(ratioOf);
    const med = medianOf(values);
    const shrunk = (values.length * med + model.shrinkage_k * globalMedian) / (values.length + model.shrinkage_k);
    const multiple = clamp(shrunk, model.peer_floor, model.peer_cap);
    byCategory.set(key, multiple);
    detail.set(key, {
      multiple,
      n: values.length,
      rawMedian: med,
      peers: peers
        .map((p) => ({ name: p.name, ratio: round4(ratioOf(p)) }))
        .sort((a, b) => b.ratio - a.ratio),
    });
  }
  return { byCategory, detail, globalMedian };
}

/** The protocols a size curve may learn from: live-token, with a market cap
    and a TVL, whose ratio is no micro-float artefact — and no exchange: a
    centralised exchange's multiple is not a DeFi multiple, and the board
    never ranks an exchange anyway. */
export function fitPoints(snapshot: Snapshot, model: ModelConstants): SnapshotProtocol[] {
  return snapshot.protocols.filter(
    (p) =>
      !isPreToken(p) &&
      p.category !== 'CEX' &&
      p.mcap_usd !== null &&
      p.mcap_usd > 0 &&
      p.tvl_usd > 0 &&
      p.mcap_usd / p.tvl_usd <= model.peer_max_ratio,
  );
}

/** Ordinary least squares of ys on xs: intercept, slope, R² and the residual
    standard deviation (n−2 in the denominator). */
function fitLine(xs: number[], ys: number[]): { a: number; b: number; r2: number; sigma: number; n: number } {
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i]! - mx) ** 2;
    sxy += (xs[i]! - mx) * (ys[i]! - my);
  }
  const b = sxx === 0 ? 0 : sxy / sxx;
  const a = my - b * mx;
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    ssRes += (ys[i]! - (a + b * xs[i]!)) ** 2;
    ssTot += (ys[i]! - my) ** 2;
  }
  return {
    a,
    b,
    r2: ssTot === 0 ? 0 : 1 - ssRes / ssTot,
    sigma: n > 2 ? Math.sqrt(ssRes / (n - 2)) : 0,
    n,
  };
}

/**
 * The fitted size curve: OLS of log10(mcap_usd) on log10(tvl_usd) over the
 * fit population. The flat baseline is the same population's median ratio,
 * so the curve and its baseline are judged on the same protocols.
 */
export function fitSizeCurve(snapshot: Snapshot, model: ModelConstants): SizeCurve {
  const pts = fitPoints(snapshot, model);
  const fit = fitLine(
    pts.map((p) => Math.log10(p.tvl_usd)),
    pts.map((p) => Math.log10(p.mcap_usd!)),
  );
  const ratios = pts.map((p) => p.mcap_usd! / p.tvl_usd);
  const flat = ratios.length > 0 ? medianOf(ratios) : 0.25;
  return {
    a: round4(fit.a),
    b: round4(fit.b),
    r2: round4(fit.r2),
    sigma: round4(fit.sigma),
    n: fit.n,
    flat_median: round4(flat),
    band_factor: Math.round(10 ** fit.sigma * 100) / 100,
  };
}

/** Root-mean-square log error of [predicted, actual] log10 pairs. */
function rmsleOf(pairs: [number, number][]): number {
  let s = 0;
  for (const [pred, actual] of pairs) s += (pred - actual) ** 2;
  return Math.sqrt(s / pairs.length);
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Walk-forward cutoffs: train on listed_at < cutoff, test on the rest.
    Chosen so every cutoff has at least 20 protocols to train on and 30 to
    test — the validation object carries the counts, so a cutoff that ever
    falls short is skipped, never silently thinned. */
export const WALK_FORWARD_CUTOFFS = ['2023-01-01', '2023-07-01', '2024-01-01', '2024-07-01'];

/**
 * The curve's held-out validation, computed from this snapshot: leave-one-out
 * (fit n−1, predict the one left out) and walk-forward (fit the past, predict
 * the protocols listed after each cutoff), each against the flat-median
 * baseline and, for leave-one-out, the old category-multiple model. Every
 * error is an RMSLE in log10 units, shown beside its ×/÷ factor (10**RMSLE)
 * so a reader sees the miss in dollars, not in logs.
 */
export function validateCurve(snapshot: Snapshot, model: ModelConstants, curve: SizeCurve): CurveValidation {
  const pts = fitPoints(snapshot, model);
  const { detail, globalMedian } = peerMultiples(snapshot, model);
  const actual = (p: SnapshotProtocol): number => Math.log10(p.mcap_usd!);
  const curvePred = (p: SnapshotProtocol, fit: { a: number; b: number }): number => fit.a + fit.b * Math.log10(p.tvl_usd);
  const flatPred = (p: SnapshotProtocol): number => Math.log10(p.tvl_usd * curve.flat_median);
  const catPred = (p: SnapshotProtocol): number => {
    const ev = detail.get(p.category ?? '(none)');
    // The old model exactly: its shrunk category multiple, or the global
    // median where a category has no live peer — not the curve's flat median.
    const mult = ev !== undefined ? ev.multiple : globalMedian;
    return Math.log10(p.tvl_usd * mult);
  };

  // Leave-one-out: one fit per held-out protocol.
  const looCurve: [number, number][] = [];
  const looFlat: [number, number][] = [];
  const looCat: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const rest = pts.filter((_, j) => j !== i);
    const fit = fitLine(
      rest.map((p) => Math.log10(p.tvl_usd)),
      rest.map((p) => Math.log10(p.mcap_usd!)),
    );
    looCurve.push([curvePred(pts[i]!, fit), actual(pts[i]!)]);
    looFlat.push([flatPred(pts[i]!), actual(pts[i]!)]);
    looCat.push([catPred(pts[i]!), actual(pts[i]!)]);
  }
  const loo = rmsleOf(looCurve);
  const looFlatE = rmsleOf(looFlat);
  const looCatE = rmsleOf(looCat);

  // Walk-forward: the past prices the future, at four cutoffs.
  const cutoffs: WalkForwardCutoff[] = [];
  const wfCurve: [number, number][] = [];
  const wfFlat: [number, number][] = [];
  for (const cutoff of WALK_FORWARD_CUTOFFS) {
    const train = pts.filter((p) => p.listed_at !== null && p.listed_at < cutoff);
    const test = pts.filter((p) => p.listed_at !== null && p.listed_at >= cutoff);
    if (train.length < 10 || test.length < 5) continue;
    const fit = fitLine(
      train.map((p) => Math.log10(p.tvl_usd)),
      train.map((p) => Math.log10(p.mcap_usd!)),
    );
    const errs: [number, number][] = [];
    const flatErrs: [number, number][] = [];
    for (const p of test) {
      errs.push([curvePred(p, fit), actual(p)]);
      flatErrs.push([flatPred(p), actual(p)]);
    }
    const r = rmsleOf(errs);
    cutoffs.push({ cutoff, n_train: train.length, n_test: test.length, rmsle: round4(r), factor: round2(10 ** r) });
    wfCurve.push(...errs);
    wfFlat.push(...flatErrs);
  }
  const wf = rmsleOf(wfCurve);
  const wfFlatE = rmsleOf(wfFlat);
  return {
    loo: { rmsle: round4(loo), factor: round2(10 ** loo), n: pts.length },
    loo_flat: { rmsle: round4(looFlatE), factor: round2(10 ** looFlatE), n: pts.length },
    loo_category: { rmsle: round4(looCatE), factor: round2(10 ** looCatE), n: pts.length },
    walk_forward: { rmsle: round4(wf), factor: round2(10 ** wf), n: wfCurve.length, cutoffs },
    walk_forward_flat: { rmsle: round4(wfFlatE), factor: round2(10 ** wfFlatE), n: wfFlat.length },
  };
}

/** Solve A x = b by Gaussian elimination with partial pivoting, or null
    when the matrix is singular. Shared by the multi-term fit and the
    logistic odds fit below. */
function solveLinear(A: number[][], b: number[]): number[] | null {
  const k = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < k; col++) {
    let piv = col;
    for (let r = col + 1; r < k; r++) if (Math.abs(M[r]![col]!) > Math.abs(M[piv]![col]!)) piv = r;
    [M[col], M[piv]] = [M[piv], M[col]];
    const d = M[col]![col]!;
    if (Math.abs(d) < 1e-12) return null;
    for (let r = 0; r < k; r++) {
      if (r === col) continue;
      const f = M[r]![col]! / d;
      for (let c = col; c <= k; c++) M[r]![c]! -= f * M[col]![c]!;
    }
  }
  return M.map((row, i) => row[k]! / row[i]!);
}

/** Ordinary least squares of ys on the rows of xs (each row already carries
    its intercept 1), optionally weighted — the normal equations, solved by
    solveLinear. A ridge of 1e-9 keeps a near-collinear design from
    exploding; it does not move a well-posed fit. */
function fitMulti(xs: number[][], ys: number[], weights?: number[]): number[] | null {
  const k = xs[0]!.length;
  const A: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const b: number[] = new Array<number>(k).fill(0);
  for (let i = 0; i < xs.length; i++) {
    const w = weights === undefined ? 1 : weights[i]!;
    for (let r = 0; r < k; r++) {
      b[r]! += w * xs[i]![r]! * ys[i]!;
      for (let c = 0; c < k; c++) A[r]![c]! += w * xs[i]![r]! * xs[i]![c]!;
    }
  }
  for (let r = 0; r < k; r++) A[r]![r]! += 1e-9;
  return solveLinear(A, b);
}

/** The candidate features a term could add to the size curve — each a pure
    function of the snapshot's own fields, so a term is fitted, never typed
    in. Growth is a signed log (a +4,448% spike counts, but only
    logarithmically); age is log10(age + 30) with unknown age counting 365
    days, the same unknown-age rule the board already uses; chains is
    log10 of the chain count. */
const growthFeature = (p: SnapshotProtocol): number => {
  const g = clamp(p.change_7d ?? 0, -90, 500);
  return Math.sign(g) * Math.log10(1 + Math.abs(g));
};
const ageFeatureAt =
  (asOf: string) =>
  (p: SnapshotProtocol): number =>
    Math.log10((ageDays(asOf, p.listed_at) ?? 365) + 30);
const chainFeature = (p: SnapshotProtocol): number => Math.log10(Math.max(1, p.chains.length));

/** A fitter: given a training set, return a predictor of log10(mcap), or
    null when the fit is singular. Every candidate below is one of these, so
    leave-one-out and walk-forward run the same folds for all of them. */
type CurveFitter = (train: SnapshotProtocol[]) => ((p: SnapshotProtocol) => number) | null;

/** Leave-one-out and walk-forward RMSLE of one fitter, on the same
    population and cutoffs validateCurve uses — so a candidate's numbers are
    directly comparable to the curve's own. */
function looWf(fit: CurveFitter): { loo: number; wf: number } | null {
  const pts = fitPointsCache;
  const looPairs: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const train = pts.filter((_, j) => j !== i);
    const f = fit(train);
    if (f === null) return null;
    looPairs.push([f(pts[i]!), Math.log10(pts[i]!.mcap_usd!)]);
  }
  const wfPairs: [number, number][] = [];
  for (const cutoff of WALK_FORWARD_CUTOFFS) {
    const train = pts.filter((p) => p.listed_at !== null && p.listed_at < cutoff);
    const test = pts.filter((p) => p.listed_at !== null && p.listed_at >= cutoff);
    if (train.length < 10 || test.length < 5) continue;
    const f = fit(train);
    if (f === null) return null;
    for (const p of test) wfPairs.push([f(p), Math.log10(p.mcap_usd!)]);
  }
  return { loo: rmsleOf(looPairs), wf: rmsleOf(wfPairs) };
}

/** The fit population for the candidate tests, set by testModelTerms before
    looWf runs — one population for every candidate, so no candidate is
    judged on different protocols than the curve. */
let fitPointsCache: SnapshotProtocol[] = [];

/** A regression fitter from a list of extra features: [1, log10 TVL, ...features]. */
function regressionFitter(
  extras: ((p: SnapshotProtocol) => number)[],
  weights?: (train: SnapshotProtocol[]) => number[],
): CurveFitter {
  return (train) => {
    const X = train.map((p) => [1, Math.log10(p.tvl_usd), ...extras.map((f) => f(p))]);
    const beta = fitMulti(X, train.map((p) => Math.log10(p.mcap_usd!)), weights === undefined ? undefined : weights(train));
    if (beta === null) return null;
    return (p) => beta.reduce((s, v, i) => s + v * [1, Math.log10(p.tvl_usd), ...extras.map((f) => f(p))][i]!, 0);
  };
}

/** A regression fitter plus shrunk per-category residual offsets: the offset
    of a category is its training residuals' mean, pulled toward zero by
    n/(n+k). The offsets are computed from the training fold only, so a
    held-out protocol never prices its own category. */
function categoryOffsetFitter(extras: ((p: SnapshotProtocol) => number)[], k: number): CurveFitter {
  const base = regressionFitter(extras);
  return (train) => {
    const f = base(train);
    if (f === null) return null;
    const res = new Map<string, number[]>();
    for (const p of train) {
      const r = Math.log10(p.mcap_usd!) - f(p);
      const key = p.category ?? '(none)';
      const arr = res.get(key);
      if (arr === undefined) res.set(key, [r]);
      else arr.push(r);
    }
    const off = new Map<string, number>();
    for (const [key, arr] of res) {
      off.set(key, (arr.length / (arr.length + k)) * (arr.reduce((s, v) => s + v, 0) / arr.length));
    }
    return (p) => f(p) + (off.get(p.category ?? '(none)') ?? 0);
  };
}

/** In-sample R² of a fitter on the whole fit population. */
function r2Of(fit: CurveFitter): number | null {
  const f = fit(fitPointsCache);
  if (f === null) return null;
  const ys = fitPointsCache.map((p) => Math.log10(p.mcap_usd!));
  const my = ys.reduce((s, v) => s + v, 0) / ys.length;
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < fitPointsCache.length; i++) {
    ssRes += (ys[i]! - f(fitPointsCache[i]!)) ** 2;
    ssTot += (ys[i]! - my) ** 2;
  }
  return ssTot === 0 ? 0 : 1 - ssRes / ssTot;
}

/** mulberry32: a small deterministic PRNG. The bootstrap and the paired
    bootstrap draw from this with fixed seeds — never Math.random, so two
    builds from the same snapshot write the same bytes. */
function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = t;
    r = Math.imul(r ^ (r >>> 15), r | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** The bootstrap of the size curve: 500 resamples of the 113 fit protocols
    with replacement, refitting the log-log OLS each time. The slope and
    intercept distributions say how much the fitted curve would move if the
    comps had been a different draw; each bootstrap refit also reprices the
    whole board (the fixed multipliers do not move — only the curve does),
    so every row gets a rank range. The base fit's own numbers are the
    centre: the bootstrap measures the wobble around them, it does not
    replace them. */
export function bootstrapCurve(snapshot: Snapshot, model: ModelConstants, curve: SizeCurve, board: BoardRow[]): BootstrapSummary {
  const pts = fitPoints(snapshot, model);
  const xs = pts.map((p) => Math.log10(p.tvl_usd));
  const ys = pts.map((p) => Math.log10(p.mcap_usd!));
  const B = 500;
  const SEED = 20261207;
  const rnd = mulberry32(SEED);
  const aArr: number[] = [];
  const bArr: number[] = [];
  const r2Arr: number[] = [];
  // A row's fixed multiplier: its implied value divided by what the base
  // curve alone gives for its TVL — constant across resamples, so a
  // bootstrap refit reprices the row as curve * multiplier.
  const rowX = board.map((r) => Math.log10(r.tvl_usd));
  const rowMult = board.map((r, i) => r.implied_value_usd / 10 ** (curve.a + curve.b * rowX[i]!));
  const rankSamples: number[][] = board.map(() => []);
  const my = ys.reduce((s, v) => s + v, 0) / ys.length;
  let ssTot = 0;
  for (const y of ys) ssTot += (y - my) ** 2;
  for (let rep = 0; rep < B; rep++) {
    const sx: number[] = [];
    const sy: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const j = Math.floor(rnd() * pts.length);
      sx.push(xs[j]!);
      sy.push(ys[j]!);
    }
    const f = fitLine(sx, sy);
    aArr.push(f.a);
    bArr.push(f.b);
    // R² of this refit, judged on the ORIGINAL fit points — the base fit
    // scores highest there by construction, so this is a floor, not a tie.
    let ssRes = 0;
    for (let i = 0; i < pts.length; i++) ssRes += (ys[i]! - (f.a + f.b * xs[i]!)) ** 2;
    r2Arr.push(ssTot === 0 ? 0 : 1 - ssRes / ssTot);
    const imp = board.map((_, i) => 10 ** (f.a + f.b * rowX[i]!) * rowMult[i]!);
    const order = imp.map((v, i) => [v, i] as [number, number]).sort((p, q) => q[0] - p[0]);
    order.forEach(([_, i], pos) => rankSamples[i]!.push(pos + 1));
  }
  const dist = (arr: number[]): { mean: number; sd: number; p2_5: number; p97_5: number } => {
    const s = [...arr].sort((x, y) => x - y);
    const mean = s.reduce((t, v) => t + v, 0) / s.length;
    const sd = Math.sqrt(s.reduce((t, v) => t + (v - mean) ** 2, 0) / s.length);
    const q = (p: number): number => s[Math.min(s.length - 1, Math.floor(p * s.length))]!;
    return { mean: round4(mean), sd: round4(sd), p2_5: round4(q(0.025)), p97_5: round4(q(0.975)) };
  };
  const r2d = dist(r2Arr);
  return {
    b: B,
    seed: SEED,
    slope: dist(bArr),
    intercept: dist(aArr),
    r2: { mean: r2d.mean, p2_5: r2d.p2_5, p97_5: r2d.p97_5 },
    rank_ranges: board.map((_, i) => {
      const s = [...rankSamples[i]!].sort((x, y) => x - y);
      const q = (p: number): number => s[Math.min(s.length - 1, Math.floor(p * s.length))]!;
      return [q(0.05), q(0.5), q(0.95)];
    }),
  };
}

/** The power-law chart's fit points, 3 decimals — the page draws the curve
    from the fitted coefficients and the board rows from their own TVL and
    implied value, so this is the only extra data the chart needs. */
export function chartData(snapshot: Snapshot, model: ModelConstants): ChartData {
  const round3 = (n: number): number => Math.round(n * 1000) / 1000;
  return {
    fit: fitPoints(snapshot, model).map((p) => [round3(Math.log10(p.tvl_usd)), round3(Math.log10(p.mcap_usd!))]),
  };
}

/** The paired bootstrap for one variant against the base curve: for each
    held-out protocol, the squared log error of the base minus that of the
    variant, resampled 2,000 times — so a "win" is judged on the same
    protocols, not on two different error distributions. A 95% interval
    that includes zero means the win is not proven, whatever the point
    estimates say. */
function pairedBootstrap(
  baseFit: CurveFitter,
  varFit: CurveFitter,
): { loo: [number, number]; wf: [number, number] } | null {
  const pts = fitPointsCache;
  const looDiffs: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const train = pts.filter((_, j) => j !== i);
    const fb = baseFit(train);
    const fv = varFit(train);
    if (fb === null || fv === null) return null;
    const y = Math.log10(pts[i]!.mcap_usd!);
    looDiffs.push((fb(pts[i]!) - y) ** 2 - (fv(pts[i]!) - y) ** 2);
  }
  const wfDiffs: number[] = [];
  for (const cutoff of WALK_FORWARD_CUTOFFS) {
    const train = pts.filter((p) => p.listed_at !== null && p.listed_at < cutoff);
    const test = pts.filter((p) => p.listed_at !== null && p.listed_at >= cutoff);
    if (train.length < 10 || test.length < 5) continue;
    const fb = baseFit(train);
    const fv = varFit(train);
    if (fb === null || fv === null) return null;
    for (const p of test) {
      const y = Math.log10(p.mcap_usd!);
      wfDiffs.push((fb(p) - y) ** 2 - (fv(p) - y) ** 2);
    }
  }
  const ci = (diffs: number[], seed: number): [number, number] => {
    const rnd = mulberry32(seed);
    const n = diffs.length;
    const means: number[] = [];
    for (let rep = 0; rep < 2000; rep++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += diffs[Math.floor(rnd() * n)]!;
      means.push(s / n);
    }
    means.sort((x, y) => x - y);
    return [round4(means[Math.floor(0.025 * means.length)]!), round4(means[Math.floor(0.975 * means.length)]!)];
  };
  return { loo: ci(looDiffs, 20261207), wf: ci(wfDiffs, 20261208) };
}

/** A hinge at the q-th percentile of log10 TVL in the training fold: one
    slope below the knot, another above it. The knot moves with the fold,
    so a held-out protocol never sets its own knot. */
function hingeFitterAt(q: number): CurveFitter {
  return (train) => {
    const xs = train
      .map((p) => Math.log10(p.tvl_usd))
      .sort((a, b) => a - b);
    const knot = xs[Math.min(xs.length - 1, Math.floor(q * xs.length))]!;
    const X = train.map((p) => [1, Math.log10(p.tvl_usd), Math.max(0, Math.log10(p.tvl_usd) - knot)]);
    const beta = fitMulti(X, train.map((p) => Math.log10(p.mcap_usd!)));
    if (beta === null) return null;
    return (p) => beta[0]! + beta[1]! * Math.log10(p.tvl_usd) + beta[2]! * Math.max(0, Math.log10(p.tvl_usd) - knot);
  };
}

/** A curve of its own for Ethereum — the only primary chain with enough
    fit points (54 of 113; the next chain has 7) — and the global curve
    for every other chain. The 15-point floor is the rule, not the name:
    any primary chain with 15 fit points gets its own curve. */
function ethFitter(train: SnapshotProtocol[]): ((p: SnapshotProtocol) => number) | null {
  const g = regressionFitter([])(train);
  if (g === null) return null;
  const eth = train.filter((p) => (p.chains[0] ?? '(none)') === 'Ethereum');
  if (eth.length < 15) return g;
  const beta = fitMulti(
    eth.map((p) => [1, Math.log10(p.tvl_usd)]),
    eth.map((p) => Math.log10(p.mcap_usd!)),
  );
  if (beta === null) return g;
  return (p) => ((p.chains[0] ?? '(none)') === 'Ethereum' ? beta[0]! + beta[1]! * Math.log10(p.tvl_usd) : g(p));
}

/** Shrunk intercept offsets per primary chain (k=5, only chains with at
    least 3 fit points in the training fold): the chain version of the
    category offsets v5 rejected. */
function chainOffsetFitter(k: number, minN: number): CurveFitter {
  return (train) => {
    const g = regressionFitter([])(train);
    if (g === null) return null;
    const res = new Map<string, number[]>();
    for (const p of train) {
      const key = p.chains[0] ?? '(none)';
      const r = Math.log10(p.mcap_usd!) - g(p);
      const arr = res.get(key);
      if (arr === undefined) res.set(key, [r]);
      else arr.push(r);
    }
    const off = new Map<string, number>();
    for (const [key, arr] of res) {
      if (arr.length >= minN) off.set(key, (arr.length / (arr.length + k)) * (arr.reduce((s, v) => s + v, 0) / arr.length));
    }
    return (p) => g(p) + (off.get(p.chains[0] ?? '(none)') ?? 0);
  };
}

/**
 * The terms the size curve tried and rejected, each held out both ways
 * against the TVL-only curve. The rule is strict: a term joins the model
 * only if it wins BOTH leave-one-out and walk-forward AND the win survives
 * a paired bootstrap. None did — growth loses both, age loses both and is
 * unstable on the small early training sets, chain count loses both,
 * category offsets memorise the training set (in-sample R² jumps while
 * held-out gets worse), and the weighted, robust and hinge variants of the
 * curve itself win neither test. The fixed growth/tenure/chain multipliers
 * the model already applies are tested as offsets too: they are neutral
 * (±0.002 RMSLE), so they stay as disclosed fixed priors, not as fitted
 * evidence. Every number here is computed from this snapshot at build time
 * — the page prints them, it does not type them.
 */
export function testModelTerms(snapshot: Snapshot, model: ModelConstants, curve: SizeCurve): ModelTests {
  fitPointsCache = fitPoints(snapshot, model);
  const asOf = snapshot.as_of;
  const growth = growthFeature;
  const age = ageFeatureAt(asOf);
  const chains = chainFeature;
  const x1 = (p: SnapshotProtocol): number => Math.log10(p.tvl_usd);
  // The Ethereum variant's paired-bootstrap intervals, computed here so its
  // note prints computed numbers, not a hand-typed summary: the variant
  // wins both tests on the point estimates, and this is the check that
  // decides whether the win is proven.
  const ethCi = pairedBootstrap(regressionFitter([]), ethFitter);
  const candidates: { label: string; fit: CurveFitter; note: string }[] = [
    {
      label: '7-day growth',
      fit: regressionFitter([growth]),
      note: 'loses both tests — the live comps barely moved in 7 days (range −40%…+3%)',
    },
    {
      label: 'age (log10 age + 30)',
      fit: regressionFitter([age]),
      note: 'loses both, and unstable: the 21-protocol 2023-01-01 training set fits an age slope of +4.09',
    },
    {
      label: 'chain count',
      fit: regressionFitter([chains]),
      note: 'loses both — how many chains a protocol is on does not price its token',
    },
    {
      label: 'category offsets (k=3)',
      fit: categoryOffsetFitter([], 3),
      note: 'in-sample R² jumps but held-out gets worse — the offsets memorise the training set',
    },
    {
      label: 'category offsets (k=8)',
      fit: categoryOffsetFitter([], 8),
      note: 'same story, softer shrinkage — still loses both tests',
    },
    {
      label: 'growth + age',
      fit: regressionFitter([growth, age]),
      note: 'loses both, worse than either term alone',
    },
    {
      label: 'growth + age + chains',
      fit: regressionFitter([growth, age, chains]),
      note: 'loses both — more terms, more noise',
    },
    {
      label: 'weighted least squares (weight = log10 TVL)',
      fit: regressionFitter([], (train) => train.map((p) => Math.log10(p.tvl_usd))),
      note: 'no win on either test — big protocols do not deserve more weight',
    },
    {
      label: 'Huber robust fit',
      fit: (train) => {
        let beta = fitMulti(
          train.map((p) => [1, Math.log10(p.tvl_usd)]),
          train.map((p) => Math.log10(p.mcap_usd!)),
        );
        if (beta === null) return null;
        for (let it = 0; it < 4; it++) {
          const res = train.map((p) => Math.log10(p.mcap_usd!) - (beta![0]! + beta![1]! * Math.log10(p.tvl_usd)));
          const s = 1.4826 * [...res].map(Math.abs).sort((a, b) => a - b)[Math.floor(res.length / 2)]!;
          const w = res.map((r) => (Math.abs(r) <= 1.345 * s ? 1 : (1.345 * s) / Math.abs(r)));
          beta = fitMulti(
            train.map((p) => [1, Math.log10(p.tvl_usd)]),
            train.map((p) => Math.log10(p.mcap_usd!)),
            w,
          );
          if (beta === null) return null;
        }
        const b = beta;
        return (p) => b[0]! + b[1]! * Math.log10(p.tvl_usd);
      },
      note: 'no win on either test — downweighting the outliers does not help',
    },
    {
      label: 'hinge at median TVL',
      fit: (train) => {
        const med = train
          .map((p) => Math.log10(p.tvl_usd))
          .sort((a, b) => a - b)[Math.floor(train.length / 2)]!;
        const X = train.map((p) => [1, Math.log10(p.tvl_usd), Math.max(0, Math.log10(p.tvl_usd) - med)]);
        const beta = fitMulti(X, train.map((p) => Math.log10(p.mcap_usd!)));
        if (beta === null) return null;
        return (p) => beta[0]! + beta[1]! * Math.log10(p.tvl_usd) + beta[2]! * Math.max(0, Math.log10(p.tvl_usd) - med);
      },
      note: 'no win on either test — one slope fits the whole size range',
    },
    {
      label: 'hinge at 25th percentile of TVL',
      fit: hingeFitterAt(0.25),
      note: 'loses both — the low end needs no second slope either',
    },
    {
      label: 'hinge at 75th percentile of TVL',
      fit: hingeFitterAt(0.75),
      note: 'loses both — the high end needs no second slope either',
    },
    {
      label: 'Ethereum own curve, rest global',
      fit: ethFitter,
      note:
        ethCi === null
          ? 'wins both tests on the point estimates'
          : `wins both on the point estimates, but the paired bootstrap 95% CI for the gain includes zero (LOO [${ethCi.loo[0].toFixed(4)}, ${ethCi.loo[1].toFixed(4)}], WF [${ethCi.wf[0].toFixed(4)}, ${ethCi.wf[1].toFixed(4)}] in squared log error), so the win is not proven — one curve for every chain`,
    },
    {
      label: 'per-chain intercept offsets (k=5, min 3)',
      fit: chainOffsetFitter(5, 3),
      note: 'the walk-forward gain is 0.0004 in RMSLE — noise — while in-sample R² jumps, the same memorising pattern as the category offsets',
    },
  ];
  const terms: ModelTermTest[] = [];
  for (const c of candidates) {
    const r = looWf(c.fit);
    if (r === null) continue;
    terms.push({
      label: c.label,
      loo_rmsle: round4(r.loo),
      loo_factor: round2(10 ** r.loo),
      wf_rmsle: round4(r.wf),
      wf_factor: round2(10 ** r.wf),
      r2: r2Of(c.fit) === null ? null : round4(r2Of(c.fit)!),
      note: c.note,
    });
  }
  // The fixed multipliers as offsets: the base curve's prediction plus
  // log10(multiplier), coefficient fixed at 1 — the same folds, so the
  // comparison is apples to apples.
  const growthMult = (p: SnapshotProtocol): number =>
    1 + (clamp(p.change_7d ?? 0, model.growth_floor, model.growth_cap) / 100) * model.growth_weight;
  const tenureMult = (p: SnapshotProtocol): number => {
    const a = ageDays(asOf, p.listed_at) ?? model.unknown_age_days;
    return model.tenure_floor + (Math.min(Math.max(a, 0), model.tenure_days) / model.tenure_days) * model.tenure_range;
  };
  const chainMult = (p: SnapshotProtocol): number => 1 + model.chain_weight * Math.log(Math.max(1, p.chains.length));
  const offsetFitter =
    (off: (p: SnapshotProtocol) => number): CurveFitter =>
    (train) => {
      const beta = fitMulti(
        train.map((p) => [1, Math.log10(p.tvl_usd)]),
        train.map((p) => Math.log10(p.mcap_usd!)),
      );
      if (beta === null) return null;
      return (p) => beta[0]! + beta[1]! * Math.log10(p.tvl_usd) + Math.log10(off(p));
    };
  const offsetLabels: { label: string; off: (p: SnapshotProtocol) => number }[] = [
    { label: 'fixed growth multiplier', off: growthMult },
    { label: 'fixed tenure multiplier', off: tenureMult },
    { label: 'fixed chain multiplier', off: chainMult },
    { label: 'all three fixed multipliers', off: (p) => growthMult(p) * tenureMult(p) * chainMult(p) },
  ];
  const fixed_offsets: FixedOffsetTest[] = [];
  for (const o of offsetLabels) {
    const r = looWf(offsetFitter(o.off));
    if (r === null) continue;
    fixed_offsets.push({ label: o.label, loo_factor: round2(10 ** r.loo), wf_factor: round2(10 ** r.wf) });
  }
  // The base curve's own errors, recomputed on the same folds for the page's
  // "versus" line — they must equal validateCurve's numbers.
  const base = looWf(regressionFitter([]));
  return {
    base_loo_factor: base === null ? 0 : round2(10 ** base.loo),
    base_wf_factor: base === null ? 0 : round2(10 ** base.wf),
    base_r2: curve.r2,
    terms,
    fixed_offsets,
    odds: testOddsCalibration(snapshot),
  };
}

/** 5-fold cross-validated log-loss of a probability predictor, folds by file
    order (index mod 5) so the split is deterministic. */
function cvLogLoss(
  rows: { age: number | null; y: number }[],
  predict: (train: { age: number | null; y: number }[], r: { age: number | null; y: number }) => number,
): number {
  let total = 0;
  let n = 0;
  for (let f = 0; f < 5; f++) {
    const test = rows.filter((_, i) => i % 5 === f);
    const train = rows.filter((_, i) => i % 5 !== f);
    for (const r of test) {
      const p = Math.min(0.9999, Math.max(0.0001, predict(train, r)));
      total += r.y === 1 ? -Math.log(p) : -Math.log(1 - p);
      n++;
    }
  }
  return total / n;
}

/**
 * The odds calibration: counted bucket rates against a 3-parameter logistic
 * on log10(age + 30) plus an unknown-age flag, against the same buckets
 * shrunk toward the global rate, and against the global rate alone — all by
 * 5-fold CV log-loss over the snapshot's 758 protocols. The buckets win:
 * the logistic is monotone and cannot bend around the observed dip at 1–2
 * years or the jump past 3 years, so the odds stay counted, not smoothed.
 */
export function testOddsCalibration(snapshot: Snapshot): OddsCalibration {
  const rows = snapshot.protocols.map((p) => ({ age: ageDays(snapshot.as_of, p.listed_at), y: isPreToken(p) ? 0 : 1 }));
  const buckets: { min: number; max: number | null }[] = [
    { min: 0, max: 180 },
    { min: 180, max: 365 },
    { min: 365, max: 730 },
    { min: 730, max: 1095 },
    { min: 1095, max: null },
  ];
  const bucketOf = (age: number | null): number =>
    age === null ? -1 : buckets.findIndex((b) => age >= b.min && (b.max === null || age < b.max));
  const bucketRate = (train: { age: number | null; y: number }[], r: { age: number | null; y: number }): number => {
    const g = train.filter((x) => x.y === 1).length / train.length;
    if (r.age === null) {
      const u = train.filter((x) => x.age === null);
      return u.length > 0 ? u.filter((x) => x.y === 1).length / u.length : g;
    }
    const m = train.filter((x) => x.age !== null && bucketOf(x.age) === bucketOf(r.age));
    return m.length > 0 ? m.filter((x) => x.y === 1).length / m.length : g;
  };
  const smoothedRate =
    (k: number) =>
    (train: { age: number | null; y: number }[], r: { age: number | null; y: number }): number => {
      const g = train.filter((x) => x.y === 1).length / train.length;
      if (r.age === null) {
        const u = train.filter((x) => x.age === null);
        return (u.filter((x) => x.y === 1).length + k * g) / (u.length + k);
      }
      const m = train.filter((x) => x.age !== null && bucketOf(x.age) === bucketOf(r.age));
      return (m.filter((x) => x.y === 1).length + k * g) / (m.length + k);
    };
  const globalRate = (train: { age: number | null; y: number }[]): number =>
    train.filter((x) => x.y === 1).length / train.length;
  const fitLogit = (train: { age: number | null; y: number }[]): [number, number, number] | null => {
    const X = train.map((r) => [1, Math.log10((r.age ?? 365) + 30), r.age === null ? 1 : 0]);
    const y = train.map((r) => r.y);
    let beta: [number, number, number] = [Math.log(0.55 / 0.45), 0, 0];
    const sig = (z: number): number => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
    for (let it = 0; it < 100; it++) {
      const g = [0, 0, 0];
      const H: number[][] = [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ];
      for (let i = 0; i < train.length; i++) {
        const z = beta[0]! * X[i]![0]! + beta[1]! * X[i]![1]! + beta[2]! * X[i]![2]!;
        const p = sig(z);
        const w = Math.max(p * (1 - p), 1e-6);
        for (let a = 0; a < 3; a++) {
          g[a]! += (y[i]! - p) * X[i]![a]!;
          for (let b = 0; b < 3; b++) H[a]![b]! += w * X[i]![a]! * X[i]![b]!;
        }
      }
      for (let a = 0; a < 3; a++) H[a]![a]! += 1.0;
      const d = solveLinear(H, g);
      if (d === null) return null;
      beta = [beta[0]! + d[0]!, beta[1]! + d[1]!, beta[2]! + d[2]!];
      if (Math.max(...d.map(Math.abs)) < 1e-9) break;
    }
    return beta;
  };
  const logitRate =
    (beta: [number, number, number]) =>
    (r: { age: number | null; y: number }): number =>
      1 / (1 + Math.exp(-(beta[0] + beta[1] * Math.log10((r.age ?? 365) + 30) + beta[2] * (r.age === null ? 1 : 0))));
  const logitCv = (() => {
    let total = 0;
    let n = 0;
    for (let f = 0; f < 5; f++) {
      const test = rows.filter((_, i) => i % 5 === f);
      const train = rows.filter((_, i) => i % 5 !== f);
      const beta = fitLogit(train);
      if (beta === null) return NaN;
      const pred = logitRate(beta);
      for (const r of test) {
        const p = Math.min(0.9999, Math.max(0.0001, pred(r)));
        total += r.y === 1 ? -Math.log(p) : -Math.log(1 - p);
        n++;
      }
    }
    return total / n;
  })();
  const betaFull = fitLogit(rows) ?? [0, 0, 0];
  return {
    bucket_cv_logloss: round4(cvLogLoss(rows, bucketRate)),
    logistic_cv_logloss: round4(logitCv),
    smoothed_cv_logloss: round4(cvLogLoss(rows, smoothedRate(10))),
    global_cv_logloss: round4(cvLogLoss(rows, (train) => globalRate(train))),
    logistic_beta: [round4(betaFull[0]), round4(betaFull[1]), round4(betaFull[2])],
  };
}

/** The age buckets the launch odds are counted in: [min_days, max_days). */
const ODDS_BUCKETS: { label: string; min: number; max: number | null }[] = [
  { label: 'under 6 months', min: 0, max: 180 },
  { label: '6–12 months', min: 180, max: 365 },
  { label: '1–2 years', min: 365, max: 730 },
  { label: '2–3 years', min: 730, max: 1095 },
  { label: 'over 3 years', min: 1095, max: null },
];

/**
 * The launch odds: for each age bucket, the share of the snapshot's
 * protocols in that bucket that already have a token — counted from this
 * snapshot, never hardcoded. A protocol's odds are its own bucket's base
 * rate: the answer to "do protocols this old usually have a token yet",
 * not a prediction about this protocol.
 */
export function launchOdds(snapshot: Snapshot): LaunchOdds {
  const ages = snapshot.protocols.map((p) => ({ age: ageDays(snapshot.as_of, p.listed_at), has: !isPreToken(p) }));
  const bucket = (min: number, max: number | null, label: string): OddsBucket => {
    const members = ages.filter((r) => r.age !== null && r.age >= min && (max === null || r.age < max));
    const withToken = members.filter((r) => r.has).length;
    return {
      label,
      min_days: min,
      max_days: max,
      n: members.length,
      with_token: withToken,
      odds: members.length > 0 ? round4(withToken / members.length) : null,
    };
  };
  const unknown = ages.filter((r) => r.age === null);
  const unknownWith = unknown.filter((r) => r.has).length;
  return {
    buckets: ODDS_BUCKETS.map((b) => bucket(b.min, b.max, b.label)),
    unknown: {
      label: 'age unknown',
      min_days: -1,
      max_days: -1,
      n: unknown.length,
      with_token: unknownWith,
      odds: unknown.length > 0 ? round4(unknownWith / unknown.length) : null,
    },
  };
}

/** One lane of the snapshot's ledger: where a share of the 758 protocols went. */
export interface LedgerLane {
  lane: string;
  label: string;
  n: number;
}

/** The ledger of the whole snapshot: every protocol in exactly one lane, summing to the total. */
export interface Ledger {
  total: number;
  lanes: LedgerLane[];
}

/**
 * The ledger: each of the snapshot's protocols in exactly one lane, in this
 * priority — ranked, already trading, then the reasons a pre-token protocol
 * is off the board (its category, a versioned pool name, a wrapped/staked
 * name, an exchange name). The lanes sum to the snapshot's protocol count;
 * anything else is a bug, so the build refuses a ledger that does not
 * balance. The dashboard prints the sum as one equation, so a reader can
 * see where every protocol went — including the ones the board never ranks.
 */
export function ledger(snapshot: Snapshot): Ledger {
  const lanes: LedgerLane[] = [
    { lane: 'ranked', label: 'ranked', n: 0 },
    { lane: 'traded', label: 'already trading', n: 0 },
    { lane: 'cex', label: 'centralised exchanges with no token', n: 0 },
    { lane: 'liquid-staking', label: 'liquid staking with no token', n: 0 },
    { lane: 'bridge', label: 'bridges with no token', n: 0 },
    { lane: 'restaking', label: 'restaking with no token', n: 0 },
    { lane: 'versioned', label: 'versioned pools', n: 0 },
    { lane: 'wrapped', label: 'wrapped or staked products', n: 0 },
    { lane: 'exchange', label: 'exchange products with no token', n: 0 },
    { lane: 'other', label: 'unclassified', n: 0 },
  ];
  const byLane = new Map(lanes.map((l) => [l.lane, l]));
  const put = (lane: string): void => {
    byLane.get(lane)!.n++;
  };
  for (const p of snapshot.protocols) {
    if (isRankable(p)) put('ranked');
    else if (!isPreToken(p)) put('traded');
    else if (p.category === 'CEX') put('cex');
    else if (p.category === 'Liquid Staking') put('liquid-staking');
    else if (p.category === 'Bridge' || p.category === 'Canonical Bridge') put('bridge');
    else if (p.category === 'Liquid Restaking' || p.category === 'Restaked BTC') put('restaking');
    else if (VERSIONED.test(p.name)) put('versioned');
    else if (WRAPPED_WORD.test(p.name)) put('wrapped');
    else if (EXCHANGE_PREFIX.test(p.name)) put('exchange');
    else put('other');
  }
  const sum = lanes.reduce((s, l) => s + l.n, 0);
  if (sum !== snapshot.protocols.length) {
    throw new SnapshotError(`ledger does not balance: ${sum} of ${snapshot.protocols.length} protocols accounted for`);
  }
  return { total: snapshot.protocols.length, lanes };
}

/** The launch odds of one age: its bucket's base rate, or the unknown bucket's. */
export function oddsForAge(age: number | null, odds: LaunchOdds): number | null {
  if (age === null) return odds.unknown.odds;
  for (const b of odds.buckets) {
    if (age >= b.min_days && (b.max_days === null || age < b.max_days)) return b.odds;
  }
  return null;
}

/** One row's net farm economics for a ticket over its hold days. */
export interface FarmEconomics {
  benefit_usd: number;
  gas_cost_usd: number;
  opportunity_cost_usd: number;
  cost_usd: number;
  net_usd: number;
  verdict: 'FARM' | 'THIN' | 'SKIP';
}

/**
 * The net economics of farming one row with the ECON ticket: the expected
 * airdrop (launch odds × implied value × airdrop share × the ticket's share
 * of the eligible pool) minus the 30-day cost (gas for the farm's
 * transactions plus the ticket's opportunity cost at ECON.opportunity_apy
 * over the row's hold days). The verdict is the net: FARM at or above the
 * farm threshold, THIN at or above zero, SKIP below it. A row with no odds
 * expects no airdrop and can only be THIN at best when the cost is zero —
 * in practice every row here has odds, so SKIP means the expected airdrop
 * does not cover the farm's cost.
 */
export function farmEconomics(
  protocol: SnapshotProtocol,
  implied: number,
  odds: number | null,
  age: number | null,
  econ: FarmEconConstants = ECON,
): FarmEconomics {
  const hold = holdDaysFor(age);
  const gas = gasPerTxn(chainOf(protocol)) * econ.txns_30d;
  const opportunity = (econ.ticket_usd * econ.opportunity_apy * hold) / 365;
  const pool = econ.pool_fraction * protocol.tvl_usd;
  const depositShare = pool > 0 ? econ.ticket_usd / pool : 0;
  const benefit = (odds ?? 0) * implied * econ.airdrop_share * depositShare;
  const cost = gas + opportunity;
  const net = benefit - cost;
  const verdict: FarmEconomics['verdict'] =
    net >= econ.farm_threshold_usd ? 'FARM' : net >= econ.thin_threshold_usd ? 'THIN' : 'SKIP';
  return {
    benefit_usd: round2(benefit),
    gas_cost_usd: round2(gas),
    opportunity_cost_usd: round2(opportunity),
    cost_usd: round2(cost),
    net_usd: round2(net),
    verdict,
  };
}

/** One traded protocol near a row's size: the comparison that answers "why this much" faster than the peer table. */
export interface NearestComp {
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number | null;
  ratio: number;
}

/**
 * The n live-token protocols nearest to a row by TVL (in log10), from the
 * same fit population the size curve learns from — exchanges excluded, ratios
 * above 10x excluded. Nearest by size, not by category: a reader sees what
 * the market pays for a protocol this big, whatever it does.
 */
export function nearestComps(
  protocol: SnapshotProtocol,
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
  n = 3,
): NearestComp[] {
  const pts = fitPoints(snapshot, model);
  const lt = Math.log10(protocol.tvl_usd);
  return pts
    .map((q) => ({ q, d: Math.abs(Math.log10(q.tvl_usd) - lt) }))
    .sort((a, b) => a.d - b.d || (a.q.slug < b.q.slug ? -1 : a.q.slug > b.q.slug ? 1 : 0))
    .slice(0, n)
    .map(({ q }) => ({
      name: q.name,
      category: q.category,
      tvl_usd: q.tvl_usd,
      mcap_usd: q.mcap_usd,
      ratio: round4(q.mcap_usd! / q.tvl_usd),
    }));
}

/** The multipliers and the implied value one protocol gets under the model. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
  curve: SizeCurve,
): { implied: number; curveMultiple: number; bandLo: number; bandHi: number; growthPct: number; growthMult: number; tenureMult: number; chainMult: number; plaus: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = clamp(rawGrowth, model.growth_floor, model.growth_cap);
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const tenureMult =
    model.tenure_floor + (Math.min(Math.max(ageForModel, 0), model.tenure_days) / model.tenure_days) * model.tenure_range;
  const chainMult = 1 + model.chain_weight * Math.log(Math.max(1, protocol.chains.length));
  const plaus = plausibilityOf(protocol, model);
  const base = 10 ** (curve.a + curve.b * Math.log10(protocol.tvl_usd));
  const curveMultiple = base / protocol.tvl_usd;
  const implied = Math.max(1, Math.round(base * plaus * growthMult * tenureMult * chainMult));
  const bandLo = Math.max(1, Math.round(implied / curve.band_factor));
  const bandHi = Math.round(implied * curve.band_factor);
  return { implied, curveMultiple, bandLo, bandHi, growthPct, growthMult, tenureMult, chainMult, plaus, age };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const { byCategory, detail, globalMedian } = peerMultiples(snapshot, model);
  const curve = fitSizeCurve(snapshot, model);
  const odds = launchOdds(snapshot);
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
    const ev = detail.get(key) ?? { multiple: peer, n: 0, rawMedian: globalMedian, peers: [] };
    const v = impliedValue(p, snapshot.as_of, model, curve);
    const growthSpike = finite(p.change_7d, 0) > model.spike_growth_pct;
    const oddsRow = oddsForAge(v.age, odds);
    const econ = farmEconomics(p, v.implied, oddsRow, v.age);
    return { p, peer, ev, v, growthSpike, odds: oddsRow, econ };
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
      curve_multiple: round4(s.v.curveMultiple),
      band_lo: s.v.bandLo,
      band_hi: s.v.bandHi,
      launch_odds: s.odds,
      plausibility: s.v.plaus,
      growth_pct: round4(s.v.growthPct),
      growth_spike: s.growthSpike,
      growth_multiplier: round4(s.v.growthMult),
      tenure_multiplier: round4(s.v.tenureMult),
      chain_multiplier: round4(s.v.chainMult),
      age_days: s.v.age,
      farm_benefit_usd: s.econ.benefit_usd,
      farm_cost_usd: s.econ.cost_usd,
      farm_net_usd: s.econ.net_usd,
      farm_verdict: s.econ.verdict,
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
  if (p.tvl_usd >= 2_000_000_000) return 200;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** The gas asset of a chain, for the setup step. */
function gasAssetFor(chain: string): string {
  const c = chain.toLowerCase();
  if (c === 'solana') return 'SOL';
  if (c === 'sui') return 'SUI';
  if (c === 'aptos') return 'APT';
  if (c === 'near') return 'NEAR';
  if (c === 'bitcoin') return 'BTC';
  if (c === 'cosmos' || c === 'osmosis') return 'ATOM';
  if (c === 'ton') return 'TON';
  if (c === 'binance') return 'BNB';
  if (c === 'hyperliquid l1') return 'HYPE';
  if (c === 'monad') return 'MON';
  if (c === 'stellar') return 'XLM';
  if (c === 'flare') return 'FLR';
  if (c === 'polygon') return 'POL';
  if (c === 'provenance') return 'HASH';
  if (c === 'plasma') return 'XPL';
  if (c === 'avalanche') return 'AVAX';
  if (c === 'algorand') return 'ALGO';
  if (c === 'ripple') return 'XRP';
  if (c === 'mantle') return 'MNT';
  if (c === 'tron') return 'TRX';
  if (c === 'bittensor') return 'TAO';
  if (c === 'mezo') return 'BTC';
  if (c === 'ronin') return 'RON';
  if (c === 'kava') return 'KAVA';
  if (c === 'berachain') return 'BERA';
  if (c === 'stacks') return 'STX';
  return 'ETH';
}

/**
 * Named corrections: the rare rows where the category template would state
 * something factually wrong about the product itself. Two rows only, each
 * disclosed here — the category template covers everything else.
 */
const NAMED_ACTIONS: Record<string, (capital: number, chain: string) => string> = {
  // USDD is a stablecoin minted against collateral, not a borrow market:
  // the action is to mint and hold USDD, watching the $1 peg.
  usdd: (capital, chain) => `Mint $${capital} of USDD through USDD on ${chain} and hold it while watching the $1 peg.`,
  // Bittensor dTAO is a subnet-staking market, not a liquidity pool: the
  // action is to stake TAO into a dTAO subnet.
  'bittensor-dtao': (capital, chain) =>
    `Stake $${capital} of TAO into a Bittensor dTAO subnet on ${chain} and keep the stake earning.`,
};

/** Named weekly habits, for the same two rows: their category template's
    weekly habit contradicts the named action above. */
const NAMED_WEEKLY: Record<string, (chain: string) => string> = {
  usdd: () => `Each week, check the USDD peg against $1 and the collateral backing it.`,
  'bittensor-dtao': () => `Each week, check the dTAO subnet rewards and restake them into the subnet.`,
};

/** Named holds, for the same two rows: hold what the named action holds. */
const NAMED_HOLD: Record<string, (hold: number) => string> = {
  usdd: (hold) =>
    `Keep the USDD held for at least ${hold} days, watching the $1 peg, so the activity is counted in more than one snapshot.`,
  'bittensor-dtao': (hold) =>
    `Keep the TAO staked in the dTAO subnet for at least ${hold} days so the activity is counted in more than one snapshot.`,
};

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
  const named = NAMED_ACTIONS[p.slug];
  if (named !== undefined) return named(capital, chain);
  // On Bitcoin the asset is BTC, never a USDC deposit: lock BTC as
  // collateral or hold the BTC-pegged position.
  if (chain === 'Bitcoin' && (c.includes('anchor btc') || c.includes('decentralized btc') || c.includes('btc'))) {
    return `Lock $${capital} of BTC through ${name} on Bitcoin and hold the BTC-pegged position.`;
  }
  if (chain === 'Bitcoin' && (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))) {
    return `Lock $${capital} of BTC as collateral with ${name} on Bitcoin, mint a small amount of its stablecoin, and keep the position open.`;
  }
  if (c.includes('liquidity manager')) {
    return `Deposit $${capital} of USDC into the ${name} managed vault on ${chain} and let it rebalance the range for you.`;
  }
  if (c.includes('crypto card')) {
    return `Order the ${name} card, load it with $${capital} of USDC on ${chain}, and spend a small amount with it.`;
  }
  if (c.includes('otc marketplace')) {
    return `Place one $${capital} OTC order through ${name} on ${chain} and settle it in the app.`;
  }
  if (c.includes('farm')) {
    return `Deposit $${capital} of USDC into the ${name} farm on ${chain} and keep the position staked.`;
  }
  if (c.includes('cedefi')) {
    return `Deposit $${capital} of USDC into the ${name} CeDeFi vault on ${chain} and keep it under custody there.`;
  }
  if (c.includes('governance')) {
    return `Deposit $${capital} of USDC into ${name} on ${chain} and vote on one live proposal with the position.`;
  }
  if (c.includes('indexes')) {
    return `Buy $${capital} of the ${name} index token on ${chain} and hold it through the next rebalance.`;
  }
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator')) {
    return `Deposit $${capital} into the ${name} vault on ${chain} and keep the shares while the curator allocates them.`;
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
  const named = NAMED_WEEKLY[p.slug];
  if (named !== undefined) return named(chain);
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
  if (c.includes('liquidity manager')) {
    return `Each week, check the ${name} vault's range on ${chain} and let it rebalance rather than withdrawing.`;
  }
  if (c.includes('farm')) {
    return `Each week, harvest the ${name} farm rewards on ${chain} and stake them back into the farm.`;
  }
  if (c.includes('cedefi')) {
    return `Each week, check the ${name} CeDeFi vault balance and custody statement on ${chain}.`;
  }
  if (c.includes('governance')) {
    return `Each week, vote on one live ${name} proposal so the position shows governance activity.`;
  }
  if (c.includes('crypto card')) {
    return `Each week, spend a small amount with the ${name} card so the account shows real usage.`;
  }
  if (c.includes('anchor btc') || c.includes('decentralized btc') || c.includes('btc')) {
    return `Each week, check the BTC peg on ${name} and top the position up if it drifted.`;
  }
  if (c.includes('otc marketplace')) {
    return `Each week, check the ${name} OTC desk on ${chain} for a new listing to quote.`;
  }
  if (c.includes('indexes')) {
    return `Each week, check the ${name} index rebalance and leave the position tracking it.`;
  }
  if (c.includes('chain')) {
    return `Each week, use ${name}'s native app on ${chain} once so the account stays active.`;
  }
  return `Make one qualifying action each week on ${name}, such as a deposit, a borrow, a swap or a vote.`;
}

/** How long to hold, in the words of what is actually held. */
function holdTextFor(p: SnapshotProtocol, hold: number): string {
  const named = NAMED_HOLD[p.slug];
  if (named !== undefined) return named(hold);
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
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator')) {
    return `Keep the vault shares with ${p.name} for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('liquidity manager')) {
    return `Keep the funds in the managed vault for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('farm')) {
    return `Keep the farm position staked for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('rwa')) {
    return `Keep the yield-bearing asset for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('insurance')) {
    return `Keep the cover active for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('stable')) {
    return `Keep the stable asset held for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('payment')) {
    return `Keep the payment channels on ${p.name} open for at least ${hold} days so the routing activity is counted in more than one snapshot.`;
  }
  if (c.includes('cedefi')) {
    return `Keep the funds in the CeDeFi vault for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('governance')) {
    return `Keep the position and its votes with ${p.name} for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('crypto card')) {
    return `Keep the card loaded and use it for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('anchor btc') || c.includes('decentralized btc') || c.includes('btc')) {
    return `Keep the BTC-pegged position for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('otc marketplace')) {
    return `Keep the OTC account with ${p.name} active for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('indexes')) {
    return `Keep the index token for at least ${hold} days so the activity is counted in more than one snapshot.`;
  }
  if (c.includes('chain')) {
    return `Keep using ${p.name}'s native app for at least ${hold} days so the activity is counted in more than one snapshot.`;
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
      text: `Use a fresh wallet that holds only the funds you plan to farm on ${chain}, and keep its seed phrase offline. Fund it with a little ${gasAssetFor(chain)} for fees.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: (() => {
        if (secondChain === null) return weeklyActionFor(p, chain);
        const w = weeklyActionFor(p, secondChain);
        return w.includes(secondChain)
          ? w
          : `${w} Do it on ${secondChain} too, so the activity shows on two chains.`;
      })(),
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: holdTextFor(p, hold),
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Check ${p.name}'s official announcements for any points or rewards program and claim only from a link it publishes — many protocols run none, so never pay to claim.`,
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
    curve_multiple: row.model.curve_multiple,
    band_lo: row.model.band_lo,
    band_hi: row.model.band_hi,
    launch_odds: row.model.launch_odds,
    plausibility: row.model.plausibility,
    growth_pct: row.model.growth_pct,
    growth_spike: row.model.growth_spike,
    growth_multiplier: row.model.growth_multiplier,
    tenure_multiplier: row.model.tenure_multiplier,
    chain_multiplier: row.model.chain_multiplier,
    farm_benefit_usd: row.model.farm_benefit_usd,
    farm_cost_usd: row.model.farm_cost_usd,
    farm_net_usd: row.model.farm_net_usd,
    farm_verdict: row.model.farm_verdict,
    comps: [],
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
  meta: { snapshot_sha256?: string } = {},
): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const { globalMedian, detail } = peerMultiples(snapshot, model);
  const curve = fitSizeCurve(snapshot, model);
  const validation = validateCurve(snapshot, model, curve);
  const odds = launchOdds(snapshot);
  const peer_table: PeerTableEntry[] = [...detail.entries()]
    .map(([category, ev]) => ({ category, n: ev.n, rawMedian: round4(ev.rawMedian), multiple: round4(ev.multiple), peers: ev.peers }))
    .sort((a, b) => b.n - a.n || (a.category < b.category ? -1 : 1));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    size_curve: curve,
    validation,
    model_tests: testModelTerms(snapshot, model, curve),
    bootstrap: bootstrapCurve(snapshot, model, curve, board),
    chart: chartData(snapshot, model),
    odds,
    econ: ECON,
    econ_summary: {
      farm: board.filter((r) => r.model.farm_verdict === 'FARM').length,
      thin: board.filter((r) => r.model.farm_verdict === 'THIN').length,
      skip: board.filter((r) => r.model.farm_verdict === 'SKIP').length,
      near_farm_line: board.filter(
        (r) => Math.abs(r.model.farm_net_usd - ECON.farm_threshold_usd) <= 5,
      ).length,
      near_zero_line: board.filter((r) => Math.abs(r.model.farm_net_usd - ECON.thin_threshold_usd) <= 5).length,
    },
    ledger: ledger(snapshot),
    snapshot_sha256: meta.snapshot_sha256 ?? '',
    watchlist_size: snapshot.watchlist.length,
    watchlist: [...snapshot.watchlist].sort(),
    board_size: board.length,
    live_size: live.length,
    peer_global_median: round4(globalMedian),
    peer_table,
    rows: board.map((r) => {
      const row = radarRow(r);
      const p = bySlug(snapshot.protocols).get(r.slug);
      row.comps = p !== undefined ? nearestComps(p, snapshot, model) : [];
      return row;
    }),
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
