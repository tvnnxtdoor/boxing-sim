// tests/parity.test.mjs - Stage 2B CP1: baseline captures of the ORIGINAL game plus harness fidelity checks.
// BASELINE was captured from index.html blob c727556 (main @ 188e908), tick-only stepping, mocap disabled, Node v20.
// Later checkpoints must keep every baseline entry identical in default mode and in ?legacyinput=1 mode.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createGame, runScenario, SCENARIOS, GAME_PATH, ALLOWED_NEW, firstDivergence, chainWindow, diffObjects, schemaProblems } from './harness.mjs';

const BASELINE = {"idle":{"digests":["qhu8fd","jyyne3","1lsivpg","991jye","hzp49o","ek76ey"],"startTick":null,"hitTick":null,"seen":"","final":{"t":230,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"move":{"digests":["j8irf0","1ompxah","1gsiw2a","1sp8c5w","zlwj4r","e86jhy","7uil4s","v57aiq","7rfy9m","8am8mg","1wc1woz","1sm2twl","ruigab","bo57vz","1ixssj7","3mm6kd"],"startTick":null,"hitTick":null,"seen":"","final":{"t":330,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"headGuard":{"digests":["13966b6","1d9k6lk","1eyb0fo","b9kgou","1x87j5u","sy98gx","tkx58e","1o2usag","17gevh8","kx3i6e","wwiz8t","duob5l"],"startTick":null,"hitTick":null,"seen":"blk,low","final":{"t":290,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"jab":{"digests":["jf8lbf","1312qu8","1pku89p","1xhesb"],"startTick":1,"hitTick":6,"seen":"punch,stun","final":{"t":211,"phase":"fight","round":1,"php":100,"ehp":97.103,"pst":99.55,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"cross":{"digests":["m43cho","ysifx6","5t4fq3","1qca973","ihptna"],"startTick":1,"hitTick":8,"seen":"punch,stun","final":{"t":221,"phase":"fight","round":1,"php":100,"ehp":94.089,"pst":95.82,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"leadHook":{"digests":["1548zsd","k9kqe8","1t2qamm","n3joej","18mcnue"],"startTick":1,"hitTick":9,"seen":"punch,stun","final":{"t":221,"phase":"fight","round":1,"php":100,"ehp":94.114,"pst":94.6,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"rearHook":{"digests":["1liuato","wnfaiq","10ny1hp","r8v39","8usv6l"],"startTick":1,"hitTick":10,"seen":"punch","final":{"t":221,"phase":"fight","round":1,"php":100,"ehp":92.308,"pst":91.03,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"leadUpper":{"digests":["1ix5nih","1xgtfet","146d3sp","5yjjgg","wn162"],"startTick":1,"hitTick":10,"seen":"punch,stun","final":{"t":221,"phase":"fight","round":1,"php":100,"ehp":94.56,"pst":95.38,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"rearUpper":{"digests":["goo251","qbohgf","z9fexm","1jl2uga","uok6ul"],"startTick":1,"hitTick":10,"seen":"punch","final":{"t":221,"phase":"fight","round":1,"php":100,"ehp":92.751,"pst":92.38,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"power":{"digests":["15yq7nr","qj8n0w","17wtvw5","1nok1hv","uksjjl","1kxsytv"],"startTick":1,"hitTick":7,"seen":"power,punch,stun","final":{"t":231,"phase":"fight","round":1,"php":100,"ehp":95.802,"pst":99.07,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"body":{"digests":["drykrj","183wwpw","8684p4","6utc0w","1sjbgjb"],"startTick":1,"hitTick":6,"seen":"punch,stun","final":{"t":221,"phase":"fight","round":1,"php":100,"ehp":98.478,"pst":100,"est":98.225,"thrown":1,"landed":1,"cam":0,"guard":0}},"feintChord":{"digests":["1ki6pzi","a04bm1","19z1o0b","gurp29","x2dmyb"],"startTick":1,"hitTick":null,"seen":"feint,punch","final":{"t":222,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":1,"landed":0,"cam":0,"guard":0}},"feintPreIn":{"digests":["pmtlpt","v28icg","19h6lff","1p362e5","1ag5car"],"startTick":4,"hitTick":null,"seen":"blk,feint,punch","final":{"t":224,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"feintPreOut":{"digests":["mh679i","36xump","1vue2zl","1ughlp1","aolvtu"],"startTick":5,"hitTick":10,"seen":"blk,punch,stun","final":{"t":225,"phase":"fight","round":1,"php":100,"ehp":97.103,"pst":100,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"combo":{"digests":["p4pd8x","12byzyn","ii6r9a","g9pee3","1iagids"],"startTick":1,"hitTick":6,"seen":"punch,stun","final":{"t":229,"phase":"fight","round":1,"php":100,"ehp":90.382,"pst":93.27,"est":100,"thrown":2,"landed":2,"cam":0,"guard":0}},"sidestepJab":{"digests":["qhu8fd","99wn1s","m7hhwf","1uoh4r0","1dhpr3f","1vvyh61","1ld4iy5"],"startTick":30,"hitTick":35,"seen":"punch,side,stun","final":{"t":240,"phase":"fight","round":1,"php":100,"ehp":96.415,"pst":95.76,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"pivotJab":{"digests":["qhu8fd","p8d0eb","1gv0hmi","1wc62i0","o40zug","8268v8"],"startTick":24,"hitTick":29,"seen":"piv,punch,stun","final":{"t":234,"phase":"fight","round":1,"php":100,"ehp":96.383,"pst":97.86,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"tauntHit":{"digests":["1oqhxmx","ffolm6","1tbrv5","t1xq1v"],"startTick":1,"hitTick":6,"seen":"punch,stun","final":{"t":211,"phase":"fight","round":1,"php":100,"ehp":96.21,"pst":99.42,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"openHit":{"digests":["17tbe2g","1b8npae","eqj6k2","1h0ueqt"],"startTick":1,"hitTick":6,"seen":"punch,stun","final":{"t":211,"phase":"fight","round":1,"php":100,"ehp":96.21,"pst":99.42,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"counterHit":{"digests":["o18pb5","137yso7","1qr78lb","uwo9l2"],"startTick":1,"hitTick":null,"seen":"punch,stun","final":{"t":211,"phase":"fight","round":1,"php":95.521,"ehp":100,"pst":100,"est":98.647,"thrown":1,"landed":0,"cam":0,"guard":0}},"clinchPush":{"digests":["vwfo97","1dgx5bk","1nbhbwg","1pt6yuf","1i106tf","1dovtlv","4fbyqg","1b6vbni","i4qus2","qmboct","s223fp","xb7nzd"],"startTick":null,"hitTick":null,"seen":"clinch,stun","final":{"t":293,"phase":"fight","round":1,"php":100,"ehp":98.413,"pst":100,"est":99.014,"thrown":0,"landed":1,"cam":0,"guard":0}},"push":{"digests":["b9x74d","1xhlej","u41q7e","3s9dxl"],"startTick":null,"hitTick":null,"seen":"push,stun","final":{"t":211,"phase":"fight","round":1,"php":100,"ehp":100,"pst":97.2,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"dpad":{"digests":["1mho53g","qetdo9","y9qnpl","190rdiw","1xpc0a7","foh8ri","3tsxa5","11zgzx0","9aap4a","fdg4zc","1qddidu","1ho9hek","16sb7j9"],"startTick":null,"hitTick":null,"seen":"taunt","final":{"t":300,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":1,"guard":3}},"sidestep":{"digests":["qhu8fd","99wn1s","1at1mvz","vdse0g"],"startTick":null,"hitTick":null,"seen":"side","final":{"t":213,"phase":"fight","round":1,"php":100,"ehp":100,"pst":98.16,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"pivot":{"digests":["qhu8fd","p8d0eb","1sjzqrg","6ap8my"],"startTick":null,"hitTick":null,"seen":"piv","final":{"t":213,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"aiIdle":{"digests":["1q4zn1e","hgz2g9","yiq6st","15ewu46","yjoivc","totf9c","tjoah0","1ec6bao","1jv5o8c","13ky3eh","1dnlxsy","yd6ds0","hc44zd","lsfp4r","f1x713","vef33e","ihm1mr","12ltm8f","1ochzp3","13d9zhn","12ph6qk","10hjakh","1fayjgh","bdzzdl","kh2k4c","1ntesao","1kxc9tn","9f0d1o","1esd386","1pw7xrw"],"startTick":null,"hitTick":null,"seen":"","final":{"t":900,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"aiClose":{"digests":["w9t4n","1e71vn0","13elxzk","14udlrv","z1x4w5","eim8zj","beolx7","1p9r61p","1uqh848","uh7hhu","14zm1ku","1m01asx","12z34oc","16i7cu9","labqxt","1lx2w04","oawb6z","145za6f","fp5lir","3xj9ez","yu71ye","9jog9i","v1s6o6","1896oz9","1qxq82","1k8q5en"],"startTick":366,"hitTick":371,"seen":"blk,low,punch,stun","final":{"t":806,"phase":"fight","round":1,"php":62.048,"ehp":100,"pst":83.772,"est":13.7,"thrown":1,"landed":0,"cam":0,"guard":0}},"aiSpam":{"digests":["16ett6t","1xjpec6","5wtvca","ekli2x","1skh6t3","6dh2nc","w5om5j","1v6ikal","7co75u","vw97i0","1cd8wyq","1a4kltp","12eikyx","1qyclp1","1ri8jth","1tb3iib","l71f76","jsepu2","1ognha6","1lfggh3","1wsha68","17tnlp3","1aim6z","1s68b3h","1rcav2l"],"startTick":171,"hitTick":176,"seen":"feint,punch,stun","final":{"t":770,"phase":"fight","round":1,"php":71.955,"ehp":85.553,"pst":30.13,"est":51.913,"thrown":28,"landed":5,"cam":0,"guard":0}},"touchPunch":{"digests":["1p22zd7","aa7kee","17r4u1o","r31eov","22iwfb","9z4bwt","vfpe2b","1aepp52","528azn"],"startTick":3,"hitTick":8,"seen":"punch,stun","final":{"t":265,"phase":"fight","round":1,"php":100,"ehp":83.96,"pst":87.12,"est":100,"thrown":3,"landed":3,"cam":0,"guard":0}},"touchActions":{"digests":["18y3loc","1b6ojbz","1bf5jjj","12czlq0","t622jk","wpgw5q","ap3rdu","15o29tx","12a07zc","1h4flte","6n9qls","1x9g498","7b5g36","15djcl6","1bdw7gi","tmq72m"],"startTick":null,"hitTick":null,"seen":"clinch,side,stun","final":{"t":336,"phase":"fight","round":1,"php":100,"ehp":100,"pst":98.66,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"touchGuardMove":{"digests":["1c6vj0j","1fnvgoz","z19ul8","1sel0jk","1cl7cak","jt0n0y","lp4qb8"],"startTick":null,"hitTick":null,"seen":"blk,low","final":{"t":247,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}}};

// ---- 1. baseline: the harness reproduces the recorded behavior of the original game
for (const name of Object.keys(SCENARIOS)) {
  test(`baseline: ${name}`, async () => {
    const got = await runScenario(name), want = BASELINE[name];
    assert.deepEqual(got.digests, want.digests, 'state digests');
    assert.deepEqual(got.final, want.final, 'final state summary');
    assert.equal(got.startTick, want.startTick); assert.equal(got.hitTick, want.hitTick); assert.equal(got.seen, want.seen);
  });
}
test('baseline: no scenario is vacuous (each exercises the mechanic it names)', () => {
  const need = { headGuard: 'blk,low', jab: 'punch', power: 'power', feintChord: 'feint', clinchPush: 'clinch', push: 'push', dpad: 'taunt', sidestep: 'side', pivot: 'piv', touchPunch: 'punch', touchActions: 'clinch', touchGuardMove: 'blk', feintPreIn: 'feint', combo: 'punch', sidestepJab: 'side,punch', pivotJab: 'piv,punch' };
  for (const [name, flags] of Object.entries(need)) for (const f of flags.split(',')) assert.ok(BASELINE[name].seen.split(',').includes(f), `${name} must show ${f}`);
  assert.ok(!BASELINE.feintPreOut.seen.split(',').includes('feint'), 'R2 five ticks before the punch is not a feint');
  assert.equal(BASELINE.dpad.final.cam, 1); assert.equal(BASELINE.dpad.final.guard, 3);
  assert.ok(BASELINE.aiSpam.final.php < 100 && BASELINE.aiClose.final.php < 100, 'AI scenarios must see real combat');
});

// ---- 2. harness fidelity
test('harness: every source rewrite matched the game exactly once and only stubs plus inert hooks were applied', async () => {
  const G = await createGame(); try { assert.deepEqual(G.applied, ['three', 'mocap', 'hooks', 'noai']); } finally { G.dispose(); }
});

test('harness: deterministic - the same seed gives identical digests, a different seed does not', async () => {
  const a = await runScenario('aiSpam'), b = await runScenario('aiSpam'), c = await runScenario('aiSpam', { seed: 12 });
  assert.deepEqual(a.digests, b.digests);
  assert.notDeepEqual(a.digests, c.digests);
});

test('harness: punch timing follows the game\'s own spec (hit tick = start + ceil(active start x duration))', async () => {
  const G = await createGame();
  const spec = { jab: ['lead', 'straight', 'head'], cross: ['rear', 'straight', 'head'], leadHook: ['lead', 'hook', 'head'], rearHook: ['rear', 'hook', 'head'],
    leadUpper: ['lead', 'upper', 'head'], rearUpper: ['rear', 'upper', 'head'], power: ['lead', 'straight', 'head', true], body: ['lead', 'straight', 'body'] };
  const specs = Object.fromEntries(Object.entries(spec).map(([k, a]) => [k, G.HK.spx(...a)])); G.dispose();
  for (const [name, s] of Object.entries(specs)) {
    const r = await runScenario(name);
    assert.equal(r.hitTick - r.startTick, Math.ceil(s.act[0] * s.dur - 1e-9), name);
  }
});

test('harness: gamepad stub feeds the game\'s real input code (sticks, triggers, disconnect)', async () => {
  const G = await createGame(); try {
    G.T.start(); G.tick(170);
    G.setPad([], [0, -1, 0, 0]); G.tick(1); assert.equal(G.HK.pad().on, true); assert.equal(G.HK.I().my, -1); assert.equal(G.HK.I().blk, false);
    G.setPad([7, 6]); G.tick(1); assert.equal(G.HK.I().blk, true); assert.equal(G.HK.I().low, true);
    G.disconnect(); G.tick(1); assert.equal(G.HK.pad().on, false);
  } finally { G.dispose(); }
});

test('harness: pointer stub reaches the game\'s real touch handlers on the same tick', async () => {
  const G = await createGame(); try {
    G.T.start(); G.tick(170); G.disconnect(); G.tick(2);
    const b = G.HK.BTN().find(q => q.id === 'jab'), x = b.x + b.w / 2, y = b.y + b.h / 2;
    G.pointer('pointerdown', 1, x, y); assert.equal(G.HK.held().jab, true);
    G.tick(1); assert.ok(G.g().p.punch, 'jab started on the tick after pointerdown'); assert.equal(G.HK.held().jab, true);
    G.pointer('pointerup', 1, x, y); G.tick(1); assert.equal(G.HK.held().jab, undefined);
  } finally { G.dispose(); }
});

test('harness: optional hooks and the AI switch do not change gameplay', async () => {
  const a = await runScenario('aiSpam'), b = await runScenario('aiSpam', { hooks: false }), c = await runScenario('aiSpam', { noaiRewrite: false });
  const core = r => ({ f: { ...r.final, cam: null, guard: null }, s: r.startTick, h: r.hitTick, seen: r.seen });
  assert.deepEqual(core(a), core(b)); assert.deepEqual(a.digests, c.digests);
});

test('harness: leaves no global state behind and restores Math.random', async () => {
  const G = await createGame(); G.dispose();
  assert.equal(typeof globalThis.window, 'undefined'); assert.equal(typeof globalThis.document, 'undefined');
  assert.ok(Function.prototype.toString.call(Math.random).includes('[native code]'));
});

// ---- 3. documented baseline facts (informational; M3 is expected to change the first one on purpose)
test('KNOWN baseline: rendering shares the gameplay random stream, so drawing frames changes AI outcomes', async () => {
  const run = async draw => { const G = await createGame({ seed: 11, noAI: false }); try { G.T.start(); G.tick(170, { draw }); for (let i = 0; i < 20; i++) { G.setPad([2]); G.tick(1, { draw }); G.setPad([], [0, -0.5, 0, 0]); G.tick(9, { draw }); } return G.digest(); } finally { G.dispose(); } };
  assert.notEqual(await run(false), await run(true));
});
test('KNOWN baseline: an idle player is never attacked (the AI stops at distance 1.28, outside its 1.25 attack range)', async () => {
  const r = await runScenario('aiIdle'); assert.equal(r.final.php, 100); assert.equal(r.final.ehp, 100); assert.equal(r.seen, '');
});

// ================================================================================================================
// CP1.1: per-tick regression verification. Everything above is unchanged. CHAIN was captured from the same unmodified
// original game (blob c727556) as BASELINE. Each scenario's chain is a cumulative hash over the COMPLETE state of EVERY tick
// (warm-up included), checkpointed every 10 ticks, so a one-tick difference changes every later checkpoint.
// rng = number of Math.random calls (diagnostic only; it never replaces a state comparison).
// SCHEMA = every key the original game ever puts on the game object and on a fighter.
// ================================================================================================================
const CHAIN = {"idle":{"n":230,"end":"4f0l9v","rng":23402,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq np5o9d cdhqop bqh6s8 sjx2lb 11lf8o3 4f0l9v"},"move":{"n":330,"end":"23gtr1","rng":23402,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq 1vuho4k ulxihi 12nwjtj j6bza0 jn3x0z 1yhu1tq 1je45nn 9z42bz 16o5h5t 1y06ou d42mrb 1p3qnaw 1s6pj4r 5na9x4 jehta1 23gtr1"},"headGuard":{"n":290,"end":"1eujh6b","rng":23402,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq exb07c 1y7i8f kz3s9n ot793v 1tildzg 118n0xf 12t8dj7 1nyd0c7 ubrkiy 1sotin5 jnn226 1eujh6b"},"jab":{"n":211,"end":"1hh8lb0","rng":23440,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq 1we8ew8 k3qc0l q6gl1 1jeg03c"},"cross":{"n":221,"end":"16nuys8","rng":23458,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq 1ie6moh 1rdpcf5 drrvjm 1we3zi0 geltno"},"leadHook":{"n":221,"end":"1tkjuku","rng":23458,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq svtmqi fmg0d5 f4ccsh u16ths vvzxbh"},"rearHook":{"n":221,"end":"3jxzzv","rng":23465,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq 13uhwnc 77kb2l yr7gbp rqk4to 1xtje31"},"leadUpper":{"n":221,"end":"179oem0","rng":23452,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq mcxuvw 1pn3adx 1vrowlu 4cixbj 1sqr89d"},"rearUpper":{"n":221,"end":"ye1oyr","rng":23465,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq ex4jid 1soef14 c5swp0 2oiq4z rub8lb"},"power":{"n":231,"end":"gk3jrv","rng":23446,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq bhqgz1 pyqwpn yd3uw4 izjoa8 5i3xyq 1x9cod4"},"body":{"n":221,"end":"1xddy2g","rng":23403,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq dbkbny in1znt yz2rqb jqipi7 1un7w6y"},"feintChord":{"n":222,"end":"9i896z","rng":23402,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq 141mhn1 8ortu7 whjqyp 1vngkl4 61reh8"},"feintPreIn":{"n":224,"end":"d7g9ud","rng":23402,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq vbzujs f9j5lo 1dc4r5s 137g5wa 1bk5zqg"},"feintPreOut":{"n":225,"end":"gmltop","rng":23440,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq 1p88owp 1w2etgs 7zzmkh 7kyzr5 1frcays"},"combo":{"n":229,"end":"tskn0j","rng":23496,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq 1qzmxhx 1icxe0w 1c7lisz fok6kj 1bb40dv"},"sidestepJab":{"n":240,"end":"19162ty","rng":23440,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq np5o9d 1k6kyvh 1yq3moq 1ke0njk yj6c3e m0ufct 19162ty"},"pivotJab":{"n":234,"end":"h87kvh","rng":23446,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq np5o9d wk8dpc 1oxmfdw 12o7r3x 1fxh6pe 15yvtdc"},"tauntHit":{"n":211,"end":"1ukld8i","rng":23446,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq 19cngev 1jae2i6 gat671 1l7yy1v"},"openHit":{"n":211,"end":"3e1cul","rng":23446,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq kenkc6 59zgqk e2u8y8 1d97g4"},"counterHit":{"n":211,"end":"1sk69ll","rng":23447,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq 18elhn4 1oe9fz1 y5964a rkbt95"},"clinchPush":{"n":293,"end":"5mlj9b","rng":23464,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq 1sq4kwj spx6hi 1rixcx9 ud3pmp p7a65 1hh5kjb u89ash pgsz3g p98tqc 1gootkj 1tt8gf3 169kxxt"},"push":{"n":211,"end":"1dzvn52","rng":23402,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq 898y16 1lo7f53 q7elaw 1dyib5t"},"dpad":{"n":300,"end":"1q8dzjr","rng":23402,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq lc8eke l9dzne 1n30xn9 1qed0xi 1g6r4ji w6e759 v05z62 1inm3as 6uocjg 3ifl4n 162y9mo c6mjs2 1q8dzjr"},"sidestep":{"n":213,"end":"1c7k4pq","rng":23402,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq np5o9d 1k6kyvh iktwan 1n4kgda"},"pivot":{"n":213,"end":"20jvue","rng":23402,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq np5o9d wk8dpc hf9cw2 cyhqqt"},"aiIdle":{"n":900,"end":"kejlho","rng":24103,"cp":"8ohz7u 35ihwb 1ppbd25 99tlt cgrjg2 1x8ghyp 1i6iue4 c7i5wg 1a4zc8j 1ejizkf 71pq7g 1dyczx0 iej83h 1rvwf4f 7cf7j1 uem0jk yhi3kp hty3ia 1a344r 1euob0z 1f5xer4 18ofkl0 28tdfw 19kqp00 1f28p4f xbapjn 19ojq8s 4wpcws 7oakuk 1ju7brt 1n8w6mh x2skdd 1pagmjf 57w25o m35cd6 6nyofn bbpv2p 6305f5 1f1gf2g 39vjtt 9fn9k6 1vc7gi2 1gomp5a 1wco5bo fd7arv 135ayqw 1vipmlr 4l5chp fgc8hj 13z21h9 7dk121 ytt576 12dbh31 13nttn9 1ir2ot2 1hp51vt n3dbe2 q6k002 eyxbuz 1jud6i7 1gk0krc 609x04 1hvxskk rxd7ex 2tmvci xm0u2k 8wyqpx cxdz6a vl5g5s 4mpdmc 12af16q p2v9gr 1l20bnz b8qfxh ykygyg 1wmrekb x3o5ho 1qb26q6 tw6ika 17zhl9a 2dx1pg 17rkg91 1u1roem 40gf3t kjpaky 13is8a4 zdkz94 1uyxrfw 1jqya6f kejlho"},"aiClose":{"n":806,"end":"1e71u7f","rng":24357,"cp":"nmb9b3 pn58rb 1126oss 1okk2my 7attd 1ny4kdi 5ffpf6 wb6me6 s9eeie 71yfbi 1bwilir 1r5ezbz 12k1gl4 n5ihle c50pei 1gqx99z 1o63z9y ngo3m7 oh53r0 bvp68b zrp8o 1bscm69 gcmi95 1n9xlnf 1ohkbc7 rulpho 1juld2o b9htu cpyetf 1pp5fu9 iam8oq 139g95v qz9llk lge876 p6cckh athtqx g3ps8q 1eyupey 5gr1u9 9uysci 418u8i yubtq3 1lgmrhc 13kclma rp4mru 1sq6d9q h4ykog yf78xp 10c97gg 1yav986 hdlnk0 lgfxy0 1g8erzg 8brcgd io6ld5 dkv7pb 1f047ap 1d30njo 1qby7yv nczq09 15f6bsm ytkgil 5jyhoh 1l2s1y1 xzophf 13fzawo hfajsh l1sfev 5cg5wx 128vqn2 wwnxgv 16d6phn 11njql5 m7ecnv o64k42 14biek2 3rxh2f 1ehc5e2 i2e1mo nwn37k"},"aiSpam":{"n":770,"end":"1qxp1i6","rng":24033,"cp":"1qcg36p zsng2e x1fvqh xdxr24 nfxos6 1hdaaen dibngd 1fe8eb0 1f6nmai wya7 hwbrxo 114rrq3 14im1jq 1din7gn 20pb7g ff15w0 r6x5ix rmv9qa 1d7i5bf 1453ty6 arth5u 147ud99 1feir6w 1vw7yq8 1tgx89w 15bz6j5 1xgn3ha vbvcmg qjt418 ln80by ooxbtv 1923d40 1n3qwpw ddau14 1yzzyl1 1ry8db5 bbj0o4 1mrh5zf 8xmfxg 16hu0l7 1jx2cue 1efhiw3 ptr641 1g78tia 1rkomz6 1g7vel1 167adl8 1o3yopg 13afncs stjoky 1456rjd 145m4i6 1wuod6r 174age6 14bobny qma1g7 1hl2l93 71p51n vsmvyg u2u65u 48hkwc yamfg3 hdvf4n d6tzqq sb879q 56r73x zeqn5e 1shr2va d4ibw9 ekuasu vjf0on 1a5jykc wgtxzc 1e3af2u 1tn3slq 1khp62s 1qxp1i6"},"touchPunch":{"n":265,"end":"18zdjpc","rng":23552,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq 1jbrgxj 17p0yqj 1ozx19t 1vyn12r a3ooig 19z5tfe e0in9w x8bt6b 1r1d9rr"},"touchActions":{"n":336,"end":"ckgnzk","rng":23445,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq d5myoi 1k64bhe 6xd6zh qyn01v 1yukqkx 1a5uxal 5ofxzl 1vka62r 198pd09 1kr6g27 82nz8z 6o7d3q vn9wwk 1xhogx6 156uf41 1g26sp4"},"touchGuardMove":{"n":247,"end":"14pb56d","rng":23402,"cp":"1xkivsr 13d8cfm o4smcy 1v9fosz 7utj2w 1bj79fh 1isc4bd 1mqq46 8r53en e7iyue n3xoh8 ckvmue m2tcci tjaiyz 12jabes 1466vti 1lzqaq yd2bpg 4y0nml 1pzjoua 1snr7n0 3mx2od pldhz5 ybaxk9"}};
const SCHEMA = {"g":["cl","e","fxs","how","hs","maxR","msg","p","parts","phase","pt","round","rt","shake","t","tot","winner"],"f":["advT","ai","ang","bd","blk","blkT","buf","build","cd","chain","chainT","circ","col","combo","counterT","cpAnim","cpCd","cpHand","dealt","def","dn","downT","downs","evade","flash","flow","fx","fz","getUp","gh","gl","guard","hair","hd","hit","hp","hx","hy","id","in","kds","kx","kz","landed","lost","low","mc","o","open","phase","piv","pivCd","pivReq","pt","punch","pushCd","pushT","pw","rdealt","rdowns","reacted","rkds","side","sideCd","sideReq","skin","spd","st","state","stepAmp","stun","taps","taunt","thrown","trail","turnT","x","z"]};
const HERE = fileURLToPath(new URL('.', import.meta.url));
const cpOf = name => CHAIN[name].cp.split(' ');
const origHtml = () => readFileSync(GAME_PATH, 'utf8');

// ---- per-tick baseline of the original game (state only)
for (const name of Object.keys(SCENARIOS)) {
  test(`per-tick baseline: ${name}`, async () => {
    const got = await runScenario(name), want = CHAIN[name];
    assert.equal(got.chain.n, want.n, 'tick count');
    assert.equal(got.chain.cp.length, Math.floor(want.n / 10), 'checkpoint count');
    assert.equal(got.chain.cp.join(' '), want.cp, 'state chain; first differing window: ' + JSON.stringify(chainWindow(cpOf(name), got.chain.cp)));
    assert.equal(got.chain.end, want.end);
  });
}
test('DIAGNOSTIC baseline: random-call counts match (reported separately from state comparisons)', async () => {
  const bad = [];
  for (const name of Object.keys(SCENARIOS)) { const r = await runScenario(name); if (r.rng !== CHAIN[name].rng) bad.push(`${name}: ${r.rng} vs ${CHAIN[name].rng}`); }
  assert.deepEqual(bad, []);
});
test('schema: the original game exposes exactly the recorded state keys; only documented additions are tolerated', async () => {
  const obs = { g: new Set(), f: new Set() };
  for (const name of Object.keys(SCENARIOS)) { const r = await runScenario(name); r.keys.g.forEach(k => obs.g.add(k)); r.keys.f.forEach(k => obs.f.add(k)); }
  assert.deepEqual(schemaProblems({ g: [...obs.g], f: [...obs.f] }, SCHEMA), []);
  assert.deepEqual([...obs.g].sort(), SCHEMA.g); assert.deepEqual([...obs.f].sort(), SCHEMA.f);
});
test('safeguard: no documented new-field name exists in the original game state, so excluding them hides nothing original', () => {
  for (const k of ALLOWED_NEW.game) assert.ok(!SCHEMA.g.includes(k), `game.${k}`);
  for (const k of ALLOWED_NEW.fighter) assert.ok(!SCHEMA.f.includes(k), `fighter.${k}`);
  assert.deepEqual(ALLOWED_NEW, { game: ['paused'], fighter: ['loose', 'stance', 'sid'] });
});
test('traceFull is separate: trace() is untouched and traceCompat() equals it on every tick of the original game', async () => {
  for (const name of ['jab', 'aiSpam', 'touchPunch', 'clinchPush']) {
    let ticks = 0, bad = 0;
    await runScenario(name, { onTick: G => { ticks++; if (G.traceCompat() !== G.trace()) bad++; } });
    assert.ok(ticks > 200); assert.equal(bad, 0, name);
  }
});
test('legacy-mode support: the flag is plumbed through location.search and has no effect on the original game', async () => {
  const a = await runScenario('aiSpam', { legacy: true }); assert.equal(a.chain.end, CHAIN.aiSpam.end); assert.equal(a.chain.cp.join(' '), CHAIN.aiSpam.cp);
  const G1 = await createGame({ legacy: true, query: 'preroll=2' }); try { assert.equal(G1.location().search, '?legacyinput=1&preroll=2'); } finally { G1.dispose(); }
  const G2 = await createGame({ query: '?newinput=1' }); try { assert.equal(G2.location().search, '?newinput=1'); } finally { G2.dispose(); }
  const G3 = await createGame(); try { assert.equal(G3.location().search, ''); } finally { G3.dispose(); }
});

// ---- mutation tests: the verification must catch what the CP1 periodic digests cannot
test('MUTATION temporary state change (3 ticks, gone before any periodic digest): periodic digests are blind, the chain and reporter are not', async () => {
  const inject = [{ at: 192, fn: g => { g.p.flash = 3; } }];
  const got = await runScenario('jab', { inject });
  assert.deepEqual(got.digests, BASELINE.jab.digests, 'CP1 periodic digests cannot see it');
  assert.notEqual(got.chain.end, CHAIN.jab.end); assert.notEqual(got.chain.cp.join(' '), CHAIN.jab.cp);
  const w = chainWindow(cpOf('jab'), got.chain.cp); assert.ok(w.fromTick <= 192 && 192 <= w.toTick, JSON.stringify(w));
  const d = await firstDivergence('jab', {}, { inject });
  assert.equal(d.tick, 192); assert.ok(d.fields.some(f => f.path === 'g.p.flash' && f.a === 0 && f.b === 3), JSON.stringify(d.fields));
  assert.equal(d.rngTick, null, 'state differs while random-call counts are identical, so counts cannot stand in for state');
});
test('MUTATION small permanent gameplay change in the game source is located to the exact tick and field', async () => {
  const mut = origHtml().replace('if(a.advT>0)dmg*=1.25', 'if(a.advT>0)dmg*=1.26'); assert.notEqual(mut, origHtml());
  const got = await runScenario('sidestepJab', { html: mut }); assert.notEqual(got.chain.end, CHAIN.sidestepJab.end);
  const d = await firstDivergence('sidestepJab', { html: mut }, {});
  assert.equal(d.tick, 170 + 35, 'the tick of the first affected hit'); assert.ok(d.fields.some(f => f.path === 'g.e.hp'), JSON.stringify(d.fields));
});
test('MUTATION extra random call that changes later state: detected by state, and flagged by the diagnostic count at the exact tick', async () => {
  const inject = [{ at: 200, fn: () => { Math.random(); } }];
  const got = await runScenario('aiSpam', { inject });
  assert.notEqual(got.chain.end, CHAIN.aiSpam.end); assert.notEqual(got.rng, CHAIN.aiSpam.rng);
  const d = await firstDivergence('aiSpam', {}, { inject });
  assert.equal(d.rngTick, 200); assert.ok(d.tick > 200 && d.fields.length > 0, JSON.stringify(d));
});
test('MUTATION extra random call with no state effect: state comparison still passes, the diagnostic count alone flags it', async () => {
  const inject = [{ at: 230, fn: () => { Math.random(); } }];
  const got = await runScenario('idle', { inject });
  assert.equal(got.chain.cp.join(' '), CHAIN.idle.cp); assert.equal(got.chain.end, CHAIN.idle.end);
  assert.equal(got.rng, CHAIN.idle.rng + 1);
  const d = await firstDivergence('idle', {}, { inject }); assert.equal(d.tick, null); assert.equal(d.rngTick, 230);
});
test('MUTATION undocumented new field is a difference and a schema problem; documented new fields are tolerated and nothing else', async () => {
  const bad = await runScenario('jab', { inject: [{ at: 192, fn: g => { g.p.zzz = 1; } }] });
  assert.notEqual(bad.chain.end, CHAIN.jab.end); assert.deepEqual(schemaProblems(bad.keys, SCHEMA), ['undocumented new f.zzz']);
  const ok = await runScenario('jab', { inject: [{ at: 175, fn: g => { g.p.loose = true; g.p.stance = 'southpaw'; g.p.sid = 7; g.e.loose = false; g.paused = true; } }] });
  assert.equal(ok.chain.end, CHAIN.jab.end); assert.equal(ok.chain.cp.join(' '), CHAIN.jab.cp); assert.deepEqual(schemaProblems(ok.keys, SCHEMA), []);
  const gone = await runScenario('jab', { inject: [{ at: 192, fn: g => { delete g.p.hx; } }] });
  assert.deepEqual(schemaProblems(gone.keys, SCHEMA).length, 0, 'keys are a union over all ticks, so a later deletion is caught by the state chain instead');
  assert.notEqual(gone.chain.end, CHAIN.jab.end);
});
test('MUTATION a documented-name field cannot hide a change to a real gameplay field', async () => {
  const got = await runScenario('jab', { inject: [{ at: 192, fn: g => { g.p.sid = 1; g.p.hp -= 0.001; } }] });
  assert.notEqual(got.chain.end, CHAIN.jab.end);
  const d = await firstDivergence('jab', {}, { inject: [{ at: 192, fn: g => { g.p.sid = 1; g.p.hp -= 0.001; } }] });
  assert.equal(d.tick, 192); assert.deepEqual(d.fields.map(f => f.path), ['g.p.hp']);
});
test('reporter: identical runs report no divergence; helper functions behave', async () => {
  assert.equal(await firstDivergence('aiSpam', {}, {}), null);
  assert.deepEqual(diffObjects({ a: 1, b: { c: [1, 2] } }, { a: 1, b: { c: [1, 3] } }), [{ path: 'b.c.1', a: 2, b: 3 }]);
  assert.deepEqual(diffObjects({ a: 1 }, { a: 1, z: 2 }), [{ path: 'z', a: undefined, b: 2 }]);
  assert.equal(chainWindow(['a', 'b', 'c'], ['a', 'b', 'c']), null);
  assert.deepEqual(chainWindow(['a', 'b', 'c'], ['a', 'x', 'c']), { fromTick: 11, toTick: 20, checkpoint: 1 });
});
test('reporter CLI: --diff runs and reports no difference between default and legacy mode on the original game', () => {
  const out = execFileSync(process.execPath, [HERE + 'harness.mjs', '--diff', 'jab'], { encoding: 'utf8' });
  assert.match(out, /no difference in state or random-call counts/);
});
