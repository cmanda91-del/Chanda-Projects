// Phone codes (RFC 6238 time-based codes) and a QR picture to set them up. No outside service is used.
import crypto from 'node:crypto';
const A='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret=()=>{let v=0,b=0,o='';for(const x of crypto.randomBytes(20)){v=v<<8|x;b+=8;while(b>=5){o+=A[v>>>b-5&31];b-=5}v&=(1<<b)-1}return o};
const un=s=>{let v=0,b=0;const o=[];for(const c of s){v=v<<5|A.indexOf(c);b+=5;if(b>=8){o.push(v>>>b-8&255);b-=8}v&=(1<<b)-1}return Buffer.from(o)};
export const code=(s,step)=>{const c=Buffer.alloc(8);c.writeBigUInt64BE(BigInt(step));const h=crypto.createHmac('sha1',un(s)).update(c).digest(),o=h[19]&15;return String((h.readUInt32BE(o)&0x7fffffff)%1e6).padStart(6,'0')};
// the step a code belongs to, or 0; a step at or before `last` was already used
export const match=(s,c,last=0,now=Date.now())=>{const t=Math.floor(now/3e4);if(!/^\d{6}$/.test(c))return 0;for(const d of[0,-1,1]){const k=t+d;if(k>last&&crypto.timingSafeEqual(Buffer.from(code(s,k)),Buffer.from(c)))return k}return 0};
export const recovery=()=>Array.from({length:8},()=>{const r=Array.from(crypto.randomBytes(10),b=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b%31]).join('');return r.slice(0,5)+'-'+r.slice(5)});
// QR version 6, low correction, up to 134 bytes
export function qr(text){const N=41,d=Buffer.from(text);if(d.length>134)throw Error('too long');const bits=[],put=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push(v>>i&1)};put(4,4);put(d.length,8);for(const b of d)put(b,8);put(0,Math.min(4,1088-bits.length));while(bits.length%8)bits.push(0);const D=[];for(let i=0;i<bits.length;i+=8)D.push(parseInt(bits.slice(i,i+8).join(''),2));for(let p=0;D.length<136;p^=1)D.push(p?17:236);
 const E=[],L=[];for(let i=0,x=1;i<255;i++){E[i]=x;L[x]=i;x<<=1;if(x>255)x^=285}const mul=(a,b)=>a&&b?E[(L[a]+L[b])%255]:0;let g=[1];for(let i=0;i<18;i++){const n=Array(g.length+1).fill(0);g.forEach((c,k)=>{n[k]^=c;n[k+1]^=mul(c,E[i])});g=n}
 const B=[D.slice(0,68),D.slice(68)],R=B.map(b=>{const r=[...b,...Array(18).fill(0)];for(let i=0;i<68;i++){const c=r[i];if(c)g.forEach((q,k)=>r[i+k]^=mul(q,c))}return r.slice(68)}),W=[];for(let i=0;i<68;i++)for(const b of B)W.push(b[i]);for(let i=0;i<18;i++)for(const r of R)W.push(r[i]);
 const M=Array.from({length:N},()=>Array(N).fill(null)),set=(r,c,v)=>{if(r>=0&&c>=0&&r<N&&c<N)M[r][c]=v?1:0};for(const[y,x]of[[0,0],[0,N-7],[N-7,0]])for(let r=-1;r<8;r++)for(let c=-1;c<8;c++)set(y+r,x+c,r>=0&&r<7&&c>=0&&c<7&&(r%6===0||c%6===0||(r>1&&r<5&&c>1&&c<5)));
 for(let r=-2;r<3;r++)for(let c=-2;c<3;c++)set(34+r,34+c,Math.max(Math.abs(r),Math.abs(c))!==1);for(let i=8;i<N-8;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
 let f=8<<10;for(let i=14;i>=10;i--)if(f>>i&1)f^=0x537<<i-10;f=(8<<10|f)^0x5412;const fb=i=>f>>i&1;for(let i=0;i<15;i++){const a=i<6?[i,8]:i<8?[i+1,8]:[N-15+i,8],b=i<8?[8,N-1-i]:i<9?[8,7]:[8,14-i];set(...a,fb(i));set(...b,fb(i))}set(N-8,8,1);
 let k=0;for(let x=N-1,u=true;x>0;x-=2,u=!u){if(x===6)x--;for(let j=0;j<N;j++){const y=u?N-1-j:j;for(const c of[x,x-1])if(M[y][c]===null){const v=k<W.length*8?W[k>>3]>>7-(k&7)&1:0;k++;M[y][c]=v^((y+c)%2===0?1:0)}}}
 return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 49 49" width="196" height="196" role="img" aria-label="QR code for your authenticator app"><rect x="-4" y="-4" width="49" height="49" fill="#fff"/><path d="${M.flatMap((r,y)=>r.map((v,x)=>v?`M${x} ${y}h1v1h-1z`:'')).join('')}" fill="#000"/></svg>`}
