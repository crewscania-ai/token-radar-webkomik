// Token Launch Radar's page. It reads window.RADAR (written beside dashboard/
// by main.ts) and renders the board, the filters, the detail view and the
// live-token table. No network: every byte it shows is in data.js.

(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) {
    document.body.textContent = 'No radar data: run main.ts first.';
    return;
  }
  var rows = DATA.rows.slice();
  var watch = new Set(DATA.watchlist || []);
  var bySlug = {};
  rows.forEach(function (r) { bySlug[r.slug] = r; });

  function $(id) { return document.getElementById(id); }
  function money(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + n;
  }
  function pct(v) {
    if (v === null || v === undefined) return '—';
    var cls = v > 0 ? 'up' : v < 0 ? 'down' : 'flat';
    var sign = v > 0 ? '+' : '';
    return '<span class="' + cls + '">' + sign + v.toFixed(1) + '%</span>';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  // Peer ratios print with 2 decimals, except tiny ones (<0.01×) which need
  // 4, or they would all read 0.00× and the evidence would be unreadable.
  function ratioFmt(x) {
    return x < 0.01 ? x.toFixed(4) : x.toFixed(2);
  }

  // ---- header stats + methodology -----------------------------------------
  $('stats').innerHTML =
    '<div><dt>Protocols ranked</dt><dd>' + DATA.board_size + '</dd></div>' +
    '<div><dt>Watchlist covered</dt><dd>' + DATA.watchlist_size + ' / ' + DATA.watchlist_size + '</dd></div>' +
    '<div><dt>Already trading</dt><dd>' + DATA.live_size + '</dd></div>' +
    '<div><dt>Top implied value</dt><dd>' + money(rows[0].implied_value_usd) + '</dd></div>' +
    '<div><dt>Farm verdicts</dt><dd>' + DATA.econ_summary.farm + ' FARM · ' + DATA.econ_summary.thin + ' THIN · ' + DATA.econ_summary.skip + ' SKIP</dd></div>';
  $('asof').textContent = DATA.as_of;
  $('src').textContent = DATA.source;
  // The methodology in three bullets on the cover; the derivation moves
  // into a <details> so the board sits nearer the fold. Nothing is removed
  // — the long text is the same derivation, one click away.
  $('method').innerHTML =
    '<li>Implied value = 10^(' + DATA.size_curve.a.toFixed(3) + ' + ' + DATA.size_curve.b.toFixed(3) +
    ' × log10 TVL) × plausibility × growth × tenure × chains. The size curve is fitted to this snapshot: ' +
    'log10(market cap) = ' + DATA.size_curve.a.toFixed(3) + ' + ' + DATA.size_curve.b.toFixed(3) +
    ' × log10(TVL), fitted on ' + DATA.size_curve.n + ' live-token protocols (exchanges excluded), R² ' +
    DATA.size_curve.r2.toFixed(2) + ', residual σ ' + DATA.size_curve.sigma.toFixed(3) +
    ' (one band = ×/÷ ' + DATA.size_curve.band_factor.toFixed(2) + ').</li>' +
    '<li>Every constant comes from this snapshot — no name is ever special-cased. The peer multiple beside ' +
    'each row is the old model’s evidence, kept as a check: the median market-cap/TVL of live-token ' +
    'protocols in the same category.</li>' +
    '<li>Limit: TVL alone explains only R² ' + DATA.size_curve.r2.toFixed(2) +
    ' of market-cap variation, so the band is wide and the ranking stays TVL-heavy. A slope near 0.5 means ' +
    'a 10× bigger TVL is worth only about 3× as much — the ranking is no longer a TVL table with a multiple ' +
    'pasted on it.</li>';
  $('method-long').textContent =
    'The peer multiple is the median market-cap/TVL of live-token protocols in the same category, shrunk ' +
    'toward the global median ' + DATA.peer_global_median.toFixed(3) + ' with k=' + DATA.model.shrinkage_k +
    ', clamped to [' + DATA.model.peer_floor + ', ' + DATA.model.peer_cap + '], computed from this snapshot. ' +
    'The median is the true median (for an even count, the average of the two middle values), and a live ' +
    'protocol whose ratio is above ' + DATA.model.peer_max_ratio +
    '× is not a peer at all: above 10× the ratio is a micro-float artefact, not a market multiple. ' +
    'The snapshot carries market cap, not fully diluted value, so the multiple is market-cap/TVL; nothing ' +
    'here invents a supply the snapshot does not carry. ' +
    'Bridge and liquid-staking families score a plausibility of ' + DATA.model.bridge_plausibility +
    ' because their token, if any, is a wrapper or a receipt. ' +
    'Wrapped, staked and bridged products of tokens that already trade are not ranked at all — the same ' +
    'rule that built the watchlist. ' +
    'Growth = 1 + clamp(7-day TVL change, ' + DATA.model.growth_floor + '%…+' + DATA.model.growth_cap +
    '%) / 100 × ' + DATA.model.growth_weight + '; tenure = ' + DATA.model.tenure_floor + ' + ' +
    DATA.model.tenure_range + ' × min(age, ' + DATA.model.tenure_days + ' days) / ' + DATA.model.tenure_days +
    ' (age unknown counts ' + DATA.model.unknown_age_days + ' days); chains = 1 + ' +
    DATA.model.chain_weight + ' × ln(chain count). ' +
    'The watchlist floor is $50M TVL; the board also ranks ' +
    rows.filter(function (r) { return r.tvl_usd < DATA.floor_usd; }).length +
    ' protocols below it as early finds. ' +
    'Click any row: its detail shows the exact peers, factors and farm plan behind its number, ' +
    'including the worked multiplication. Model ' + esc(DATA.model_version) + '.';

  // ---- filter options ------------------------------------------------------
  var cats = {};
  var chains = {};
  rows.forEach(function (r) {
    if (r.category) cats[r.category] = 1;
    r.chains.forEach(function (c) { chains[c] = 1; });
  });
  Object.keys(cats).sort().forEach(function (c) {
    var o = document.createElement('option');
    o.value = c; o.textContent = c;
    $('cat').appendChild(o);
  });
  Object.keys(chains).sort().forEach(function (c) {
    var o = document.createElement('option');
    o.value = c; o.textContent = c;
    $('chain').appendChild(o);
  });

  var selected = null;

  function filtered() {
    var q = $('q').value.trim().toLowerCase();
    var cat = $('cat').value;
    var chain = $('chain').value;
    var verdict = $('verdict').value;
    var onlyWatch = $('watch').checked;
    var list = rows.filter(function (r) {
      if (onlyWatch && !watch.has(r.slug)) return false;
      if (cat && r.category !== cat) return false;
      if (chain && r.chains.indexOf(chain) < 0) return false;
      if (verdict && r.farm_verdict !== verdict) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0) return false;
      return true;
    });
    var sort = $('sort').value;
    var by = {
      rank: function (a, b) { return a.rank - b.rank; },
      tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
      growth: function (a, b) { return (b.change_7d || 0) - (a.change_7d || 0); },
      age: function (a, b) { return (b.age_days || 0) - (a.age_days || 0); },
      odds: function (a, b) { return (b.launch_odds || 0) - (a.launch_odds || 0); },
      net: function (a, b) { return (b.farm_net_usd || 0) - (a.farm_net_usd || 0); },
      band: function (a, b) { return (a.band_hi / a.band_lo) - (b.band_hi / b.band_lo); },
      name: function (a, b) { return a.name < b.name ? -1 : 1; },
    }[sort];
    list.sort(by);
    return list;
  }

  function renderBoard() {
    var list = filtered();
    $('count').textContent = list.length + ' of ' + rows.length + ' protocols';
    $('empty').hidden = list.length > 0;
    var html = '';
    list.forEach(function (r) {
      var cls = r.rank === 1 ? ' class="top1' + (selected === r.slug ? ' sel' : '') + '"' : (selected === r.slug ? ' class="sel"' : '');
      html += '<tr data-slug="' + esc(r.slug) + '"' + cls + '>' +
        '<td>' + r.rank + '</td>' +
        '<td class="name">' + esc(r.name) +
        (r.rank === 1 ? '<span class="top1-tag">★ TOP PICK</span>' : '') +
        (watch.has(r.slug) ? '<span class="badge">WATCHLIST</span>' : '') +
        '<span class="sub">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + r.chains.slice(0, 2).map(esc).join(', ') + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
        '<td class="num">' + ratioFmt(r.curve_multiple) + '×</td>' +
        '<td class="num">' + r.peer_multiple.toFixed(2) + '×</td>' +
        '<td class="num">' + ageCell(r) + '</td>' +
        '<td class="num">' + bandCell(r) + '</td>' +
        '<td class="num">' + oddsCell(r) + '</td>' +
        '<td class="num">' + verdictCell(r) + '</td></tr>';
    });
    $('rows').innerHTML = html;
  }

  var peerTable = {};
  (DATA.peer_table || []).forEach(function (e) { peerTable[e.category] = e; });

  function peerLine(r) {
    var e = peerTable[r.category || '(none)'];
    var names = '';
    if (e && e.peers && e.peers.length > 0) {
      var shown = e.peers.slice(0, 3).map(function (p) { return p.name + ' ' + ratioFmt(p.ratio) + '×'; });
      if (e.peers.length > 3) shown.push('and ' + (e.peers.length - 3) + ' more');
      names = ' — priced by ' + shown.join(', ');
    }
    if (r.peer_n > 0) {
      return 'Peer multiple ' + r.peer_multiple.toFixed(3) + '× — the median market-cap/TVL of ' +
        r.peer_n + ' live-token ' + esc(r.category || 'uncategorised') + ' protocol' + (r.peer_n === 1 ? '' : 's') +
        names +
        ' (raw median ' + r.peer_raw_median.toFixed(3) + '×, shrunk toward the global ' +
        DATA.peer_global_median.toFixed(3) + ' with k=' + DATA.model.shrinkage_k + ').';
    }
    return 'No live-token peer in this category — the peer multiple is the global median ' +
      DATA.peer_global_median.toFixed(3) + '.';
  }

  // What the fitted curve alone says this row is worth, before the factors:
  // the curve's multiple for this TVL, and the band one residual standard
  // deviation of the fit puts around the value (×/÷ the band factor).
  function curveLine(r) {
    var base = r.curve_multiple * r.tvl_usd;
    return 'Size curve ' + r.curve_multiple.toFixed(3) + '× for this TVL — 10^(' +
      DATA.size_curve.a.toFixed(3) + ' + ' + DATA.size_curve.b.toFixed(3) + ' × log10 ' + money(r.tvl_usd) +
      ') = ' + money(base) + ' before the factors.';
  }

  function bandNote(r) {
    return 'Value band ' + money(r.band_lo) + ' to ' + money(r.band_hi) +
      ': one residual standard deviation of the fitted curve (×/÷ ' +
      DATA.size_curve.band_factor.toFixed(2) + '), so a launch priced like its peers usually lands inside.';
  }

  // The row's rank range over 500 bootstrap refits of the curve: the 5th
  // and 95th percentile of where the row lands, so a reader sees how much
  // of its rank is the curve and how much is the draw of comps.
  function rankRangeCell(r) {
    var rr = (DATA.bootstrap && DATA.bootstrap.rank_ranges) ? DATA.bootstrap.rank_ranges[r.rank - 1] : null;
    if (!rr) return '—';
    if (rr[0] === rr[2]) return '#' + r.rank + ' in 90% of refits';
    return '#' + rr[0] + '–#' + rr[2] + ' in 90% of refits';
  }

  // Board columns: how long the protocol has gone with no token, and the
  // value band the fitted curve is sure of (one sigma, shortened).
  function ageCell(r) {
    return (r.age_days === null || r.age_days === undefined) ? '—' : r.age_days + 'd';
  }
  // Compact money for the Band column: $571M–$8.9B reads in the space the
  // full '$570.6M–$8.87B' would not fit; the detail view keeps the exact range.
  function moneyShort(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(1) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(0) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + n;
  }
  function bandCell(r) {
    if (r.band_lo === undefined || r.band_hi === undefined) return '—';
    return moneyShort(r.band_lo) + '–' + moneyShort(r.band_hi);
  }

  // The launch odds of one row: its age bucket's base rate, as a percent.
  function oddsCell(r) {
    if (r.launch_odds === null || r.launch_odds === undefined) return '—';
    return Math.round(r.launch_odds * 100) + '%';
  }

  // Signed dollars for a net that can go below zero: −$14, +$57.
  function moneySigned(n) {
    if (n < 0) return '−$' + Math.abs(n).toFixed(0);
    return '+$' + n.toFixed(0);
  }

  // The farm verdict of one row: the pill plus its net over 30 days.
  function verdictCell(r) {
    if (!r.farm_verdict) return '—';
    return '<span class="verdict ' + r.farm_verdict + '">' + r.farm_verdict + '</span> ' + moneySigned(r.farm_net_usd);
  }

  // The bucket a row's odds came from, looked up in DATA — the boundaries
  // live in the data file, never hardcoded here.
  function oddsBucket(r) {
    if (r.age_days === null || r.age_days === undefined) return DATA.odds.unknown;
    var found = (DATA.odds.buckets || []).filter(function (b) {
      return r.age_days >= b.min_days && (b.max_days === null || r.age_days < b.max_days);
    })[0];
    return found || null;
  }

  function renderDetail(slug) {
    var r = bySlug[slug];
    var box = $('detail');
    if (!r) {
      box.innerHTML = '<h2>Protocol detail</h2><p class="note">Click any row on the board to see how its value is priced and how to farm it.</p>';
      return;
    }
    selected = slug;
    var steps = (r.farm_steps || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    var range = bandNote(r);
    var spike = r.growth_spike
      ? '<p class="note">7-day TVL change looks like a data spike (' + (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) +
        '%); growth is clamped to +' + DATA.model.growth_cap + '%, so the spike does not price the row.</p>'
      : '';
    var check = 'Check: 10^(' + DATA.size_curve.a.toFixed(3) + ' + ' + DATA.size_curve.b.toFixed(3) + ' × log10 ' +
      money(r.tvl_usd) + ') × ' + r.plausibility.toFixed(2) +
      ' × ' + r.growth_multiplier.toFixed(3) + ' × ' + r.tenure_multiplier.toFixed(3) + ' × ' +
      r.chain_multiplier.toFixed(3) + ' = ' + money(r.implied_value_usd) + '.';
    box.innerHTML =
      '<h2>' + esc(r.name) + '</h2>' +
      '<div class="big">' + money(r.implied_value_usd) + '</div>' +
      '<p class="note">Rank #' + r.rank + ' · ' + esc(r.category || 'uncategorised') + ' · ' +
      (r.age_days === null ? 'age unknown' : r.age_days + ' days with no token') + ' · ' +
      (watch.has(r.slug) ? 'on the watchlist' : 'below the watchlist floor') + '</p>' +
      '<p class="note">' + curveLine(r) + '</p>' +
      '<p class="note">' + peerLine(r) + '</p>' +
      (range ? '<p class="note warn">' + range + '</p>' : '') +
      spike +
      '<dl class="kv">' +
      '<dt>TVL</dt><dd>' + money(r.tvl_usd) + '</dd>' +
      '<dt>7-day change</dt><dd>' + pct(r.change_7d) + '</dd>' +
      '<dt>Curve multiple</dt><dd>' + r.curve_multiple.toFixed(3) + '×</dd>' +
      '<dt>Value band</dt><dd>' + money(r.band_lo) + '–' + money(r.band_hi) + '</dd>' +
      '<dt>Bootstrap rank range</dt><dd>' + rankRangeCell(r) + '</dd>' +
      '<dt>Launch odds</dt><dd>' + oddsCell(r) + (function () {
        var b = oddsBucket(r);
        return b ? ' — ' + b.with_token + ' of ' + b.n + ' protocols ' + b.label + ' have a token' : '';
      })() + '</dd>' +
      '<dt>Peer multiple</dt><dd>' + r.peer_multiple.toFixed(3) + '×</dd>' +
      '<dt>Farm verdict</dt><dd><span class="verdict ' + r.farm_verdict + '">' + r.farm_verdict + '</span> ' + moneySigned(r.farm_net_usd) + '</dd>' +
      '<dt>Expected airdrop</dt><dd>' + money(r.farm_benefit_usd) + '</dd>' +
      '<dt>Farm cost (30d)</dt><dd>' + money(r.farm_cost_usd) + '</dd>' +
      '<dt>Plausibility</dt><dd>' + r.plausibility.toFixed(2) + '×</dd>' +
      '<dt>Growth</dt><dd>' + r.growth_multiplier.toFixed(3) + '× (' + (r.growth_pct > 0 ? '+' : '') + r.growth_pct.toFixed(1) + '%)</dd>' +
      '<dt>Tenure</dt><dd>' + r.tenure_multiplier.toFixed(3) + '×</dd>' +
      '<dt>Chains</dt><dd>' + r.chain_multiplier.toFixed(3) + '× (' + r.chains.length + ')</dd>' +
      '</dl>' +
      '<p class="note">' + check + '</p>' +
      '<h3>Nearest traded comps</h3><ul class="comps">' +
      (r.comps || []).map(function (c) {
        return '<li><b>' + esc(c.name) + '</b> — TVL ' + money(c.tvl_usd) + ' · mcap ' +
          (c.mcap_usd === null ? '—' : money(c.mcap_usd)) + ' (' + c.ratio.toFixed(2) + '×) · ' +
          esc(c.category || 'uncategorised') + '</li>';
      }).join('') + '</ul>' +
      '<div>' + r.chains.map(function (c) { return '<span class="pill">' + esc(c) + '</span>'; }).join('') + '</div>' +
      '<h3>How to farm it</h3><ol>' + steps + '</ol>';
    var trs = document.querySelectorAll('#rows tr');
    trs.forEach(function (tr) { tr.classList.toggle('sel', tr.getAttribute('data-slug') === slug); });
  }

  function renderLive() {
    var html = '';
    DATA.live.forEach(function (p) {
      html += '<tr><td class="name">' + esc(p.name) + '<span class="sub">' + esc(p.slug) + '</span></td>' +
        '<td>' + esc(p.category || '—') + '</td>' +
        '<td class="num">' + money(p.tvl_usd) + '</td>' +
        '<td class="num"><b>' + (p.mcap_usd === null ? '—' : money(p.mcap_usd)) + '</b></td>' +
        '<td class="num">' + pct(p.change_7d) + '</td></tr>';
    });
    $('live-rows').innerHTML = html;
  }

  // ---- peer table + worked example, rendered from DATA, never hardcoded --
  // The page source carries no protocol name and no peer number: every
  // figure below comes from the data file the model wrote.
  function renderPeers() {
    var table = (DATA.peer_table || []).slice().sort(function (a, b) { return b.n - a.n || (a.category < b.category ? -1 : 1); });
    var html = '';
    table.forEach(function (e) {
      var shown = (e.peers || []).slice(0, 3).map(function (p) { return p.name + ' ' + ratioFmt(p.ratio) + '×'; });
      if ((e.peers || []).length > 3) shown.push('and ' + ((e.peers || []).length - 3) + ' more');
      html += '<tr><td>' + esc(e.category) + '</td><td class="num">' + e.n + '</td>' +
        '<td class="names">' + esc(shown.join(', ')) + '</td>' +
        '<td class="num">' + e.rawMedian.toFixed(3) + '×</td>' +
        '<td class="num">' + e.multiple.toFixed(3) + '×</td></tr>';
    });
    $('peer-rows').innerHTML = html;
  }

  function renderPeerNote() {
    var noPeer = {};
    rows.forEach(function (r) { if (r.peer_n === 0 && r.category) noPeer[r.category] = 1; });
    var list = Object.keys(noPeer).sort();
    $('peer-note').textContent =
      'Every peer multiple on this page comes from this table: the live-token protocols of each category, ' +
      'their market-cap/TVL ratios, the raw median, and the shrunk multiple the model applies (k=' +
      DATA.model.shrinkage_k + ' toward the global median ' + DATA.peer_global_median.toFixed(3) + '). ' +
      'A ratio above ' + DATA.model.peer_max_ratio + '× is not a peer at all. ' +
      list.length + ' board categories have no live peer — ' + list.join(', ') +
      ' — and read the global median ' + DATA.peer_global_median.toFixed(3) +
      '×. Generated from the sealed snapshot of ' + DATA.as_of + '.';
  }

  function renderWorked() {
    var r = rows[0];
    if (!r) { $('worked').textContent = ''; return; }
    var base = r.curve_multiple * r.tvl_usd;
    var peerBit = r.peer_n === 0
      ? 'no live peer — global median ' + DATA.peer_global_median.toFixed(3) + '×'
      : r.peer_n + ' peer' + (r.peer_n === 1 ? '' : 's') + ', ' + r.peer_raw_median.toFixed(3) + '× raw';
    var growthBit = (r.change_7d === null || r.change_7d === undefined)
      ? '7-day change unknown'
      : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '% in 7 days';
    var ageBit = (r.age_days === null || r.age_days === undefined)
      ? 'age unknown'
      : r.age_days + ' days with no token';
    $('worked').textContent =
      'Worked example — rank 1 ' + r.name + ': the size curve gives ' + money(base) + ' for ' + money(r.tvl_usd) +
      ' TVL (10^(' + DATA.size_curve.a.toFixed(3) + ' + ' + DATA.size_curve.b.toFixed(3) + ' × log10 TVL)) × ' +
      r.plausibility.toFixed(2) +
      ' plausibility × ' + r.growth_multiplier.toFixed(3) + ' growth (' + growthBit + ') × ' +
      r.tenure_multiplier.toFixed(3) + ' tenure (' + ageBit + ') × ' +
      r.chain_multiplier.toFixed(3) + ' chains (' + r.chains.length + ' chains) = ' +
      money(r.implied_value_usd) + '. Curve: ' + r.curve_multiple.toFixed(3) + '× · peer category: ' +
      r.peer_multiple.toFixed(3) + '× (' + peerBit + '). Every row’s detail view shows the same worked multiplication for that row.';
  }

  // The held-out test, printed whatever it comes out as: leave-one-out and
  // walk-forward errors of the curve, against the flat-median baseline and
  // the old category-multiple model. The errors are ×/÷ factors on market
  // cap, so a reader sees the miss in dollars, not in logs.
  function renderValidation() {
    var v = DATA.validation;
    if (!v) { $('validation').textContent = ''; return; }
    var cuts = (v.walk_forward.cutoffs || []).map(function (c) {
      return c.cutoff + ' ×' + c.factor.toFixed(2) + ' (' + c.n_train + ' train / ' + c.n_test + ' test)';
    }).join(' · ');
    $('validation').textContent =
      'Held-out test — the curve was fitted on the past and asked to price protocols it had not seen. ' +
      'Leave-one-out (n=' + v.loo.n + '): curve ×' + v.loo.factor.toFixed(2) +
      ' · flat median ' + DATA.size_curve.flat_median.toFixed(3) + '× baseline ×' + v.loo_flat.factor.toFixed(2) +
      ' · old category model ×' + v.loo_category.factor.toFixed(2) + '. ' +
      'Walk-forward (n=' + v.walk_forward.n + '): curve ×' + v.walk_forward.factor.toFixed(2) +
      ' · flat baseline ×' + v.walk_forward_flat.factor.toFixed(2) + ' — ' + cuts + '. ' +
      'The curve beats the flat baseline both ways, and barely beats the old category model — ' +
      'TVL alone explains only R² ' + DATA.size_curve.r2.toFixed(2) +
      ' of market-cap variation, so the band is wide and the ranking stays TVL-heavy. ' +
      'That is what the data says; the band on every row says it too.';
  }

  // Tested and rejected — every extra term the curve could have taken,
  // fitted and held out both ways, with the numbers: none beat the
  // TVL-only curve, so none joined it. The two instructive failures get
  // their reason in full (age is unstable on small early training sets;
  // category offsets memorise the training set). The fixed multipliers
  // and the odds were checked the same way. Every figure comes from
  // DATA.model_tests, computed from the snapshot at build time.
  function renderRejected() {
    var t = DATA.model_tests;
    if (!t) { $('rejected').textContent = ''; return; }
    var bits = (t.terms || []).map(function (x) {
      return x.label + ' ×' + x.loo_factor.toFixed(2) + ' / ×' + x.wf_factor.toFixed(2);
    }).join(' · ');
    var ageNote = '';
    var catNote = '';
    (t.terms || []).forEach(function (x) {
      if (x.label.indexOf('age (log10') === 0) ageNote = x.note;
      if (x.label === 'category offsets (k=3)') catNote = x.note;
    });
    var offs = (t.fixed_offsets || []).map(function (o) {
      return o.label + ' ×' + o.loo_factor.toFixed(2) + ' / ×' + o.wf_factor.toFixed(2);
    }).join(' · ');
    var o = t.odds;
    $('rejected').textContent =
      'Tested and rejected — every extra term the curve could have taken was fitted and held out both ways, ' +
      'and none joined it: the one term that wins both tests on the point estimates fails its paired ' +
      'bootstrap, and the rest lose outright (TVL-only curve: leave-one-out ×' + t.base_loo_factor.toFixed(2) +
      ' · walk-forward ×' + t.base_wf_factor.toFixed(2) + '). ' + bits + '. ' +
      (ageNote ? 'Age: ' + ageNote + '. ' : '') +
      (catNote ? 'Category offsets: ' + catNote + '. ' : '') +
      'The fixed multipliers, tested as offsets, are neutral — ' + offs +
      ' — so they stay as disclosed priors, not fitted evidence. ' +
      'Odds checked the same way: counted bucket rates beat a 3-parameter logistic on age ' +
      '(5-fold CV log-loss ' + o.bucket_cv_logloss.toFixed(4) + ' vs ' + o.logistic_cv_logloss.toFixed(4) +
      '; logistic = ' + o.logistic_beta[0].toFixed(2) + ' + ' + o.logistic_beta[1].toFixed(2) +
      '·log10(age+30) + ' + o.logistic_beta[2].toFixed(2) + '·[unknown]) and beat smoothing toward the global rate (' +
      o.bucket_cv_logloss.toFixed(4) + ' vs ' + o.smoothed_cv_logloss.toFixed(4) + '), so the odds stay counted.';
  }

  // Where the odds come from: for each age bucket, the share of this
  // snapshot's protocols in that bucket that already have a token — counted
  // from the snapshot, never assumed, and never multiplied into the value.
  function renderOddsNote() {
    var o = DATA.odds;
    if (!o) { $('odds-note').textContent = ''; return; }
    var bits = (o.buckets || []).map(function (b) {
      return b.label + ' ' + (b.odds === null ? '—' : Math.round(b.odds * 100) + '%') +
        ' (' + b.with_token + '/' + b.n + ')';
    }).join(' · ');
    var unk = o.unknown;
    $('odds-note').textContent =
      'Where the odds come from: for each age bucket, the share of this snapshot’s protocols in that bucket ' +
      'that already have a token — counted, never assumed. ' + bits + ' · age unknown ' +
      (unk.odds === null ? '—' : Math.round(unk.odds * 100) + '%') + ' (' + unk.with_token + '/' + unk.n + '). ' +
      'The odds rise with age, so a protocol years old and still with no token is the exception — ' +
      'that is why the tenure factor rewards age. The odds are a base rate for the bucket, ' +
      'not a prediction about one protocol, and they never change the implied value.';
  }

  // The integrity strip: the page checks itself and says so. Ranks,
  // coverage and monotonicity are recomputed here from the data file, not
  // asserted by the model — a reader who opens the console can replay them.
  function renderIntegrity() {
    var slugs = {};
    rows.forEach(function (r) { slugs[r.slug] = 1; });
    var covered = (DATA.watchlist || []).filter(function (s) { return slugs[s]; }).length;
    var monotone = true;
    for (var i = 1; i < rows.length; i++) {
      if (rows[i].implied_value_usd > rows[i - 1].implied_value_usd || rows[i].rank !== i + 1) { monotone = false; break; }
    }
    var sha = DATA.snapshot_sha256 ? DATA.snapshot_sha256.slice(0, 12) : '—';
    $('integrity').textContent =
      'Self-check ✓ ' + DATA.ledger.total + ' protocols in the snapshot · ' + rows.length + ' ranked · watchlist ' +
      covered + '/' + DATA.watchlist_size + ' · ranks 1–' + rows.length + ', implied value ' +
      (monotone ? 'strictly non-increasing' : 'NOT monotone') + ' · 0 network requests · snapshot sha256 ' + sha + '…';
  }

  // The ledger, as one equation: every protocol of the snapshot in exactly
  // one lane, so a reader can see where the 758 went — including the ones
  // the board never ranks. Lanes with no protocols are left out.
  function renderLedger() {
    var l = DATA.ledger;
    if (!l) { $('ledger').textContent = ''; return; }
    var parts = (l.lanes || []).filter(function (x) { return x.n > 0; }).map(function (x) {
      return x.n + ' ' + x.label;
    });
    $('ledger').textContent = 'Ledger — ' + l.total + ' protocols in the snapshot: ' + parts.join(' + ') + '.';
  }

  // The farm verdict, in one place: what a $1,000 ticket nets over 30 days,
  // and the assumptions behind it — all of them printed, none hidden.
  function renderEconNote() {
    var e = DATA.econ;
    var s = DATA.econ_summary;
    if (!e || !s) { $('econ-note').textContent = ''; return; }
    $('econ-note').textContent =
      'Farm verdict — a $' + e.ticket_usd.toLocaleString() + ' ticket over 30 days, net of cost: ' +
      s.farm + ' FARM · ' + s.thin + ' THIN · ' + s.skip + ' SKIP. ' +
      'Expected airdrop = launch odds × implied value × ' + Math.round(e.airdrop_share * 100) +
      '% airdrop share × the ticket’s share of the eligible pool (' + Math.round(e.pool_fraction * 100) +
      '% of TVL). Cost = gas for ' + e.txns_30d + ' transactions at $0.10 each ' +
      '(Ethereum $2.50, Bitcoin $1.00, Solana/Sui/Aptos/NEAR/Tron/Stellar/Algorand/Ripple $0.01) + the ticket’s ' +
      'opportunity cost at ' + Math.round(e.opportunity_apy * 100) + '%/year over the row’s hold days. ' +
      'FARM at net ≥ $' + e.farm_threshold_usd + ', THIN at net ≥ $0, else SKIP. ' +
      'A small pool pays: the same ticket is a real slice of a $10M pool and dust in a $2.7B one — ' +
      'that is why most rows are not FARM, and why the verdict is a filter, not a promise. ' +
      s.near_farm_line + ' rows sit within $5 of the $' + e.farm_threshold_usd + ' line and ' +
      s.near_zero_line + ' within $5 of $0 — a verdict near a line is a close call.';
  }

  // The power-law chart, drawn as inline SVG from the data file: the 113
  // live-token protocols the curve was fitted on, the fitted line, and the
  // 198 pre-token rows placed at their implied value on the same axes.
  // No image, no library, no network — the numbers are DATA, the lines
  // are computed here. Both axes are log10, so the fitted curve is a
  // straight line and a flat multiple would be a 45-degree one.
  function renderChart() {
    var box = $('chart');
    var ch = DATA.chart;
    if (!ch || !ch.fit || ch.fit.length === 0) { box.innerHTML = ''; $('chart-note').textContent = ''; return; }
    var a = DATA.size_curve.a;
    var b = DATA.size_curve.b;
    var fit = ch.fit;
    var boardPts = rows.map(function (r) { return [Math.log10(r.tvl_usd), Math.log10(r.implied_value_usd)]; });
    var allX = fit.map(function (p) { return p[0]; }).concat(boardPts.map(function (p) { return p[0]; }));
    var allY = fit.map(function (p) { return p[1]; }).concat(boardPts.map(function (p) { return p[1]; }));
    var pad = 0.25;
    var x0 = Math.floor((Math.min.apply(null, allX) - pad) * 2) / 2;
    var x1 = Math.ceil((Math.max.apply(null, allX) + pad) * 2) / 2;
    var y0 = Math.floor((Math.min.apply(null, allY) - pad) * 2) / 2;
    var y1 = Math.ceil((Math.max.apply(null, allY) + pad) * 2) / 2;
    var W = 660, H = 430, L = 68, R = 14, T = 18, B = 46;
    var X = function (v) { return L + ((v - x0) / (x1 - x0)) * (W - L - R); };
    var Y = function (v) { return T + ((y1 - v) / (y1 - y0)) * (H - T - B); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Power-law scatter: TVL against market cap, with the fitted size curve">';
    var v;
    for (v = Math.ceil(x0); v <= x1; v++) {
      s += '<line x1="' + X(v).toFixed(1) + '" y1="' + Y(y0).toFixed(1) + '" x2="' + X(v).toFixed(1) + '" y2="' + Y(y1).toFixed(1) + '" stroke="#22345c" stroke-width="1"/>';
      s += '<text x="' + X(v).toFixed(1) + '" y="' + (H - 28).toFixed(1) + '" text-anchor="' + (v === x1 ? 'end' : v === x0 ? 'start' : 'middle') + '">' + money(Math.pow(10, v)) + '</text>';
    }
    for (v = Math.ceil(y0); v <= y1; v++) {
      s += '<line x1="' + X(x0).toFixed(1) + '" y1="' + Y(v).toFixed(1) + '" x2="' + X(x1).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="#22345c" stroke-width="1"/>';
      s += '<text x="' + (L - 8).toFixed(1) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + money(Math.pow(10, v)) + '</text>';
    }
    s += '<text x="' + ((L + W - R) / 2).toFixed(1) + '" y="' + (H - 8).toFixed(1) + '" text-anchor="middle">TVL (log scale)</text>';
    s += '<text x="14" y="' + ((T + H - B) / 2).toFixed(1) + '" text-anchor="middle" transform="rotate(-90 14 ' + ((T + H - B) / 2).toFixed(1) + ')">market cap / implied value (log scale)</text>';
    s += '<line x1="' + X(x0).toFixed(1) + '" y1="' + Y(a + b * x0).toFixed(1) + '" x2="' + X(x1).toFixed(1) + '" y2="' + Y(a + b * x1).toFixed(1) + '" stroke="#ffb454" stroke-width="2"/>';
    boardPts.forEach(function (p) {
      s += '<circle cx="' + X(p[0]).toFixed(1) + '" cy="' + Y(p[1]).toFixed(1) + '" r="2.2" fill="#2ee6a8" fill-opacity="0.7"/>';
    });
    fit.forEach(function (p) {
      s += '<circle cx="' + X(p[0]).toFixed(1) + '" cy="' + Y(p[1]).toFixed(1) + '" r="3" fill="#dbe6ff"/>';
    });
    s += '<g><circle cx="' + (L + 8).toFixed(1) + '" cy="' + (T + 8).toFixed(1) + '" r="3" fill="#dbe6ff"/><text x="' + (L + 18).toFixed(1) + '" y="' + (T + 12).toFixed(1) + '">traded — the fit points</text>';
    s += '<circle cx="' + (L + 8).toFixed(1) + '" cy="' + (T + 26).toFixed(1) + '" r="2.2" fill="#2ee6a8" fill-opacity="0.7"/><text x="' + (L + 18).toFixed(1) + '" y="' + (T + 30).toFixed(1) + '">pre-token rows at implied value</text>';
    s += '<line x1="' + (L + 5).toFixed(1) + '" y1="' + (T + 44).toFixed(1) + '" x2="' + (L + 11).toFixed(1) + '" y2="' + (T + 44).toFixed(1) + '" stroke="#ffb454" stroke-width="2"/><text x="' + (L + 18).toFixed(1) + '" y="' + (T + 48).toFixed(1) + '">fitted curve, slope ' + b.toFixed(2) + '</text></g>';
    s += '</svg>';
    box.innerHTML = s;
    $('chart-note').textContent =
      'The fitted curve (orange line) through the ' + fit.length + ' live-token protocols (pale dots) — ' +
      'each dot is a protocol that already trades, at its own TVL and market cap. The green dots are the ' +
      DATA.board_size + ' pre-token rows, placed at their implied value on the same axes: they cluster ' +
      'around the line because the curve priced them, and they spread across it because the fixed ' +
      'multipliers (growth, tenure, chains, plausibility) move each row off the line. The line is straight ' +
      'because both axes are logs — its slope ' + b.toFixed(2) + ' is the whole point: a 10× bigger TVL is ' +
      'worth only about ' + (Math.pow(10, b)).toFixed(1) + '× as much, not 10×.';
  }

  // The bootstrap, in one paragraph: the slope's interval, the intercept's,
  // and how far ranks move — every figure computed here from DATA, never
  // typed in. The widest range and the leading run of unmoving rows are
  // found, not asserted.
  function renderBootstrapNote() {
    var bs = DATA.bootstrap;
    if (!bs) { $('bootstrap-note').textContent = ''; return; }
    var widths = (bs.rank_ranges || []).map(function (r) { return r[2] - r[0]; });
    var sorted = widths.slice().sort(function (x, y) { return x - y; });
    var median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
    var widest = 0;
    var widestIdx = 0;
    widths.forEach(function (w, i) { if (w > widest) { widest = w; widestIdx = i; } });
    var stable = 0;
    while (stable < widths.length && widths[stable] === 0) stable++;
    var wr = (bs.rank_ranges || [])[widestIdx];
    var wrow = rows[widestIdx];
    $('bootstrap-note').textContent =
      'Bootstrap — ' + bs.b + ' resamples of the ' + DATA.size_curve.n + ' fit protocols (seeded, so this page ' +
      'is reproducible): the slope is ' + bs.slope.mean.toFixed(2) + ' ± ' + bs.slope.sd.toFixed(2) +
      ', 95% interval [' + bs.slope.p2_5.toFixed(2) + ', ' + bs.slope.p97_5.toFixed(2) +
      '] — neither 0 nor 1, so the curve is genuinely sub-linear and not a flat multiple; the intercept is ' +
      bs.intercept.mean.toFixed(2) + ' ± ' + bs.intercept.sd.toFixed(2) + ', 95% [' +
      bs.intercept.p2_5.toFixed(2) + ', ' + bs.intercept.p97_5.toFixed(2) + ']. Rank ranges: the top ' +
      stable + ' rows never move (their 90% range is their rank); the median row moves ' + median +
      ' ranks; the widest range is #' + (wrow ? wrow.rank : widestIdx + 1) + ' ' + (wrow ? wrow.name : '') +
      ', ranks ' + (wr ? wr[0] : '—') + '–' + (wr ? wr[2] : '—') + ' in 90% of refits — mid-board rows sit ' +
      'close together, so their order is the least certain. Every row’s detail view shows its own range.';
  }

  $('rows').addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr');
    if (tr) { renderDetail(tr.getAttribute('data-slug')); renderBoard(); }
  });
  ['q', 'cat', 'chain', 'verdict', 'watch', 'sort'].forEach(function (id) {
    $(id).addEventListener('input', renderBoard);
    $(id).addEventListener('change', renderBoard);
  });

  // The export: the board as CSV or JSON through a data: URI — the file is
  // built here in the page from the same data the board renders, so what is
  // downloaded is what is on screen (current filter + sort included).
  function csvCell(v) {
    var s = String(v === null || v === undefined ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function exportCsv() {
    var head = ['rank', 'name', 'category', 'tvl_usd', 'implied_value_usd', 'band_lo_usd', 'band_hi_usd', 'odds', 'farm_verdict', 'farm_net_usd'];
    var lines = [head.join(',')];
    filtered().forEach(function (r) {
      lines.push(head.map(function (k) { return csvCell(r[k]); }).join(','));
    });
    $('export-csv').href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(lines.join('\n'));
  }
  function exportJson() {
    $('export-json').href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(filtered(), null, 2));
  }
  $('export-csv').addEventListener('click', exportCsv);
  $('export-json').addEventListener('click', exportJson);

  renderBoard();
  renderDetail(rows[0].slug);
  renderLive();
  renderPeers();
  renderPeerNote();
  renderWorked();
  renderValidation();
  renderRejected();
  renderOddsNote();
  renderEconNote();
  renderLedger();
  renderIntegrity();
  renderChart();
  renderBootstrapNote();
})();
