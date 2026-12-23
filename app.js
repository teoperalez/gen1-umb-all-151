const TIERS = [
  { key: 'SS', label: 'SS', range: '≥ 97.0', color: '#ffd43b' },
  { key: 'S', label: 'S', range: '95.0 – 96.99', color: '#f5b301' },
  { key: 'A', label: 'A', range: '88.0 – 94.99', color: '#1ca64c' },
  { key: 'B', label: 'B', range: '78.0 – 87.99', color: '#2563eb' },
  { key: 'C', label: 'C', range: '70.0 – 77.99', color: '#ca8a04' },
  { key: 'D', label: 'D', range: '60.0 – 69.99', color: '#ea580c' },
  { key: 'E', label: 'E', range: '50.0 – 59.99', color: '#dc2626' },
  { key: 'F', label: 'F', range: '40.0 – 49.99', color: '#64748b' },
  { key: 'Koga', label: 'Koga', range: '30.0 – 39.99', color: '#9333ea', icon: './assets/leaders/koga.png' },
  { key: 'Surge', label: 'Surge', range: '0.01 – 29.99', color: '#84cc16', icon: './assets/leaders/ltsurge.png' },
  { key: 'Bruno', label: 'Bruno', range: '≤ 0 / Failed', color: '#92400e', icon: './assets/leaders/bruno.png' },
];
const TIER_MAP = Object.fromEntries(TIERS.map(t => [t.key, t]));
const BOSS_ORDER = ['brock','misty','surge','erika','koga','sabrina','blaine','giovanni','lorelei','bruno','agatha','lance','champion'];
const BOSS_LABELS = {
  brock:'Brock', misty:'Misty', surge:'Lt. Surge', erika:'Erika', koga:'Koga',
  sabrina:'Sabrina', blaine:'Blaine', giovanni:'Giovanni', lorelei:'Lorelei',
  bruno:'Bruno', agatha:'Agatha', lance:'Lance', champion:'Champion',
};

let DATA = null;
let ACTIVE_TAB = 'tierlist';
let SORT_COL = 'rank';
let SORT_DIR = 1;

const spriteUrl = dex => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dex}.png`;
const artUrl = dex => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${dex}.png`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtNum = (v, d = 2) => (v == null || Number.isNaN(v)) ? '—' : Number(v).toFixed(d);

function getFilters() {
  return {
    q: document.getElementById('search-input').value.trim().toLowerCase(),
    type: document.getElementById('type-filter').value,
    tier: document.getElementById('tier-filter').value,
    src: document.getElementById('source-filter').value,
  };
}

function getFilteredPokemon() {
  const f = getFilters();
  return DATA.pokemon.filter(m => {
    if (f.q) {
      const hitName = m.name.toLowerCase().includes(f.q);
      const hitDex = String(m.dex) === f.q.replace('#', '') || String(m.dex).padStart(3, '0').includes(f.q.replace('#', ''));
      const hitWall = (m.failure?.boss_label ?? '').toLowerCase().includes(f.q);
      if (!hitName && !hitDex && !hitWall) return false;
    }
    if (f.type && !m.types.includes(f.type)) return false;
    if (f.tier && m.tier !== f.tier) return false;
    if (f.src === 'complete' && !m.complete) return false;
    if (f.src === 'bruno' && m.complete) return false;
    if (f.src === 'reused' && !m.reused) return false;
    if (f.src === 'fresh' && m.reused) return false;
    return true;
  });
}

function renderKPIs() {
  const s = DATA.summary;
  const topTiers = (s.tier_counts.SS || 0) + (s.tier_counts.S || 0) + (s.tier_counts.A || 0);
  const topWall = s.bruno_walls[0];
  const compPct = ((s.complete_count / Math.max(1, s.total)) * 100).toFixed(1);
  const brunoPct = ((s.bruno_count / Math.max(1, s.total)) * 100).toFixed(1);
  document.getElementById('kpi-strip').innerHTML = `
    <div class="kpi">
      <div class="kpi-label">Pokémon Simulated</div>
      <div class="kpi-val cyan">${s.total} / 151</div>
      <div class="kpi-sub">${s.reused_count} reused disk · ${s.fresh_count} fresh sims</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Complete Runs (Score &gt; 0)</div>
      <div class="kpi-val gold">${s.complete_count} <span style="font-size:15px;opacity:.85">(${compPct}%)</span></div>
      <div class="kpi-sub">Avg ${s.avg_complete_score} · Median ${s.median_complete_score}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Bruno Tier (Score ≤ 0)</div>
      <div class="kpi-val danger">${s.bruno_count} <span style="font-size:15px;opacity:.85">(${brunoPct}%)</span></div>
      <div class="kpi-sub">Biggest wall: ${topWall ? `${topWall.boss_label} (${topWall.count})` : 'None'}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">SS / S / A Tier</div>
      <div class="kpi-val" style="color:#3de08f">${topTiers}</div>
      <div class="kpi-sub">SS: ${s.tier_counts.SS} · S: ${s.tier_counts.S} · A: ${s.tier_counts.A}</div>
    </div>
  `;
}

