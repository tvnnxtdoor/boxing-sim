// tools/preview-edits.mjs - the single source of truth for how preview.html is derived from index.html (used by the generator and by the tests).
export const BASE_BLOB = '5d6078461f045d90fb3a8aafc9e6a55857b29c82';
const GATE_OWN = 'packOwn()';
export const EDITS = [
  { id: 'state', from: `let BR=null;\n`,
    to: `let BR=null;\nconst PREVIEW_BASE='${BASE_BLOB}';\nlet PK=null;\nfunction packOff(){const p=PK;PK=null;try{if(p&&p.teardown)p.teardown()}catch(e){}}\nfunction pe(t,a,d,s,x){if(PK&&PK.event){try{PK.event(t,a,d,s,x)}catch(e){packOff()}}}\nfunction packMute(){if(PK&&PK.mute){try{return PK.mute()===true}catch(e){packOff()}}return false}\nfunction packOwn(){if(PK&&PK.own){try{return PK.own()===true}catch(e){packOff()}}return false}\n` },
  { id: 'audio-mute', from: `function tone(f0,f1,d,v,type){if(!AC)return;`, to: `function tone(f0,f1,d,v,type){if(!AC||packMute())return;` },
  { id: 'bell', from: `function bell(){tone(900,880,1.2,.3,'sine')}`, to: `function bell(){pe('bell');tone(900,880,1.2,.3,'sine')}` },
  { id: 'evade', from: `fx(d,d.evade?'DODGED':'SLIPPED','#8ff');`, to: `fx(d,d.evade?'DODGED':'SLIPPED','#8ff');pe('evade',a,d,s);` },
  { id: 'block', from: `fx(d,'BLOCKED','#fc6');thump(.3);`, to: `fx(d,'BLOCKED','#fc6');thump(.3);pe('block',a,d,s);` },
  { id: 'hit', from: `fx(d,(counter?'COUNTER! ':'')+(dmg>8?'BIG HIT':head?'HIT':'BODY SHOT'),dmg>8?'#f55':'#fff');thump(Math.min(1,dmg/9));`,
    to: `fx(d,(counter?'COUNTER! ':'')+(dmg>8?'BIG HIT':head?'HIT':'BODY SHOT'),dmg>8?'#f55':'#fff');thump(Math.min(1,dmg/9));pe('hit',a,d,s,{dmg:dmg,counter:counter,head:head});` },
  { id: 'knockdown', from: `g.shake=14;fx(d,'KNOCKDOWN!','#f33');thump(1)}`, to: `g.shake=14;fx(d,'KNOCKDOWN!','#f33');thump(1);pe('knockdown',a,d,null,fatal)}` },
  { id: 'shove', from: `fx(o,'SHOVE','#fff');thump(.5)}`, to: `fx(o,'SHOVE','#fff');thump(.5);pe('shove',f,o)}` },
  { id: 'clinch', from: `g.cl={a:f,b:o,t:0,dur:Math.round(rand(100,170))};fx(f,'CLINCH','#fff')}`, to: `g.cl={a:f,b:o,t:0,dur:Math.round(rand(100,170))};fx(f,'CLINCH','#fff');pe('clinch',f,o)}` },
  { id: 'throw', from: `f.chainT=g.t;if(fl&&!f.ai&&f.chain.length>=3)fx(f,'COMBO x'+f.chain.length,'#ff0')}\nreturn true}`,
    to: `f.chainT=g.t;if(fl&&!f.ai&&f.chain.length>=3)fx(f,'COMBO x'+f.chain.length,'#ff0')}\npe('throw',f,null,s);return true}` },
  { id: 'rise', from: `function rise(f){f.state='stun';f.stun=40;`, to: `function rise(f){pe('rise',f);f.state='stun';f.stun=40;` },
  { id: 'render', from: `renderer.render(scene,cam3)}`,
    to: `if(PK&&PK.pre){try{PK.pre(cam3)}catch(e){packOff()}}renderer.render(scene,cam3);if(PK&&PK.post){try{PK.post()}catch(e){packOff()}}}` },
  { id: 'own-particles', from: `for(let i=0;i<g.parts.length;i++){const q=g.parts[i],p=proj(`, to: `if(!${GATE_OWN})for(let i=0;i<g.parts.length;i++){const q=g.parts[i],p=proj(` },
  { id: 'own-texts', from: `for(let i=0;i<g.fxs.length;i++){const q=g.fxs[i],p=proj(`, to: `if(!${GATE_OWN})for(let i=0;i<g.fxs.length;i++){const q=g.fxs[i],p=proj(` },
  { id: 'hud-gate', from: `function hud(){\nconst bw=W*.34,fs=Math.max(12,H*.03);`,
    to: `function hud(){\nif(PK&&PK.hud&&g.phase!=='title'){let ok=false;ctx.save();try{ok=PK.hud(ctx,W,H,g)===true}catch(e){packOff()}ctx.restore();if(ok){hudTail();return}}\nconst bw=W*.34,fs=Math.max(12,H*.03);` },
  { id: 'cache-read', from: `const c=localStorage.getItem('mcb1');`, to: `const c=localStorage.getItem('bsx-preview:mcb1')||localStorage.getItem('mcb1');` },
  { id: 'cache-write', from: `localStorage.setItem('mcb1',JSON.stringify(MCB))`, to: `localStorage.setItem('bsx-preview:mcb1',JSON.stringify(MCB))` },
  { id: 'loader', from: `try{BR=BRIDGE.create(GAME_API)||null}catch(e){BR=null}}\nresize();newMatch('title');`,
    to: `try{BR=BRIDGE.create(GAME_API)||null}catch(e){BR=null}}\n` +
`function hudTail(){if(g.phase==='title')title();if(testMode)testScr();if(!padOn()&&g.phase!=='title'){touchUI()}if(showDbg)dbg();hookDraw()}\n` +
`const PACKM=new URLSearchParams(location.search).get('pack')==='0'?null:await Promise.race([import('./pack/index.js').catch(()=>null),new Promise(r=>setTimeout(()=>r(null),6000))]);\n` +
`if(PACKM&&PACKM.create){try{PK=PACKM.create(Object.freeze({apiVersion:1,base:PREVIEW_BASE,search:location.search,THREE:THREE,scene:scene,renderer:renderer,cam3:cam3,models:models,CAM:CAM,game:()=>g,size:()=>({W:W,H:H,DPR:DPR}),camMode:()=>camMode,camLabelT:()=>camLabelT,diff:()=>diff,guards:()=>GUARDS,ac:()=>AC,unlock:audio}))||null}catch(e){packOff()}}\n` +
`resize();newMatch('title');` },
];
