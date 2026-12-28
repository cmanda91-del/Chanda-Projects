// Copies each daily Excel backup to Google Drive through a small script that the owner runs in their own Google account.
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
const DAILY=/^MEAL-backup-\d{4}-\d\d-\d\d\.xlsx$/;
export const script=(key,name)=>`// Receives the daily Excel backup from your MEAL system and saves it in your Google Drive.
// Keep this script private. The key below lets the MEAL system add backups and nothing else.
const KEY = ${JSON.stringify(key)};
const FOLDER = ${JSON.stringify(name+' backups')};
const KEEP = 90; // daily files kept in the folder

function doPost(e) {
  const reply = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.key !== KEY) return reply({ error: 'key' });
    const folder = getFolder();
    if (d.ping) return reply({ ok: true, folder: folder.getUrl() });
    if (!/^MEAL-backup-\\d{4}-\\d\\d-\\d\\d\\.xlsx$/.test(d.name)) return reply({ error: 'name' });
    const old = [], same = folder.getFilesByName(d.name);
    while (same.hasNext()) old.push(same.next());
    const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(d.data), type, d.name));
    if (file.getSize() !== d.size) { file.setTrashed(true); return reply({ error: 'size' }); }
    old.forEach(f => f.setTrashed(true));
    const all = [], it = folder.getFiles();
    while (it.hasNext()) { const f = it.next(); if (/^MEAL-backup-\\d{4}-\\d\\d-\\d\\d\\.xlsx$/.test(f.getName())) all.push(f); }
    all.sort((a, b) => a.getName() < b.getName() ? 1 : -1).slice(KEEP).forEach(f => f.setTrashed(true));
    return reply({ ok: true, folder: folder.getUrl() });
  } catch (err) { return reply({ error: String(err) }); }
}

function getFolder() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('folder');
  if (id) try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (err) {}
  const f = DriveApp.createFolder(FOLDER);
  p.setProperty('folder', f.getId());
  return f;
}
`;
export function driveCopy({dir,get,set,dev}){ // get and set hold the encrypted link and key
 let busy=false,failed=0;const st=()=>get('drive')||{};
 const okUrl=u=>/^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]{20,200}\/exec$/.test(u)||(dev&&/^http:\/\/localhost:\d+\/exec/.test(u));
 async function post(url,o,ms){let r;try{r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o),redirect:'manual',signal:AbortSignal.timeout(ms)});
   for(let k=0;k<3&&r.status>=300&&r.status<400;k++){const u=new URL(r.headers.get('location')||'',url);if(!(u.protocol==='https:'&&(u.hostname==='script.google.com'||u.hostname.endsWith('.googleusercontent.com'))||(dev&&u.hostname==='localhost')))throw Error('access');r=await fetch(u,{redirect:'manual',signal:AbortSignal.timeout(ms)})}}
  catch(e){throw Error(e.message==='access'?'Google asked for a sign-in. In the script, deploy again with "Who has access" set to Anyone.':'Google Drive could not be reached.')}
  let d;try{d=JSON.parse(await r.text())}catch{throw Error(r.status===404?'That web app link was not found. Copy it again from the script.':'The script did not answer as expected. Check that it was deployed as a web app with access set to Anyone.')}
  if(d.ok)return d;throw Error(d.error==='key'?'The key does not match. Copy the script again, replace the old one and deploy a new version.':d.error==='size'?'The file arrived incomplete.':'The script reported: '+String(d.error||'no reason').slice(0,200))}
 const daily=()=>fs.readdirSync(dir).filter(f=>DAILY.test(f)).sort();
 async function sendDue(force){const s=st();if(!s.url||busy||(!force&&Date.now()-failed<6e5))return false;const F=daily(),due=force?F.slice(-1):s.sent?F.filter(f=>f>s.sent):F.slice(-1);if(!due.length)return false;busy=true;
  try{for(const f of due){const b=fs.readFileSync(path.join(dir,f));if(b.length>36e6)throw Error('The backup is over 36 MB, the most that Google accepts this way. Download it from here instead.');const d=await post(s.url,{key:s.key,name:f,size:b.length,data:b.toString('base64')},18e4),c=st();if(c.key!==s.key)return false;set('drive',{...c,sent:f>(c.sent||'')?f:c.sent,last:f,at:new Date().toISOString(),err:'',folder:String(d.folder||'').startsWith('https://drive.google.com/')?d.folder:''});console.log('Drive copy saved',f)}return true}
  catch(e){failed=Date.now();const c=st();if(c.key===s.key)set('drive',{...c,err:e.message});console.error('Drive copy failed',e.message);if(force)throw e;return false}finally{busy=false}}
 return{sendDue,busy:()=>busy,status:()=>{const s=st();return{on:!!s.url,last:s.last||'',at:s.at||'',err:s.err||'',folder:s.folder||''}},
  key:()=>{const s=st();if(s.key)return s.key;const key=crypto.randomBytes(24).toString('base64url');set('drive',{...s,key});return key},
  async link(url){url=String(url||'').trim();const s=st();if(!okUrl(url))throw Error('Paste the web app link. It starts with https://script.google.com/ and ends with /exec.');if(!s.key)throw Error('Copy the script first.');const d=await post(url,{key:s.key,ping:1},6e4);set('drive',{key:s.key,url,folder:String(d.folder||'').startsWith('https://drive.google.com/')?d.folder:''});failed=0}}}
