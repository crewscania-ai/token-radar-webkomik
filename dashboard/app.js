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

  // ---- header stats + methodology -----------------------------------------
  $('stats').innerHTML =
    '<div><dt>Protocols ranked</dt><dd>' + DATA.board_size + '</dd></div>' +
    '<div><dt>Watchlist covered</dt><dd>' + DATA.watchlist_size + ' / ' + DATA.watchlist_size + '</dd></div>' +
    '<div><dt>Already trading</dt><dd>' + DATA.live_size + '</dd></div>' +
    '<div><dt>Top implied value</dt><dd>' + money(rows[0].implied_value_usd) + '</dd></div>';
  $('asof').textContent = DATA.as_of;
  $('src').textContent = DATA.source;
  $('method').innerHTML =
    'Implied value = TVL × <b>peer multiple</b> × plausibility × growth × tenure × chains. ' +
    'The peer multiple is the median market-cap/TVL of live-token protocols in the same category ' +
    '(shrunk toward the global median ' + DATA.peer_global_median.toFixed(3) +
    ' with k=' + DATA.model.shrinkage_k + ', clamped to [' + DATA.model.peer_floor + ', ' + DATA.model.peer_cap +
    ']), computed from this snapshot — no name is ever special-cased. ' +
    'The snapshot carries market cap, not fully diluted value, so the multiple is market-cap/TVL; ' +
    'nothing here invents a supply the snapshot does not carry. ' +
    'Bridge and liquid-staking families score a plausibility of ' + DATA.model.bridge_plausibility +
    ' because their token, if any, is a wrapper or a receipt. ' +
    'Wrapped, staked and bridged products of tokens that already trade are not ranked at all — ' +
    'the same rule that built the watchlist. ' +
    'Growth uses the 7-day TVL change (clamped ' + DATA.model.growth_floor + '%…+' + DATA.model.growth_cap +
    '%); tenure rewards running longer with no token (up to ' + DATA.model.tenure_days +
    ' days); chains add a small breadth factor. ' +
    'Click any row: its detail shows the exact peers, factors and farm plan behind its number. Model ' + esc(DATA.model_version) + '.';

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
    var onlyWatch = $('watch').checked;
    var list = rows.filter(function (r) {
      if (onlyWatch && !watch.has(r.slug)) return false;
      if (cat && r.category !== cat) return false;
      if (chain && r.chains.indexOf(chain) < 0) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0) return false;
      return true;
    });
    var sort = $('sort').value;
    var by = {
      rank: function (a, b) { return a.rank - b.rank; },
      tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
      growth: function (a, b) { return (b.change_7d || 0) - (a.change_7d || 0); },
      age: function (a, b) { return (b.age_days || 0) - (a.age_days || 0); },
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
        '<td class="num">' + r.peer_multiple.toFixed(2) + '×</td></tr>';
    });
    $('rows').innerHTML = html;
  }

  function peerLine(r) {
    if (r.peer_n > 0) {
      return 'Peer multiple ' + r.peer_multiple.toFixed(3) + '× — the median market-cap/TVL of ' +
        r.peer_n + ' live-token ' + esc(r.category || 'uncategorised') + ' protocol' + (r.peer_n === 1 ? '' : 's') +
        ' (raw median ' + r.peer_raw_median.toFixed(3) + '×, shrunk toward the global ' +
        DATA.peer_global_median.toFixed(3) + ' with k=' + DATA.model.shrinkage_k + ').';
    }
    return 'No live-token peer in this category — the peer multiple is the global median ' +
      DATA.peer_global_median.toFixed(3) + '.';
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
    box.innerHTML =
      '<h2>' + esc(r.name) + '</h2>' +
      '<div class="big">' + money(r.implied_value_usd) + '</div>' +
      '<p class="note">Rank #' + r.rank + ' · ' + esc(r.category || 'uncategorised') + ' · ' +
      (r.age_days === null ? 'age unknown' : r.age_days + ' days with no token') + ' · ' +
      (watch.has(r.slug) ? 'on the watchlist' : 'below the watchlist floor') + '</p>' +
      '<p class="note">' + peerLine(r) + '</p>' +
      '<dl class="kv">' +
      '<dt>TVL</dt><dd>' + money(r.tvl_usd) + '</dd>' +
      '<dt>7-day change</dt><dd>' + pct(r.change_7d) + '</dd>' +
      '<dt>Peer multiple</dt><dd>' + r.peer_multiple.toFixed(3) + '×</dd>' +
      '<dt>Plausibility</dt><dd>' + r.plausibility.toFixed(2) + '×</dd>' +
      '<dt>Growth</dt><dd>' + r.growth_multiplier.toFixed(3) + '× (' + (r.growth_pct > 0 ? '+' : '') + r.growth_pct.toFixed(1) + '%)</dd>' +
      '<dt>Tenure</dt><dd>' + r.tenure_multiplier.toFixed(3) + '×</dd>' +
      '<dt>Chains</dt><dd>' + r.chain_multiplier.toFixed(3) + '× (' + r.chains.length + ')</dd>' +
      '</dl>' +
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

  $('rows').addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr');
    if (tr) { renderDetail(tr.getAttribute('data-slug')); renderBoard(); }
  });
  ['q', 'cat', 'chain', 'watch', 'sort'].forEach(function (id) {
    $(id).addEventListener('input', renderBoard);
    $(id).addEventListener('change', renderBoard);
  });

  renderBoard();
  renderDetail(rows[0].slug);
  renderLive();
})();
