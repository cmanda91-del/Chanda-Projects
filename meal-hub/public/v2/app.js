/* OHNEZ MEAL Hub v2 — single-page front end for the existing Hub API (same origin, no build step). */
'use strict';
(function () {
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => typeof v === 'number' && isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && isFinite(+v) ? +v : null);
const YEAR = 2026;
const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const RESULTS = ['Goal', 'Result 1', 'Result 2', 'Result 3', 'Result 4'];
const RESULT_NAMES = { 'Goal': 'Reduced maternal, neonatal and child mortality and malnutrition', 'Result 1': 'Equitable access to and availability of quality MNCHN services', 'Result 2': 'Demand and social norms for MNCHN & appropriate case management', 'Result 3': 'Local institutions: health information & learning systems', 'Result 4': 'Access to and consumption of diverse, nutritious foods' };
const FACILITIES = [
  ['Lumezi Mission Hospital', -12.5413444, 33.0367806], ['Zumwanda Rural Health Centre', -12.4258818, 33.0511107], ['Kazembe Rural Health Centre', -12.1752009, 32.5635009],
  ['Chanyalubwe Health Post', -12.4329872, 32.9177886], ['Kapongolo Health Post', -12.4825154, 32.9631], ['Kazonde Health Post', null, null], ['Sikatengwa Health Post', null, null]];
const STOP = ['5.1', '5.2', '5.3', '5.4', '6.2', '6.3'];
const FRM_CATS = { '0': 'Request for information', '1': 'Request for assistance', '2': 'Positive feedback', '3': 'Suggestion', '4': 'Minor dissatisfaction', '5.1': 'Safeguarding (STOP)', '5.2': 'Fraud / corruption (STOP)', '5.3': 'Serious misconduct (STOP)', '5.4': 'Security (STOP)', '6.1': 'Programme quality concern', '6.2': 'Sensitive data breach (STOP)', '6.3': 'Compliance (STOP)' };
const COLLS = ['indicators', 'actions', 'trainings', 'staff', 'notifications', 'checklists', 'benchmarks', 'calendar', 'activities', 'frm', 'evidence', 'uploads', 'sources', 'visualizations', 'datavalues', 'dqa', 'sqa', 'evals', 'learning'];

/* ---------------- API ---------------- */
const TOKEN_KEY = 'hub_token';
const token = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } };
async function api(method, url, body, raw) {
  const h = {}; const t = token(); if (t) h.Authorization = 'Bearer ' + t;
  if (body !== undefined && !raw) h['Content-Type'] = 'application/json';
  if (raw && raw.type) h['Content-Type'] = raw.type;
  const r = await fetch(url, { method, credentials: 'same-origin', headers: h, body: raw ? raw.body : body !== undefined ? JSON.stringify(body) : undefined });
  if (r.status === 401 && !url.endsWith('/api/login')) { signedOut(); throw new Error('Signed out'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
  return j;
}
const qColl = coll => api('POST', '/api/query', { coll }).then(j => j.docs.map(d => Object.assign({ id: d.id }, d.data)));
const getDoc = path => api('GET', '/api/doc?path=' + encodeURIComponent(path));
const putDoc = (path, data) => api('PUT', '/api/doc', { path, data });
const patchDoc = (path, data) => api('PATCH', '/api/doc', { path, data });
const delDoc = path => api('DELETE', '/api/doc?path=' + encodeURIComponent(path));

/* ---------------- state ---------------- */
const S = { user: null, projects: [], pid: null, proj: null, cfg: { green: 0.9, amber: 0.7 }, d: {}, hn: [], loaded: false, at: null, live: false, page: 'dashboard', ui: {} };
const cp = c => S.proj && S.proj.root ? S.proj.root + '/' + c : c;
const dp = (c, id) => cp(c) + '/' + id;
const canWrite = () => S.user && (S.user.role === 'admin' || S.user.role === 'editor');
const isAdmin = () => S.user && S.user.role === 'admin';
const hidden = () => Array.isArray(S.cfg.hiddenResults) ? S.cfg.hiddenResults : [];
const IND = () => deriveLinked(S.d.indicators || []).filter(i => !hidden().includes(i.result));
/* linked indicators, calculated live exactly as in the classic Hub */
const OUTSIDE_PROJECT = ['Eastern PHO', 'Ministry of Health'];
function trainingStats() { const firstMonth = {}, ch = {};
  for (const t of S.d.trainings || []) { if (t.type !== 'Clinical training') continue; const mo = num(t.month);
    for (const p of t.participants || []) { if (!p.pid || OUTSIDE_PROJECT.includes(p.facility)) continue; if (mo && (!firstMonth[p.pid] || mo < firstMonth[p.pid])) firstMonth[p.pid] = mo; if (!mo && !(p.pid in firstMonth)) firstMonth[p.pid] = 0; }
    if (mo) for (const p of t.participants || []) for (const sc of p.scores || []) if (typeof sc.pre === 'number' && typeof sc.post === 'number') (ch[mo] = ch[mo] || []).push((sc.post - sc.pre) * 100); }
  return { firstMonth, ch }; }
function deriveLinked(raw) {
  const by = Object.fromEntries(raw.map(i => [i.code, i])), pm = latestDueMonth();
  return raw.map(i => { if (!i.link) return i; const o = Object.assign({}, i), A = {}, N = {}, D = {};
    if (i.link === 'g05') { const y = by['R2-13'], r = by['R2-15'], s2 = by['R1-27']; if (!(y && r && s2)) return i;
      for (let m = 1; m <= 12; m++) { const a = num((y.actuals || {})[m]), b = num((r.actuals || {})[m]), dd = num((s2.actuals || {})[m]); N[m] = a !== null && b !== null ? a + b : null; D[m] = dd; A[m] = N[m] !== null && dd ? N[m] / dd : null; }
      return Object.assign(o, { num: N, den: D, actuals: A, _derived: 'Calculated live: (MUAC yellow R2-13 + MUAC red R2-15) ÷ children screened with MUAC R1-27' }); }
    if (i.link === 'trainedHCW') { const { firstMonth } = trainingStats(), vals = Object.values(firstMonth), last = Math.max(pm, ...vals, 0);
      for (let m = 1; m <= 12; m++) A[m] = m <= last ? vals.filter(v => v === m).length : null;
      const und = vals.filter(v => v === 0).length; return Object.assign(o, { actuals: A, _derived: 'Calculated live from the Trainings Tracker: unique health workers in clinical trainings, counted once in the month of their first training' + (und ? ` · ${und} in undated trainings not yet counted` : '') }); }
    if (i.link === 'prepostChange') { const { ch } = trainingStats(); for (let m = 1; m <= 12; m++) A[m] = ch[m] && ch[m].length ? ch[m].reduce((a, b) => a + b, 0) / ch[m].length : null;
      const all = [].concat(...Object.values(ch)); return Object.assign(o, { actuals: A, _cur: all.length ? all.reduce((a, b) => a + b, 0) / all.length : undefined, _n: all.length, _derived: `Calculated live from the Trainings Tracker: average post-test minus pre-test score (percentage points) across ${all.length} participant scores with both pre and post` }); }
    return i; }); }

function sorters(c) {
  const o = (a, b) => (num(a.order) ?? 99) - (num(b.order) ?? 99), n = (a, b) => (num(a.n) ?? 0) - (num(b.n) ?? 0);
  return { staff: o, trainings: o, indicators: (a, b) => RESULTS.indexOf(a.result) - RESULTS.indexOf(b.result) || o(a, b), benchmarks: n, calendar: n, activities: n, evidence: n,
    notifications: (a, b) => String(b.at || '').localeCompare(String(a.at || '')), uploads: (a, b) => String(b.at || '').localeCompare(String(a.at || '')) }[c];
}
async function loadColl(c) { const docs = await qColl(cp(c)); const f = sorters(c); if (f) docs.sort(f); S.d[c] = docs; }
async function loadAll() {
  S.projects = (await qColl('projects')).sort((a, b) => (a.order || 0) - (b.order || 0));
  let pid = null; try { pid = localStorage.getItem('hub_pid'); } catch (e) {}
  S.proj = S.projects.find(p => p.id === pid) || S.projects[0] || { id: '', name: 'OHNEZ', root: '' };
  S.pid = S.proj.id;
  await Promise.all(COLLS.map(loadColl).concat([qColl('hnfrm').then(x => { S.hn = x; }).catch(() => { S.hn = []; }),
    getDoc(dp('meta', 'config')).then(c => { S.cfg = Object.assign({ green: 0.9, amber: 0.7 }, c.exists ? c.data : {}); }).catch(() => {})]));
  S.loaded = true; S.at = new Date();
}
let es = null, pending = new Set(), timer = null;
function startLive() {
  if (es) es.close();
  es = new EventSource('/api/events' + (token() ? '?access_token=' + encodeURIComponent(token()) : ''), { withCredentials: true });
  es.onopen = () => { S.live = true; paintLive(); };
  es.onmessage = e => { let paths; try { paths = JSON.parse(e.data); } catch (_) { return; } paths.forEach(p => pending.add(p)); clearTimeout(timer); timer = setTimeout(applyChanges, 400); };
  es.onerror = () => { S.live = false; paintLive(); es.close(); setTimeout(startLive, 4000); };
}
async function applyChanges() {
  if (CLASSIC[S.page]) { S.at = new Date(); paintLive(); return; } // keep pending; applied when leaving the embedded page
  const ps = [...pending]; pending.clear(); if (S.ui.editing) { ps.forEach(p => pending.add(p)); timer = setTimeout(applyChanges, 1500); return; }
  const jobs = new Set();
  for (const p of ps) {
    if (p === '*') { await loadAll(); render(); return; }
    if (p.startsWith('hnfrm/')) jobs.add('hnfrm');
    else if (p.startsWith('projects/') && !(S.proj.root && p.startsWith(S.proj.root + '/'))) jobs.add('projects');
    for (const c of COLLS) if (p.startsWith(cp(c) + '/') && p.split('/').length === cp(c).split('/').length + 1) jobs.add(c);
    if (p === dp('meta', 'config')) jobs.add('cfg');
  }
  await Promise.all([...jobs].map(j => j === 'hnfrm' ? qColl('hnfrm').then(x => { S.hn = x; }) : j === 'projects' ? qColl('projects').then(x => { S.projects = x; }) :
    j === 'cfg' ? getDoc(dp('meta', 'config')).then(c => { S.cfg = Object.assign({ green: 0.9, amber: 0.7 }, c.exists ? c.data : {}); }) : loadColl(j))).catch(() => {});
  if (jobs.size) { S.at = new Date(); render(); }
}
setInterval(paintLive, 30000);
function paintLive() { const el = $('#live'); if (!el) return; const ago = S.at ? Math.max(0, Math.round((Date.now() - S.at) / 60000)) : null; el.innerHTML = `<span class="dot ${S.live ? '' : 'off'}"></span>${S.live ? 'Live' : 'Offline'} · updated ${ago === null ? '–' : ago < 1 ? 'just now' : ago + ' min ago'}`; }

/* ---------------- indicator maths (ported from the classic Hub) ---------------- */
function latestDueMonth() { const t = new Date(), y = t.getFullYear(), m = t.getMonth(); const ld = t.getDate() > 15 ? new Date(y, m - 1, 1) : new Date(y, m - 2, 1); return ld.getFullYear() === YEAR ? ld.getMonth() + 1 : ld.getFullYear() > YEAR ? 12 : 0; }
const isLimit = i => i.direction === 'decrease' && /death|still ?birth|low birth ?weight|2,?500 ?g|muac.*\((yellow|red)\)/i.test(i.name || '');
function ndPairs(i) { if (i.unit !== 'percent' || !i.num || !i.den) return null; const o = []; for (let m = 1; m <= 12; m++) { const n = num(i.num[m]), d = num(i.den[m]); if (n !== null && d) o.push([m, n, d]); } return o.length ? o : null; }
function calc(i) {
  const cfg = S.cfg, a = i.actuals || {}; let vals = []; const nd = ndPairs(i);
  if (nd) vals = nd.map(([m, n, d]) => [m, n / d]); else for (let m = 1; m <= 12; m++) { const v = num(a[m]); if (v !== null) vals.push([m, v]); }
  const r = { vals, last: vals.length ? vals[vals.length - 1][0] : 0, cur: null, ach: null, pctAnnual: null, status: 'nodata', label: 'Awaiting data' };
  const t = num(i.target), b = num(i.baseline), red = i.direction === 'decrease' ? 'Above target' : 'Below target';
  if (nd) { r.cur = nd.reduce((s, x) => s + x[1], 0) / nd.reduce((s, x) => s + x[2], 0); }
  else if (vals.length) { r.cur = i.agg === 'sum' ? vals.reduce((s, x) => s + x[1], 0) : i.agg === 'latest' || i.agg === 'last' ? vals[vals.length - 1][1] : vals.reduce((s, x) => s + x[1], 0) / vals.length; }
  if (i._cur !== undefined) r.cur = i._cur;
  if (Array.isArray(i.parts) && i.parts.length) { const pv = i.parts.filter(p => num(p.value) !== null); if (pv.length && i.partsAgg !== 'prepost') { r.cur = pv.reduce((s, p) => s + num(p.value), 0) / (i.partsAgg === 'sum' ? 1 : pv.length); r.partsAvg = true; } }
  if (num(i.curOverride) !== null) { r.cur = num(i.curOverride); r.partsAvg = false; }
  if (i.freq === 'survey') { r.status = 'survey'; r.label = 'Baseline / endline'; if (r.cur !== null && t) r.pctAnnual = r.cur / t; return r; }
  if (t === null || (t === 0 && (b === null || b === 0))) { r.status = 'notarget'; r.label = 'No target set'; return r; }
  const grade = x => x >= cfg.green ? ['good', 'On track'] : x >= cfg.amber ? ['warn', 'Needs attention'] : ['bad', red];
  if (r.partsAvg) { r.ach = i.direction === 'decrease' ? (r.cur === 0 ? 2 : t / r.cur) : r.cur / t; r.pctAnnual = r.cur / t; [r.status, r.label] = grade(r.ach); return r; }
  if (!vals.length && r.cur === null) return r;
  const span = Math.max(r.last, latestDueMonth()) || 1;
  if (isLimit(i)) { r.limit = true; r.ach = r.cur / t; r.pctAnnual = r.cur / t; const ceil = (b !== null && b > t) ? b : t / cfg.amber;
    if (r.cur <= t) { r.status = 'good'; r.label = 'Low'; } else if (r.cur <= ceil) { r.status = 'warn'; r.label = 'Moderate'; } else { r.status = 'bad'; r.label = 'High'; } return r; }
  if (i.agg === 'sum') {
    if (i.direction === 'decrease') { r.proj = r.cur / span * 12; r.ach = r.proj === 0 ? 2 : t / r.proj; r.pctAnnual = r.cur / t; }
    else { const share = i.freq === 'quarterly' ? Math.floor(span / 3) / 4 : span / 12; r.exp = t * share; r.pctAnnual = r.cur / t;
      if (!r.exp) { if (r.cur > 0) { r.status = 'good'; r.label = 'On track'; } else r.label = 'First quarter not yet due'; return r; } r.ach = r.cur / r.exp; }
  } else { r.ach = i.direction === 'decrease' ? (r.cur === 0 ? 2 : t / r.cur) : r.cur / t; r.pctAnnual = r.cur / t; }
  if (i.direction === 'decrease') { const v = r.proj !== undefined ? r.proj : r.cur, ceil = (b !== null && b > t) ? b : t / cfg.amber;
    if (v <= t) { r.status = 'good'; r.label = 'On track'; } else if (v <= ceil) { r.status = 'warn'; r.label = 'Needs attention'; } else { r.status = 'bad'; r.label = red; } return r; }
  [r.status, r.label] = grade(r.ach); return r;
}
function fmt(i, v) { if (v === null || v === undefined || v === '') return '–'; if (i.unit === 'percent') return (v * 100).toFixed(1) + '%'; if (i.link === 'prepostChange') return (v > 0 ? '+' : '') + (+v).toFixed(1) + ' pts'; return (+v).toLocaleString('en-GB', { maximumFractionDigits: 1 }); }
const pct = v => v === null || v === undefined || !isFinite(v) ? '–' : Math.round(v * 100) + '%';
const TONE = { good: 'g', warn: 'a', bad: 'r' };
const COLOR = { good: '#2E7D32', warn: '#F9A825', bad: '#C62828', nodata: '#9AA3AE', notarget: '#C5CBD3', survey: '#7E57C2' };
const chip = (st, label) => `<span class="chip ${TONE[st] || ''}">${esc(label)}</span>`;
const bar = (v, st) => `<div class="bar"><span style="width:${Math.max(0, Math.min(100, (v || 0) * 100))}%;background:${COLOR[st] || COLOR.nodata}"></span></div>`;
function cumul(i) { const r = calc(i), out = []; let s = 0, n = 0; for (let m = 1; m <= 12; m++) { const v = num((i.actuals || {})[m]); if (v !== null) { s += v; n++; } out.push(r.vals.length && m <= r.last ? (i.agg === 'sum' ? s : n ? s / n : null) : null); } return out; }

/* ---------------- helpers ---------------- */
const today = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };
const pdate = s => { if (!s) return null; const d = new Date(String(s).slice(0, 10)); return isNaN(d) ? null : d; };
const fdate = s => { const d = pdate(s); return d ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : (s ? esc(s) : '–'); };
const closedStatus = s => /^(closed|done|complete|completed|cancelled|resolved)$/i.test(String(s || ''));
const overdue = a => a.deadline && !closedStatus(a.status) && pdate(a.deadline) && pdate(a.deadline) < today();
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2800); }
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const val = v => v == null ? '' : Array.isArray(v) ? v.map(x => typeof x === 'object' ? JSON.stringify(x) : x).join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v);
const lazy = {};
function loadScript(src) { return lazy[src] || (lazy[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete lazy[src]; no(new Error('Could not load ' + src)); }; document.head.appendChild(s); })); }
function loadCss(href) { if (!$(`link[href="${href}"]`)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); } }
const XLSX_SRC = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
const H2C_SRC = 'https://cdn.jsdelivr.net/npm/html2canvas-pro@1.5.8/dist/html2canvas-pro.min.js';
const JSPDF_SRC = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js';
const LEAFLET = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet';

