/* Rules shared by the server and the browser, so both calculate the same way. */
globalThis.CORE=(()=>{
const parts=i=>i.unit==='Percent'?[['n','num','numerator'],['d','den','denominator']]:i.sex==='Yes'||i.sex==='Sex'?[['f','female','female'],['m','male','male']]:i.sex==='Age'?[['u','under5','under 5 years'],['o','5plus','5 years and older']]:[['v','total','total']];
const DUE={Quarterly:[3,6,9,12],'Twice a year':[6,12],Annually:[12],'Baseline and endline':[]};
const due=(i,p)=>{const m=DUE[i.freq];return!m||m.includes(+p.slice(5,7))};
const applies=(i,org)=>!i.only||i.only===(org?.type||'');
/* returns [value, problem]; blank gives [null,null] */
function clean(i,x){const q=parts(i).map(([f])=>x?.[f]);if(q.every(v=>v===''||v==null))return[null,null];if(q.some(v=>v===''||v==null))return[null,'Fill in both figures'];if(q.some(v=>!/^\d{1,12}$/.test(String(v))))return[null,'Use whole numbers'];const o=Object.fromEntries(parts(i).map(([f],k)=>[f,+q[k]]));if(i.unit==='Percent'){if(o.n>o.d)return[null,'Numerator is above the denominator'];return[o,null]}if(!('v'in o))o.v=Object.values(o).reduce((a,b)=>a+b,0);return[o,null]}
function addTo(t,vals){for(const k in vals){const a=t[k]||={},b=vals[k];for(const f in b)a[f]=(a[f]||0)+b[f]}}
const one=(i,x)=>!x?null:i.unit==='Percent'?(x.d?x.n/x.d*100:null):x.v??null;
/* values far from the site's own median for the year */
function outliers(recs,inds){const by=new Map();for(const r of recs)if(r.status!=='Draft'){let a=by.get(r.org);if(!a)by.set(r.org,a=[]);a.push(r)}const o=[];for(const[org,L]of by)for(const i of inds){if(i.agg==='Latest month')continue;const v=[];for(const r of L){const x=one(i,r.values[i.id]);if(x!=null)v.push([r.period,x])}if(v.length<5)continue;const m=v.map(z=>z[1]).sort((a,b)=>a-b)[v.length>>1];if(m<5)continue;for(const[p,x]of v)if(x>m*2||x<m*.4)o.push({s:org,i:i.id,p,v:x,m,k:Math.max(x/m,m/Math.max(x,.01))})}return o.sort((a,b)=>b.k-a.k)}
const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
return{parts,due,applies,clean,addTo,one,outliers,slug}})();
