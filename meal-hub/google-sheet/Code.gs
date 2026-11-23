/**
 * Save the Children Zambia – Feedback and Reporting Mechanism (FRM): Google Sheet → MEAL Hub
 * Follows the Multi-Project FRM Guide (v2.1, Nov 2026) and the Community and Child Feedback Form, parts A–D.
 * Follow-up (parts E–H: escalation, action, response, closure) is recorded in the MEAL Hub; the status comes back here.
 *
 * Paste into Extensions → Apps Script, save, then run "setup" once.
 * Rows are sent when "Send to Hub" is ticked (instantly) and by a 5-minute backup sweep.
 * Keep edit access to this Sheet limited to trusted staff: the key below lets the Sheet add cases.
 */
const HUB_URL = 'https://meal-hub-production.up.railway.app/api/intake/hnfrm';
const INTAKE_KEY = 'PASTE_INTAKE_KEY_HERE';
const SHEET = 'Feedback Entry';
/* [header, field sent to the Hub, list name or null] */
const COLS = [
  ['Send to Hub', null], ['Date received', 'date'], ['Time received', 'time'], ['Feedback type', 'ftype', 'Feedback type'],
  ['Channel', 'channel', 'Channel'], ['Project', 'project', 'Project'], ['Organisation receiving', 'org', 'Organisation'],
  ['Province', 'province', 'Province'], ['District', 'district', 'District'], ['Ward', 'ward'], ['Community / village', 'community'],
  ['Facility / location', 'location', 'Facility / location'], ['Category', 'cat', 'Category'],
  ['Summary (short and factual, in the person\'s words; no names)', 'description'],
  ['DATIX / focal-point reference (STOP categories only)', 'datix'], ['Receipt acknowledged?', 'ackHow', 'Receipt acknowledged?'],
  ['Anonymous?', 'anonymous', 'Yes / No'], ['Gender', 'sex', 'Gender'], ['Age group', 'age', 'Age group'], ['Disability', 'disability', 'Disability'],
  ['Relationship to project', 'relation', 'Relationship to project'], ['Agrees to be contacted?', 'consent', 'Yes / No'],
  ['Preferred response route', 'route', 'Preferred response route'], ['Received by (name)', 'recvBy'],
  ['Case ID', null], ['Hub status', null], ['Acknowledged', null], ['Closed', null], ['Sent at', null], ['Row ref', null]];
const HEAD = COLS.map(c => c[0]);
const col = h => HEAD.indexOf(h) + 1;
const C = { send: 1, date: col('Date received'), cat: col('Category'), desc: col(HEAD[13]), datix: col(HEAD[14]),
  id: col('Case ID'), status: col('Hub status'), ack: col('Acknowledged'), closed: col('Closed'), sent: col('Sent at'), ref: col('Row ref') };
const STOP = /^(5\.[1-4]|6\.[23])\b/;
const LISTS = {
  'Feedback type': ['Individual', 'Group'],
  'Channel': ['Face to face', 'Suggestion box', 'Phone', 'Email', 'Scorecard', 'Meeting', 'Other'],
  'Project': ['OHNEZ', 'Unknown (to assign)'],
  'Organisation': ['Save the Children', 'The Hunger Project', 'CCAP', 'CHAZ', 'FHN', 'Other partner'],
  'Province': ['Eastern', 'Central', 'Copperbelt', 'Luapula', 'Lusaka', 'Muchinga', 'Northern', 'North-Western', 'Southern', 'Western'],
  'District': ['Lumezi', 'Chipangali'],
  'Facility / location': ['Lumezi Mission Hospital', 'Chanyalubwe HP', 'Kapongolo HP', 'Kazembe RHC', 'Kazonde HP', 'Sikatengwa HP', 'Zumwanda RHC', 'Community - Lumezi', 'Community - Chipangali', 'DHO / other'],
  'Category': ['0 – Thank you / other feedback', '1 – Request for information', '2 – Request for assistance', '3 – Minor dissatisfaction or suggestion', '4 – Major dissatisfaction or suggestion',
    '5.1 – STOP: CSG or PSEA breach by SC staff or representatives; unsafe programming', '5.2 – STOP: Fraud or corruption by SC staff or representatives',
    '5.3 – STOP: Code of Conduct breach (not CSG, PSEA or fraud)', '5.4 – STOP: Security threat against SC staff or representatives',
    '6.1 – Negative feedback about another organisation', '6.2 – STOP: Abuse or exploitation by non-SC people', '6.3 – STOP: Fraud or corruption by non-SC people'],
  'Receipt acknowledged?': ['Yes, on the spot', 'Yes, later', 'Not possible (anonymous)'],
  'Yes / No': ['No', 'Yes'], 'Gender': ['Female', 'Male', 'Prefer not to say'], 'Age group': ['Under 18', '18+', 'Unknown'],
  'Disability': ['Yes', 'No', 'Prefer not to say'], 'Relationship to project': ['Participant', 'Community member', 'Other'],
  'Preferred response route': ['Face to face', 'Phone call', 'SMS', 'Community meeting', 'Other']
};
const OPEN_LISTS = ['Project', 'District'];   // other values may be typed