/* ---------------- exports ---------------- */
const TABLES = {}; // id -> {name, cols:[[key,label]], rows:[{}]}
function regTable(id, name, cols, rows) { TABLES[id] = { name, cols, rows }; }
function aoa(t) { return [t.cols.map(c => c[1])].concat(t.rows.map(r => t.cols.map(c => { const v = r[c[0]]; return typeof v === 'number' ? v : val(v); }))); }
async function exportXlsx(id) { const t = TABLES[id]; if (!t) return; await loadScript(XLSX_SRC); const ws = window.XLSX.utils.aoa_to_sheet(aoa(t)); ws['!cols'] = t.cols.map(() => ({ wch: 18 })); const wb = window.XLSX.utils.book_new(); window.XLSX.utils.book_append_sheet(wb, ws, t.name.slice(0, 31).replace(/[\\/?*[\]:]/g, ' ')); window.XLSX.writeFile(wb, `OHNEZ_${t.name.replace(/\W+/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`); }
function exportCsv(id) { const t = TABLES[id]; if (!t) return; const csv = aoa(t).map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n'); dl(new Blob(['﻿' + csv], { type: 'text/csv' }), `OHNEZ_${t.name.replace(/\W+/g, '_')}.csv`); }
function dl(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
async function exportPdf() {
  toast('Preparing PDF…'); await Promise.all([loadScript(H2C_SRC), loadScript(JSPDF_SRC)]);
  const el = $('.content'); const canvas = await window.html2canvas(el, { scale: 2, backgroundColor: getComputedStyle(document.body).backgroundColor, windowWidth: el.scrollWidth });
  const { jsPDF } = window.jspdf; const pdf = new jsPDF({ orientation: canvas.width > canvas.height ? 'l' : 'p', unit: 'pt', format: 'a4' });
  const pw = pdf.internal.pageSize.getWidth() - 40, ph = pdf.internal.pageSize.getHeight() - 40, ratio = pw / canvas.width, sliceH = Math.floor(ph / ratio);
  for (let y = 0, pg = 0; y < canvas.height; y += sliceH, pg++) {
    const c = document.createElement('canvas'); c.width = canvas.width; c.height = Math.min(sliceH, canvas.height - y); c.getContext('2d').drawImage(canvas, 0, y, c.width, c.height, 0, 0, c.width, c.height);
    if (pg) pdf.addPage(); pdf.addImage(c.toDataURL('image/png'), 'PNG', 20, 20, pw, c.height * ratio);
  }
  pdf.save(`OHNEZ_${S.page}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
const exportBtns = id => `<button class="btn sm" data-act="xlsx" data-id="${id}">⬇ Excel</button><button class="btn sm" data-act="csv" data-id="${id}">⬇ CSV</button>`;

/* ---------------- one-page SMT report (vector PDF, one A4 page, key messages only) ---------------- */
async function smtReport() {
  toast('Building SMT report…'); await loadScript(JSPDF_SRC);
  const { jsPDF } = window.jspdf; const d = new jsPDF({ unit: 'mm', format: 'a4' }); const W = 210, M = 14, CW = W - 2 * M;
  const C = { blue: [25, 118, 210], navy: [31, 59, 87], band: [232, 242, 252], line: [222, 230, 238], ink: [38, 50, 63], mute: [110, 125, 145], good: [46, 125, 50], warn: [224, 160, 0], bad: [198, 40, 40], grey: [170, 178, 188], soft: [246, 249, 252] };
  const fix = s => String(s ?? '').replace(/[–—]/g, '-').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E -ÿ]/g, '');
  const T = (txt, x, y, o = {}) => { d.setFont('helvetica', o.b ? 'bold' : 'normal'); d.setFontSize(o.s || 8.5); d.setTextColor(...(o.c || C.ink)); const lines = o.w ? d.splitTextToSize(fix(txt), o.w).slice(0, o.max || 99) : [fix(txt)]; d.text(lines, x, y, { align: o.a || 'left', lineHeightFactor: 1.25 }); return lines.length; };
  const box = (x, y, w, h, fill, stroke) => { if (fill) d.setFillColor(...fill); if (stroke) d.setDrawColor(...stroke); d.roundedRect(x, y, w, h, 1.6, 1.6, fill && stroke ? 'FD' : fill ? 'F' : 'S'); };
  const sec = (n, title, x, y, w) => { d.setFillColor(...C.blue); d.rect(x, y - 3.6, 1.2, 4.6, 'F'); T(`${n}  ${title}`, x + 3, y, { b: 1, s: 10, c: C.navy }); d.setDrawColor(...C.line); d.line(x, y + 2, x + w, y + 2); return y + 8; };
  const per = S.ui.rper || 'Y', perL = { Q1: 'Q1 (Jan-Mar)', Q2: 'Q2 (Apr-Jun)', Q3: 'Q3 (Jul-Sep)', Q4: 'Q4 (Oct-Dec)', S1: 'Jan-Jun', S2: 'Jul-Dec', Y: 'Year to date' }[per];
  const ind = IND().filter(i => i.freq !== 'survey'), cs = ind.map(i => [i, calc(i)]), k = st => cs.filter(x => x[1].status === st).length;
  const rated = cs.filter(x => ['good', 'warn', 'bad'].includes(x[1].status)).length, onPct = rated ? k('good') / rated : 0;
  const tg = g => (S.d.trainings || []).filter(t => tgroup(t) === g).reduce((s, t) => s + (num(t.participants) ?? (Array.isArray(t.participants) ? t.participants.length : 0) ?? 0), 0);
  const openA = (S.d.actions || []).filter(a => !closedStatus(a.status)), od = openA.filter(overdue).length, fb = S.hn.concat(S.d.frm || []);
  const dqa = (S.d.dqa || []).find(x => x.kind === 'district'), sq = (S.d.sqa || []).filter(x => x.kind !== 'domains' && num(x.average) !== null), sqAvg = sq.length ? sq.reduce((s, x) => s + num(x.average), 0) / sq.length : null;
  const res = RESULTS.filter(r => !hidden().includes(r)).map(r => { const xs = cs.filter(x => x[0].result === r && x[1].ach !== null); return { r, v: xs.length ? xs.reduce((s, x) => s + Math.min(x[1].ach, 1.5), 0) / xs.length : null, n: xs.length, off: cs.filter(x => x[0].result === r && x[1].status === 'bad').length }; });
  const off = cs.filter(x => x[1].status === 'bad').sort((a, b) => (a[1].ach ?? 9) - (b[1].ach ?? 9));
  const weakest = res.filter(x => x.v !== null).sort((a, b) => a.v - b.v)[0];
  // ---- header
  d.setFillColor(...C.band); d.rect(0, 0, W, 27, 'F'); d.setFillColor(...C.blue); d.rect(0, 27, W, 0.9, 'F');
  T('SMT BRIEF', M, 9, { b: 1, s: 8, c: C.blue }); T('OHNEZ MEAL performance summary', M, 16, { b: 1, s: 16, c: C.navy });
  T(`${perL} ${YEAR}  |  data through ${MN[(latestDueMonth() || 1) - 1]} ${YEAR}  |  ${S.proj.location || 'Lumezi District, Eastern Province'}`, M, 22.5, { s: 8, c: C.mute });
  T(new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), W - M, 9, { s: 8, c: C.mute, a: 'right' }); T(S.user.name || S.user.username, W - M, 13.5, { s: 8, c: C.mute, a: 'right' });
  // ---- bottom line
  let y = 34; const msg = `${Math.round(onPct * 100)}% of rated indicators are on track (${k('good')} of ${rated}); ${k('bad')} are off track${weakest ? `, mostly in ${weakest.r} (${Math.round(weakest.v * 100)}% of expected pace)` : ''}. ${od ? od + ' follow-up actions are overdue. ' : ''}${dqa && num(dqa.accuracy) !== null ? `Data accuracy is ${num(dqa.accuracy)}%` + (num(dqa.accuracy) < 90 ? ' and remains the main data-quality gap.' : '.') : ''}`;
  d.setFillColor(...C.soft); d.setDrawColor(...C.line); const ml = d.splitTextToSize(fix(msg), CW - 30); const bh = Math.max(13, 6 + ml.length * 4.3);
  box(M, y, CW, bh, C.soft, C.line); d.setFillColor(...C.blue); d.rect(M, y, 1.4, bh, 'F'); T('Bottom line', M + 5, y + 5.4, { b: 1, s: 9, c: C.blue }); T(msg, M + 27, y + 5.4, { s: 9, w: CW - 30 });
  y += bh + 7;
  // ---- KPI tiles (6)
  const kp = [[Math.round(onPct * 100) + '%', 'indicators on track', onPct >= S.cfg.green ? C.good : onPct >= S.cfg.amber ? C.warn : C.bad], [k('bad'), 'indicators off track', k('bad') ? C.bad : C.good], [(tg('training') + tg('mentorship')).toLocaleString('en-GB'), 'trained + mentored', C.blue],
    [dqa && num(dqa.accuracy) !== null ? num(dqa.accuracy) + '%' : '-', 'data accuracy (RDQA)', dqa && num(dqa.accuracy) >= 90 ? C.good : C.warn], [sqAvg !== null ? sqAvg.toFixed(1) + '/5' : '-', 'service quality (SQA)', sqAvg >= 4 ? C.good : sqAvg >= 3 ? C.warn : C.bad], [`${openA.length} / ${od}`, 'open / overdue actions', od ? C.bad : C.good]];
  const tw = (CW - 5 * 3) / 6; kp.forEach(([v, l, col], j) => { const x = M + j * (tw + 3); box(x, y, tw, 18, [255, 255, 255], C.line); d.setFillColor(...col); d.rect(x, y + 15.8, tw, 2.2, 'F'); T(String(v), x + tw / 2, y + 8, { b: 1, s: 14, c: C.navy, a: 'center' }); T(l, x + tw / 2, y + 12.6, { s: 6.6, c: C.mute, a: 'center', w: tw - 3, max: 1 }); });
  y += 29;
  // ---- 1 | 2 : results (left) and indicators needing attention (right)
  const LW = 78, RX = M + LW + 8, RW = CW - LW - 8; let yl = sec('1', 'Pace by result', M, y, LW), yr = sec('2', 'Indicators needing SMT attention', RX, y, RW);
  res.forEach(x => { T(x.r, M, yl, { b: 1, s: 8.2 }); T(`${x.n} ind.${x.off ? ' | ' + x.off + ' off' : ''}`, M + LW, yl, { s: 7, c: C.mute, a: 'right' }); yl += 2;
    d.setFillColor(236, 241, 246); d.roundedRect(M, yl, LW - 14, 3.6, 1.2, 1.2, 'F');
    if (x.v !== null) { d.setFillColor(...(x.v >= S.cfg.green ? C.good : x.v >= S.cfg.amber ? C.warn : C.bad)); d.roundedRect(M, yl, Math.max(1.5, (LW - 14) * Math.min(x.v, 1.2) / 1.2), 3.6, 1.2, 1.2, 'F'); }
    d.setDrawColor(60, 60, 60); d.setLineDashPattern([0.5, 0.5], 0); d.line(M + (LW - 14) / 1.2, yl - 0.8, M + (LW - 14) / 1.2, yl + 4.4); d.setLineDashPattern([], 0);
    T(x.v === null ? 'n/a' : Math.round(x.v * 100) + '%', M + LW, yl + 3, { b: 1, s: 8.2, a: 'right' }); yl += 10.5; });
  T('Bar = average pace vs expected target to date; dashed line = 100%.', M, yl - 1, { s: 6.4, c: C.mute, w: LW });
  off.slice(0, 7).forEach(([i, c]) => { box(RX, yr - 3.8, RW, 8.6, [255, 255, 255], C.line); d.setFillColor(...C.bad); d.rect(RX, yr - 3.8, 1, 8.6, 'F');
    T(i.code || i.id, RX + 3, yr, { b: 1, s: 7.8, c: C.navy }); T(String(i.name).replace(/^(Number|Percentage|Percent|Proportion|Total number) of /i, '').replace(/^./, m => m.toUpperCase()), RX + 17, yr, { s: 7.8, w: RW - 36, max: 1 }); T(`${fmt(i, c.cur)} vs target ${fmt(i, num(i.target))}`, RX + 17, yr + 3.6, { s: 6.8, c: C.mute });
    T(i.direction === 'decrease' ? 'above limit' : pct(c.ach), RX + RW - 2, yr + 1.6, { b: 1, s: i.direction === 'decrease' ? 8 : 10, c: C.bad, a: 'right' }); if (i.direction !== 'decrease') T('of pace', RX + RW - 2, yr + 4.6, { s: 6, c: C.mute, a: 'right' }); yr += 11.6; });
  if (!off.length) { T('No indicators are off track.', RX, yr, { s: 8.5 }); yr += 6; }
  y = Math.max(yl, yr) + 7;
  // ---- 3 | 4 : achievements and decisions/actions
  yl = sec('3', 'Key achievements', M, y, LW); yr = sec('4', 'Priority follow-up for SMT', RX, y, RW);
  const best = cs.filter(x => x[1].status === 'good' && x[1].pctAnnual !== null).sort((a, b) => (b[1].pctAnnual || 0) - (a[1].pctAnnual || 0)).slice(0, 3);
  const ach = best.map(([i, c]) => `${i.code}: ${String(i.name).replace(/^(Number|Percentage|Percent|Proportion) of /i, '')} - ${fmt(i, c.cur)} (${pct(c.pctAnnual)} of annual target)`);
  ach.push(`${tg('training')} trained, ${tg('mentorship')} mentored, ${tg('meeting')} attended review meetings.`);
  ach.forEach(t => { d.setFillColor(...C.good); d.circle(M + 1, yl - 1.1, 0.9, 'F'); const n = T(t, M + 4, yl, { s: 7.8, w: LW - 4, max: 2 }); yl += n * 3.6 + 3.4; });
  const pa = openA.slice().sort((a, b) => (overdue(b) - overdue(a)) || String(a.deadline || '9').localeCompare(String(b.deadline || '9'))).slice(0, 7);
  pa.slice(0, 5).forEach(a => { const o = overdue(a); d.setFillColor(...(o ? C.bad : C.blue)); d.circle(RX + 1, yr - 1.1, 0.9, 'F'); const n = T(`${a.facility ? a.facility + ': ' : ''}${a.action || a.finding || ''}`, RX + 4, yr, { s: 7.8, w: RW - 26, max: 2 });
    T(a.deadline ? fdate(a.deadline) : 'no date', RX + RW, yr, { s: 6.8, c: o ? C.bad : C.mute, b: o, a: 'right' }); T(String(a.owner || '').slice(0, 26), RX + 4, yr + n * 3.6, { s: 6.4, c: C.mute }); yr += n * 3.6 + 5.6; });
  if (!pa.length) { T('No open actions.', RX, yr, { s: 8.5 }); yr += 6; }
  y = Math.max(yl, yr) + 7;
  // ---- 5 : quality & accountability (full width)
  y = sec('5', 'Quality & accountability', M, y, CW);
  const dims = [['reporting', 'Reporting'], ['completeness', 'Completeness'], ['timeliness', 'Timeliness'], ['accuracy', 'Accuracy']];
  T('Data quality (RDQA, district)', M, y, { b: 1, s: 7.8, c: C.navy }); let yq = y + 4;
  dims.forEach(([kk, l]) => { const v = dqa ? num(dqa[kk]) : null; T(l, M, yq + 2.6, { s: 7.4 }); d.setFillColor(236, 241, 246); d.roundedRect(M + 24, yq, 40, 3.4, 1.1, 1.1, 'F');
    if (v !== null) { d.setFillColor(...(v >= 90 ? C.good : v >= 70 ? C.warn : C.bad)); d.roundedRect(M + 24, yq, Math.max(1.5, 40 * Math.min(v, 100) / 100), 3.4, 1.1, 1.1, 'F'); }
    T(v === null ? '-' : v.toFixed(1) + '%', M + LW, yq + 2.8, { b: 1, s: 7.6, a: 'right' }); yq += 6.4; });
  const bm = S.d.benchmarks || [], q = ['Q4', 'Q3', 'Q2', 'Q1'].find(qq => bm.some(b => (b.ratings || {})[qq])), met = q ? bm.filter(b => /^met$/i.test((b.ratings || {})[q] || '')).length : 0, part = q ? bm.filter(b => /partly/i.test((b.ratings || {})[q] || '')).length : 0;
  const stops = fb.filter(f => STOP.includes(String(f.cat))).length;
  const qt = [[sqAvg !== null ? sqAvg.toFixed(1) + ' / 5' : '-', `Service quality (SQA), ${sq.length} facilities`], [q ? `${met} met | ${part} partly` : '-', `Quality benchmarks${q ? ' ' + q : ''} (of ${bm.length})`], [`${fb.length} | ${fb.filter(f => !f.closed).length} open`, `Feedback cases${stops ? ', ' + stops + ' STOP referred' : ''}`], [`${openA.length} | ${od} overdue`, 'Action tracker items']];
  const qw = (RW - 3) / 2; qt.forEach(([v, l], j) => { const x = RX + (j % 2) * (qw + 3), yy = y - 3.6 + Math.floor(j / 2) * 12.5; box(x, yy, qw, 10.5, C.soft, C.line); T(v, x + 3, yy + 4.6, { b: 1, s: 9.5, c: C.navy }); T(l, x + 3, yy + 8.6, { s: 6.6, c: C.mute, w: qw - 5, max: 1 }); });
  yr = y + 22;
  // ---- footer
  d.setDrawColor(...C.line); d.line(M, 284, W - M, 284); T('Source: OHNEZ MEAL Hub (live). Save the Children | The Hunger Project | LDS Charities', M, 289, { s: 6.8, c: C.mute }); T('1 / 1', W - M, 289, { s: 6.8, c: C.mute, a: 'right' });
  d.save(`OHNEZ_SMT_Brief_${per}_${new Date().toISOString().slice(0, 10)}.pdf`); toast('SMT report downloaded');
}

/* ---------------- drill-down: click anything to open more information ---------------- */
let MODAL_CHARTS = [];
function openModal(html, wide) {
  closeModal(); const m = document.createElement('div'); m.className = 'modal-bg'; m.id = 'drill';
  m.innerHTML = `<div class="modal" style="max-width:${wide ? 1000 : 760}px"><div class="right"><button class="btn ghost sm" data-close>✕</button></div>${html}</div>`;
  document.body.appendChild(m); m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) closeModal(); });
  const q = chartQueue.splice(0); if (window.Chart) { const dark = document.documentElement.dataset.theme === 'dark';
    for (const [id, cfg] of q) { const el = document.getElementById(id); if (!el) continue; const opts = Object.assign({ responsive: true, maintainAspectRatio: false }, cfg.options || {}); opts.plugins = Object.assign({}, opts.plugins, { datalabels: valueLabels(cfg, dark) }); opts.layout = { padding: { top: 18, right: 20 } }; MODAL_CHARTS.push(new window.Chart(el, Object.assign({}, cfg, { options: opts }))); } }
}
function closeModal() { MODAL_CHARTS.splice(0).forEach(c => c.destroy()); const m = $('#drill'); if (m) m.remove(); }
function indDetail(id) {
  const i = deriveLinked(S.d.indicators || []).find(x => x.id === id || x.code === id); if (!i) return; const c = calc(i), t = num(i.target), P = i.unit === 'percent';
  const ser = MN.map((_, k) => { const v = num((i.actuals || {})[k + 1]); return v === null ? null : P ? +(v * 100).toFixed(1) : v; });
  const mt = t === null ? null : i.agg === 'sum' ? t / 12 : t, tv = mt === null ? null : P ? +(mt * 100).toFixed(1) : +mt.toFixed(1);
  const facts = [['Result', `${i.result} — ${RESULT_NAMES[i.result] || ''}`], ['Output', i.output], ['Definition', i.definition], ['Unit / aggregation', `${i.unit || ''} · ${i.agg || ''} · ${i.freqText || i.freq || ''}`], ['Baseline', i.baselineText || fmt(i, num(i.baseline))], ['Target', i.targetText || fmt(i, t)], ['Data source', i.dataSource], ['Means of verification', i.mov], ['Owner', i.owner], ['How it is calculated', i._derived], ['Data flag', typeof i.flag === 'string' && !i._derived ? i.flag : '']].filter(x => x[1]);
  chartQueue = [];
  openModal(`<div class="row sp"><div><span class="chip p">${esc(i.code || i.id)}</span> ${chip(c.status, c.label)}</div></div><h2 style="margin-top:8px">${esc(i.name)}</h2>
   <div class="kpis" style="margin:10px 0"><div class="card kpi"><div class="v">${fmt(i, c.cur)}</div><div class="l">Current (${esc(i.agg || '')})</div></div><div class="card kpi"><div class="v">${fmt(i, t)}</div><div class="l">Annual target</div></div><div class="card kpi ${TONE[c.status] || ''}"><div class="v">${pct(c.ach)}</div><div class="l">Pace vs expected</div></div><div class="card kpi"><div class="v">${pct(c.pctAnnual)}</div><div class="l">Of annual target</div></div></div>
   ${chartBox('mInd', { _pct: P, type: 'bar', data: { labels: MN, datasets: [{ label: 'Monthly value', data: ser, backgroundColor: PAL[0], order: 2 }, { type: 'line', label: i.agg === 'sum' ? 'Monthly share of target' : 'Target', data: MN.map(() => tv), borderColor: '#333', borderDash: [6, 4], pointRadius: 0, order: 1 }] } })}
   <table class="t" style="margin-top:10px"><tbody>${facts.map(([k, v]) => `<tr><th style="position:static;width:28%">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
   ${canWrite() ? `<div class="right" style="margin-top:10px"><a class="btn sm" href="#/iptt" data-close>Enter data in IPTT</a></div>` : ''}`, true);
}
function listDetail(title, rows) {
  openModal(`<h2>${esc(title)}</h2><p class="small muted">${rows.length} indicator${rows.length === 1 ? '' : 's'} — click one for details.</p><div class="tbl-wrap" style="max-height:60vh"><table class="t"><thead><tr><th>Code</th><th>Indicator</th><th class="num">Current</th><th class="num">Target</th><th class="num">Pace</th><th>Status</th></tr></thead><tbody>${rows.map(([i, c]) => `<tr data-act="ind" data-iid="${esc(i.id)}" style="cursor:pointer"><td><b>${esc(i.code || i.id)}</b></td><td>${esc(i.name)}</td><td class="num">${fmt(i, c.cur)}</td><td class="num">${fmt(i, num(i.target))}</td><td class="num">${pct(c.ach)}</td><td>${chip(c.status, c.label)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">None</td></tr>'}</tbody></table></div>`, true);
}
const STL = { good: 'On track', warn: 'Needs attention', bad: 'Off track', nodata: 'Awaiting data', notarget: 'No target' };
function statusList(st, res) { const cs = IND().filter(i => i.freq !== 'survey' && (!res || i.result === res)).map(i => [i, calc(i)]).filter(x => !st || x[1].status === st); listDetail((res ? res + ' · ' : '') + (st ? STL[st] : 'All indicators'), cs); }
function trainingDetail(id) {
  const t = (S.d.trainings || []).find(x => x.id === id); if (!t) return; const ps = Array.isArray(t.participants) ? t.participants : [];
  const by = k => { const o = {}; ps.forEach(p => { const v = p[k] || '–'; o[v] = (o[v] || 0) + 1; }); return o; }; const f = by('facility'), sx = by('sex'); chartQueue = [];
  openModal(`<span class="chip p">${esc(TGROUPS.find(g => g[0] === tgroup(t))[1])}</span><h2 style="margin-top:8px">${esc(t.name || t.code)}</h2><p class="small muted">${esc(t.dates || '')}${t.venue ? ' · ' + esc(t.venue) : ''} · ${ps.length} participants${t.wpActivity ? ' · WP ' + esc(t.wpActivity) : ''}</p>
   <div class="grid g2">${ps.length ? `<div>${chartBox('mTf', { type: 'bar', data: { labels: Object.keys(f), datasets: [{ data: Object.values(f), backgroundColor: PAL[0] }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } })}</div><div>${chartBox('mTs', { type: 'doughnut', data: { labels: Object.keys(sx).map(k => ({ F: 'Female', M: 'Male' }[k] || k)), datasets: [{ data: Object.values(sx), backgroundColor: [PAL[0], PAL[1], PAL[2]] }] }, options: { cutout: '55%' } })}</div>` : ''}</div>
   <div class="tbl-wrap" style="max-height:40vh;margin-top:10px"><table class="t"><thead><tr><th>#</th><th>Name</th><th>Sex</th><th>Designation</th><th>Facility / organisation</th>${ps.some(p => p.mentoredIn) ? '<th>Mentored in</th>' : ''}${ps.some(p => p.scores) ? '<th class="num">Pre</th><th class="num">Post</th>' : ''}</tr></thead><tbody>${ps.map((p, n) => { const sc = (p.scores || [])[0] || {}; return `<tr><td>${n + 1}</td><td>${esc(p.name)}</td><td>${esc(p.sex)}</td><td>${esc(p.designation)}</td><td>${esc(p.facility)}</td>${ps.some(q => q.mentoredIn) ? `<td>${esc(p.mentoredIn || '')}</td>` : ''}${ps.some(q => q.scores) ? `<td class="num">${num(sc.pre) !== null ? Math.round(sc.pre * 100) + '%' : ''}</td><td class="num">${num(sc.post) !== null ? Math.round(sc.post * 100) + '%' : ''}</td>` : ''}</tr>`; }).join('') || '<tr><td colspan="7" class="empty">No participants recorded.</td></tr>'}</tbody></table></div>
   <p class="small muted">${esc(t.source || '')}</p>`, true);
}

/* ---------------- charts ---------------- */
const CHARTS = []; let chartQueue = [];
function chartBox(id, cfg, tall) { chartQueue.push([id, cfg]); return `<div class="cwrap"><button class="btn sm ghost png noprint" data-act="png" data-id="${id}" title="Download PNG">⬇</button><div class="chart ${tall ? 'tall' : ''}"><canvas id="${id}"></canvas></div></div>`; }
function drawCharts() {
  CHARTS.splice(0).forEach(c => c.destroy());
  if (!window.Chart) { if (chartQueue.length && (drawCharts.tries = (drawCharts.tries || 0) + 1) < 40) setTimeout(drawCharts, 300); return; }
  const dark = document.documentElement.dataset.theme === 'dark'; window.Chart.defaults.color = dark ? '#C9CED6' : '#4B5563'; window.Chart.defaults.borderColor = dark ? '#2C3138' : '#E5E7EB';
  window.Chart.defaults.font.family = 'Roboto, "Segoe UI", Arial, sans-serif';
  if (window.ChartDataLabels && !drawCharts.dl) { window.Chart.register(window.ChartDataLabels); drawCharts.dl = true; }
  if (!drawCharts.modern) { const D = window.Chart.defaults; drawCharts.modern = true; // rounded, modern look everywhere
    D.elements.bar.borderRadius = 8; D.elements.bar.borderSkipped = false; D.elements.arc.borderRadius = 8; D.elements.arc.borderWidth = 2; D.elements.arc.borderColor = dark ? '#17202A' : '#fff';
    D.elements.line.tension = .38; D.elements.line.borderWidth = 2.6; D.elements.point.radius = 3.5; D.elements.point.hoverRadius = 6; D.elements.point.borderWidth = 2; D.elements.point.backgroundColor = '#fff';
    D.plugins.legend.labels.usePointStyle = true; D.plugins.legend.labels.pointStyle = 'circle'; D.plugins.legend.labels.boxWidth = 8; D.plugins.legend.labels.padding = 14;
    D.plugins.tooltip.cornerRadius = 10; D.plugins.tooltip.padding = 10; D.datasets.bar.maxBarThickness = 46; D.datasets.bar.categoryPercentage = .72; D.datasets.bar.barPercentage = .86;
    D.scale.grid.color = dark ? 'rgba(255,255,255,.06)' : 'rgba(20,50,90,.06)'; D.scale.border = { display: false }; D.datasets.doughnut.cutout = '68%'; D.datasets.doughnut.spacing = 2; }
  for (const [id, cfg] of chartQueue.splice(0)) { const el = document.getElementById(id); if (!el) continue;
    const opts = Object.assign({ responsive: true, maintainAspectRatio: false }, cfg.options || {});
    opts.plugins = Object.assign({}, opts.plugins, { datalabels: Object.assign(valueLabels(cfg, dark), (opts.plugins || {}).datalabels || {}) });
    if (cfg.type !== 'doughnut' && cfg.type !== 'radar') opts.layout = Object.assign({ padding: { top: 18, right: 22 } }, opts.layout || {});
    CHARTS.push(new window.Chart(el, Object.assign({}, cfg, { options: opts }))); }
}
/* every value printed on the chart (datalabels plugin) */
function valueLabels(cfg, dark) {
  const pct = !!cfg._pct, ring = cfg.type === 'doughnut' || cfg.type === 'pie';
  const f = v => { if (v === null || v === undefined || (typeof v === 'number' && !isFinite(v))) return ''; if (typeof v === 'object') v = v.y ?? v.r ?? ''; const n = +v; if (!isFinite(n)) return ''; if (ring && n === 0) return '';
    return (Math.abs(n) >= 100 ? Math.round(n).toLocaleString('en-GB') : (+n.toFixed(1)).toLocaleString('en-GB')) + (pct ? '%' : ''); };
  if (ring) return { display: true, color: '#fff', font: { weight: 700, size: 12 }, formatter: f };
  const horiz = cfg.options && cfg.options.indexAxis === 'y', stacked = cfg.options && cfg.options.scales && cfg.options.scales.y && cfg.options.scales.y.stacked;
  return { display: ctx => { const ds = ctx.dataset; return !(ds && ds.pointRadius === 0 && ds.borderDash); }, // skip dashed target / forecast reference lines
    color: stacked ? '#fff' : (dark ? '#E3E8EE' : '#212934'), font: { size: 10.5, weight: 600 }, anchor: stacked ? 'center' : 'end', align: stacked ? 'center' : (horiz ? 'right' : 'top'), offset: 2, clamp: true, clip: false, formatter: f };
}
const PAL = ['#4D8FD1', '#2C6693', '#F0AD00', '#1B7D34', '#C62828', '#7E57C2', '#00897B', '#EF6C00', '#8D6E63', '#546E7A']; // DHIS2 chart palette

/* ---------------- auth ---------------- */
function signedOut() { try { localStorage.removeItem(TOKEN_KEY); } catch (e) {} S.user = null; if (es) es.close(); renderLogin(); }
function renderLogin(err) {
  $('#root').innerHTML = `<div class="login"><div class="card"><div class="brand" style="border:0;padding:0 0 14px"><div class="logo">SC</div><div><b>OHNEZ MEAL Hub</b><span>Save the Children · Lumezi District</span></div></div>
  <form id="loginForm"><label class="small muted">Username<input class="in" name="username" autocomplete="username" required></label>
  <label class="small muted">Password<input class="in" name="password" type="password" autocomplete="current-password" required></label>
  ${err ? `<div class="chip r">${esc(err)}</div>` : ''}<button class="btn pri" style="justify-content:center">Sign in</button></form>
  <p class="small muted" style="margin-bottom:0">Optimizing Health and Nutrition in Eastern Zambia</p></div></div>`;
  $('#loginForm').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target);
    try { const j = await api('POST', '/api/login', { username: f.get('username'), password: f.get('password') }); try { localStorage.setItem(TOKEN_KEY, j.token || ''); } catch (_) {} await boot(); }
    catch (er) { renderLogin(er.message); } };
}
async function boot() {
  try { S.user = await api('GET', '/api/me'); } catch (e) { return renderLogin(); }
  $('#root').innerHTML = '<div class="content"><div class="grid g4">' + '<div class="skel"></div>'.repeat(4) + '</div></div>';
  try { await loadAll(); } catch (e) { $('#root').innerHTML = `<div class="content"><div class="card empty">Could not load data: ${esc(e.message)} <button class="btn" onclick="location.reload()">Retry</button></div></div>`; return; }
  startLive(); route();
}

/* ---------------- navigation ---------------- */
const NAV = [
  ['Monitor', [['dashboard', '▦', 'Dashboard'], ['iptt', '✎', 'Data Entry (IPTT)'], ['reports', '🗎', 'Reports']]],
  ['Analyse', [['an-viz', '📈', 'Data Visualizer'], ['an-show', '▶', 'Monthly Slideshow'], ['an-base', '🏥', 'Baseline Assessment'], ['an-reach', '👪', 'Total Reach'], ['visualizer', '📊', 'Quick Charts']]],
  ['Plan', [['logframe', '⧉', 'Logframe'], ['mealplan', '☰', 'MEAL Plan'], ['workplan', '▤', 'Work Plan'], ['calendar', '📅', 'MEAL Calendar']]],
  ['Quality & accountability', [['actions', '✔', 'Action Tracker'], ['frm', '💬', 'Feedback (FRM)'], ['dqa', '🔍', 'Data Quality (RDQA)'], ['sqa', '🩺', 'Service Quality (SQA)'], ['benchmarks', '★', 'Quality Benchmarks'], ['checklists', '☑', 'Checklists'], ['evidence', '📁', 'Evidence Readiness'], ['learning', '💡', 'Evaluations & Learning']]],
  ['People', [['trainings', '🎓', 'Trainings, Mentorships & Meetings'], ['messages', '✉', 'Messaging'], ['staff', '👥', 'Staff']]],
  ['Data', [['importexport', '⇅', 'Import / Export'], ['admin', '⚙', 'Admin']]]];
function route() { S.page = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('?')[0]; if (!PAGES[S.page]) S.page = 'dashboard'; S.ui.q = ''; render(); window.scrollTo(0, 0); if (pending.size && !CLASSIC[S.page]) applyChanges(); }
window.addEventListener('hashchange', route);
function shell(inner) {
  const nav = NAV.map(([g, items]) => `<div class="grp">${g}</div>` + items.filter(x => x[0] !== 'admin' || isAdmin()).map(([k, ic, l]) => `<a href="#/${k}" class="${S.page === k ? 'on' : ''}"><i>${ic}</i>${l}</a>`).join('')).join('');
  const projSel = S.projects.length > 1 ? `<select class="in" data-act="project">${S.projects.map(p => `<option value="${esc(p.id)}" ${p.id === S.pid ? 'selected' : ''}>${esc(p.name || p.id)}</option>`).join('')}</select>` : `<b>${esc(S.proj.name || 'OHNEZ')}</b>`;
  return `<div class="shell"><div class="hz" aria-hidden="true"></div><aside class="side" id="side"><div class="brand"><div class="logo">SC</div><div><b>OHNEZ MEAL Hub</b><span>Lumezi District · ${YEAR}</span></div></div>
  <nav class="nav">${nav}</nav><div class="sidefoot"><a href="/classic">Open classic Hub ↗</a></div></aside>
  <div class="main"><header class="top"><button class="btn sm burger" data-act="burger" aria-label="Show or hide the menu" title="Pin / unpin the menu (it also appears when you point at the left edge)">☰</button>${projSel}<span class="grow"></span>
  <span id="live" class="small muted hide-m"></span>
  <button class="btn sm ghost" data-act="refresh" title="Refresh">⟳</button>
  <button class="btn sm ghost" data-act="theme" title="Light / dark">◐</button>
  <div class="menu" id="acct"><button class="btn sm" data-act="acct">${esc(S.user.name || S.user.username)} ▾</button><div class="dd">
  <div class="small muted" style="padding:6px 10px">${esc(S.user.username)} · ${esc(S.user.role)}</div>
  <button data-act="pw">Change password</button><button data-act="print">Print page</button><button data-act="pdf">Export page as PDF</button><a href="/classic">Classic Hub</a><button data-act="logout">Sign out</button></div></div></header>
  <main class="content">${inner}</main></div></div>`;
}
function render() {
  if (!S.user) return renderLogin();
  chartQueue = []; let inner;
  try { inner = PAGES[S.page](); } catch (e) { console.error(e); inner = `<div class="card empty">This page hit an error: ${esc(e.message)}</div>`; }
  const sy = window.scrollY; $('#root').innerHTML = shell(inner); window.scrollTo(0, sy); paintLive(); drawCharts();
  (AFTER[S.page] || (() => {}))(); fitPage();
}
/* ---------- one-screen snapshot: trim long lists to what fits, rest opens on "View all" ---------- */
const VIEWALL = {}; let _vaN = 0;
function moreBar(id, shown, total) { return `<div class="morebar noprint"><span>Showing ${shown} of ${total}</span><button class="btn sm" data-act="viewall" data-g="${id}">View all ${total} ▸</button></div>`; }
function titleNear(el) { const card = el.closest('.card'); const h = card && card.querySelector('h2'); return (h ? h.textContent : '') || ($('.content h1') || {}).textContent || 'Details'; }
function fitPage() {
  const c = $('.content'); if (!c) return;
  if (innerWidth <= 900 || CLASSIC[S.page]) { c.style.overflow = 'auto'; return; }
  c.style.overflow = 'hidden'; c.scrollTop = 0;
  // fixed-height boxes (dashboard lists)
  $$('.fitlist', c).forEach(box => { const items = $$(':scope > table > tbody > tr, :scope > div', box); if (!items.length) return; const lim = box.getBoundingClientRect().bottom - 30; let shown = items.length;
    items.forEach((it, k) => { if (k >= 2 && it.getBoundingClientRect().bottom > lim) { it.hidden = true; shown--; } });
    if (shown < items.length) { const id = 'va' + (++_vaN), html = box.innerHTML, t = titleNear(box); VIEWALL[id] = () => openModal(`<h2>${esc(t)}</h2><div class="vall">${html}</div>`, true); box.insertAdjacentHTML('beforeend', moreBar(id, shown, items.length)); box.style.overflow = 'hidden'; } });
  // flowing groups: tables, kanban columns, card grids
  const limit = () => c.getBoundingClientRect().bottom - 16 - 58;
  const groups = []; $$('.tbl-wrap:not(.nofit)', c).forEach(w => groups.push({ host: w, min: 2, items: () => $$(':scope > table > tbody > tr', w) }));
  $$('.kanban > .col', c).forEach(w => groups.push({ host: w, items: () => $$(':scope > .kc', w), inside: true }));
  $$('.fitgrid', c).forEach(w => groups.push({ host: w, min: 1, items: () => $$(':scope > *', w) }));
  for (let pass = 0; pass < 3 && c.scrollHeight - c.clientHeight > 2; pass++) for (const g of groups) {
    const items = g.items(), L = limit(); const vis = items.filter(x => !x.hidden), mn = g.min || 3; if (vis.length <= mn) continue;
    let hid = 0; for (let k = vis.length - 1; k >= mn; k--) { if (vis[k].getBoundingClientRect().bottom > L) { vis[k].hidden = true; hid++; } else break; }
    if (hid || g.bar) { const shown = items.filter(x => !x.hidden).length; if (shown === items.length) continue;
      if (!g.id) { g.id = 'va' + (++_vaN); const full = g.host.cloneNode(true); $$('[hidden]', full).forEach(x => x.hidden = false); $$('.morebar', full).forEach(x => x.remove()); const t = titleNear(g.host);
        if (full.classList.contains('tbl-wrap')) full.style.maxHeight = '70vh'; VIEWALL[g.id] = () => openModal(`<h2>${esc(t)}</h2>${full.outerHTML}`, true); }
      if (g.bar) g.bar.remove(); g.host.insertAdjacentHTML(g.inside ? 'beforeend' : 'afterend', moreBar(g.id, shown, items.length)); g.bar = g.inside ? g.host.lastElementChild : g.host.nextElementSibling; } }
  if (c.scrollHeight - c.clientHeight > 20) c.style.overflow = 'auto'; // last resort on very small screens
}
const ph = (title, sub, actions = '') => `<div class="ph"><div><h1>${esc(title)}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="row noprint">${actions}</div></div>`;
const empty = msg => `<div class="card empty">${msg}</div>`;
const AFTER = {};

/* ---------------- generic table ---------------- */
function table(id, name, cols, rows, opts = {}) {
  const st = S.ui['sort_' + id]; if (st) { const [k, d] = st; rows = rows.slice().sort((a, b) => { const x = a[k], y = b[k], nx = num(x), ny = num(y); const c = nx !== null && ny !== null ? nx - ny : String(val(x)).localeCompare(String(val(y))); return d ? -c : c; }); }
  const q = (S.ui['q_' + id] || '').toLowerCase(); if (q) rows = rows.filter(r => cols.some(c => String(val(r[c[0]])).toLowerCase().includes(q)));
  regTable(id, name, cols.filter(c => !c[3]), rows);
  const head = cols.map(c => `<th data-act="sort" data-id="${id}" data-k="${esc(c[0])}" class="${c[2] === 'num' ? 'num' : ''}">${esc(c[1])}${st && st[0] === c[0] ? (st[1] ? ' ▾' : ' ▴') : ''}</th>`).join('') + (opts.actions ? '<th class="noprint"></th>' : '');
  const body = rows.map(r => `<tr>${cols.map(c => `<td class="${c[2] === 'num' ? 'num' : ''}">${c[4] ? c[4](r) : esc(val(r[c[0]]))}</td>`).join('')}${opts.actions ? `<td class="nowrap noprint">${opts.actions(r)}</td>` : ''}</tr>`).join('');
  return `<div class="toolbar"><input class="in" placeholder="Search…" data-act="search" data-id="${id}" value="${esc(S.ui['q_' + id] || '')}"><span class="grow"></span>${opts.tools || ''}${exportBtns(id)}</div>
  <div class="tbl-wrap"><table class="t"><thead><tr>${head}</tr></thead><tbody>${body || `<tr><td colspan="${cols.length + 1}" class="empty">Nothing here yet.</td></tr>`}</tbody></table></div><p class="small muted">${rows.length} record${rows.length === 1 ? '' : 's'}</p>`;
}
const SKIP = new Set(['id', 'order', 'n', 'srcKey', '_derived']);
function autoCols(docs, prefer) {
  const keys = new Map(); for (const d of docs) for (const [k, v] of Object.entries(d)) if (!SKIP.has(k) && !keys.has(k)) keys.set(k, typeof v);
  const ks = [...keys.keys()]; const pref = (prefer || []).filter(k => keys.has(k)); const rest = ks.filter(k => !pref.includes(k)).slice(0, Math.max(0, 9 - pref.length));
  return pref.concat(rest).map(k => [k, label(k), keys.get(k) === 'number' ? 'num' : '']);
}
const label = k => ({ cat: 'Category', ack: 'Acknowledged', datix: 'DATIX ref', wpActivity: 'Work plan activity', mov: 'Means of verification' }[k] || k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ').replace(/^./, c => c.toUpperCase()));

/* ---------------- record editor ---------------- */
let editCtx = null;
function openEditor(coll, rec, fields, title, path) {
  const keys = fields || Object.keys(rec || {}).filter(k => !SKIP.has(k) && typeof rec[k] !== 'object');
  const ks = keys.length ? keys : ['name', 'status', 'notes'];
  editCtx = { coll, id: rec && rec.id, path: path || (rec && rec.id ? dp(coll, rec.id) : null), orig: rec || {}, keys: ks };
  S.ui.editing = true;
  const inp = k => { const v = rec ? rec[k] : ''; const long = String(v || '').length > 60 || /description|notes|finding|action|comments|definition|summary|problem/i.test(k);
    if (/^(status)$/i.test(k)) return `<select class="in" name="${esc(k)}">${['Open', 'In progress', 'Closed', 'Cancelled'].concat(v && !['Open', 'In progress', 'Closed', 'Cancelled'].includes(v) ? [v] : []).map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    if (/date|deadline|^at$|raised|closed|ack|responded|notified/i.test(k) && (!v || /^\d{4}-\d{2}-\d{2}/.test(v))) return `<input class="in" type="date" name="${esc(k)}" value="${esc(String(v || '').slice(0, 10))}">`;
    if (typeof v === 'number') return `<input class="in" type="number" step="any" name="${esc(k)}" value="${esc(v)}">`;
    return long ? `<textarea class="in" name="${esc(k)}">${esc(v)}</textarea>` : `<input class="in" name="${esc(k)}" value="${esc(v)}">`; };
  const m = document.createElement('div'); m.className = 'modal-bg'; m.innerHTML = `<div class="modal"><div class="row sp"><h2>${esc(title || (rec && rec.id ? 'Edit record' : 'New record'))}</h2><button class="btn ghost" data-close>✕</button></div>
  <form class="form" id="edForm">${ks.map(k => `<label class="${/description|notes|finding|action|comments|definition|summary|problem/i.test(k) ? 'wide' : ''}">${esc(label(k))}${inp(k)}</label>`).join('')}
  <label class="wide">Add a field (optional)<div class="row"><input class="in grow" name="__k" placeholder="field name"><input class="in grow" name="__v" placeholder="value"></div></label>
  <div class="row wide sp">${rec && rec.id && canWrite() ? '<button type="button" class="btn danger" data-del>Delete</button>' : '<span></span>'}<div class="row"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Save</button></div></div></form></div>`;
  document.body.appendChild(m);
  const close = () => { m.remove(); S.ui.editing = false; editCtx = null; };
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) close(); });
  const del = m.querySelector('[data-del]'); if (del) del.onclick = async () => { if (!confirm('Delete this record? This cannot be undone.')) return; try { await delDoc(editCtx.path); toast('Deleted'); close(); } catch (er) { toast(er.message); } };
  m.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target), out = {};
    for (const k of editCtx.keys) { const raw = f.get(k); const o = editCtx.orig[k]; out[k] = typeof o === 'number' ? (raw === '' ? null : +raw) : raw; }
    const nk = String(f.get('__k') || '').trim(); if (nk && /^[A-Za-z_][\w]*$/.test(nk)) out[nk] = f.get('__v');
    try {
      if (editCtx.path) await patchDoc(editCtx.path, out);
      else { const id = rid(); out.at = out.at || new Date().toISOString(); await putDoc(dp(editCtx.coll, id), out); }
      toast('Saved'); close();
    } catch (er) { toast(er.message); }
  };
}

/* ---------------- generic collection page ---------------- */
function collPage(coll, title, sub, prefer, extra = '') {
  const docs = S.d[coll] || [];
  const cols = autoCols(docs, prefer).map(c => c[0] === 'status' ? c.concat([false, r => r.status ? chip(closedStatus(r.status) ? 'good' : /progress|ongoing/i.test(r.status) ? 'warn' : '', r.status) : '–']) : c);
  return ph(title, sub, canWrite() ? `<button class="btn pri" data-act="new" data-coll="${coll}">+ Add</button>` : '') + extra +
    (docs.length ? table(coll, title, cols, docs, { actions: r => `<button class="btn sm" data-act="edit" data-coll="${coll}" data-rid="${esc(r.id)}">${canWrite() ? 'Edit' : 'View'}</button>` }) : empty('No records in this collection yet.'));
}

/* ================= PAGES ================= */
const PAGES = {};
PAGES.dashboard = () => {
  const ind = IND().filter(i => i.freq !== 'survey'), cs = ind.map(i => [i, calc(i)]);
  const cnt = k => cs.filter(x => x[1].status === k).length;
  const trained = (S.d.trainings || []).reduce((s, t) => s + (num(t.participants) || num(t.trained) || (Array.isArray(t.participants) ? t.participants.length : 0) || 0), 0);
  const open = (S.d.actions || []).filter(a => !closedStatus(a.status)), od = open.filter(overdue);
  const byRes = RESULTS.filter(r => !hidden().includes(r)).map(r => { const xs = cs.filter(x => x[0].result === r && x[1].ach !== null); return [r, xs.length ? xs.reduce((s, x) => s + Math.min(x[1].ach, 1.5), 0) / xs.length : null, xs.length]; });
  const off = cs.filter(x => x[1].status === 'bad').sort((a, b) => (a[1].ach ?? 9) - (b[1].ach ?? 9)).slice(0, 8);
  const st = ['good', 'warn', 'bad', 'nodata', 'notarget'], stl = ['On track', 'Needs attention', 'Off track', 'Awaiting data', 'No target'];
  const fb = S.hn.concat(S.d.frm || []), fbOpen = fb.filter(f => !f.closed).length;
  return '<div class="dash">' + ph('Dashboard', `${esc(S.proj.name || 'OHNEZ')} · ${ind.length} indicators · performance against ${YEAR} targets · data through ${MN[(latestDueMonth() || 1) - 1]} ${YEAR}`, `<button class="btn sm" data-act="smt">⬇ SMT report</button><button class="btn sm" data-act="pdf">⬇ PDF</button>`) +
  `<div class="kpis">
   <div class="card kpi g click" data-act="status" data-st="good"><div class="v">${cnt('good')}</div><div class="l">Indicators on track (≥${Math.round(S.cfg.green * 100)}%)</div></div>
   <div class="card kpi a click" data-act="status" data-st="warn"><div class="v">${cnt('warn')}</div><div class="l">Need attention (${Math.round(S.cfg.amber * 100)}–${Math.round(S.cfg.green * 100) - 1}%)</div></div>
   <div class="card kpi r click" data-act="status" data-st="bad"><div class="v">${cnt('bad')}</div><div class="l">Off track</div></div>
   <div class="card kpi click" data-act="status" data-st="nodata"><div class="v">${cnt('nodata')}</div><div class="l">Awaiting data</div></div>
   ${TGROUPS.map(([k, l]) => { const xs = (S.d.trainings || []).filter(t => tgroup(t) === k); const n = xs.reduce((s, t) => s + (num(t.participants) ?? (Array.isArray(t.participants) ? t.participants.length : 0) ?? 0), 0); return `<a href="#/trainings" data-act="tg" data-v="${k}" class="card kpi p" style="text-decoration:none;color:inherit"><div class="v">${n.toLocaleString()}</div><div class="l">${l}: participants (${xs.length})</div></a>`; }).join('')}
   <div class="card kpi click ${od.length ? 'r' : 'g'}" data-act="go" data-to="actions"><div class="v">${open.length}</div><div class="l">Open actions · ${od.length} overdue</div></div>
   <div class="card kpi click ${fbOpen ? 'a' : 'g'}" data-act="go" data-to="frm"><div class="v">${fb.length}</div><div class="l">Feedback cases · ${fbOpen} open</div></div>
   </div>
  <div class="grid g2" style="margin-top:12px">
   <div class="card"><h2>Average pace by result <span class="small muted">· click a bar</span></h2>${chartBox('cRes', { _pct: true, type: 'bar', data: { labels: byRes.map(x => x[0]), datasets: [{ label: '% of expected pace', data: byRes.map(x => x[1] === null ? null : Math.round(x[1] * 100)), backgroundColor: byRes.map(x => x[1] === null ? COLOR.nodata : x[1] >= S.cfg.green ? COLOR.good : x[1] >= S.cfg.amber ? COLOR.warn : COLOR.bad) }] }, options: { onClick: (e, els) => { if (els.length) statusList(null, byRes[els[0].index][0]); }, onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : ''; }, indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => c.raw + '% (' + byRes[c.dataIndex][2] + ' indicators) — click for list' } } }, scales: { x: { suggestedMax: 120, ticks: { callback: v => v + '%' } } } } })}</div>
   <div class="card"><h2>Indicator status <span class="small muted">· click a slice</span></h2>${chartBox('cSt', { type: 'doughnut', data: { labels: stl, datasets: [{ data: st.map(cnt), backgroundColor: st.map(k => COLOR[k]), borderWidth: 0 }] }, options: { onClick: (e, els) => { if (els.length) statusList(st[els[0].index]); }, onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : ''; }, cutout: '62%', plugins: { legend: { position: 'right' } } } })}</div></div>
  <div class="grid g2" style="margin-top:12px">
   <div class="card"><h2>Most off-track indicators</h2>${off.length ? `<div class="fitlist"><table class="t"><tbody>${off.map(([i, c]) => `<tr class="click" data-act="ind" data-iid="${esc(i.id)}"><td><b>${esc(i.code || i.id)}</b> ${esc(i.name)}<div class="small muted">${esc(i.result)} · ${fmt(i, c.cur)} vs target ${fmt(i, num(i.target))}</div></td><td style="width:120px">${bar(c.ach, c.status)}<div class="small right">${pct(c.ach)}</div></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nothing off track. 🎉</p>'}</div>
   <div class="card"><h2>Open actions due soonest</h2><div class="fitlist">${(S.d.actions || []).filter(a => !closedStatus(a.status)).sort((a, b) => String(a.deadline || '9').localeCompare(String(b.deadline || '9'))).slice(0, 8).map(a => `<div class="click" data-act="edit" data-coll="actions" data-rid="${esc(a.id)}" style="padding:6px 0;border-bottom:1px solid var(--line)"><b class="small">${esc(String(a.action || a.finding || '').slice(0, 120))}</b><div class="small muted">${esc(a.owner || '')}${a.facility ? ' · ' + esc(a.facility) : ''} · <span style="${overdue(a) ? 'color:var(--r);font-weight:700' : ''}">due ${fdate(a.deadline)}</span></div></div>`).join('') || '<p class="muted">No open actions.</p>'}</div></div>
</div></div>`;
};

/* ---- IPTT ---- */
PAGES.iptt = () => {
  const f = S.ui.res || 'all'; let ind = IND(); if (f !== 'all') ind = ind.filter(i => i.result === f);
  const ed = canWrite(); const rows = [];
  const tabs = `<div class="tabs">${['all'].concat(RESULTS.filter(r => !hidden().includes(r))).map(r => `<button data-act="res" data-r="${r}" class="${f === r ? 'on' : ''}">${r === 'all' ? 'All results' : esc(r)}</button>`).join('')}</div>`;
  let html = '', lastRes = null;
  for (const i of ind) {
    const c = calc(i); if (i.result !== lastRes) { lastRes = i.result; html += `<tr class="grp"><td colspan="19">${esc(i.result)} — ${esc(RESULT_NAMES[i.result] || '')}</td></tr>`; }
    const ratio = !!ndPairs(i) || (i.unit === 'percent' && i.num && i.den);
    const cells = MN.map((_, k) => { const m = k + 1, v = num((i.actuals || {})[m]);
      const show = v === null ? '' : i.unit === 'percent' ? +(v * 100).toFixed(2) : v;
      return ed && !ratio && !i.link ? `<td class="cell"><input data-act="cell" data-iid="${esc(i.id)}" data-m="${m}" value="${show}" inputmode="decimal" aria-label="${esc(i.code)} ${MN[k]}"></td>` : `<td class="num">${v === null ? '' : fmt(i, v)}</td>`; }).join('');
    html += `<tr><td class="nowrap click" data-act="ind" data-iid="${esc(i.id)}"><b style="color:var(--red)">${esc(i.code || i.id)}</b></td><td style="min-width:260px">${esc(i.name)}${i.flag ? ' <span title="Data flag: ' + esc(typeof i.flag === 'string' ? i.flag : 'to verify') + '" style="color:var(--a);cursor:help">⚑</span>' : ''}${i._derived ? '<div class="small muted">↻ ' + esc(i._derived.replace(/^Calculated live from the /, 'Live from ')) + '</div>' : ratio ? '<div class="small muted">Rate from numerator ÷ denominator</div>' : ''}</td><td class="num">${fmt(i, num(i.baseline))}</td><td class="num">${fmt(i, num(i.target))}</td>${cells}<td class="num"><b>${fmt(i, c.cur)}</b></td><td class="num">${pct(c.ach)}</td><td>${chip(c.status, c.label)}</td></tr>`;
    rows.push(Object.assign({ code: i.code, name: i.name, result: i.result, unit: i.unit, baseline: num(i.baseline), target: num(i.target), current: c.cur, pace: c.ach, status: c.label }, Object.fromEntries(MN.map((n, k) => [n, num((i.actuals || {})[k + 1])]))));
  }
  regTable('iptt', 'IPTT ' + YEAR, [['code', 'Code'], ['result', 'Result'], ['name', 'Indicator'], ['unit', 'Unit'], ['baseline', 'Baseline'], ['target', 'Target']].concat(MN.map(n => [n, n])).concat([['current', 'Current'], ['pace', 'Pace vs expected'], ['status', 'Status']]), rows);
  return ph('Data Entry (IPTT)', `Indicator Performance Tracking Table · ${YEAR}. ${ed ? 'Type in a month cell and press Enter or Tab; it saves straight away. Percent indicators are entered as %.' : 'Read-only account.'}`, exportBtns('iptt')) + tabs +
    (ind.length ? `<div class="tbl-wrap"><table class="t"><thead><tr><th>Code</th><th>Indicator</th><th class="num">Baseline</th><th class="num">Target</th>${MN.map(m => `<th class="num">${m}</th>`).join('')}<th class="num">Current</th><th class="num">Pace</th><th>Status</th></tr></thead><tbody>${html}</tbody></table></div>` : empty('No indicators for this filter.'));
};

/* ---- Visualizer ---- */
const VTYPES = [['combo', 'Column + target line'], ['column', 'Column'], ['stacked', 'Stacked column'], ['bar', 'Bar'], ['line', 'Line'], ['area', 'Area'], ['cumul', 'Cumulative vs target + forecast'], ['donut', 'Donut (status mix)'], ['gauge', 'Gauge'], ['kpi', 'KPI cards'], ['heat', 'Highlight table (heatmap)'], ['multiples', 'Small multiples'], ['radar', 'Radar (pace by indicator)'], ['facility', 'By facility (DHIS2 data elements)'], ['map', 'Facility map (GIS)']];
PAGES.visualizer = () => {
  const ind = IND(); const v = S.ui.viz || (S.ui.viz = { type: 'combo', ids: ind.slice(0, 1).map(i => i.id), title: '' });
  const sel = v.ids.map(id => ind.find(i => i.id === id)).filter(Boolean);
  const saved = S.d.visualizations || [];
  const picker = `<div class="card"><div class="form">
   <label>Chart type<select class="in" data-act="vtype">${VTYPES.map(([k, l]) => `<option value="${k}" ${v.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
   <label>Add indicator<select class="in" data-act="vadd"><option value="">— choose —</option>${RESULTS.map(r => `<optgroup label="${esc(r)}">${ind.filter(i => i.result === r).map(i => `<option value="${esc(i.id)}">${esc((i.code || i.id) + ' · ' + String(i.name).slice(0, 70))}</option>`).join('')}</optgroup>`).join('')}</select></label>
   <label>Title<input class="in" data-act="vtitle" value="${esc(v.title)}" placeholder="Chart title"></label></div>
   <div class="row" style="margin-top:10px">${sel.map(i => `<span class="chip p">${esc(i.code || i.id)} <a href="#" data-act="vrm" data-iid="${esc(i.id)}" style="text-decoration:none">✕</a></span>`).join('') || '<span class="muted small">Pick one or more indicators.</span>'}<span class="grow"></span>
   ${canWrite() ? '<button class="btn sm" data-act="vsave">Save chart</button>' : ''}<button class="btn sm" data-act="pdf">⬇ PDF</button></div></div>`;
  return ph('Data Visualizer', 'Build charts from any indicator. Saved charts are shared with the team.') + picker +
    `<div class="card" style="margin-top:14px"><h2>${esc(v.title || (sel.length === 1 ? sel[0].name : 'Selected indicators'))}</h2>${sel.length || ['map', 'donut', 'facility'].includes(v.type) ? vizBody(v.type, sel) : '<p class="muted">Choose an indicator above.</p>'}</div>` +
    (saved.length ? `<div class="card" style="margin-top:14px"><h2>Saved charts</h2><div class="row">${saved.map(s => `<span class="chip"><a href="#" data-act="vload" data-rid="${esc(s.id)}">${esc(s.title || s.name || s.id)}</a>${canWrite() ? ` <a href="#" data-act="vdel" data-rid="${esc(s.id)}" title="Delete" style="text-decoration:none">✕</a>` : ''}</span>`).join('')}</div></div>` : '');
};
function series(i) { return MN.map((_, k) => { const v = num((i.actuals || {})[k + 1]); return v === null ? null : i.unit === 'percent' ? +(v * 100).toFixed(1) : v; }); }
function vizBody(type, sel) {
  const ds = (i, k, extra = {}) => Object.assign({ label: (i.code || i.id) + ' ' + String(i.name).slice(0, 40), data: series(i), backgroundColor: PAL[k % PAL.length], borderColor: PAL[k % PAL.length] }, extra);
  const yPct = sel.length && sel.every(i => i.unit === 'percent') ? { y: { ticks: { callback: x => x + '%' } } } : {};
  const P = sel.length && sel.every(i => i.unit === 'percent');
  if (type === 'column' || type === 'bar' || type === 'stacked') return chartBox('viz', { _pct: P, type: 'bar', data: { labels: MN, datasets: sel.map((i, k) => ds(i, k)) }, options: { indexAxis: type === 'bar' ? 'y' : 'x', scales: type === 'stacked' ? { x: { stacked: true }, y: { stacked: true } } : yPct } }, true);
  if (type === 'line' || type === 'area') return chartBox('viz', { _pct: P, type: 'line', data: { labels: MN, datasets: sel.map((i, k) => ds(i, k, { fill: type === 'area', backgroundColor: PAL[k % PAL.length] + '33', tension: .3, spanGaps: true })) }, options: { scales: yPct } }, true);
  if (type === 'combo') return chartBox('viz', { _pct: P, type: 'bar', data: { labels: MN, datasets: sel.flatMap((i, k) => { const t = num(i.target); const mt = t === null ? null : i.agg === 'sum' ? t / 12 : t; const tv = mt === null ? null : i.unit === 'percent' ? +(mt * 100).toFixed(1) : +mt.toFixed(1);
    return [ds(i, k, { order: 2 }), { type: 'line', label: 'Target ' + (i.agg === 'sum' ? '(monthly share) ' : '') + (i.code || ''), data: MN.map(() => tv), borderColor: '#111', borderDash: [6, 4], pointRadius: 0, order: 1 }]; }) }, options: { scales: yPct } }, true);
  if (type === 'cumul') { const i = sel[0], c = calc(i), cu = cumul(i).map(x => x === null ? null : i.unit === 'percent' ? +(x * 100).toFixed(1) : +x.toFixed(1)); const t = num(i.target);
    const tgt = MN.map((_, k) => t === null ? null : i.agg === 'sum' ? +(t * (k + 1) / 12).toFixed(1) : (i.unit === 'percent' ? t * 100 : t));
    const fc = MN.map((_, k) => { if (!c.last || k + 1 < c.last) return null; const lastV = cu[c.last - 1]; if (lastV === null) return null; return i.agg === 'sum' ? +(lastV / c.last * (k + 1)).toFixed(1) : lastV; });
    return chartBox('viz', { _pct: i.unit === 'percent', type: 'line', data: { labels: MN, datasets: [{ label: 'Cumulative actual', data: cu, borderColor: PAL[0], backgroundColor: PAL[0] + '22', fill: true, tension: .25 }, { label: 'Target path', data: tgt, borderColor: '#111', borderDash: [6, 4], pointRadius: 0 }, { label: 'Forecast at current pace', data: fc, borderColor: PAL[1], borderDash: [2, 3], pointRadius: 0 }] } }, true) +
      `<p class="small muted">${esc(i.code)}: ${fmt(i, c.cur)} so far · forecast year-end ${i.agg === 'sum' && c.last ? fmt(i, c.cur / c.last * 12) : fmt(i, c.cur)} vs target ${fmt(i, t)}.</p>`; }
  if (type === 'donut') { const xs = (sel.length ? sel : IND()).map(calc), st = ['good', 'warn', 'bad', 'nodata', 'notarget']; return chartBox('viz', { type: 'doughnut', data: { labels: ['On track', 'Needs attention', 'Off track', 'Awaiting data', 'No target'], datasets: [{ data: st.map(k => xs.filter(x => x.status === k).length), backgroundColor: st.map(k => COLOR[k]) }] }, options: { cutout: '60%' } }, true); }
  if (type === 'gauge') return `<div class="grid g3">${sel.map((i, k) => { const c = calc(i), v = Math.max(0, Math.min(1.5, c.ach || 0)); return `<div class="center">${chartBox('g' + k, { type: 'doughnut', data: { datasets: [{ data: [v, 1.5 - v], backgroundColor: [COLOR[c.status] || COLOR.nodata, 'rgba(150,150,150,.15)'], borderWidth: 0 }] }, options: { rotation: -90, circumference: 180, cutout: '72%', plugins: { legend: { display: false }, tooltip: { enabled: false }, datalabels: { display: false } } } })}<div style="margin-top:-90px;font-size:26px;font-weight:800">${pct(c.ach)}</div><div class="small">${esc(i.code)} · ${esc(c.label)}</div></div>`; }).join('')}</div>`;
  if (type === 'kpi') return `<div class="grid g4">${sel.map(i => { const c = calc(i); return `<div class="card kpi ${TONE[c.status] || ''}"><div class="small muted">${esc(i.code)}</div><div class="v">${fmt(i, c.cur)}</div><div class="l">${esc(i.name)}</div><div class="row sp" style="margin-top:6px"><span class="small">Target ${fmt(i, num(i.target))}</span>${chip(c.status, pct(c.ach))}</div></div>`; }).join('')}</div>`;
  if (type === 'heat') { const all = sel.flatMap(series).filter(x => x !== null), mx = Math.max(1, ...all);
    return `<div class="tbl-wrap"><table class="t"><thead><tr><th>Indicator</th>${MN.map(m => `<th class="num">${m}</th>`).join('')}</tr></thead><tbody>${sel.map(i => `<tr><td><b>${esc(i.code)}</b> ${esc(String(i.name).slice(0, 60))}</td>${series(i).map(v => `<td class="num" style="background:${v === null ? 'transparent' : `rgba(218,41,28,${(0.08 + 0.7 * v / mx).toFixed(2)})`}">${v === null ? '' : v.toLocaleString()}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; }
  if (type === 'multiples') return `<div class="grid g3">${sel.map((i, k) => `<div class="card"><h3>${esc(i.code)} · ${esc(String(i.name).slice(0, 60))}</h3>${chartBox('m' + k, { type: 'bar', data: { labels: MN.map(m => m[0]), datasets: [ds(i, k)] }, options: { plugins: { legend: { display: false } } } })}</div>`).join('')}</div>`;
  if (type === 'radar') return chartBox('viz', { _pct: true, type: 'radar', data: { labels: sel.map(i => i.code || i.id), datasets: [{ label: 'Pace vs expected (%)', data: sel.map(i => Math.round(Math.min(1.5, calc(i).ach || 0) * 100)), borderColor: PAL[0], backgroundColor: PAL[0] + '33' }, { label: 'Target (100%)', data: sel.map(() => 100), borderColor: '#111', borderDash: [5, 4], pointRadius: 0, fill: false }] } }, true);
  if (type === 'facility') { const des = S.d.datavalues || []; const de = des.find(d => d.id === S.ui.de) || des[0]; if (!de) return '<p class="muted">No facility-level data elements loaded.</p>';
    const facs = Object.keys(de.values || {}), tot = f => Object.values(de.values[f] || {}).reduce((s, v) => s + (num(v) || 0), 0);
    return `<label class="small muted">Data element <select class="in" data-act="de">${des.map(d => `<option value="${esc(d.id)}" ${d.id === de.id ? 'selected' : ''}>${esc((d.domain ? d.domain + ' · ' : '') + (d.name || d.de || d.id))}</option>`).join('')}</select></label>` +
      chartBox('viz', { type: 'bar', data: { labels: MN, datasets: facs.map((f, k) => ({ label: f.replace(/ (Health Post|Rural Health Centre|Mission Hospital)$/, m => ({ ' Health Post': ' HP', ' Rural Health Centre': ' RHC', ' Mission Hospital': ' MH' }[m])), data: MN.map((_, j) => num((de.values[f] || {})[j + 1])), backgroundColor: PAL[k % PAL.length] })) }, options: { scales: { x: { stacked: true }, y: { stacked: true } } } }, true) +
      `<div class="tbl-wrap" style="margin-top:10px"><table class="t"><thead><tr><th>Facility</th>${MN.map(m => `<th class="num">${m}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>${facs.map(f => `<tr><td>${esc(f)}</td>${MN.map((_, j) => `<td class="num">${num((de.values[f] || {})[j + 1]) ?? ''}</td>`).join('')}<td class="num"><b>${tot(f).toLocaleString()}</b></td></tr>`).join('')}</tbody></table></div><p class="small muted">${esc(de.source || '')}</p>`; }
  if (type === 'map') { AFTER.visualizer = drawMap; return `<div id="map" class="map"></div><p class="small muted">OHNEZ facilities with GPS from the March 2026 rapid assessment. Rings show 5 and 10 km catchments. Kazonde HP and Sikatengwa HP have no coordinates yet.</p>`; }
  return '';
}
AFTER.visualizer = () => {};
async function drawMap() {
  if (!$('#map')) return; loadCss(LEAFLET + '.css'); await loadScript(LEAFLET + '.js'); const L = window.L; if (!$('#map') || $('#map')._done) return; $('#map')._done = true;
  const m = L.map('map').setView([-12.42, 32.9], 9); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(m);
  FACILITIES.filter(f => f[1] !== null).forEach(([n, la, lo]) => { L.circle([la, lo], { radius: 10000, color: '#DA291C', weight: 1, fillOpacity: .04 }).addTo(m); L.circle([la, lo], { radius: 5000, color: '#DA291C', weight: 1, fillOpacity: .07 }).addTo(m); L.circleMarker([la, lo], { radius: 8, color: '#fff', weight: 2, fillColor: '#DA291C', fillOpacity: 1 }).addTo(m).bindPopup('<b>' + esc(n) + '</b>'); });
}

/* ---- Analyse: the classic Hub's own analysis tools, embedded unchanged (same data, same login) ---- */
const CLASSIC = { 'an-viz': ['viz', 'Data Visualizer', 'Pivot tables, 25+ chart types, GIS map, saved charts and focus mode — the original Hub visualizer.'], 'an-show': ['show', 'Monthly Slideshow', 'Month-by-month slides of indicator performance for review meetings.'], 'an-base': ['base', 'Baseline Assessment', 'HF Rapid Assessment (March 2026) by section, with slideshow.'], 'an-reach': ['reach', 'Total Reach', 'People reached against targets by group.'] };
const CLASSIC_CSS = '#side,#top,#foot,.foot,.banner,.gnav,.gbar,.d2bar,.d2menu{display:none!important}body{padding-top:0!important;margin-top:0!important}.ssbar,.card.ssbar{top:0!important}.app{grid-template-columns:minmax(0,1fr)!important;min-height:0!important}.main{max-width:none!important;padding:12px 16px!important}';
Object.entries(CLASSIC).forEach(([k, [tab, title, sub]]) => {
  PAGES[k] = () => ph(title, sub + ' <span class="small">(<a href="/classic#/' + encodeURIComponent(S.proj.id || 'ohnez') + '/' + tab + '" target="_blank" rel="noopener">open full screen ↗</a>)</span>') +
    `<iframe id="classicFrame" title="${esc(title)}" src="/classic#/${encodeURIComponent(S.proj.id || 'ohnez')}/${tab}" style="width:100%;height:calc(100vh - 170px);min-height:560px;border:1px solid var(--line);border-radius:var(--rad);background:#fff"></iframe>`;
  AFTER[k] = () => { const f = $('#classicFrame'); if (!f) return; S.ui.frame = true; f.addEventListener('load', () => { try { const d = f.contentDocument; if (d && !d.getElementById('v2embed')) { const st = d.createElement('style'); st.id = 'v2embed'; st.textContent = CLASSIC_CSS; d.head.appendChild(st); } } catch (e) {} }); };
});

/* ---- Logframe / MEAL plan ---- */
function lfTree(res) { const ind = IND(); return res.map(r => {
    const xs = ind.filter(i => i.result === r); const outs = [...new Set(xs.map(i => i.output || ''))];
    return `<div class="node" style="border-left:4px solid var(--red);margin-bottom:8px"><b>${esc(r)}</b>: ${esc(RESULT_NAMES[r] || '')}</div><ul>` + outs.map(o => `<li>${o ? `<div class="node"><b>Output</b> ${esc(o)}</div>` : ''}<ul>` + xs.filter(i => (i.output || '') === o).map(i => { const c = calc(i); return `<li><div class="node click" data-act="ind" data-iid="${esc(i.id)}"><div class="row sp"><span><b>${esc(i.code || i.id)}</b> ${esc(i.name)}</span>${chip(c.status, c.label)}</div><div class="small muted">Baseline ${esc(i.baselineText || fmt(i, num(i.baseline)))} · Target ${esc(i.targetText || fmt(i, num(i.target)))} · Current ${fmt(i, c.cur)}${i.mov ? ' · MoV: ' + esc(i.mov) : ''}${i.dataSource ? ' · Source: ' + esc(i.dataSource) : ''}</div></div></li>`; }).join('') + `</ul></li>`).join('') + `</ul>`;
  }).join(''); }
PAGES.logframe = () => {
  const ind = IND(), res = RESULTS.filter(r => !hidden().includes(r));
  return ph('Logframe', 'Goal → Results → Outputs → Indicators. Click a result to open its full logframe.') + `<div class="grid g3 lfgrid">${res.map(r => { const xs = ind.filter(i => i.result === r), cs = xs.map(calc), outs = new Set(xs.map(i => i.output).filter(Boolean)); const k = st => cs.filter(c => c.status === st).length;
    return `<div class="card click" data-act="lfres" data-r="${esc(r)}" style="border-top:4px solid var(--red)"><div class="row sp"><b style="font-size:15px">${esc(r)}</b><span class="chip p">${xs.length} indicators</span></div><p class="small" style="margin:6px 0 10px">${esc(RESULT_NAMES[r] || '')}</p>
     <div class="row small">${chip('good', k('good') + ' on track')}${chip('warn', k('warn') + ' attention')}${chip('bad', k('bad') + ' off track')}${chip('nodata', k('nodata') + ' awaiting')}</div>
     <div class="small muted" style="margin-top:8px">${outs.size} output${outs.size === 1 ? '' : 's'}: ${esc([...outs].map(o => o.replace(/:.*$/, '')).join(', '))}</div></div>`; }).join('')}</div>`;
};
PAGES.mealplan = () => {
  const ind = IND().map(i => Object.assign({}, i, { _freq: i.freqText || i.freq, _base: i.baselineText || fmt(i, num(i.baseline)), _tgt: i.targetText || fmt(i, num(i.target)) }));
  return ph('MEAL Plan', 'Indicator reference sheet') + table('mealplan', 'MEAL Plan', [['code', 'Code', '', false, r => `<a href="#" data-act="ind" data-iid="${esc(r.id)}"><b>${esc(r.code || r.id)}</b></a>`], ['result', 'Result'], ['name', 'Indicator'], ['definition', 'Definition'], ['unit', 'Unit'], ['_base', 'Baseline'], ['_tgt', 'Target'], ['dataSource', 'Data source'], ['mov', 'Means of verification'], ['_freq', 'Frequency'], ['owner', 'Owner'], ['collector', 'Collected by']], ind,
    { actions: canWrite() ? r => `<button class="btn sm" data-act="editind" data-iid="${esc(r.id)}">Edit</button>` : null });
};

/* ---- Work plan (Gantt) ---- */
function monthsOf(a) { const m = a.months; if (Array.isArray(m)) return m.map(x => typeof x === 'number' ? x : MN.indexOf(String(x).slice(0, 3)) + 1).filter(x => x > 0); if (m && typeof m === 'object') return Object.keys(m).filter(k => m[k]).map(Number); if (typeof m === 'string') return m.split(/[,;\s]+/).map(x => isFinite(+x) ? +x : MN.indexOf(x.slice(0, 3)) + 1).filter(x => x > 0); return []; }
PAGES.workplan = () => {
  const acts = (S.d.activities || []).filter(a => !(hidden().includes('Result 4') && /^4\./.test(String(a.code))));
  const cm = new Date().getFullYear() === YEAR ? new Date().getMonth() + 1 : 0;
  regTable('workplan', 'Work Plan', [['code', 'Code'], ['activity', 'Activity'], ['lead', 'Lead'], ['status', 'Status'], ['_m', 'Months']], acts.map(a => Object.assign({}, a, { activity: a.activity || a.name || a.title, _m: monthsOf(a).map(m => MN[m - 1]).join(', ') })));
  return ph('Work Plan', `${acts.length} activities · ${YEAR}`, (canWrite() ? '<button class="btn pri" data-act="new" data-coll="activities">+ Add</button>' : '') + exportBtns('workplan')) +
    (acts.length ? `<div class="tbl-wrap"><table class="t gantt"><thead><tr><th>Code</th><th>Activity</th><th>Lead</th><th>Status</th>${MN.map((m, k) => `<th class="center" style="${k + 1 === cm ? 'color:var(--red)' : ''}">${m}</th>`).join('')}<th class="noprint"></th></tr></thead><tbody>${acts.map(a => { const ms = monthsOf(a), done = closedStatus(a.status); return `<tr><td class="nowrap"><b>${esc(a.code)}</b></td><td style="min-width:240px">${esc(a.activity || a.name || a.title)}</td><td>${esc(a.lead || a.owner)}</td><td>${a.status ? chip(done ? 'good' : /progress/i.test(a.status) ? 'warn' : '', a.status) : ''}</td>${MN.map((_, k) => `<td class="m">${ms.includes(k + 1) ? `<span style="background:${done ? COLOR.good : k + 1 < cm ? COLOR.warn : 'var(--red)'};opacity:${k + 1 < cm || done ? 1 : .55}"></span>` : ''}</td>`).join('')}<td class="noprint"><button class="btn sm" data-act="edit" data-coll="activities" data-rid="${esc(a.id)}">${canWrite() ? 'Edit' : 'View'}</button></td></tr>`; }).join('')}</tbody></table></div>` : empty('No work plan activities yet.'));
};

/* ---- Calendar ---- */
PAGES.calendar = () => {
  const items = (S.d.calendar || []).map(c => Object.assign({}, c, { _d: pdate(c.date || c.start || c.due || c.at), _t: c.title || c.event || c.activity || c.name }));
  const mode = S.ui.calMode || 'month'; const ym = S.ui.calYm || [today().getFullYear(), today().getMonth()];
  const tabs = `<div class="tabs"><button data-act="calmode" data-v="month" class="${mode === 'month' ? 'on' : ''}">Month</button><button data-act="calmode" data-v="list" class="${mode === 'list' ? 'on' : ''}">List</button></div>`;
  if (mode === 'list') return ph('MEAL Calendar', 'Reporting deadlines, reviews and assessments', canWrite() ? '<button class="btn pri" data-act="new" data-coll="calendar">+ Add</button>' : '') + tabs + collPageBody('calendar', 'MEAL Calendar', ['date', 'title', 'event', 'activity', 'owner', 'status']);
  const first = new Date(ym[0], ym[1], 1), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  let cells = ''; for (let k = 0; k < 42; k++) { const d = new Date(start); d.setDate(start.getDate() + k); const its = items.filter(x => x._d && x._d.toDateString() === d.toDateString());
    const rec = items.filter(x => !x._d && monthsOf(x).includes(d.getMonth() + 1) && d.getDate() === 1);
    cells += `<div style="min-height:0;overflow:hidden;border:1px solid var(--line);padding:3px 4px;background:${d.getMonth() === ym[1] ? 'var(--card)' : 'var(--soft)'}"><div class="small ${d.toDateString() === today().toDateString() ? '' : 'muted'}" style="${d.toDateString() === today().toDateString() ? 'color:var(--red);font-weight:800' : ''}">${d.getDate()}</div>${its.concat(rec).map(x => `<div class="chip p" style="display:block;margin:2px 0;white-space:normal;cursor:pointer" data-act="edit" data-coll="calendar" data-rid="${esc(x.id)}">${esc(x._t)}</div>`).join('')}</div>`; }
  return ph('MEAL Calendar', 'Reporting deadlines, reviews and assessments', canWrite() ? '<button class="btn pri" data-act="new" data-coll="calendar">+ Add</button>' : '') + tabs +
    `<div class="card"><div class="row sp" style="margin-bottom:8px"><button class="btn sm" data-act="calnav" data-v="-1">‹</button><h2 style="margin:0">${first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2><button class="btn sm" data-act="calnav" data-v="1">›</button></div>
    <div class="calgrid" style="display:grid;grid-template-columns:repeat(7,1fr);grid-template-rows:auto repeat(6,minmax(0,1fr));height:calc(100vh - 290px)">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="small muted center" style="padding:4px">${d}</div>`).join('')}${cells}</div>
    ${items.filter(x => !x._d && !monthsOf(x).length).length ? `<p class="small muted">${items.filter(x => !x._d && !monthsOf(x).length).length} items have no date — see List view.</p>` : ''}</div>`;
};
function collPageBody(coll, title, prefer) { const docs = S.d[coll] || []; return docs.length ? table(coll, title, autoCols(docs, prefer), docs, { actions: r => `<button class="btn sm" data-act="edit" data-coll="${coll}" data-rid="${esc(r.id)}">${canWrite() ? 'Edit' : 'View'}</button>` }) : empty('No records yet.'); }

/* ---- Action tracker ---- */
PAGES.actions = () => {
  const all = S.d.actions || [], mode = S.ui.actMode || 'board';
  const fac = S.ui.actFac || ''; const xs = fac ? all.filter(a => a.facility === fac) : all;
  const facs = [...new Set(all.map(a => a.facility).filter(Boolean))].sort();
  const groups = [['Open', a => !closedStatus(a.status) && !/progress|ongoing/i.test(a.status || '')], ['In progress', a => /progress|ongoing/i.test(a.status || '')], ['Closed', a => closedStatus(a.status)]];
  const od = xs.filter(overdue).length;
  const head = ph('Action Tracker', `${xs.length} actions · ${xs.filter(a => !closedStatus(a.status)).length} open · <b style="color:var(--r)">${od} overdue</b>`, canWrite() ? '<button class="btn pri" data-act="new" data-coll="actions">+ Add action</button>' : '') +
    `<div class="toolbar"><div class="tabs" style="margin:0;border:0"><button data-act="actmode" data-v="board" class="${mode === 'board' ? 'on' : ''}">Board</button><button data-act="actmode" data-v="table" class="${mode === 'table' ? 'on' : ''}">Table</button></div>
    <select class="in" data-act="actfac"><option value="">All facilities</option>${facs.map(f => `<option ${f === fac ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></div>`;
  if (mode === 'table') return head + table('actions', 'Action Tracker', [['finding', 'Finding'], ['action', 'Action'], ['owner', 'Owner'], ['facility', 'Facility'], ['deadline', 'Deadline', '', false, r => `<span style="${overdue(r) ? 'color:var(--r);font-weight:700' : ''}">${fdate(r.deadline)}</span>`], ['status', 'Status', '', false, r => chip(closedStatus(r.status) ? 'good' : overdue(r) ? 'bad' : 'warn', r.status || 'Open')], ['source', 'Source']], xs, { actions: r => `<button class="btn sm" data-act="edit" data-coll="actions" data-rid="${esc(r.id)}">${canWrite() ? 'Edit' : 'View'}</button>` });
  regTable('actions', 'Action Tracker', [['finding', 'Finding'], ['action', 'Action'], ['owner', 'Owner'], ['facility', 'Facility'], ['deadline', 'Deadline'], ['status', 'Status'], ['source', 'Source']], xs);
  return head + `<div class="toolbar"><span class="grow"></span>${exportBtns('actions')}</div><div class="kanban">${groups.map(([g, f]) => { const ys = xs.filter(f).sort((a, b) => String(a.deadline || '9').localeCompare(String(b.deadline || '9')));
    return `<div class="col"><h3>${g}<span class="chip">${ys.length}</span></h3>${ys.map(a => `<div class="kc ${overdue(a) ? 'over' : ''}" data-act="edit" data-coll="actions" data-rid="${esc(a.id)}"><div><b>${esc(String(a.action || a.finding || a.id).slice(0, 140))}</b></div><div class="small muted">${esc(a.owner || '—')}${a.facility ? ' · ' + esc(a.facility) : ''}</div><div class="small" style="${overdue(a) ? 'color:var(--r);font-weight:700' : ''}">${a.deadline ? 'Due ' + fdate(a.deadline) : 'No deadline'}${overdue(a) ? ' · overdue' : ''}</div></div>`).join('') || '<p class="small muted">None</p>'}</div>`; }).join('')}</div>`;
};

/* ---- FRM ---- */
PAGES.frm = () => {
  const cases = S.hn.map(x => Object.assign({ _src: 'H&N log' }, x)).concat((S.d.frm || []).map(x => Object.assign({ _src: 'Project FRM' }, x)));
  const isStop = c => STOP.includes(String(c.cat)); const stopN = cases.filter(isStop).length;
  const days = (a, b) => { const x = pdate(a), y = pdate(b); return x && y ? Math.round((y - x) / 864e5) : null; };
  const ackD = cases.map(c => days(c.date, c.ack)).filter(x => x !== null), clD = cases.map(c => days(c.date, c.closed)).filter(x => x !== null);
  const avg = a => a.length ? (a.reduce((s, x) => s + x, 0) / a.length).toFixed(1) : '–';
  const cats = Object.keys(FRM_CATS).map(k => [k, cases.filter(c => String(c.cat) === k).length]).filter(x => x[1]);
  const status = c => c.closed ? 'Closed' : c.responded ? 'Responded' : c.ack ? 'Acknowledged' : 'New';
  const rows = cases.map(c => Object.assign({}, c, { _cat: (c.cat != null ? c.cat + ' · ' : '') + (FRM_CATS[String(c.cat)] || ''), _desc: isStop(c) ? '🔒 Restricted — referred to ' + (c.assigned || 'focal point') + (c.datix ? ' (DATIX ' + c.datix + ')' : '') : c.description, _st: status(c), _loc: c.location || c.community || c.district }));
  return ph('Feedback & Response (FRM)', `${cases.length} cases · ${stopN} STOP referrals (details withheld here)`) +
    `<div class="grid g4"><div class="card kpi"><div class="v">${cases.length}</div><div class="l">Total cases</div></div><div class="card kpi ${cases.filter(c => !c.closed).length ? 'a' : 'g'}"><div class="v">${cases.filter(c => !c.closed).length}</div><div class="l">Open</div></div>
    <div class="card kpi"><div class="v">${avg(ackD)}</div><div class="l">Avg days to acknowledge</div></div><div class="card kpi"><div class="v">${avg(clD)}</div><div class="l">Avg days to close</div></div></div>
    <div class="grid g2" style="margin-top:14px"><div class="card"><h2>By category</h2>${chartBox('fCat', { type: 'bar', data: { labels: cats.map(c => c[0] + ' ' + FRM_CATS[c[0]].replace(' (STOP)', '')), datasets: [{ data: cats.map(c => c[1]), backgroundColor: cats.map(c => STOP.includes(c[0]) ? COLOR.bad : PAL[1]) }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } })}</div>
    <div class="card"><h2>By status</h2>${chartBox('fSt', { type: 'doughnut', data: { labels: ['New', 'Acknowledged', 'Responded', 'Closed'], datasets: [{ data: ['New', 'Acknowledged', 'Responded', 'Closed'].map(s => rows.filter(r => r._st === s).length), backgroundColor: [COLOR.bad, COLOR.warn, PAL[1], COLOR.good] }] }, options: { cutout: '60%' } })}</div></div>
    <div style="margin-top:14px">${table('frm', 'Feedback cases', [['id', 'Case ID'], ['date', 'Date', '', false, r => fdate(r.date)], ['_cat', 'Category'], ['_loc', 'Location'], ['channel', 'Channel'], ['_desc', 'Summary'], ['_st', 'Status', '', false, r => chip(r._st === 'Closed' ? 'good' : r._st === 'New' ? 'bad' : 'warn', r._st)], ['_src', 'Source']], rows,
      { actions: canWrite() ? r => `<button class="btn sm" data-act="editfrm" data-rid="${esc(r.id)}" data-src="${r._src === 'H&N log' ? 'hn' : 'p'}">Update</button>` : null })}</div>`;
};

/* ---- Trainings, mentorships and meetings ---- */
const TGROUPS = [['training', 'Trainings', 'HMS, HBS, BFHI and IMAM clinical trainings'], ['mentorship', 'Mentorships', 'RDQA, SQA, HMS, HBS, BFHI and IMAM mentorship'], ['meeting', 'Meetings', 'Data review meetings and MAMI']];
function tgroup(t) {
  const c = String(t.code || t.id || '').toUpperCase(), n = String(t.name || ''), ty = String(t.type || '');
  if (t.group && TGROUPS.some(g => g[0] === t.group)) return t.group;
  if (/^MENT|MENTOR/.test(c) || /mentor/i.test(n + ' ' + ty) || /^(DQA|RDQA|SQA)/.test(c) || /data quality|service quality/i.test(n)) return 'mentorship';
  if (/^(DRM|MAMI)/.test(c) || /meeting|review|at-risk mothers/i.test(n + ' ' + ty)) return 'meeting';
  return 'training';
}
/* mentorship by type and round: rounds are the visit months (participant 'mentoredIn'), numbered in date order per type */
const MTYPES = ['HMS', 'HBS', 'BFHI', 'IMAM', 'RDQA', 'SQA'];
const mType = t => { const c = String(t.code || t.id || '').toUpperCase().replace(/^MENT-?/, ''); return c === 'DQA' ? 'RDQA' : c; };
function monthsIn(str, t) {
  const out = []; String(str || '').split(/\s*(?:&|,|;|\band\b)\s*/i).forEach(x => { const m = x.match(/([A-Za-z]{3})[a-z]*\.?\s*(\d{4})?/); if (m && MN.indexOf(m[1].slice(0, 1).toUpperCase() + m[1].slice(1, 3).toLowerCase()) >= 0) out.push([+(m[2] || YEAR), MN.indexOf(m[1].slice(0, 1).toUpperCase() + m[1].slice(1, 3).toLowerCase()) + 1]); });
  if (!out.length && num(t.month)) out.push([YEAR, num(t.month)]); return out;
}
function mentorRounds() {
  const rows = (S.d.trainings || []).filter(t => tgroup(t) === 'mentorship').map(t => {
    const ps = Array.isArray(t.participants) ? t.participants : []; const visits = {};
    ps.forEach(p => { const ms = monthsIn(p.mentoredIn || p.month || p.date, t); (ms.length ? ms : [[0, 0]]).forEach(([y, m]) => { const k = y * 100 + m; (visits[k] = visits[k] || []).push(p); }); });
    const keys = Object.keys(visits).map(Number).sort((a, b) => a - b);
    const rounds = keys.map((k, n) => ({ n: n + 1, label: k ? MN[(k % 100) - 1] + ' ' + Math.floor(k / 100) : 'Date not recorded', ps: visits[k], f: visits[k].filter(p => p.sex === 'F').length, m: visits[k].filter(p => p.sex === 'M').length }));
    return { t, type: mType(t), name: t.name, unique: ps.length, contacts: rounds.reduce((s, r) => s + r.ps.length, 0), f: ps.filter(p => p.sex === 'F').length, m: ps.filter(p => p.sex === 'M').length, rounds };
  });
  return rows.sort((a, b) => (MTYPES.indexOf(a.type) + 1 || 99) - (MTYPES.indexOf(b.type) + 1 || 99));
}
function mentorBreakdown() {
  const R = mentorRounds(); if (!R.length) return ''; const maxR = Math.max(...R.map(r => r.rounds.length));
  const clinical = R.filter(r => ['HMS', 'HBS', 'BFHI', 'IMAM'].includes(r.type));
  regTable('mentor_rounds', 'Mentorship by type and round', [['type', 'Type'], ['name', 'Mentorship'], ['unique', 'Health workers mentored'], ['contacts', 'Mentorship contacts']].concat([...Array(maxR)].flatMap((_, k) => [['r' + (k + 1) + 'l', 'Round ' + (k + 1) + ' month'], ['r' + (k + 1), 'Round ' + (k + 1) + ' mentees']])).concat([['f', 'Female'], ['m', 'Male']]),
    R.map(r => Object.assign({ type: r.type, name: r.name, unique: r.unique, contacts: r.contacts, f: r.f, m: r.m }, Object.fromEntries(r.rounds.flatMap(x => [['r' + x.n + 'l', x.label], ['r' + x.n, x.ps.length]])))));
  return `<div class="kpis" style="margin-bottom:12px">${clinical.map(r => `<div class="card kpi p click" data-act="tdetail" data-rid="${esc(r.t.id)}"><div class="v">${r.unique}</div><div class="l"><b>${esc(r.type)}</b> mentored · ${r.rounds.length} round${r.rounds.length === 1 ? '' : 's'} · ${r.contacts} contacts</div></div>`).join('')}</div>
   <div class="grid g2" style="margin-bottom:12px"><div class="card"><h2>Mentees per round, by type</h2>${chartBox('mR', { type: 'bar', data: { labels: R.map(r => r.type), datasets: [...Array(maxR)].map((_, k) => ({ label: 'Round ' + (k + 1), data: R.map(r => r.rounds[k] ? r.rounds[k].ps.length : null), backgroundColor: PAL[k % PAL.length] })) }, options: { onClick: (e, els) => { if (els.length) roundDetail(R[els[0].index].t.id, els[0].datasetIndex + 1); }, onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : ''; } } })}</div>
   <div class="card"><div class="row sp"><h2 title="A round is one mentorship visit month. Health workers mentored in two rounds count once in Unique HCWs and once per round in Contacts.">Mentorship by type and round <span class="small muted">· click a cell</span></h2><div class="row">${exportBtns('mentor_rounds')}</div></div><div class="tbl-wrap nofit" style="max-height:none"><table class="t"><thead><tr><th>Type</th>${[...Array(maxR)].map((_, k) => `<th class="num">Round ${k + 1}</th>`).join('')}<th class="num">Contacts</th><th class="num">Unique HCWs</th><th class="num">F / M</th></tr></thead><tbody>
   ${R.map(r => `<tr><td class="click nowrap" data-act="tdetail" data-rid="${esc(r.t.id)}" title="${esc(r.name)}"><b>${esc(r.type)}</b></td>${[...Array(maxR)].map((_, k) => { const x = r.rounds[k]; return x ? `<td class="num click" data-act="round" data-rid="${esc(r.t.id)}" data-n="${x.n}"><b>${x.ps.length}</b> <span class="small muted">${esc(x.label.slice(0, 3))}</span></td>` : '<td class="num muted">–</td>'; }).join('')}<td class="num">${r.contacts}</td><td class="num"><b>${r.unique}</b></td><td class="num">${r.f} / ${r.m}</td></tr>`).join('')}
   <tr class="grp"><td title="HMS, HBS, BFHI, IMAM">Clinical total</td>${[...Array(maxR)].map((_, k) => `<td class="num">${clinical.reduce((s, r) => s + (r.rounds[k] ? r.rounds[k].ps.length : 0), 0) || '–'}</td>`).join('')}<td class="num">${clinical.reduce((s, r) => s + r.contacts, 0)}</td><td class="num">${clinical.reduce((s, r) => s + r.unique, 0)}</td><td class="num">${clinical.reduce((s, r) => s + r.f, 0)} / ${clinical.reduce((s, r) => s + r.m, 0)}</td></tr></tbody></table></div>
   </div></div>`;
}
function roundDetail(id, n) {
  const r = mentorRounds().find(x => x.t.id === id); if (!r) return; const x = r.rounds[n - 1]; if (!x) return; const by = {}; x.ps.forEach(p => { by[p.facility || '–'] = (by[p.facility || '–'] || 0) + 1; }); chartQueue = [];
  openModal(`<span class="chip p">${esc(r.type)} mentorship · Round ${n}</span><h2 style="margin-top:8px">${esc(r.name)} — ${esc(x.label)}</h2><p class="small muted">${x.ps.length} health workers · ${x.f} female, ${x.m} male</p>
   ${chartBox('mRd', { type: 'bar', data: { labels: Object.keys(by), datasets: [{ data: Object.values(by), backgroundColor: PAL[0] }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } })}
   <div class="tbl-wrap" style="max-height:40vh;margin-top:10px"><table class="t"><thead><tr><th>#</th><th>Name</th><th>Sex</th><th>Designation</th><th>Facility</th><th>Mentored in</th></tr></thead><tbody>${x.ps.map((p, k) => `<tr><td>${k + 1}</td><td>${esc(p.name)}</td><td>${esc(p.sex)}</td><td>${esc(p.designation)}</td><td>${esc(p.facility)}</td><td>${esc(p.mentoredIn || '')}</td></tr>`).join('')}</tbody></table></div>`, true);
}
PAGES.trainings = () => {
  const all = S.d.trainings || [], g = S.ui.tg || 'training', ts = all.filter(t => tgroup(t) === g);
  const cnt = t => num(t.participants) ?? (Array.isArray(t.participants) ? t.participants.length : null) ?? num(t.trained) ?? 0;
  const sumG = k => all.filter(t => tgroup(t) === k).reduce((s, t) => s + cnt(t), 0), nG = k => all.filter(t => tgroup(t) === k).length;
  const tabs = `<div class="grid g3 tgtiles" style="margin-bottom:10px">${TGROUPS.map(([k, l, d]) => `<a href="#" data-act="tg" data-v="${k}" class="card kpi ${k === g ? 'p' : ''}" style="text-decoration:none;color:inherit;${k === g ? 'border-left-color:var(--red);background:var(--red-l)' : ''}"><div class="v">${sumG(k).toLocaleString()}</div><div class="l"><b>${l}</b> · ${nG(k)} ${k === 'meeting' ? 'meetings' : 'sessions'} · participants</div><div class="small muted">${d}</div></a>`).join('')}</div>`;
  const byCode = ts.map(t => [t.code || t.id, cnt(t)]);
  const facs = {}; ts.forEach(t => (Array.isArray(t.participants) ? t.participants : []).forEach(p => { const f = p.facility || 'Other'; facs[f] = (facs[f] || 0) + 1; }));
  const sex = { F: 0, M: 0 }; ts.forEach(t => (Array.isArray(t.participants) ? t.participants : []).forEach(p => { if (p.sex === 'F' || p.sex === 'M') sex[p.sex]++; }));
  const prepost = ts.map(t => { const sc = (Array.isArray(t.participants) ? t.participants : []).flatMap(p => p.scores || []); const pre = sc.map(x => num(x.pre)).filter(x => x !== null), post = sc.map(x => num(x.post)).filter(x => x !== null);
    const av = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; return [t.code || t.id, av(pre), av(post)]; }).filter(x => x[1] !== null || x[2] !== null);
  const label = TGROUPS.find(x => x[0] === g)[1];
  const rows = ts.map(t => Object.assign({}, t, { _n: cnt(t), _when: t.date || val(t.dates) || (num(t.month) ? MN[num(t.month) - 1] : ''), _mod: val(t.modules), _f: (Array.isArray(t.participants) ? t.participants.filter(p => p.sex === 'F').length : '') , _m: (Array.isArray(t.participants) ? t.participants.filter(p => p.sex === 'M').length : '') }));
  return ph('Trainings, Mentorships & Meetings', `${all.length} activities · ${all.reduce((s, t) => s + cnt(t), 0).toLocaleString()} participants in total`, canWrite() ? `<button class="btn pri" data-act="new" data-coll="trainings">+ Add</button>` : '') + tabs + (g === 'mentorship' ? mentorBreakdown() : '') +
    (ts.length ? (g === 'mentorship' ? '' : `<div class="grid g4c"><div class="card"><h2>${label}: participants by ${g === 'meeting' ? 'meeting' : 'course'}</h2>${chartBox('tC', { type: 'bar', data: { labels: byCode.map(x => x[0]), datasets: [{ label: 'Participants', data: byCode.map(x => x[1]), backgroundColor: PAL[0] }] }, options: { onClick: (e, els) => { if (els.length) trainingDetail(ts[els[0].index].id); }, onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : ''; }, plugins: { legend: { display: false } } } })}</div>
    <div class="card"><h2>${label}: participants by facility</h2>${chartBox('tF', { type: 'bar', data: { labels: Object.keys(facs), datasets: [{ label: 'Participants', data: Object.values(facs), backgroundColor: PAL[1] }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } })}</div>
    <div class="card"><h2>${label}: by sex</h2>${chartBox('tS', { type: 'doughnut', data: { labels: ['Female', 'Male'], datasets: [{ data: [sex.F, sex.M], backgroundColor: [PAL[0], PAL[1]] }] }, options: { cutout: '55%', plugins: { legend: { position: 'right' } } } })}</div>
    ${prepost.length ? `<div class="card"><h2>${label}: average pre- vs post-test score</h2>${chartBox('tP', { _pct: true, type: 'bar', data: { labels: prepost.map(x => x[0]), datasets: [{ label: 'Pre-test', data: prepost.map(x => x[1] === null ? null : Math.round(x[1] * 100)), backgroundColor: PAL[2] }, { label: 'Post-test', data: prepost.map(x => x[2] === null ? null : Math.round(x[2] * 100)), backgroundColor: PAL[3] }] }, options: { scales: { y: { max: 110, ticks: { callback: v => v + '%' } } } } })}</div>` : ''}</div>
    `) + (g === 'mentorship' ? '' : `<div style="margin-top:12px">${table('trainings_' + g, label, [['code', 'Code', '', false, r => `<a href="#" data-act="tdetail" data-rid="${esc(r.id)}"><b>${esc(r.code || r.id)}</b></a>`], ['name', 'Name', '', false, r => `<a href="#" data-act="tdetail" data-rid="${esc(r.id)}">${esc(r.name || '')}</a>`], ['type', 'Type'], ['_when', 'When'], ['_n', 'Participants', 'num'], ['_f', 'Female', 'num'], ['_m', 'Male', 'num'], ['_mod', 'Modules'], ['wpActivity', 'Work plan activity']], rows, { actions: r => `<button class="btn sm" data-act="edit" data-coll="trainings" data-rid="${esc(r.id)}">${canWrite() ? 'Edit' : 'View'}</button>` })}</div>`) : empty('No ' + label.toLowerCase() + ' recorded yet.'));
};
const _oldTrainings = () => {
  const ts = S.d.trainings || [];
  const n = t => num(t.participants) ?? (Array.isArray(t.participants) ? t.participants.length : null) ?? num(t.trained) ?? 0;
  const byType = {}; ts.forEach(t => { const k = t.type || 'Other'; byType[k] = (byType[k] || 0) + n(t); });
  const byMonth = MN.map((_, k) => ts.filter(t => { const d = pdate(t.date || (Array.isArray(t.dates) ? t.dates[0] : t.dates)); return (d && d.getMonth() === k && d.getFullYear() === YEAR) || num(t.month) === k + 1; }).reduce((s, t) => s + n(t), 0));
  const rows = ts.map(t => Object.assign({}, t, { _n: n(t), _when: t.date || val(t.dates) || (num(t.month) ? MN[num(t.month) - 1] : ''), _mod: val(t.modules) }));
  return ph('Trainings Tracker', `${ts.length} trainings and mentorships · ${rows.reduce((s, r) => s + r._n, 0).toLocaleString()} participants`, canWrite() ? '<button class="btn pri" data-act="new" data-coll="trainings">+ Add</button>' : '') +
    `<div class="grid g2"><div class="card"><h2>Participants by month</h2>${chartBox('tM', { type: 'bar', data: { labels: MN, datasets: [{ label: 'Participants', data: byMonth, backgroundColor: PAL[0] }] }, options: { plugins: { legend: { display: false } } } })}</div>
    <div class="card"><h2>By type</h2>${chartBox('tT', { type: 'doughnut', data: { labels: Object.keys(byType), datasets: [{ data: Object.values(byType), backgroundColor: PAL }] }, options: { cutout: '55%', plugins: { legend: { position: 'right' } } } })}</div></div>
    <div style="margin-top:14px">${table('trainings', 'Trainings', [['code', 'Code'], ['name', 'Training'], ['type', 'Type'], ['_when', 'When'], ['_n', 'Participants', 'num'], ['mentored', 'Mentored', 'num'], ['_mod', 'Modules'], ['staff', 'Facilitator / staff']], rows, { actions: r => `<button class="btn sm" data-act="edit" data-coll="trainings" data-rid="${esc(r.id)}">${canWrite() ? 'Edit' : 'View'}</button>` })}</div>`;
};

/* ---- Benchmarks / checklists / evidence / staff / messages ---- */
const _oldBench = () => {
  const bs = S.d.benchmarks || []; const scoreOf = b => { const v = num(b.score) ?? num(b.pct) ?? num(b.value); return v === null ? null : v > 1.5 ? v / 100 : v; };
  const withS = bs.filter(b => scoreOf(b) !== null);
  return collPage('benchmarks', 'Quality Benchmarks', 'Service quality standards and facility scores', ['n', 'benchmark', 'name', 'standard', 'facility', 'score', 'status'],
    withS.length ? `<div class="card" style="margin-bottom:14px"><h2>Scores</h2>${chartBox('bS', { _pct: true, type: 'bar', data: { labels: withS.map(b => String(b.benchmark || b.name || b.facility || b.id).slice(0, 30)), datasets: [{ data: withS.map(b => Math.round(scoreOf(b) * 100)), backgroundColor: withS.map(b => scoreOf(b) >= S.cfg.green ? COLOR.good : scoreOf(b) >= S.cfg.amber ? COLOR.warn : COLOR.bad) }] }, options: { plugins: { legend: { display: false } }, scales: { y: { max: 100, ticks: { callback: v => v + '%' } } } } })}</div>` : '');
};
PAGES.benchmarks = () => {
  const bs = S.d.benchmarks || [], Q = ['Q1', 'Q2', 'Q3', 'Q4'], tone = v => /^met$/i.test(v) ? 'good' : /partly/i.test(v) ? 'warn' : /not met/i.test(v) ? 'bad' : '';
  const cnt = (q, re) => bs.filter(b => re.test((b.ratings || {})[q] || '')).length;
  regTable('benchmarks', 'Quality Benchmarks', [['n', '#'], ['activity', 'Activity'], ['benchmark', 'Benchmark'], ['owner', 'Owner'], ['monitor', 'Monitored by'], ['frequency', 'Frequency']].concat(Q.map(q => ['_' + q, q])), bs.map(b => Object.assign({}, b, Object.fromEntries(Q.map(q => ['_' + q, (b.ratings || {})[q] || ''])))));
  return ph('Quality Benchmarks', `${bs.length} SCI quality benchmarks rated each quarter`, exportBtns('benchmarks')) +
   `<div class="card" style="margin-bottom:14px"><h2>Ratings by quarter</h2>${chartBox('bQ', { type: 'bar', data: { labels: Q, datasets: [['Met', /^met$/i, COLOR.good], ['Partly met', /partly/i, COLOR.warn], ['Not met', /not met/i, COLOR.bad]].map(([l, re, c]) => ({ label: l, data: Q.map(q => cnt(q, re)), backgroundColor: c })) }, options: { scales: { x: { stacked: true }, y: { stacked: true } } } })}</div>` +
   `<div class="tbl-wrap"><table class="t"><thead><tr><th>#</th><th>Benchmark</th><th>Owner</th>${Q.map(q => `<th>${q}</th>`).join('')}<th class="noprint"></th></tr></thead><tbody>${bs.map(b => `<tr><td>${esc(b.n)}</td><td style="min-width:300px"><b>${esc(b.activity || '')}</b><div class="small">${esc(b.benchmark || '')}</div><div class="small muted">${esc(b.tool || '')}${b.frequency ? ' · ' + esc(b.frequency) : ''}</div></td><td class="small">${esc(b.owner || '')}</td>${Q.map(q => { const v = (b.ratings || {})[q] || ''; return `<td>${v ? chip(tone(v), v) : '<span class="muted">–</span>'}</td>`; }).join('')}<td class="noprint">${canWrite() ? `<button class="btn sm" data-act="rate" data-rid="${esc(b.id)}">Rate</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
};
PAGES.dqa = () => {
  const xs = (S.d.dqa || []).filter(d => d.kind !== 'district'), dist = (S.d.dqa || []).find(d => d.kind === 'district'), dims = [['reporting', 'Reporting'], ['completeness', 'Completeness'], ['timeliness', 'Timeliness'], ['accuracy', 'Accuracy'], ['exact', 'Exact match']];
  const c = v => v === null ? 'nodata' : v >= 90 ? 'good' : v >= 70 ? 'warn' : 'bad';
  return ph('Data Quality (RDQA)', `${xs.length} facility assessments${xs[0] ? ' · ' + esc(xs[0].round || '') + ' · ' + esc(xs[0].period || '') : ''}`) +
   (dist ? `<div class="grid g4" style="margin-bottom:14px">${dims.map(([k, l]) => num(dist[k]) !== null ? `<div class="card kpi ${TONE[c(num(dist[k]))] || ''}"><div class="v">${num(dist[k]).toFixed(1)}%</div><div class="l">District ${l.toLowerCase()}</div></div>` : '').join('')}</div>` : '') +
   `<div class="card" style="margin-bottom:14px"><h2>Scores by facility</h2>${chartBox('dq', { _pct: true, type: 'bar', data: { labels: xs.map(x => x.facility), datasets: dims.map(([k, l], j) => ({ label: l, data: xs.map(x => num(x[k])), backgroundColor: PAL[j] })) }, options: { scales: { y: { max: 100, ticks: { callback: v => v + '%' } } } } })}</div>` +
   table('dqa', 'RDQA scores', [['facility', 'Facility'], ['round', 'Round'], ['date', 'Date', '', false, r => fdate(r.date)]].concat(dims.map(([k, l]) => [k, l + ' %', 'num', false, r => num(r[k]) === null ? '–' : `<span class="chip ${TONE[c(num(r[k]))] || ''}">${num(r[k]).toFixed(1)}</span>`])).concat([['issue', 'Main issue'], ['status', 'Status']]), xs);
};
PAGES.sqa = () => {
  const xs = (S.d.sqa || []).filter(d => d.kind !== 'domains'), areas = [['ld', 'Labour & delivery'], ['pnc', 'PNC'], ['maiycn', 'MIYCN'], ['imam', 'IMAM'], ['average', 'Average']];
  const c = v => v === null ? 'nodata' : v >= 4 ? 'good' : v >= 3 ? 'warn' : 'bad';
  return ph('Service Quality (SQA)', `${xs.length} facility assessments · scores out of 5`) +
   `<div class="card" style="margin-bottom:14px"><h2>Scores by facility and service area</h2>${chartBox('sq', { type: 'bar', data: { labels: xs.map(x => x.facility), datasets: areas.map(([k, l], j) => ({ label: l, data: xs.map(x => num(x[k])), backgroundColor: k === 'average' ? '#111' : PAL[j] })) }, options: { scales: { y: { min: 0, max: 5 } } } })}</div>` +
   table('sqa', 'SQA scores', [['facility', 'Facility'], ['round', 'Round'], ['date', 'Date', '', false, r => fdate(r.date)]].concat(areas.map(([k, l]) => [k, l, 'num', false, r => num(r[k]) === null ? '–' : `<span class="chip ${TONE[c(num(r[k]))] || ''}">${num(r[k]).toFixed(1)}</span>`])).concat([['strongDomain', 'Strongest domain'], ['weakDomain', 'Weakest domain']]), xs);
};
PAGES.learning = () => {
  const tab = S.ui.lt || 'evals';
  return ph('Evaluations & Learning', 'Baseline, assessments and lessons learned', canWrite() ? `<button class="btn pri" data-act="new" data-coll="${tab}">+ Add</button>` : '') +
   `<div class="tabs"><button data-act="lt" data-v="evals" class="${tab === 'evals' ? 'on' : ''}">Evaluations (${(S.d.evals || []).length})</button><button data-act="lt" data-v="learning" class="${tab === 'learning' ? 'on' : ''}">Lessons & learning (${(S.d.learning || []).length})</button></div>` +
   (tab === 'evals' ? collPageBody('evals', 'Evaluations', ['name', 'type', 'start', 'end', 'status', 'lead', 'findings']) :
    `<div class="grid g3 fitgrid">${(S.d.learning || []).map(l => `<div class="card"><div class="row sp"><span class="chip p">${esc(l.type || 'Learning')}</span><span class="small muted">${fdate(l.date)}</span></div><h3 style="margin-top:8px">${esc(l.title || l.id)}</h3><p class="small">${esc(l.detail || '')}</p>${l.change ? `<p class="small"><b>What changed:</b> ${esc(l.change)}</p>` : ''}<div class="small muted">${esc(l.source || '')}${l.result ? ' · ' + esc(l.result) : ''}</div>${canWrite() ? `<div class="right"><button class="btn sm" data-act="edit" data-coll="learning" data-rid="${esc(l.id)}">Edit</button></div>` : ''}</div>`).join('') || empty('No lessons yet.')}</div>`);
};
PAGES.checklists = () => collPage('checklists', 'Checklists', 'Supervision and readiness checklists', ['name', 'title', 'facility', 'date', 'status']);
PAGES.evidence = () => {
  const ev = S.d.evidence || []; const r = e => { const v = num(e.readiness) ?? num(e.pct) ?? num(e.score); return v === null ? (closedStatus(e.status) || /ready|filed|yes/i.test(e.status || '') ? 1 : 0) : v > 1.5 ? v / 100 : v; };
  const avg = ev.length ? ev.reduce((s, e) => s + r(e), 0) / ev.length : null;
  return collPage('evidence', 'Evidence Readiness', `Means of verification on file${avg !== null ? ' · overall readiness <b>' + pct(avg) + '</b>' : ''}`, ['n', 'item', 'name', 'indicator', 'owner', 'readiness', 'status']);
};
PAGES.staff = () => collPage('staff', 'Staff', 'Project team and focal points', ['name', 'role', 'title', 'email', 'phone', 'whatsapp']);
PAGES.messages = () => collPage('notifications', 'Messaging', 'Notifications and messages sent to the team', ['at', 'type', 'title', 'to', 'text', 'channel']);

/* ---- Reports ---- */
PAGES.reports = () => {
  const ind = IND().filter(i => i.freq !== 'survey'), per = S.ui.rper || 'S1', cs = ind.map(i => [i, calc(i)]), k = st => cs.filter(x => x[1].status === st).length;
  reportFull(); // registers the Excel table
  const res = RESULTS.filter(r => !hidden().includes(r)).map(r => { const xs = cs.filter(x => x[0].result === r); const pr = xs.filter(x => x[1].ach !== null); return [r, xs, pr.length ? pr.reduce((s, x) => s + Math.min(x[1].ach, 1.5), 0) / pr.length : null]; });
  return ph('Reports', 'Indicator performance summary. Open the full report or download the one-page SMT brief.', `<select class="in" data-act="rper">${[['Q1', 'Q1 (Jan–Mar)'], ['Q2', 'Q2 (Apr–Jun)'], ['Q3', 'Q3 (Jul–Sep)'], ['Q4', 'Q4 (Oct–Dec)'], ['S1', 'Semi-annual 1 (Jan–Jun)'], ['S2', 'Semi-annual 2 (Jul–Dec)'], ['Y', 'Annual']].map(([v, l]) => `<option value="${v}" ${v === per ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="btn pri" data-act="smt">⬇ 1-page SMT report (PDF)</button><button class="btn" data-act="fullreport">View full report ▸</button>${exportBtns('report')}`) +
   `<div class="kpis" style="margin-bottom:12px">${[['good', 'On track'], ['warn', 'Needs attention'], ['bad', 'Off track'], ['nodata', 'Awaiting data']].map(([st, l]) => `<div class="card kpi ${TONE[st] || ''} click" data-act="status" data-st="${st}"><div class="v">${k(st)}</div><div class="l">${l}</div></div>`).join('')}</div>
   <div class="grid g2"><div class="card"><h2>Pace by result <span class="small muted">· click a bar</span></h2>${chartBox('rpRes', { _pct: true, type: 'bar', data: { labels: res.map(x => x[0]), datasets: [{ data: res.map(x => x[2] === null ? null : Math.round(x[2] * 100)), backgroundColor: res.map(x => x[2] === null ? COLOR.nodata : x[2] >= S.cfg.green ? COLOR.good : x[2] >= S.cfg.amber ? COLOR.warn : COLOR.bad) }] }, options: { onClick: (e, els) => { if (els.length) statusList(null, res[els[0].index][0]); }, indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { suggestedMax: 120 } } } })}</div>
   <div class="card"><h2>By result</h2><table class="t"><thead><tr><th>Result</th><th class="num">Ind.</th><th class="num">On track</th><th class="num">Attention</th><th class="num">Off track</th><th class="num">Awaiting</th></tr></thead><tbody>${res.map(([r, xs]) => `<tr class="click" data-act="status" data-res="${esc(r)}"><td><b>${esc(r)}</b><div class="small muted">${esc(RESULT_NAMES[r] || '')}</div></td><td class="num">${xs.length}</td>${['good', 'warn', 'bad', 'nodata'].map(st => `<td class="num">${xs.filter(x => x[1].status === st).length}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
};
function reportFull() {
  const ind = IND(), per = S.ui.rper || 'S1'; const mmax = { Q1: 3, Q2: 6, Q3: 9, Q4: 12, S1: 6, S2: 12, Y: 12 }[per], mmin = { Q1: 1, Q2: 4, Q3: 7, Q4: 10, S1: 1, S2: 7, Y: 1 }[per];
  const val4 = i => { let s = 0, n = 0; for (let m = mmin; m <= mmax; m++) { const v = num((i.actuals || {})[m]); if (v !== null) { s += v; n++; } } return n ? (i.agg === 'sum' ? s : s / n) : null; };
  const rows = ind.map(i => { const c = calc(i); return { id: i.id, code: i.code, result: i.result, name: i.name, baseline: fmt(i, num(i.baseline)), target: fmt(i, num(i.target)), period: fmt(i, val4(i)), ytd: fmt(i, c.cur), pct: pct(c.pctAnnual), status: c.label, _st: c.status }; });
  regTable('report', 'Report ' + per + ' ' + YEAR, [['code', 'Code'], ['result', 'Result'], ['name', 'Indicator'], ['baseline', 'Baseline'], ['target', 'Annual target'], ['period', 'This period'], ['ytd', 'Year to date'], ['pct', '% of annual target'], ['status', 'Status']], rows);
  const cs = ind.map(calc); const k = s => cs.filter(c => c.status === s).length;
  return ph('Reports', 'Indicator performance summary for donor and internal reporting', `<select class="in" data-act="rper">${[['Q1', 'Q1 (Jan–Mar)'], ['Q2', 'Q2 (Apr–Jun)'], ['Q3', 'Q3 (Jul–Sep)'], ['Q4', 'Q4 (Oct–Dec)'], ['S1', 'Semi-annual 1 (Jan–Jun)'], ['S2', 'Semi-annual 2 (Jul–Dec)'], ['Y', 'Annual']].map(([v, l]) => `<option value="${v}" ${v === per ? 'selected' : ''}>${l}</option>`).join('')}</select>${exportBtns('report')}<button class="btn pri" data-act="smt">⬇ 1-page SMT report (PDF)</button><button class="btn" data-act="print">🖶 Print</button><button class="btn" data-act="pdf">⬇ PDF</button>`) +
    `<div class="card"><h2>OHNEZ — Indicator Performance Report, ${esc(per)} ${YEAR}</h2><p>Of ${ind.length} indicators, <b>${k('good')}</b> are on track, <b>${k('warn')}</b> need attention, <b>${k('bad')}</b> are off track and <b>${k('nodata')}</b> are awaiting data. Status reflects pace against the expected share of the annual target to date (green ≥ ${Math.round(S.cfg.green * 100)}%, amber ≥ ${Math.round(S.cfg.amber * 100)}%).</p>
    ${RESULTS.filter(r => !hidden().includes(r)).map(r => { const xs = rows.filter(x => x.result === r); if (!xs.length) return ''; return `<h3 style="margin-top:16px">${esc(r)}: ${esc(RESULT_NAMES[r])}</h3><div class="tbl-wrap" style="max-height:none"><table class="t"><thead><tr><th>Code</th><th>Indicator</th><th class="num">Baseline</th><th class="num">Annual target</th><th class="num">${esc(per)}</th><th class="num">YTD</th><th class="num">% of target</th><th>Status</th></tr></thead><tbody>${xs.map(x => `<tr class="click" data-act="ind" data-iid="${esc(x.id)}"><td><b>${esc(x.code)}</b></td><td>${esc(x.name)}</td><td class="num">${x.baseline}</td><td class="num">${x.target}</td><td class="num">${x.period}</td><td class="num">${x.ytd}</td><td class="num">${x.pct}</td><td>${chip(x._st, x.status)}</td></tr>`).join('')}</tbody></table></div>`; }).join('')}</div>`;
};

/* ---- Import / export ---- */
PAGES.importexport = () => {
  const up = S.d.uploads || [], src = S.d.sources || [];
  return ph('Import / Export', 'Data sources, uploaded files and backups') +
    `<div class="grid g2"><div class="card"><h2>Upload a file</h2><p class="small muted">Stores the file in the Hub (max 25 MB) and logs it under Uploads.</p>${canWrite() ? '<input type="file" id="upFile" class="in"> <button class="btn pri" data-act="upload">Upload</button>' : '<p class="muted">Read-only account.</p>'}</div>
    <div class="card"><h2>Backup & restore</h2>${isAdmin() ? `<p class="small muted">Download every Hub document as JSON, or restore from a backup (merges by path unless “replace all” is ticked).</p><div class="row"><button class="btn" data-act="backup">⬇ Download backup</button><input type="file" id="restoreFile" accept=".json" class="in"><label class="small"><input type="checkbox" id="restoreReplace"> replace all</label><button class="btn danger" data-act="restore">Restore</button></div>` : '<p class="muted">Admins only.</p>'}</div></div>
    <div style="margin-top:14px"><h2>Uploads</h2>${up.length ? table('uploads', 'Uploads', [['at', 'When', '', false, r => fdate(r.at)], ['name', 'File'], ['by', 'By'], ['note', 'Note'], ['url', 'Download', '', true, r => r.url ? `<a href="${esc(r.url)}${token() ? (String(r.url).includes('?') ? '&' : '?') + 'access_token=' + encodeURIComponent(token()) : ''}">Download</a>` : '–']], up) : empty('No uploads yet.')}</div>
    <div style="margin-top:14px"><h2>Data sources</h2>${src.length ? table('sources', 'Data sources', autoCols(src, ['at', 'name', 'type', 'period', 'rows', 'by']), src) : empty('No data sources logged yet.')}</div>`;
};

/* ---- Admin ---- */
PAGES.admin = () => {
  if (!isAdmin()) return empty('Admins only.');
  const users = S.ui.users;
  if (!users) { api('GET', '/api/users').then(u => { S.ui.users = u; render(); }).catch(e => toast(e.message)); return ph('Admin', '') + '<div class="skel"></div>'; }
  return ph('Admin', 'Users, roles and thresholds') +
    `<div class="grid g2"><div class="card"><div class="row sp"><h2>Users</h2><button class="btn pri sm" data-act="unew">+ Add user</button></div><table class="t"><thead><tr><th>Username</th><th>Name</th><th>Role</th><th></th></tr></thead><tbody>${users.map(u => `<tr><td>${esc(u.username)}</td><td>${esc(u.name)}</td><td>${chip(u.role === 'admin' ? 'bad' : u.role === 'editor' ? 'warn' : '', u.role)}</td><td class="nowrap"><button class="btn sm" data-act="uedit" data-uid="${u.id}">Edit</button>${u.id !== S.user.id ? ` <button class="btn sm danger" data-act="udel" data-uid="${u.id}">Remove</button>` : ''}</td></tr>`).join('')}</tbody></table>
    <p class="small muted">Admin: everything. Editor: enter and edit data. Viewer: read-only.</p></div>
    <div class="card"><h2>RAG thresholds & results</h2><form id="cfgForm" class="form"><label>Green from (%)<input class="in" type="number" name="green" min="1" max="100" value="${Math.round(S.cfg.green * 100)}"></label><label>Amber from (%)<input class="in" type="number" name="amber" min="1" max="100" value="${Math.round(S.cfg.amber * 100)}"></label>
    <label class="wide">Hide results<div class="row">${RESULTS.map(r => `<label class="row small" style="flex-direction:row"><input type="checkbox" name="hide" value="${r}" ${hidden().includes(r) ? 'checked' : ''}>${r}</label>`).join('')}</div></label><div class="wide"><button class="btn pri">Save settings</button></div></form></div></div>`;
};
AFTER.admin = () => { const f = $('#cfgForm'); if (!f) return; f.onsubmit = async e => { e.preventDefault(); const d = new FormData(f); const g = +d.get('green') / 100, a = +d.get('amber') / 100; if (!(a > 0 && g > a && g <= 1)) return toast('Green must be above amber, both between 1 and 100.');
  try { const p = dp('meta', 'config'); const cur = await getDoc(p); await (cur.exists ? patchDoc(p, { green: g, amber: a, hiddenResults: d.getAll('hide') }) : putDoc(p, { green: g, amber: a, hiddenResults: d.getAll('hide') })); toast('Settings saved'); } catch (er) { toast(er.message); } }; };
function userForm(u) {
  const m = document.createElement('div'); m.className = 'modal-bg'; m.innerHTML = `<div class="modal"><h2>${u ? 'Edit user' : 'New user'}</h2><form class="form"><label>Username<input class="in" name="username" value="${esc(u ? u.username : '')}" ${u ? 'disabled' : 'required'}></label><label>Full name<input class="in" name="name" value="${esc(u ? u.name : '')}"></label>
  <label>Role<select class="in" name="role">${['viewer', 'editor', 'admin'].map(r => `<option ${u && u.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label><label>${u ? 'New password (optional)' : 'Password'}<input class="in" type="password" name="password" minlength="8" ${u ? '' : 'required'}></label>
  <div class="row wide" style="justify-content:flex-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Save</button></div></form></div>`;
  document.body.appendChild(m); m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) m.remove(); });
  m.querySelector('form').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target); const body = { name: f.get('name'), role: f.get('role') }; if (u) body.id = u.id; else body.username = f.get('username'); if (f.get('password')) body.password = f.get('password');
    try { await api('POST', '/api/users', body); m.remove(); S.ui.users = null; toast('Saved'); render(); } catch (er) { toast(er.message); } };
}

/* ================= events ================= */
const ACT = {
  burger: () => { if (innerWidth <= 900) $('#side').classList.toggle('open'); else { const p = document.body.classList.toggle('pinned'); try { localStorage.setItem('hub_pin', p ? '1' : '0'); } catch (e) {} setTimeout(() => { CHARTS.forEach(ch => ch.resize()); fitPage(); }, 230); } },
  theme: () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('hub_theme', t); } catch (e) {} render(); },
  refresh: async () => { toast('Refreshing…'); await loadAll(); S.ui.users = null; render(); },
  acct: () => $('#acct').classList.toggle('open'),
  logout: async () => { try { await api('POST', '/api/logout'); } catch (e) {} signedOut(); },
  ind: el => indDetail(el.dataset.iid),
  viewall: el => { const f = VIEWALL[el.dataset.g]; if (f) f(); },
  lfres: el => openModal(`<h2>Logframe — ${esc(el.dataset.r)}</h2><div class="tree">${lfTree([el.dataset.r])}</div>`, true),
  fullreport: () => openModal(reportFull(), true),
  status: el => statusList(el.dataset.st || null, el.dataset.res || null),
  tdetail: el => trainingDetail(el.dataset.rid),
  round: el => roundDetail(el.dataset.rid, +el.dataset.n),
  go: el => { location.hash = '#/' + el.dataset.to; },
  smt: () => smtReport().catch(e => { console.error(e); toast('Could not build the SMT report: ' + e.message); }),
  print: () => window.print(), pdf: () => exportPdf().catch(e => toast(e.message)),
  xlsx: el => exportXlsx(el.dataset.id).catch(e => toast(e.message)), csv: el => exportCsv(el.dataset.id),
  png: el => { const c = document.getElementById(el.dataset.id); if (c) c.toBlob(b => dl(b, `OHNEZ_chart_${el.dataset.id}.png`)); },
  sort: el => { const k = 'sort_' + el.dataset.id, cur = S.ui[k]; S.ui[k] = cur && cur[0] === el.dataset.k ? [el.dataset.k, !cur[1]] : [el.dataset.k, false]; render(); },
  new: el => openEditor(el.dataset.coll, null, { actions: ['finding', 'action', 'owner', 'facility', 'deadline', 'status', 'source'], trainings: ['code', 'name', 'type', 'group', 'date', 'participants', 'modules', 'staff'], activities: ['code', 'activity', 'lead', 'months', 'status'], calendar: ['date', 'title', 'owner', 'status'], notifications: ['type', 'title', 'to', 'text'], staff: ['name', 'role', 'email', 'phone'] }[el.dataset.coll]),
  edit: el => { const r = (S.d[el.dataset.coll] || []).find(x => x.id === el.dataset.rid); if (r) canWrite() ? openEditor(el.dataset.coll, r) : viewRec(r); },
  editind: el => { const i = (S.d.indicators || []).find(x => x.id === el.dataset.iid); if (i) openEditor('indicators', i, ['name', 'definition', 'unit', 'baseline', 'baselineText', 'target', 'targetText', 'dataSource', 'mov', 'freq', 'owner', 'collector', 'flag'], 'Edit indicator ' + (i.code || i.id)); },
  editfrm: el => { const hn = el.dataset.src === 'hn'; const r = (hn ? S.hn : S.d.frm || []).find(x => x.id === el.dataset.rid); if (!r) return; const stop = STOP.includes(String(r.cat));
    openEditor(hn ? 'hnfrm' : 'frm', r, stop ? ['ack', 'notified', 'responded', 'closed', 'assigned', 'datix'] : ['ack', 'responded', 'closed', 'assigned', 'response', 'notes'], 'Update case ' + r.id, hn ? 'hnfrm/' + r.id : dp('frm', r.id)); },
  tg: el => { S.ui.tg = el.dataset.v; if (S.page !== 'trainings') location.hash = '#/trainings'; else render(); },
  lt: el => { S.ui.lt = el.dataset.v; render(); },
  rate: el => { const b = (S.d.benchmarks || []).find(x => x.id === el.dataset.rid); if (!b) return; const m = document.createElement('div'); m.className = 'modal-bg'; const R = b.ratings || {};
    m.innerHTML = `<div class="modal" style="max-width:520px"><h2>Rate benchmark #${esc(b.n)}</h2><p class="small">${esc(b.benchmark || '')}</p><form class="form">${['Q1', 'Q2', 'Q3', 'Q4'].map(q => `<label>${q}<select class="in" name="${q}">${['', 'Met', 'Partly met', 'Not met', 'N/A'].map(o => `<option ${R[q] === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`).join('')}<label class="wide">Notes<textarea class="in" name="notes">${esc(b.notes || '')}</textarea></label><div class="row wide" style="justify-content:flex-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Save</button></div></form></div>`;
    document.body.appendChild(m); m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) m.remove(); });
    m.querySelector('form').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target); try { await patchDoc(dp('benchmarks', b.id), { ratings: Object.fromEntries(['Q1', 'Q2', 'Q3', 'Q4'].map(q => [q, f.get(q)])), notes: f.get('notes') }); m.remove(); toast('Saved'); } catch (er) { toast(er.message); } }; },
  res: el => { S.ui.res = el.dataset.r; render(); },
  actmode: el => { S.ui.actMode = el.dataset.v; render(); }, calmode: el => { S.ui.calMode = el.dataset.v; render(); },
  calnav: el => { const [y, m] = S.ui.calYm || [today().getFullYear(), today().getMonth()]; const d = new Date(y, m + (+el.dataset.v), 1); S.ui.calYm = [d.getFullYear(), d.getMonth()]; render(); },
  vrm: el => { S.ui.viz.ids = S.ui.viz.ids.filter(x => x !== el.dataset.iid); render(); },
  vsave: async () => { const v = S.ui.viz; const title = v.title || prompt('Name this chart'); if (!title) return; try { await putDoc(dp('visualizations', rid()), { title, type: v.type, ids: v.ids, by: S.user.name, at: new Date().toISOString() }); toast('Chart saved'); } catch (e) { toast(e.message); } },
  vload: el => { const s = (S.d.visualizations || []).find(x => x.id === el.dataset.rid); if (s) { S.ui.viz = { type: VTYPES.some(t => t[0] === s.type) ? s.type : 'combo', ids: Array.isArray(s.ids) ? s.ids : Array.isArray(s.indicators) ? s.indicators : [], title: s.title || s.name || '' }; render(); } },
  vdel: async el => { if (confirm('Delete this saved chart?')) try { await delDoc(dp('visualizations', el.dataset.rid)); } catch (e) { toast(e.message); } },
  pw: () => { const m = document.createElement('div'); m.className = 'modal-bg'; m.innerHTML = `<div class="modal" style="max-width:420px"><h2>Change password</h2><form class="form"><label class="wide">Current password<input class="in" type="password" name="current" required></label><label class="wide">New password (8+ characters)<input class="in" type="password" name="next" minlength="8" required></label><div class="row wide" style="justify-content:flex-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Change</button></div></form></div>`;
    document.body.appendChild(m); m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) m.remove(); });
    m.querySelector('form').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target); try { await api('POST', '/api/me/password', { current: f.get('current'), next: f.get('next') }); m.remove(); toast('Password changed'); } catch (er) { toast(er.message); } }; },
  unew: () => userForm(null), uedit: el => userForm(S.ui.users.find(u => u.id === +el.dataset.uid)),
  udel: async el => { if (!confirm('Remove this user?')) return; try { await api('DELETE', '/api/users/' + el.dataset.uid); S.ui.users = null; render(); } catch (e) { toast(e.message); } },
  upload: async () => { const f = $('#upFile').files[0]; if (!f) return toast('Choose a file first'); if (f.size > 25 * 1024 * 1024) return toast('File is over 25 MB');
    try { toast('Uploading…'); const r = await api('POST', '/api/assets?name=' + encodeURIComponent(f.name), undefined, { body: f, type: f.type || 'application/octet-stream' }); await putDoc(dp('uploads', rid()), { name: f.name, size: f.size, type: f.type, url: r.url, by: S.user.name, at: new Date().toISOString() }); toast('Uploaded'); } catch (e) { toast(e.message); } },
  backup: async () => { try { const j = await api('GET', '/api/export'); dl(new Blob([JSON.stringify(j, null, 1)], { type: 'application/json' }), `OHNEZ_MEAL_Hub_backup_${new Date().toISOString().slice(0, 10)}.json`); } catch (e) { toast(e.message); } },
  restore: async () => { const f = $('#restoreFile').files[0]; if (!f) return toast('Choose a backup file'); const rep = $('#restoreReplace').checked;
    if (!confirm(rep ? 'Replace ALL Hub data with this backup? This cannot be undone.' : 'Merge this backup into the Hub?')) return;
    try { const j = JSON.parse(await f.text()); const r = await api('POST', '/api/import', { docs: j.docs || j, replace: rep }); toast('Imported ' + r.imported + ' documents'); } catch (e) { toast(e.message); } },
};
function viewRec(r) { const m = document.createElement('div'); m.className = 'modal-bg'; m.innerHTML = `<div class="modal"><div class="row sp"><h2>Details</h2><button class="btn ghost" data-close>✕</button></div><table class="t"><tbody>${Object.entries(r).filter(([k]) => !SKIP.has(k)).map(([k, v]) => `<tr><th style="width:30%;position:static">${esc(label(k))}</th><td>${esc(val(v))}</td></tr>`).join('')}</tbody></table></div>`; document.body.appendChild(m); m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) m.remove(); }); }
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!e.target.closest('#acct')) { const a = $('#acct'); if (a) a.classList.remove('open'); }
  if (e.target.closest('.nav a')) { const s = $('#side'); if (s) s.classList.remove('open'); }
  if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return; const f = ACT[el.dataset.act]; if (f) { e.preventDefault(); f(el); }
});
document.addEventListener('change', e => {
  const el = e.target, a = el.dataset && el.dataset.act; if (!a) return;
  if (a === 'project') { S.pid = el.value; try { localStorage.setItem('hub_pid', el.value); } catch (_) {} S.loaded = false; loadAll().then(render); }
  if (a === 'vtype') { S.ui.viz.type = el.value; render(); }
  if (a === 'vadd' && el.value) { if (!S.ui.viz.ids.includes(el.value)) S.ui.viz.ids.push(el.value); render(); }
  if (a === 'vtitle') { S.ui.viz.title = el.value; render(); }
  if (a === 'de') { S.ui.de = el.value; render(); }
  if (a === 'actfac') { S.ui.actFac = el.value; render(); }
  if (a === 'rper') { S.ui.rper = el.value; render(); }
  if (a === 'cell') saveCell(el);
});
let searchT = null;
document.addEventListener('input', e => { const el = e.target; if (el.dataset && el.dataset.act === 'search') { S.ui['q_' + el.dataset.id] = el.value; clearTimeout(searchT); searchT = setTimeout(() => { const pos = el.selectionStart; render(); const n = $(`[data-act=search][data-id="${el.dataset.id}"]`); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 250); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.act === 'cell') { e.preventDefault(); e.target.blur(); } if (e.key === 'Escape') { if ($('#drill')) closeModal(); else { const m = $('.modal-bg'); if (m) { m.remove(); S.ui.editing = false; } } } });
document.addEventListener('focusin', e => { if (e.target.dataset && e.target.dataset.act === 'cell') S.ui.editing = true; });
document.addEventListener('focusout', e => { if (e.target.dataset && e.target.dataset.act === 'cell') setTimeout(() => { if (!document.activeElement || document.activeElement.dataset.act !== 'cell') S.ui.editing = !!$('.modal-bg'); }, 50); });
async function saveCell(el) {
  const i = (S.d.indicators || []).find(x => x.id === el.dataset.iid); if (!i) return; const m = el.dataset.m, raw = el.value.trim().replace(/,/g, '');
  if (raw !== '' && !isFinite(+raw)) { toast('Numbers only'); el.value = ''; return; }
  const v = raw === '' ? null : i.unit === 'percent' ? +raw / 100 : +raw;
  el.style.background = 'var(--a-l)';
  try { await patchDoc(dp('indicators', i.id), { actuals: { [m]: v } }); i.actuals = Object.assign({}, i.actuals, { [m]: v }); el.style.background = 'var(--g-l)'; setTimeout(() => { el.style.background = ''; }, 900); }
  catch (er) { el.style.background = 'var(--r-l)'; toast(er.message); }
}

try { if (localStorage.getItem('hub_pin') === '1') document.body.classList.add('pinned'); } catch (e) {}
let _rz = null; window.addEventListener('resize', () => { clearTimeout(_rz); _rz = setTimeout(() => { if (S.user && S.loaded) render(); }, 250); });
boot();
})();
