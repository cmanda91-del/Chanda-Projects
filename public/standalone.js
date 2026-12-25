// Runs the loan book as an ordinary website: each visitor's records stay in their own browser.
(() => {
  const KEY = 'loanbook.v1', listeners = new Set();
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } };
  const copy = x => JSON.parse(JSON.stringify(x));
  const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' ? merge(o[k] || {}, b[k]) : b[k]; return o };
  const fire = () => { const d = read(); const docs = Object.keys(d).map(id => ({ id, exists: true, data: () => copy(d[id]) })); listeners.forEach(f => f({ docs, metadata: { fromCache: false } })) };
  const write = d => { localStorage.setItem(KEY, JSON.stringify(d)); fire() };
  addEventListener('storage', e => { if (e.key === KEY) fire() });
  const db = { collection: () => ({
    onSnapshot(f) { listeners.add(f); fire(); return () => listeners.delete(f) },
    doc: id => ({
      async set(x) { const d = read(); d[id] = copy(x); write(d); navigator.storage?.persist?.() },
      async update(x) { const d = read(); if (!d[id]) throw { code: 'invalid_argument' }; d[id] = merge(d[id], copy(x)); write(d) },
      async delete() { const d = read(); delete d[id]; write(d) } }) }) };
  const save = ({ filename, data }) => {
    const type = /\.ics$/.test(filename) ? 'text/calendar' : /\.json$/.test(filename) ? 'application/json' : 'text/csv';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = filename;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000) };
  let works = true; try { localStorage.setItem('loanbook.t', '1'); localStorage.removeItem('loanbook.t') } catch { works = false }
  window.claude = { use: async n => n === 'db' ? (works ? db : null) : n === 'user' ? { id: async () => 'me' } : n === 'downloads' ? { save: async f => save(f) } : null };

  // Checks every field, because a backup file can come from anywhere.
  const day = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s));
  const num = x => typeof x === 'number' && isFinite(x) && x >= 0;
  const clean = l => {
    if (!l || typeof l.name !== 'string' || !l.name.trim() || !num(l.amt) || !num(l.rate) || !day(l.date) || !day(l.due)) return null;
    const pays = {};
    for (const [k, p] of Object.entries(l.pays || {})) if (p && num(p.amt) && day(p.date)) pays[String(k).slice(0, 40)] = { amt: p.amt, date: p.date, how: String(p.how || '').slice(0, 30) };
    return { name: l.name.slice(0, 80), phone: String(l.phone || '').slice(0, 30), amt: l.amt, rate: l.rate, date: l.date, due: l.due, note: String(l.note || '').slice(0, 300), pays } };
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };

  window.standalone = {
    calendar(l, bal) { // all-day entry on the due date; the alarm goes off at 08:00 two days before
      const e = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, ' '), d = l.due.replace(/-/g, '');
      save({ filename: 'loan-reminder.ics', data: ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kwacha loan book//EN', 'BEGIN:VEVENT', 'UID:' + l.id + '@kwacha-loan-book', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART;VALUE=DATE:' + d, 'SUMMARY:' + e(l.name + ' loan due, ' + bal), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(l.name + ' loan due in 2 days'), 'TRIGGER:-PT40H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n') }) } };

  addEventListener('DOMContentLoaded', () => {
    const $ = i => document.getElementById(i), say = t => { $('msg').textContent = t };
    $('backup').onclick = () => { save({ filename: 'loan-book-backup-' + today() + '.json', data: JSON.stringify({ app: 'kwacha-loan-book', loans: read() }) }); say('Backup downloaded. Keep it somewhere safe.') };
    $('restore').onclick = () => $('file').click();
    $('file').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try {
        const src = JSON.parse(await f.text()); if (src.app !== 'kwacha-loan-book') throw 0;
        const d = read(); let n = 0;
        for (const [id, l] of Object.entries(src.loans || {})) { const c = clean(l); if (c && /^[\w-]{1,60}$/.test(id)) { d[id] = c; n++ } }
        write(d); say(n + (n === 1 ? ' loan' : ' loans') + ' restored.');
      } catch { say('That file is not a loan book backup, or it could not be saved.') } };
    $('share').onclick = async () => {
      const url = location.origin + '/';
      try { if (navigator.share) await navigator.share({ title: 'Kwacha loan book', text: 'Free app to track money you lend and receive.', url }); else { await navigator.clipboard.writeText(url); say('Link copied.') } }
      catch (x) { if (x?.name !== 'AbortError') say('Share this link: ' + url) } };
    let ask; addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; $('install').hidden = false });
    $('install').onclick = async () => { ask?.prompt(); await ask?.userChoice; $('install').hidden = true };
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
})();