function onOpen() {
  SpreadsheetApp.getUi().createMenu('MEAL Hub')
    .addItem('Send ticked rows now', 'sendNow')
    .addItem('Update case status from Hub', 'refreshStatus')
    .addSeparator().addItem('Set up / repair sheet', 'setup').addToUi();
}

/** Run once: checkboxes, dropdowns, protection and the two triggers. Safe to run again. */
function setup() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET, 1);
  if (sh.getMaxColumns() < HEAD.length) sh.insertColumnsAfter(sh.getMaxColumns(), HEAD.length - sh.getMaxColumns());
  if (sh.getMaxRows() < 1000) sh.insertRowsAfter(sh.getMaxRows(), 1000 - sh.getMaxRows());
  const n = sh.getMaxRows() - 1;
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setWrap(true)
    .setBackground('#1b2430').setFontColor('#ffffff').setVerticalAlignment('middle');
  sh.getRange(1, C.id, 1, HEAD.length - C.id + 1).setBackground('#5b6573');
  sh.setFrozenRows(1); sh.setFrozenColumns(2); sh.setRowHeight(1, 48);
  sh.getRange(2, C.send, n).insertCheckboxes();
  sh.getRange(2, C.date, n).setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).setHelpText('Date the feedback was received').build()).setNumberFormat('yyyy-mm-dd');
  COLS.forEach((c, i) => { if (c[2]) sh.getRange(2, i + 1, n).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(LISTS[c[2]], true).setAllowInvalid(OPEN_LISTS.includes(c[2])).build()); });
  sh.getRange(2, C.desc, n).setWrap(true);
  sh.getRange(2, C.id, n, HEAD.length - C.id + 1).setBackground('#f1f3f5').setFontColor('#334455');
  sh.hideColumns(C.ref);
  sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(p => { if (p.getDescription() === 'Filled by MEAL Hub') p.remove(); });
  sh.getRange(1, C.id, sh.getMaxRows(), HEAD.length - C.id + 1).protect().setDescription('Filled by MEAL Hub').setWarningOnly(true);
  sh.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=LEFT($Z2,4)="Fix:"').setBackground('#fde2e1').setFontColor('#a61b1b').setRanges([sh.getRange(2, C.status, n)]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=REGEXMATCH($M2,"STOP")').setBackground('#efe7fa').setRanges([sh.getRange(2, C.cat, n, 3)]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextStartsWith('Closed').setBackground('#dff3e4').setFontColor('#1d6b35').setRanges([sh.getRange(2, C.status, n)]).build()]);
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('onEditSend').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('sweep').timeBased().everyMinutes(5).create();
  ss.setActiveSheet(sh);
  ss.toast('Ready. Fill a row, tick "Send to Hub", and the Case ID appears within seconds.', 'MEAL Hub', 8);
}