function renderTierList(list) {
  const byTier = Object.fromEntries(TIERS.map(t => [t.key, []]));
  for (const m of list) (byTier[m.tier] ?? byTier.Bruno).push(m);

  const html = TIERS.map(t => {
    const mons = byTier[t.key];
    if (!mons.length) return '';
    const cards = mons.map(m => {
      const scoreHtml = m.complete
        ? `<div class="mon-score">${m.expected_score.toFixed(2)}</div><div class="mon-meta">${m.expected_resets} resets · C${m.score_ceiling}</div>`
        : `<div class="mon-score bruno-fail">Fails @ ${esc(m.failure?.boss_label ?? '?')}</div><div class="mon-meta">${m.bosses_cleared}/13 cleared</div>`;
      return `
        <button class="mon-card ${m.complete ? '' : 'is-bruno'}" data-dex="${m.dex}" type="button">
          <div class="mon-card-top">
            <span>#${String(m.dex).padStart(3, '0')}</span>
            ${m.reused ? '<span class="reused-dot" title="Reused existing disk simulation">DISK</span>' : `<span>#${m.rank}</span>`}
          </div>
          <img class="mon-sprite" src="${spriteUrl(m.dex)}" alt="${esc(m.name)}" loading="lazy" />
          <div class="mon-name">${esc(m.name)}</div>
          ${scoreHtml}
        </button>
      `;
    }).join('');
    return `
      <div class="tier-row">
        <div class="tier-badge tier-${t.key}">
          ${t.icon ? `<img src="${t.icon}" alt="${t.label}" />` : ''}
          <div class="tier-name">${t.label}</div>
          <div class="tier-range">${t.range}</div>
          <div class="tier-count">${mons.length}</div>
        </div>
        <div class="tier-cards">${cards}</div>
      </div>
    `;
  }).join('');

  document.getElementById('view-tierlist').innerHTML = html || '<p style="color:var(--muted);padding:24px;">No Pokémon match your current filters.</p>';
}

function renderCharts(list) {
  const container = document.getElementById('view-charts');
  // 1. Tier distribution bar chart
  const tierCounts = Object.fromEntries(TIERS.map(t => [t.key, 0]));
  for (const m of list) tierCounts[m.tier] = (tierCounts[m.tier] || 0) + 1;
  const maxTierCount = Math.max(1, ...Object.values(tierCounts));

  const tierBarsSvg = (() => {
    const W = 540, H = 260, padL = 36, padR = 16, padT = 18, padB = 40;
    const innerW = W - padL - padR, innerH = H - padT - padB;
    const bw = innerW / TIERS.length;
    const bars = TIERS.map((t, i) => {
      const c = tierCounts[t.key];
      const bh = (c / maxTierCount) * innerH;
      const x = padL + i * bw + 4;
      const y = padT + innerH - bh;
      return `
        <g class="bar-click" data-tier-click="${t.key}" style="cursor:pointer">
          <rect x="${x}" y="${y}" width="${bw - 8}" height="${bh}" rx="4" fill="${t.color}" opacity="0.9"></rect>
          <text x="${x + (bw - 8) / 2}" y="${y - 5}" text-anchor="middle" fill="#fff" font-size="11" font-weight="800">${c}</text>
          <text x="${x + (bw - 8) / 2}" y="${H - 18}" text-anchor="middle" fill="#bfd4e5" font-size="10" font-weight="700">${t.label}</text>
        </g>
      `;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}">${bars}<line x1="${padL}" y1="${padT + innerH}" x2="${W - padR}" y2="${padT + innerH}" stroke="rgba(255,255,255,0.2)"/></svg>`;
  })();

  // 2. BST vs Expected UMB Score Scatter Plot
  const scatterSvg = (() => {
    const W = 540, H = 280, padL = 42, padR = 18, padT = 16, padB = 34;
    const innerW = W - padL - padR, innerH = H - padT - padB;
    const minBst = 160, maxBst = 620;
    const px = bst => padL + ((bst - minBst) / (maxBst - minBst)) * innerW;
    const py = sc => padT + innerH - (Math.max(0, Math.min(100, sc)) / 100) * innerH;
    const yTicks = [0, 20, 40, 60, 80, 100].map(v => `
      <line x1="${padL}" y1="${py(v)}" x2="${W - padR}" y2="${py(v)}" stroke="rgba(255,255,255,0.08)" />
      <text x="${padL - 6}" y="${py(v) + 4}" text-anchor="end" fill="#9db6d8" font-size="10">${v}</text>
    `).join('');
    const xTicks = [200, 300, 400, 500, 600].map(v => `
      <line x1="${px(v)}" y1="${padT}" x2="${px(v)}" y2="${padT + innerH}" stroke="rgba(255,255,255,0.06)" />
      <text x="${px(v)}" y="${H - 14}" text-anchor="middle" fill="#9db6d8" font-size="10">${v}</text>
    `).join('');
    const dots = list.map(m => {
      const cx = px(m.base_stats.bst);
      const cy = py(m.complete ? m.expected_score : 0);
      const col = TIER_MAP[m.tier]?.color ?? '#92400e';
      return `<circle class="scatter-dot" data-dex="${m.dex}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${m.complete ? 4.8 : 4.2}" fill="${col}" stroke="#071124" stroke-width="1" opacity="0.9" style="cursor:pointer"></circle>`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}">
      ${yTicks}${xTicks}
      <text x="${W / 2}" y="${H - 2}" text-anchor="middle" fill="#5ce8ff" font-size="10" font-weight="700">Gen 1 Base Stat Total (5-Stat BST)</text>
      <text x="12" y="${H / 2}" transform="rotate(-90 12 ${H / 2})" text-anchor="middle" fill="#5ce8ff" font-size="10" font-weight="700">Expected Score</text>
      ${dots}
    </svg>`;
  })();

  // 3. Bruno Tier Failure Walls Bar Chart
  const wallCounts = {};
  for (const m of list) {
    if (!m.complete) {
      const b = m.failure?.boss ?? 'unknown';
      wallCounts[b] = (wallCounts[b] || 0) + 1;
    }
  }
  const wallRows = BOSS_ORDER.filter(b => wallCounts[b]).map(b => ({boss: b, label: BOSS_LABELS[b], count: wallCounts[b]})).sort((a, b) => b.count - a.count);
  const brunoWallSvg = (() => {
    if (!wallRows.length) return '<p style="color:var(--muted);font-size:13px;">No Bruno-tier Pokémon in current filter.</p>';
    const W = 540, rowH = 26, padL = 88, padR = 44, padT = 8;
    const H = Math.max(120, wallRows.length * rowH + padT + 14);
    const maxC = Math.max(1, ...wallRows.map(r => r.count));
    const innerW = W - padL - padR;
    const bars = wallRows.map((r, i) => {
      const y = padT + i * rowH;
      const w = (r.count / maxC) * innerW;
      return `
        <text x="${padL - 8}" y="${y + 15}" text-anchor="end" fill="#ffd7b5" font-size="11" font-weight="700">${r.label}</text>
        <rect x="${padL}" y="${y + 4}" width="${w}" height="16" rx="4" fill="#c2410c" opacity="0.9"></rect>
        <text x="${padL + w + 6}" y="${y + 16}" fill="#fff" font-size="11" font-weight="800">${r.count}</text>
      `;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}">${bars}</svg>`;
  })();

  // 4. Expected Resets vs Expected Score (Complete only)
  const resetsSvg = (() => {
    const comp = list.filter(m => m.complete && m.expected_resets != null);
    if (!comp.length) return '<p style="color:var(--muted);font-size:13px;">No completing Pokémon in current filter.</p>';
    const W = 540, H = 280, padL = 42, padR = 18, padT = 16, padB = 34;
    const innerW = W - padL - padR, innerH = H - padT - padB;
    const maxLog = Math.log10(1000);
    const px = r => padL + (Math.log10(Math.max(1, r + 1)) / maxLog) * innerW;
    const py = sc => padT + innerH - (Math.max(0, Math.min(100, sc)) / 100) * innerH;
    const xTicks = [0, 10, 50, 100, 300, 900].map(v => `
      <line x1="${px(v)}" y1="${padT}" x2="${px(v)}" y2="${padT + innerH}" stroke="rgba(255,255,255,0.06)" />
      <text x="${px(v)}" y="${H - 14}" text-anchor="middle" fill="#9db6d8" font-size="10">${v}</text>
    `).join('');
    const yTicks = [0, 20, 40, 60, 80, 100].map(v => `
      <line x1="${padL}" y1="${py(v)}" x2="${W - padR}" y2="${py(v)}" stroke="rgba(255,255,255,0.08)" />
      <text x="${padL - 6}" y="${py(v) + 4}" text-anchor="end" fill="#9db6d8" font-size="10">${v}</text>
    `).join('');
    const dots = comp.map(m => {
      const col = TIER_MAP[m.tier]?.color ?? '#5ce8ff';
      return `<circle class="scatter-dot" data-dex="${m.dex}" cx="${px(m.expected_resets).toFixed(1)}" cy="${py(m.expected_score).toFixed(1)}" r="4.8" fill="${col}" stroke="#071124" stroke-width="1" opacity="0.9" style="cursor:pointer"></circle>`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}">
      ${yTicks}${xTicks}
      <text x="${W / 2}" y="${H - 2}" text-anchor="middle" fill="#5ce8ff" font-size="10" font-weight="700">Expected Resets (Log Scale)</text>
      <text x="12" y="${H / 2}" transform="rotate(-90 12 ${H / 2})" text-anchor="middle" fill="#5ce8ff" font-size="10" font-weight="700">Expected Score</text>
      ${dots}
    </svg>`;
  })();

  container.innerHTML = `
    <div class="charts-grid">
      <div class="chart-card">
        <h2>Tier Distribution</h2>
        <p class="chart-desc">Click any tier bar to filter the dashboard to that tier.</p>
        ${tierBarsSvg}
      </div>
      <div class="chart-card">
        <h2>Base Stat Total vs. Expected UMB Score</h2>
        <p class="chart-desc">Hover any dot for summary; click to inspect its full 13-boss simulation route.</p>
        ${scatterSvg}
      </div>
      <div class="chart-card">
        <h2>Bruno Tier — Where Runs End (Score ≤ 0)</h2>
        <p class="chart-desc">Exact boss where each Bruno-tier Pokémon fails or hits 0.0 score.</p>
        ${brunoWallSvg}
      </div>
      <div class="chart-card">
        <h2>Expected Score vs. Expected Resets</h2>
        <p class="chart-desc">Shows clean-ceiling vs. broken-TM-ceiling bands across all completing Pokémon.</p>
        ${resetsSvg}
      </div>
    </div>
  `;
}

function renderTable(list) {
  const sorted = [...list].sort((a, b) => {
    const val = (m, col) => {
      switch (col) {
        case 'rank': return m.rank;
        case 'dex': return m.dex;
        case 'name': return m.name;
        case 'bst': return m.base_stats.bst;
        case 'score': return m.complete ? m.expected_score : -1;
        case 'ceiling': return m.score_ceiling ?? 0;
        case 'resets': return m.complete ? (m.expected_resets ?? 99999) : 99999;
        case 'cleared': return m.bosses_cleared;
        case 'level': return m.final_level ?? 0;
        default: return m.rank;
      }
    };
    const va = val(a, SORT_COL), vb = val(b, SORT_COL);
    if (typeof va === 'string') return va.localeCompare(vb) * SORT_DIR;
    return (va - vb) * SORT_DIR;
  });

  const arrow = col => SORT_COL === col ? (SORT_DIR > 0 ? ' ▲' : ' ▼') : '';
  const rows = sorted.map(m => {
    const wall = m.complete
      ? (m.hardest_boss ? `${m.hardest_boss.boss_label} (${m.hardest_boss.expected_resets}r)` : '—')
      : `<span style="color:#ff9c7a;font-weight:700">Fails @ ${esc(m.failure?.boss_label ?? '?')}</span>`;
    const ci = m.score_interval_95 ? `${m.score_interval_95[0]}–${m.score_interval_95[1]}` : '—';
    const inv = m.inventory ?? {};
    return `
      <tr data-dex="${m.dex}">
        <td><strong>#${m.rank}</strong></td>
        <td>#${String(m.dex).padStart(3, '0')}</td>
        <td><img class="mini-sprite" src="${spriteUrl(m.dex)}" alt="" loading="lazy"/><strong>${esc(m.name)}</strong></td>
        <td>${m.types.map(t => `<span class="type-pill t-${t}">${t}</span>`).join('')}</td>
        <td>${m.base_stats.bst}</td>
        <td><span class="tier-chip tier-${m.tier}">${m.tier}</span></td>
        <td style="font-weight:900;color:${m.complete ? 'var(--gold)' : '#ff9c7a'}">${m.complete ? m.expected_score.toFixed(2) : '0.00'}</td>
        <td>${ci}</td>
        <td>${m.score_ceiling ?? '—'}</td>
        <td>${inv.ordinary_tm_lessons ?? 0} / ${inv.broken_tm_lessons ?? 0} / ${inv.hm_lessons ?? 0}</td>
        <td>${m.complete ? m.expected_resets : '—'}</td>
        <td>${m.bosses_cleared}/13</td>
        <td>Lv ${m.final_level ?? '?'}</td>
        <td>${wall}</td>
        <td style="color:var(--muted);font-size:11px">${m.reused ? 'Disk Sim' : 'All-151 Sim'}</td>
      </tr>
    `;
  }).join('');

  document.getElementById('view-table').innerHTML = `
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th data-sort="rank">Rank${arrow('rank')}</th>
            <th data-sort="dex">Dex${arrow('dex')}</th>
            <th data-sort="name">Pokémon${arrow('name')}</th>
            <th>Types</th>
            <th data-sort="bst">BST${arrow('bst')}</th>
            <th>Tier</th>
            <th data-sort="score">Score${arrow('score')}</th>
            <th>95% CI</th>
            <th data-sort="ceiling">Ceil${arrow('ceiling')}</th>
            <th title="Ordinary / Broken / HM">TMs (O/B/H)</th>
            <th data-sort="resets">Resets${arrow('resets')}</th>
            <th data-sort="cleared">Bosses${arrow('cleared')}</th>
            <th data-sort="level">Final Lv${arrow('level')}</th>
            <th>Hardest / Failing Wall</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

function renderBrunoExplorer(list) {
  const brunos = list.filter(m => !m.complete);
  if (!brunos.length) {
    document.getElementById('view-bruno').innerHTML = '<p style="color:var(--muted);padding:24px;">No Bruno-tier Pokémon in the current filter.</p>';
    return;
  }
  const groups = new Map();
  for (const m of brunos) {
    const b = m.failure?.boss ?? 'unknown';
    if (!groups.has(b)) groups.set(b, []);
    groups.get(b).push(m);
  }
  const orderedKeys = [...groups.keys()].sort((a, b) => {
    const ia = BOSS_ORDER.indexOf(a), ib = BOSS_ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  const html = orderedKeys.map(boss => {
    const mons = groups.get(boss).sort((a, b) => (b.bosses_cleared - a.bosses_cleared) || ((b.failure?.win_rate ?? 0) - (a.failure?.win_rate ?? 0)));
    const cards = mons.map(m => {
      const f = m.failure ?? {};
      const killer = f.primary_killer ? `${f.primary_killer.species} (Lv ${f.primary_killer.level}, ${Math.round(f.primary_killer.share * 100)}% of losses)` : '—';
      const wrPct = ((f.win_rate ?? 0) * 100).toFixed(2);
      return `
        <div class="bruno-card" data-dex="${m.dex}">
          <img src="${spriteUrl(m.dex)}" alt="${esc(m.name)}" loading="lazy" />
          <div class="bruno-card-body">
            <div class="bruno-card-title">
              <span>#${String(m.dex).padStart(3, '0')} ${esc(m.name)}</span>
              <span style="color:var(--cyan);font-size:12px">${m.bosses_cleared}/13 cleared</span>
            </div>
            <div>${m.types.map(t => `<span class="type-pill t-${t}">${t}</span>`).join('')} <span style="color:var(--muted);font-size:11px">BST ${m.base_stats.bst} · Lv ${f.prep_level ?? m.final_level}</span></div>
            <div class="bruno-card-reason">${esc(f.reason ?? 'Score dropped to 0')}</div>
            <div class="bruno-card-sub">
              <strong>Wall Win Rate:</strong> ${f.wins ?? 0}/${(f.trials ?? 10000).toLocaleString()} (${wrPct}%) ·
              <strong>Top Killer:</strong> ${esc(killer)}
            </div>
            <div class="bruno-card-sub"><strong>Moves:</strong> ${esc((f.entry_moves ?? m.final_moves).join(', '))}</div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="bruno-group">
        <div class="bruno-group-head">
          <h3>Wall: ${esc(BOSS_LABELS[boss] ?? boss)}</h3>
          <span class="tier-chip tier-Bruno">${mons.length} Pokémon stopped here</span>
        </div>
        <div class="bruno-grid">${cards}</div>
      </div>
    `;
  }).join('');

  document.getElementById('view-bruno').innerHTML = html;
}

function buildScoreProgressionSvg(m) {
  const pts = [{ label: 'Start', score: m.score_ceiling ?? 100, failed: false }];
  for (const r of (m.route ?? [])) {
    pts.push({ label: r.boss_label, score: Math.max(0, r.running_score ?? 0), failed: Boolean(r.failed_here) });
  }
  const W = 720, H = 145, padL = 36, padR = 16, padT = 16, padB = 34;
  const innerW = W - padL - padR, innerH = H - padT - padB;
  const px = i => padL + (i / Math.max(1, pts.length - 1)) * innerW;
  const py = v => padT + innerH - (Math.max(0, Math.min(100, v)) / 100) * innerH;
  const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${px(i).toFixed(1)},${py(p.score).toFixed(1)}`).join(' ');
  const dots = pts.map((p, i) => `
    <circle cx="${px(i).toFixed(1)}" cy="${py(p.score).toFixed(1)}" r="${p.failed ? 5 : 3.5}" fill="${p.failed ? '#ff5d73' : '#ffd447'}" stroke="#071124" stroke-width="1"></circle>
    <text x="${px(i).toFixed(1)}" y="${H - 14}" text-anchor="middle" fill="${p.failed ? '#ff9c7a' : '#9db6d8'}" font-size="9">${esc(p.label.slice(0, 6))}</text>
  `).join('');
  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;background:rgba(7,17,36,0.55);border:1px solid var(--border);border-radius:10px;">
      ${[0, 50, 100].map(v => `<line x1="${padL}" y1="${py(v)}" x2="${W - padR}" y2="${py(v)}" stroke="rgba(255,255,255,0.1)"/><text x="${padL - 5}" y="${py(v) + 3}" text-anchor="end" fill="#9db6d8" font-size="9">${v}</text>`).join('')}
      <path d="${pathD}" fill="none" stroke="#5ce8ff" stroke-width="2.2" />
      ${dots}
    </svg>
  `;
}

function openDetail(dex) {
  const m = DATA.pokemon.find(x => x.dex === Number(dex));
  if (!m) return;
  const bs = m.base_stats;
  const inv = m.inventory ?? {};
  const statsList = [
    ['HP', bs.hp], ['Atk', bs.attack], ['Def', bs.defense], ['Spd', bs.speed], ['Spc', bs.special],
  ];
  const failureHtml = !m.complete && m.failure ? `
    <div class="failure-callout">
      <h3>Run Cancelled — Bruno Tier (${m.bosses_cleared}/13 Bosses Cleared)</h3>
      <p><strong>Stopped at:</strong> Boss #${m.failure.order} (${esc(m.failure.boss_label)}) · <strong>Reason:</strong> ${esc(m.failure.reason)}</p>
      <p><strong>Score before wall:</strong> ${m.failure.score_before_boss ?? '—'} · <strong>Wall Win Rate:</strong> ${m.failure.wins}/${(m.failure.trials ?? 10000).toLocaleString()} (${((m.failure.win_rate ?? 0) * 100).toFixed(2)}%)</p>
      ${m.failure.primary_killer ? `<p><strong>Primary Killer:</strong> ${esc(m.failure.primary_killer.species)} Lv ${m.failure.primary_killer.level} (${m.failure.primary_killer.losses.toLocaleString()} losses · ${Math.round(m.failure.primary_killer.share * 100)}% of failures)</p>` : ''}
    </div>
  ` : '';

  const routeRows = (m.route ?? []).map(r => {
    const killers = (r.top_killers ?? []).map(k => `${k.species} (${k.losses})`).join(', ') || '—';
    return `
      <tr class="${r.failed_here ? 'row-failed' : ''}">
        <td>${r.order}</td>
        <td><strong>${esc(r.boss_label)}</strong>${r.failed_here ? ' <span style="color:#ff5d73;font-weight:900">✕ STOP</span>' : ''}</td>
        <td>${r.in_level}→${r.prep_level}→${r.out_level}</td>
        <td>${r.wins.toLocaleString()}/${r.trials.toLocaleString()} <span style="color:var(--muted)">(${(r.win_rate * 100).toFixed(1)}%)</span></td>
        <td>${r.expected_resets == null ? '∞' : r.expected_resets.toFixed(1)}</td>
        <td style="font-weight:800;color:${r.failed_here ? '#ff5d73' : 'var(--gold)'}">${r.running_score.toFixed(2)}</td>
        <td>${(r.entry_moves ?? []).map(mv => `<span class="move-chip">${esc(mv)}</span>`).join('')}</td>
        <td style="max-width:210px;white-space:normal">${esc(r.operations_text)}</td>
        <td style="max-width:220px;white-space:normal;color:var(--muted)">${esc(r.policy_summary)}</td>
        <td style="color:var(--muted)">${esc(killers)}</td>
      </tr>
    `;
  }).join('');

  document.getElementById('detail-content').innerHTML = `
    <div class="detail-header">
      <img class="detail-art" src="${artUrl(m.dex)}" onerror="this.src='${spriteUrl(m.dex)}'" alt="${esc(m.name)}" />
      <div class="detail-title-col">
        <h2 id="detail-title">
          #${String(m.dex).padStart(3, '0')} ${esc(m.name)}
          <span class="tier-chip tier-${m.tier}">${m.tier} Tier</span>
          <span style="font-size:15px;color:var(--muted)">Rank #${m.rank}</span>
        </h2>
        <div>${m.types.map(t => `<span class="type-pill t-${t}">${t}</span>`).join('')}</div>
        <div class="detail-sub">
          Growth: <strong>${esc(m.growth_name)}</strong> · BST: <strong>${bs.bst}</strong> ·
          Champion: <strong>${esc(m.champion_team)}</strong> ·
          Source: <strong>${esc(m.source_label)}</strong>
        </div>
      </div>
    </div>

    <div class="stat-bars">
      ${statsList.map(([lbl, v]) => `
        <div class="stat-bar-item">
          <div style="display:flex;justify-content:space-between"><span>${lbl}</span><strong>${v}</strong></div>
          <div class="stat-bar-track"><div class="stat-bar-fill" style="width:${Math.min(100, (v / 160) * 100)}%"></div></div>
        </div>
      `).join('')}
    </div>

    <div class="detail-metrics">
      <div class="metric-box">
        <div class="ml">Expected Score</div>
        <div class="mv" style="color:${m.complete ? 'var(--gold)' : '#ff9c7a'}">${m.complete ? m.expected_score.toFixed(2) : '0.00 (Bruno)'}</div>
        <div class="ms">${m.score_interval_95 ? `95% CI: ${m.score_interval_95[0]}–${m.score_interval_95[1]} (SD ${m.score_standard_deviation})` : `${m.bosses_cleared}/13 cleared`}</div>
      </div>
      <div class="metric-box">
        <div class="ml">Expected Resets</div>
        <div class="mv">${m.complete ? m.expected_resets : 'Cancelled'}</div>
        <div class="ms">${m.reset_interval_95 ? `95% CI: ${m.reset_interval_95[0]}–${m.reset_interval_95[1]} resets` : 'Score dropped ≤ 0'}</div>
      </div>
      <div class="metric-box">
        <div class="ml">Score Ceiling</div>
        <div class="mv">${m.score_ceiling ?? '—'}</div>
        <div class="ms">${inv.ordinary_tm_lessons ?? 0} Ord TM · ${inv.broken_tm_lessons ?? 0} Broken · ${inv.hm_lessons ?? 0} HM</div>
      </div>
      <div class="metric-box">
        <div class="ml">Resources &amp; Level</div>
        <div class="mv">Lv ${m.final_level ?? '?'}</div>
        <div class="ms">${inv.candies_used ?? 0}/12 Candies · ${inv.pp_ups_used ?? 0}/4 PP Ups</div>
      </div>
    </div>

    ${failureHtml}

    <div style="margin-bottom:14px">
      <div style="font-size:12px;font-weight:700;color:var(--cyan);margin-bottom:6px">Running Score Progression</div>
      ${buildScoreProgressionSvg(m)}
    </div>

    <div class="route-wrap">
      <table class="route-table">
        <thead>
          <tr>
            <th>#</th><th>Boss</th><th>Level</th><th>Wins / Trials</th><th>Resets</th><th>Score</th>
            <th>Entry Moves</th><th>Prep &amp; Learning</th><th>Battle Strategy</th><th>Top Losses</th>
          </tr>
        </thead>
        <tbody>${routeRows}</tbody>
      </table>
    </div>
  `;

  document.getElementById('detail-backdrop').classList.remove('hidden');
}

function closeDetail() {
  document.getElementById('detail-backdrop').classList.add('hidden');
}

function exportCsv(list) {
  const cols = ['Rank','Dex','Name','Types','BST','Tier','Complete','ExpectedScore','ScoreCI95','Ceiling','OrdTMs','BrokenTMs','HMs','ExpectedResets','BossesCleared','FinalLevel','HardestOrWall','Source'];
  const lines = [cols.join(',')];
  for (const m of list) {
    const inv = m.inventory ?? {};
    const wall = m.complete ? (m.hardest_boss?.boss_label ?? '') : `FAILED:${m.failure?.boss_label ?? ''}`;
    const row = [
      m.rank, m.dex, `"${m.name}"`, `"${m.types.join('/')}"`, m.base_stats.bst, m.tier, m.complete,
      m.expected_score, m.score_interval_95 ? `"${m.score_interval_95[0]}-${m.score_interval_95[1]}"` : '',
      m.score_ceiling ?? '', inv.ordinary_tm_lessons ?? 0, inv.broken_tm_lessons ?? 0, inv.hm_lessons ?? 0,
      m.expected_resets ?? '', m.bosses_cleared, m.final_level ?? '', `"${wall}"`, `"${m.source_label}"`,
    ];
    lines.push(row.join(','));
  }
  const blob = new Blob([lines.join('\n')], {type: 'text/csv;charset=utf-8;'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'gen1-umb-all-151-fast-sims.csv';
  a.click();
}

function renderActiveView() {
  const list = getFilteredPokemon();
  document.getElementById('filter-status').textContent =
    `Showing ${list.length} of ${DATA.pokemon.length} Pokémon (${list.filter(m => m.complete).length} complete · ${list.filter(m => !m.complete).length} Bruno tier). Click any Pokémon to inspect its full route.`;

  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(`view-${ACTIVE_TAB}`).classList.add('active');

  if (ACTIVE_TAB === 'tierlist') renderTierList(list);
  else if (ACTIVE_TAB === 'charts') renderCharts(list);
  else if (ACTIVE_TAB === 'table') renderTable(list);
  else if (ACTIVE_TAB === 'bruno') renderBrunoExplorer(list);
}

async function init() {
  const res = await fetch('./data/all151.json');
  DATA = await res.json();

  // Populate Type filter
  const types = [...new Set(DATA.pokemon.flatMap(m => m.types))].sort();
  const typeSel = document.getElementById('type-filter');
  for (const t of types) {
    const opt = document.createElement('option');
    opt.value = t; opt.textContent = t;
    typeSel.appendChild(opt);
  }

  document.getElementById('footer-meta').textContent =
    `Dataset built ${new Date(DATA.summary.generated_utc).toLocaleString()} · ${DATA.summary.total}/151 Pokémon`;

  renderKPIs();
  renderActiveView();

  // Tab switching
  document.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      ACTIVE_TAB = btn.dataset.tab;
      renderActiveView();
    });
  });

  // Filters
  ['search-input', 'type-filter', 'tier-filter', 'source-filter'].forEach(id => {
    document.getElementById(id).addEventListener('input', renderActiveView);
    document.getElementById(id).addEventListener('change', renderActiveView);
  });
  document.getElementById('reset-filters').addEventListener('click', () => {
    document.getElementById('search-input').value = '';
    document.getElementById('type-filter').value = '';
    document.getElementById('tier-filter').value = '';
    document.getElementById('source-filter').value = '';
    renderActiveView();
  });
  document.getElementById('export-csv').addEventListener('click', () => exportCsv(getFilteredPokemon()));

  // Delegated click handlers (cards, table rows, scatter dots, sort headers, tier bars)
  document.addEventListener('click', e => {
    const dexEl = e.target.closest('[data-dex]');
    if (dexEl) { openDetail(dexEl.dataset.dex); return; }
    const sortEl = e.target.closest('th[data-sort]');
    if (sortEl) {
      const col = sortEl.dataset.sort;
      if (SORT_COL === col) SORT_DIR *= -1;
      else { SORT_COL = col; SORT_DIR = (col === 'score' || col === 'bst' || col === 'cleared' || col === 'ceiling') ? -1 : 1; }
      renderTable(getFilteredPokemon());
      return;
    }
    const tierClick = e.target.closest('[data-tier-click]');
    if (tierClick) {
      document.getElementById('tier-filter').value = tierClick.dataset.tierClick;
      ACTIVE_TAB = 'tierlist';
      document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === 'tierlist'));
      renderActiveView();
    }
  });

  // Scatter tooltip
  const tip = document.getElementById('chart-tooltip');
  document.addEventListener('mousemove', e => {
    const dot = e.target.closest('.scatter-dot');
    if (!dot) { tip.classList.add('hidden'); return; }
    const m = DATA.pokemon.find(x => x.dex === Number(dot.dataset.dex));
    if (!m) return;
    tip.innerHTML = `<strong>#${String(m.dex).padStart(3,'0')} ${esc(m.name)}</strong> (${m.tier})<br/>`
      + (m.complete ? `Score: <strong>${m.expected_score.toFixed(2)}</strong> · ${m.expected_resets} resets` : `Bruno Tier · Fails @ ${esc(m.failure?.boss_label ?? '?')} (${m.bosses_cleared}/13)`)
      + `<br/>BST: ${m.base_stats.bst} · ${m.types.join('/')}`;
    tip.style.left = `${Math.min(window.innerWidth - 250, e.clientX + 14)}px`;
    tip.style.top = `${Math.min(window.innerHeight - 100, e.clientY + 14)}px`;
    tip.classList.remove('hidden');
  });

  // Modal close
  document.getElementById('detail-close').addEventListener('click', closeDetail);
  document.getElementById('detail-backdrop').addEventListener('click', e => {
    if (e.target.id === 'detail-backdrop') closeDetail();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDetail(); });
}

init().catch(err => {
  document.getElementById('footer-meta').textContent = 'Error loading data: ' + err.message;
});
