const D=Math.PI/180;
const rot=(ax,a)=>{a*=D;const c=Math.cos(a),s=Math.sin(a);return ax==='X'?[1,0,0,0,c,-s,0,s,c]:ax==='Y'?[c,0,s,0,1,0,-s,0,c]:[c,-s,0,s,c,0,0,0,1]};
const mm=(a,b)=>{const r=new Array(9);for(let i=0;i<3;i++)for(let j=0;j<3;j++)r[i*3+j]=a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j];return r};
const mv=(m,v)=>[m[0]*v[0]+m[1]*v[1]+m[2]*v[2],m[3]*v[0]+m[4]*v[1]+m[5]*v[2],m[6]*v[0]+m[7]*v[1]+m[8]*v[2]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(a[0],a[1],a[2]);
const nrm=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]};
export async function loadClip(url){
const fl=await import('https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js');
const r=await fetch(url);if(!r.ok)throw new Error('download failed '+r.status);
const buf=new Uint8Array(await r.arrayBuffer());
if(/\.zip$/i.test(url)){const z=fl.unzipSync(buf);const k=Object.keys(z).find(n=>/\.bvh$/i.test(n));if(!k)throw new Error('no bvh in zip');return fl.strFromU8(z[k])}
return new TextDecoder().decode(buf)}
export function parseBVH(txt){
const lines=txt.split(/\r?\n/);let i=0;const J=[],st=[];let cur=null,nch=0;
for(;i<lines.length;){const t=lines[i++].trim().split(/\s+/);const k=t[0];
if(k==='MOTION')break;
if(k==='ROOT'||k==='JOINT'){cur={name:t[1],parent:st.length?st[st.length-1]:null,off:[0,0,0],ch:[],i:J.length,s:0};J.push(cur)}
else if(k==='End'){cur={name:'End',parent:st[st.length-1],off:[0,0,0],ch:[],i:J.length,s:0};J.push(cur)}
else if(k==='OFFSET'&&cur)cur.off=[+t[1],+t[2],+t[3]];
else if(k==='CHANNELS'&&cur){cur.ch=t.slice(2);cur.s=nch;nch+=cur.ch.length}
else if(k==='{')st.push(cur);else if(k==='}')st.pop()}
let n=0,dt=1/120;const rows=[];
for(;i<lines.length;i++){const l=lines[i].trim();if(!l)continue;
if(/^Frames:/i.test(l)){n=+l.split(/\s+/)[1];continue}
if(/^Frame Time:/i.test(l)){dt=+l.split(/:\s*/)[1];continue}
const v=l.split(/\s+/).map(Number);if(v.length>=nch)rows.push(v)}
return{J:J,rows:rows,dt:dt,nch:nch}}
function fkFrame(J,row){const R=[],P=[];
for(const j of J){let lp=j.off.slice(),Rl=[1,0,0,0,1,0,0,0,1];
for(let c=0;c<j.ch.length;c++){const nm=j.ch[c],v=row[j.s+c];
if(nm==='Xposition')lp[0]+=v;else if(nm==='Yposition')lp[1]+=v;else if(nm==='Zposition')lp[2]+=v;
else if(/rotation/i.test(nm))Rl=mm(Rl,rot(nm[0].toUpperCase(),v))}
if(j.parent){const p=j.parent,pw=mv(R[p.i],lp);R[j.i]=mm(R[p.i],Rl);P[j.i]=[P[p.i][0]+pw[0],P[p.i][1]+pw[1],P[p.i][2]+pw[2]]}
else{R[j.i]=Rl;P[j.i]=lp}}
return P}
function findJ(J,side,part){const S=side,s=side[0];
const names=part==='upper'?[S+'Arm',S+'UpperArm',S+'Shoulder',s+'UpperArm',s+'Arm']:part==='fore'?[S+'ForeArm',S+'Forearm',s+'ForeArm',s+'LowArm']:[S+'Hand',s+'Hand'];
for(const n of names){const j=J.find(x=>x.name.toLowerCase()===n.toLowerCase());if(j)return j}return null}
export function extract(bvh,opt){opt=opt||{};const J=bvh.J,N=24;
const jl={L:[findJ(J,'Left','upper'),findJ(J,'Left','fore'),findJ(J,'Left','hand')],R:[findJ(J,'Right','upper'),findJ(J,'Right','fore'),findJ(J,'Right','hand')]};
for(const k of ['L','R'])if(jl[k].some(x=>!x))throw new Error('arm joints not found: '+J.map(x=>x.name).join(','));
const F=bvh.rows.map(r=>fkFrame(J,r));const nF=F.length;
const arm={};for(const k of ['L','R']){const a=jl[k];arm[k]=F.map(P=>sub(P[a[2].i],P[a[0].i]))}
const aLen=[];for(const k of ['L','R'])for(let t=0;t<nF;t+=5){const P=F[t],a=jl[k];aLen.push(len(sub(P[a[1].i],P[a[0].i]))+len(sub(P[a[2].i],P[a[1].i])))}
aLen.sort((a,b)=>a-b);const AL=aLen[aLen.length>>1];
const up=[0,1,0];
const lat=F.map(P=>{const l=sub(P[jl.L[0].i],P[jl.R[0].i]);return nrm([l[0],0,l[2]])});
const fw0=lat.map(l=>nrm([l[1]*up[2]-l[2]*up[1],0,l[0]*up[1]-l[1]*up[0]]));
const ext={L:arm.L.map(v=>len(v)/AL),R:arm.R.map(v=>len(v)/AL)};
const out=[];let votes=0;
for(const k of ['L','R']){const e=ext[k];
for(let t=6;t<nF-6;t++){let ok=e[t]>.72;if(!ok)continue;
for(let d=-6;d<=6;d++)if(e[t+d]>e[t]||(e[t+d]===e[t]&&d<0))ok=false;if(!ok)continue;
let s=t,mn=e[t];for(let d=1;d<=36&&t-d>=0;d++)if(e[t-d]<mn){mn=e[t-d];s=t-d}
let en=t,mx=e[t];for(let d=1;d<=36&&t+d<nF;d++)if(e[t+d]<mx){mx=e[t+d];en=t+d}
if(e[t]-mn<.3)continue;
out.push({k:k,s:s,p:t,e:en});
votes+=dot(arm[k][t],fw0[t])>0?1:-1}}
const sg=votes>=0?1:-1;
const trajs=out.map(o=>{const tr=[];
for(let q=0;q<N;q++){const tf=o.s+(o.e-o.s)*q/(N-1),t0=Math.floor(tf),t1=Math.min(nF-1,t0+1),u=tf-t0;
const a=arm[o.k][t0],b=arm[o.k][t1],v=[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u];
const l=lat[Math.round(tf)],f=fw0[Math.round(tf)];
tr.push([+(dot(v,l)*(o.k==='L'?1:-1)/AL).toFixed(3),+(v[1]/AL).toFixed(3),+(dot(v,f)*sg/AL).toFixed(3)])}
return{k:o.k,tr:tr,dur:(o.e-o.s)*bvh.dt}});
const bank={lead:{straight:[],hook:[],upper:[]},rear:{straight:[],hook:[],upper:[]}};
const info=[];
for(const o of trajs){const tr=o.tr;let pi=0;for(let q=1;q<N;q++)if(tr[q][2]>tr[pi][2])pi=q;
const S=tr[0],P=tr[pi];let dev=0,low=0;
for(let q=0;q<=pi;q++){const u=pi?q/pi:0,lx=S[0]+(P[0]-S[0])*u,ly=S[1]+(P[1]-S[1])*u;if(Math.abs(tr[q][0]-lx)>Math.abs(dev))dev=tr[q][0]-lx;low=Math.min(low,tr[q][1]-ly)}
const kind=(P[1]-S[1])>.35||low<-.2?'upper':Math.abs(dev)>.3?'hook':'straight';
const hand=(opt.flip?o.k==='R':o.k==='L')?'lead':'rear';
if(P[2]>.6){bank[hand][kind].push(tr);info.push({hand:hand,kind:kind,dur:+o.dur.toFixed(2),reach:P[2],dev:+dev.toFixed(2),rise:+(P[1]-S[1]).toFixed(2)})}}
return{bank:bank,info:info,armLen:AL,frames:nF,fps:1/bvh.dt}}
export function merge(a,b){for(const h of ['lead','rear'])for(const k of ['straight','hook','upper'])a[h][k]=a[h][k].concat(b[h][k]);return a}
