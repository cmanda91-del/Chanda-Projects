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
/* values far from the site's own median for the year. With 8 or more sites, the usual rise and fall of each month across all sites is taken out first, so a malaria peak is not flagged and a site that misses the peak is. */
function outliers(recs,inds){const by=new Map();for(const r of recs)if(r.status!=='Draft'){let a=by.get(r.org);if(!a)by.set(r.org,a=[]);a.push(r)}const o=[],M=new Map(),F=new Map(),R=new Map(),mid=a=>a.sort((x,y)=>x-y)[a.length>>1];for(const[org,L]of by)for(const i of inds){if(i.agg==='Latest month')continue;const v=[];for(const r of L){const x=one(i,r.values[i.id]);if(x!=null)v.push([r.period,x])}if(v.length<5)continue;const m=mid(v.map(z=>z[1]));if(m<5)continue;M.set(i.id+'|'+org,{v,m});for(const[p,x]of v){const k=i.id+'|'+p;let a=R.get(k);if(!a)R.set(k,a=[]);a.push(x/m)}}for(const[k,a]of R)if(a.length>=8)F.set(k,Math.max(.05,mid(a)));for(const[org]of by)for(const i of inds){if(i.agg==='Latest month')continue;const z=M.get(i.id+'|'+org);if(!z)continue;for(const[p,x]of z.v){const e=z.m*(F.get(i.id+'|'+p)??1);if(x>e*2||x<e*.4)o.push({s:org,i:i.id,p,v:x,m:e,k:Math.max(x/e,e/Math.max(x,.01))})}}return o.sort((a,b)=>b.k-a.k)}
/* figures that should agree with each other in the same report. a and b are "indicator.figure"; '=' means equal, '<' means a is no more than b; tol is the difference allowed, in percent */
const RULES=[['cases.v','=','tpr.n'],['tpr.d','=','tested.n'],['act.d','<','cases.v'],['chw.d','=','cases.v'],['severe.d','<','cases.v'],['deaths.v','<','cases.v'],['rdt.d','=','alu.d'],['iptp.d','=','anc.d'],['mal-1-1.v','=','mal-1-3.n'],['mal-1-3.d','=','mal-2-1.n'],['mal-2-2.d','<','mal-1-1.v'],['mal-2-3.d','<','mal-1-1.v'],['mal-1-2.v','<','mal-1-1.v'],['mch-1-2.d','=','mch-1-1.d'],['mch-4-4.d','=','mch-1-1.d'],['mch-2-1.d','=','mch-2-2.d'],['mch-1-4.d','=','mch-1-3.v']];
const rulesFor=(inds,saved)=>{const K=new Set(inds.flatMap(i=>[...parts(i).map(q=>i.id+'.'+q[0]),...(i.unit==='Percent'?[]:[i.id+'.v'])]));return(saved||RULES.map(([a,op,b])=>({a,op,b,tol:op==='='?5:0}))).filter(r=>K.has(r.a)&&K.has(r.b)&&r.a!==r.b)};
const fig=(vals,k)=>{const j=k.lastIndexOf('.'),x=vals?.[k.slice(0,j)]?.[k.slice(j+1)];return x==null?null:+x};
/* null when either figure is blank, true when they agree */
const agrees=(r,vals)=>{const a=fig(vals,r.a),b=fig(vals,r.b),t=(+r.tol||0)/100;if(a==null||b==null)return null;return r.op==='<'?a<=b*(1+t)+1e-9:Math.abs(a-b)<=Math.max(Math.abs(a),Math.abs(b))*t+1e-9};
const dueOn=(p,day)=>{let[y,m]=p.split('-').map(Number);if(++m>12){m=1;y++}const z=n=>String(n).padStart(2,'0');return y+'-'+z(m)+'-'+z(Math.min(28,+day||7))};
const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
return{rulesFor,fig,agrees,dueOn,parts,due,applies,clean,addTo,one,outliers,slug}})();
