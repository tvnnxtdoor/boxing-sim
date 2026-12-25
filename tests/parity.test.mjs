// tests/parity.test.mjs - Stage 2B CP1: baseline captures of the ORIGINAL game plus harness fidelity checks.
// BASELINE was captured from index.html blob c727556 (main @ 188e908), tick-only stepping, mocap disabled, Node v20.
// Later checkpoints must keep every baseline entry identical in default mode and in ?legacyinput=1 mode.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, runScenario, SCENARIOS } from './harness.mjs';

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