/** Installable edit trigger: blanks STOP summaries and sends a row the moment its box is ticked. */
function onEditSend(e) {
  const r = e && e.range; if (!r || r.getSheet().getName() !== SHEET || r.getRow() < 2) return;
  const sh = r.getSheet();
  if (r.getColumn() <= C.desc && r.getLastColumn() >= C.cat) for (let i = r.getRow(); i <= r.getLastRow(); i++) guardStop_(sh, i);
  if (r.getColumn() <= C.send && r.getLastColumn() >= C.send && r.getValue() === true) send_();
}
function guardStop_(sh, row) {
  if (!STOP.test(String(sh.getRange(row, C.cat).getValue()))) return;
  const d = sh.getRange(row, C.desc);
  if (d.getValue() && d.getValue() !== 'NONE')
    SpreadsheetApp.getActive().toast('STOP category: do not record details. Report today to the safeguarding / fraud focal point or DATIX and enter only the reference number.', 'STOP', 12);
  d.setValue('NONE');
}
function sweep() { send_(); refreshStatus_(); }
function sendNow() { const r = send_(); SpreadsheetApp.getActive().toast(r.created + ' sent · ' + r.errors + ' need fixing', 'MEAL Hub', 6); }
function refreshStatus() { const n = refreshStatus_(); SpreadsheetApp.getActive().toast(n + ' case(s) updated from the Hub', 'MEAL Hub', 6); }

function cell_(v, k) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Africa/Lusaka', k === 'time' ? 'HH:mm' : 'yyyy-MM-dd');
  return String(v == null ? '' : v).trim();
}
function post_(body) {
  const res = UrlFetchApp.fetch(HUB_URL, { method: 'post', contentType: 'application/json', headers: { 'X-Intake-Key': INTAKE_KEY }, payload: JSON.stringify(body), muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Hub replied ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
  return JSON.parse(res.getContentText());
}

function send_() {
  const lock = LockService.getDocumentLock(); if (!lock.tryLock(20000)) return { created: 0, errors: 0 };
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(SHEET); const last = sh.getLastRow(); if (last < 2) return { created: 0, errors: 0 };
    const V = sh.getRange(2, 1, last - 1, HEAD.length).getValues(); const rows = [], at = [];
    V.forEach((v, i) => {
      if (v[C.send - 1] !== true || v[C.id - 1]) return;
      let ref = v[C.ref - 1]; if (!ref) { ref = SpreadsheetApp.getActive().getId().slice(0, 8) + '-' + Utilities.getUuid(); sh.getRange(i + 2, C.ref).setValue(ref); }
      const o = { srcKey: ref }; COLS.forEach((c, j) => { if (c[1]) o[c[1]] = cell_(v[j], c[1]); });
      if (STOP.test(o.cat)) o.description = 'NONE'; else o.datix = '';
      rows.push(o); at.push(i + 2);
    });
    if (!rows.length) return { created: 0, errors: 0 };
    let out; try { out = post_({ rows }); } catch (e) { at.forEach(r => sh.getRange(r, C.status).setValue('Waiting – ' + e.message.slice(0, 80))); return { created: 0, errors: rows.length }; }
    let created = 0, errors = 0; const stamp = Utilities.formatDate(new Date(), 'Africa/Lusaka', 'yyyy-MM-dd HH:mm');
    out.results.forEach((r, k) => {
      const row = at[k];
      if (r.id) { sh.getRange(row, C.id, 1, 2).setValues([[r.id, r.stop ? 'STOP – refer today' : 'Open – received']]); sh.getRange(row, C.sent).setValue(stamp); if (r.status === 'created') created++; }
      else { sh.getRange(row, C.status).setValue('Fix: ' + r.error); sh.getRange(row, C.send).setValue(false); errors++; }
    });
    return { created, errors };
  } finally { lock.releaseLock(); }
}

function refreshStatus_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET); const last = sh.getLastRow(); if (last < 2) return 0;
  const ids = sh.getRange(2, C.id, last - 1, 1).getValues().map(r => String(r[0] || ''));
  const want = ids.filter(Boolean); if (!want.length) return 0;
  const out = post_({ rows: [], statusIds: want }); let n = 0;
  ids.forEach((id, i) => {
    if (!id) return; const c = out.cases[id];
    const who = c && c.assigned ? ' – ' + c.assigned : '';
    const st = !c ? 'Removed in Hub' : c.closed ? 'Closed' + (c.responded ? ' – response: ' + c.responded : '') : c.notified ? 'Referred / notified' + who : c.ack ? 'Acknowledged' + who : 'Open – received' + who;
    sh.getRange(i + 2, C.status, 1, 3).setValues([[st, c ? c.ack : '', c ? c.closed : '']]); n++;
  });
  return n;
}
