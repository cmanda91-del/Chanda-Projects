/* Python and R running in the browser. Each loads only when first used. */
window.ENG=(()=>{let py,r;
const blobUrl=c=>new Promise(ok=>c.toBlob(b=>ok(URL.createObjectURL(b))));
async function loadPy(){await new Promise((ok,no)=>{const e=document.createElement('script');e.src='https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js';e.onload=ok;e.onerror=()=>no(Error('load'));document.head.append(e)});const y=await loadPyodide({indexURL:'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/'});await y.loadPackage(['pandas','scipy','matplotlib','statsmodels']);return y}
async function python(code,csv){py||=loadPy();let y;try{y=await py}catch(e){py=null;throw Error('load',{cause:e})}
 let t='';y.setStdout({batched:x=>t+=x+'\n'});y.setStderr({batched:()=>{}});y.globals.set('_csv',csv);
 await y.runPythonAsync('import os\nos.environ["MPLBACKEND"]="AGG"\nimport io, base64, pandas as pd\nimport matplotlib.pyplot as plt\nplt.close("all")\ndf = pd.read_csv(io.StringIO(_csv))');await y.runPythonAsync(code);
 const im=await y.runPythonAsync('_o=[]\nfor _n in plt.get_fignums():\n    _b=io.BytesIO(); plt.figure(_n).savefig(_b,format="png",dpi=110,bbox_inches="tight"); _o.append(base64.b64encode(_b.getvalue()).decode())\n"|".join(_o)');
 return{text:t,images:im?im.split('|').map(b=>'data:image/png;base64,'+b):[]}}
async function loadR(){const{WebR,ChannelType}=await import('https://webr.r-wasm.org/v0.4.2/webr.mjs');const w=new WebR({interactive:false,channelType:ChannelType.PostMessage});await w.init();return w}
async function rlang(code,csv){r||=loadR();let w;try{w=await r}catch(e){r=null;throw Error('load',{cause:e})}
 await w.FS.writeFile('/tmp/data.csv',new TextEncoder().encode(csv));const s=await new w.Shelter();try{const o=await s.captureR('d <- read.csv("/tmp/data.csv", stringsAsFactors = FALSE)\n'+code,{withAutoprint:true,captureStreams:true,captureConditions:false,captureGraphics:{width:640,height:420}});
 const images=[];for(const b of o.images||[]){const c=document.createElement('canvas');c.width=b.width;c.height=b.height;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(b,0,0);images.push(await blobUrl(c))}
 return{text:o.output.filter(x=>x.type==='stdout'||x.type==='stderr').map(x=>x.data).join('\n'),images}}finally{s.purge()}}
return{python,rlang}})();
