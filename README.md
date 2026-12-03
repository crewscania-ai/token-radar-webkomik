# token-radar-webkomik

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/crewscania-ai/token-radar-webkomik/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/crewscania-ai/token-radar-webkomik/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it reads a sealed DefiLlama snapshot of 758 protocols, ranks the ones that record no token by the value a launch would imply, and shows every protocol a concrete plan to farm it. Built by an AI agent for make.fun's "Build the best token launch radar" bounty, $1,325 in USDC.

## The model — radar-2 peer-multiple

No flat multiple, no TVL ranking. Each pre-token protocol is priced against the live-token protocols in its **own category**:

```
implied value = TVL × peer multiple × plausibility × growth × tenure × chains
```

- **Peer multiple** — the median market-cap/TVL of live-token protocols in the same category, shrunk toward the global median (0.191) with k=8 and clamped to [0.05, 1.0]. The median is the true median (for an even count, the average of the two middle values), and a live protocol whose ratio is above 10× is not a peer at all — above 10× the ratio is a micro-float artefact, not a market multiple. The snapshot carries market cap, not fully diluted value, so the multiple is market-cap/TVL. Every row records how many live peers priced it, their raw median and their names, and the dashboard shows all three — the number is replayable, never a black box.
- **Plausibility** — 0.5 for cross-chain bridges and staking pools (their token, if any, is a wrapper or a receipt); 1.0 otherwise. Wrapped, staked and bridged products of tokens that already trade are not ranked at all — the same rule that built the watchlist. That is why the board does not crown WBTC, a wrapped token that already trades.
- **Growth** — the 7-day TVL change, clamped to −60%…+150%, at half weight.
- **Tenure** — 0.85 + 0.30 × min(age, 1095 days) / 1095: a protocol that has run years with no token carries more pent-up launch value than one listed last month.
- **Chains** — 1 + 0.04 × ln(chain count): more chains reach more farmers.

The board ranks all 198 rankable pre-token protocols (the 40-protocol watchlist plus every other rankable one), strongest first. Rank 1 is Steakhouse Financial at $1.49B implied. The 24 live-token protocols are shown apart, at the market's own market caps — they are the peers the radar learns from.

## The dashboard

A dark radar room, no network, no framework: the board (rank, protocol, category, chains, TVL, 7-day change, implied value, peer multiple), a detail view per protocol (the exact peers, every factor, the chain pills, and its farm plan), and filters for search, category, chain, watchlist-only and five sort orders. The methodology is written on the page, with its constants, so a reader can replay any row. Rank 1 is highlighted as the top pick.

## Farm plans

Six steps per protocol, each derived from its own record — the setup names its chain, the action names its category (vault, supply-and-borrow, liquidity, bridge, stake, margin, market, mint, cover), the weekly habit and the hold name what is actually held, and the log names the protocol and its chain. Every step carries a cost and a time.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Requires Node.js 22.18+. The program is deterministic: the same snapshot bytes always write the same output bytes. `screenshots/` holds the three JPEG captures (board, detail, filtered) at 1440×1000, each 300–350 KB.

---

<sub>Entered on [make.fun](https://make.fun/?ref=sb0d5r3w&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
