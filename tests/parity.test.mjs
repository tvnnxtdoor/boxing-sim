// tests/parity.test.mjs - Stage 2B CP1: baseline captures of the ORIGINAL game plus harness fidelity checks.
// BASELINE was captured from index.html blob c727556 (main @ 188e908), tick-only stepping, mocap disabled, Node v20.
// The first 31 entries are the original CP1 scenarios and must never change (fingerprinted below). Entries 32-48 (CP2a) characterize
// the original game's strike-buffer behavior and the harness additions; they were captured from the same unmodified game.
// Later checkpoints must keep every baseline entry identical in default mode and in ?legacyinput=1 mode.
// index.html state: these tests run against the original game (blob c727556) and also accept ONE explicitly pinned integrated version
// (INTEGRATED_BLOBS below, empty until that version is approved). Any other index.html fails the 'index.html is pinned' test.
// KNOWN LIMITATION (do not claim otherwise): the buffer clear inside knockdown() is not independently verified. See the note above the
// buffer characterization test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createGame, runScenario, SCENARIOS, GAME_PATH, BRIDGE_PATH, ALLOWED_NEW, firstDivergence, chainWindow, diffObjects, schemaProblems, hash64 } from './harness.mjs';

const ORIGINAL_INDEX_BLOB = 'c727556c3859208b103e72ef7ffbf56d0b4c14f4';
const INTEGRATED_BLOBS = ['5d6078461f045d90fb3a8aafc9e6a55857b29c82'];  // append the approved integrated index.html blob here when it is committed (empty = only the original is accepted)
const BRIDGE_IMPORT = "import('./input-bridge.js')";
const blobSha = buf => createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest('hex');

const BASELINE = {"idle":{"digests":["qhu8fd","jyyne3","1lsivpg","991jye","hzp49o","ek76ey"],"startTick":null,"hitTick":null,"seen":"","final":{"t":230,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"move":{"digests":["j8irf0","1ompxah","1gsiw2a","1sp8c5w","zlwj4r","e86jhy","7uil4s","v57aiq","7rfy9m","8am8mg","1wc1woz","1sm2twl","ruigab","bo57vz","1ixssj7","3mm6kd"],"startTick":null,"hitTick":null,"seen":"","final":{"t":330,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"headGuard":{"digests":["13966b6","1d9k6lk","1eyb0fo","b9kgou","1x87j5u","sy98gx","tkx58e","1o2usag","17gevh8","kx3i6e","wwiz8t","duob5l"],"startTick":null,"hitTick":null,"seen":"blk,low","final":{"t":290,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"jab":{"digests":["jf8lbf","1312qu8","1pku89p","1xhesb"],"startTick":1,"hitTick":6,"seen":"punch,stun","final":{"t":211,"phase":"fight","round":1,"php":100,"ehp":97.103,"pst":99.55,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"cross":{"digests":["m43cho","ysifx6","5t4fq3","1qca973","ihptna"],"startTick":1,"hitTick":8,"seen":"punch,stun","final":{"t":221,"phase":"fight","round":1,"php":100,"ehp":94.089,"pst":95.82,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"leadHook":{"digests":["1548zsd","k9kqe8","1t2qamm","n3joej","18mcnue"],"startTick":1,"hitTick":9,"seen":"punch,stun","final":{"t":221,"phase":"fight","round":1,"php":100,"ehp":94.114,"pst":94.6,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"rearHook":{"digests":["1liuato","wnfaiq","10ny1hp","r8v39","8usv6l"],"startTick":1,"hitTick":10,"seen":"punch","final":{"t":221,"phase":"fight","round":1,"php":100,"ehp":92.308,"pst":91.03,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"leadUpper":{"digests":["1ix5nih","1xgtfet","146d3sp","5yjjgg","wn162"],"startTick":1,"hitTick":10,"seen":"punch,stun","final":{"t":221,"phase":"fight","round":1,"php":100,"ehp":94.56,"pst":95.38,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"rearUpper":{"digests":["goo251","qbohgf","z9fexm","1jl2uga","uok6ul"],"startTick":1,"hitTick":10,"seen":"punch","final":{"t":221,"phase":"fight","round":1,"php":100,"ehp":92.751,"pst":92.38,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"power":{"digests":["15yq7nr","qj8n0w","17wtvw5","1nok1hv","uksjjl","1kxsytv"],"startTick":1,"hitTick":7,"seen":"power,punch,stun","final":{"t":231,"phase":"fight","round":1,"php":100,"ehp":95.802,"pst":99.07,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"body":{"digests":["drykrj","183wwpw","8684p4","6utc0w","1sjbgjb"],"startTick":1,"hitTick":6,"seen":"punch,stun","final":{"t":221,"phase":"fight","round":1,"php":100,"ehp":98.478,"pst":100,"est":98.225,"thrown":1,"landed":1,"cam":0,"guard":0}},"feintChord":{"digests":["1ki6pzi","a04bm1","19z1o0b","gurp29","x2dmyb"],"startTick":1,"hitTick":null,"seen":"feint,punch","final":{"t":222,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":1,"landed":0,"cam":0,"guard":0}},"feintPreIn":{"digests":["pmtlpt","v28icg","19h6lff","1p362e5","1ag5car"],"startTick":4,"hitTick":null,"seen":"blk,feint,punch","final":{"t":224,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"feintPreOut":{"digests":["mh679i","36xump","1vue2zl","1ughlp1","aolvtu"],"startTick":5,"hitTick":10,"seen":"blk,punch,stun","final":{"t":225,"phase":"fight","round":1,"php":100,"ehp":97.103,"pst":100,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"combo":{"digests":["p4pd8x","12byzyn","ii6r9a","g9pee3","1iagids"],"startTick":1,"hitTick":6,"seen":"punch,stun","final":{"t":229,"phase":"fight","round":1,"php":100,"ehp":90.382,"pst":93.27,"est":100,"thrown":2,"landed":2,"cam":0,"guard":0}},"sidestepJab":{"digests":["qhu8fd","99wn1s","m7hhwf","1uoh4r0","1dhpr3f","1vvyh61","1ld4iy5"],"startTick":30,"hitTick":35,"seen":"punch,side,stun","final":{"t":240,"phase":"fight","round":1,"php":100,"ehp":96.415,"pst":95.76,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"pivotJab":{"digests":["qhu8fd","p8d0eb","1gv0hmi","1wc62i0","o40zug","8268v8"],"startTick":24,"hitTick":29,"seen":"piv,punch,stun","final":{"t":234,"phase":"fight","round":1,"php":100,"ehp":96.383,"pst":97.86,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"tauntHit":{"digests":["1oqhxmx","ffolm6","1tbrv5","t1xq1v"],"startTick":1,"hitTick":6,"seen":"punch,stun","final":{"t":211,"phase":"fight","round":1,"php":100,"ehp":96.21,"pst":99.42,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"openHit":{"digests":["17tbe2g","1b8npae","eqj6k2","1h0ueqt"],"startTick":1,"hitTick":6,"seen":"punch,stun","final":{"t":211,"phase":"fight","round":1,"php":100,"ehp":96.21,"pst":99.42,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"counterHit":{"digests":["o18pb5","137yso7","1qr78lb","uwo9l2"],"startTick":1,"hitTick":null,"seen":"punch,stun","final":{"t":211,"phase":"fight","round":1,"php":95.521,"ehp":100,"pst":100,"est":98.647,"thrown":1,"landed":0,"cam":0,"guard":0}},"clinchPush":{"digests":["vwfo97","1dgx5bk","1nbhbwg","1pt6yuf","1i106tf","1dovtlv","4fbyqg","1b6vbni","i4qus2","qmboct","s223fp","xb7nzd"],"startTick":null,"hitTick":null,"seen":"clinch,stun","final":{"t":293,"phase":"fight","round":1,"php":100,"ehp":98.413,"pst":100,"est":99.014,"thrown":0,"landed":1,"cam":0,"guard":0}},"push":{"digests":["b9x74d","1xhlej","u41q7e","3s9dxl"],"startTick":null,"hitTick":null,"seen":"push,stun","final":{"t":211,"phase":"fight","round":1,"php":100,"ehp":100,"pst":97.2,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"dpad":{"digests":["1mho53g","qetdo9","y9qnpl","190rdiw","1xpc0a7","foh8ri","3tsxa5","11zgzx0","9aap4a","fdg4zc","1qddidu","1ho9hek","16sb7j9"],"startTick":null,"hitTick":null,"seen":"taunt","final":{"t":300,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":1,"guard":3}},"sidestep":{"digests":["qhu8fd","99wn1s","1at1mvz","vdse0g"],"startTick":null,"hitTick":null,"seen":"side","final":{"t":213,"phase":"fight","round":1,"php":100,"ehp":100,"pst":98.16,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"pivot":{"digests":["qhu8fd","p8d0eb","1sjzqrg","6ap8my"],"startTick":null,"hitTick":null,"seen":"piv","final":{"t":213,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"aiIdle":{"digests":["1q4zn1e","hgz2g9","yiq6st","15ewu46","yjoivc","totf9c","tjoah0","1ec6bao","1jv5o8c","13ky3eh","1dnlxsy","yd6ds0","hc44zd","lsfp4r","f1x713","vef33e","ihm1mr","12ltm8f","1ochzp3","13d9zhn","12ph6qk","10hjakh","1fayjgh","bdzzdl","kh2k4c","1ntesao","1kxc9tn","9f0d1o","1esd386","1pw7xrw"],"startTick":null,"hitTick":null,"seen":"","final":{"t":900,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"aiClose":{"digests":["w9t4n","1e71vn0","13elxzk","14udlrv","z1x4w5","eim8zj","beolx7","1p9r61p","1uqh848","uh7hhu","14zm1ku","1m01asx","12z34oc","16i7cu9","labqxt","1lx2w04","oawb6z","145za6f","fp5lir","3xj9ez","yu71ye","9jog9i","v1s6o6","1896oz9","1qxq82","1k8q5en"],"startTick":366,"hitTick":371,"seen":"blk,low,punch,stun","final":{"t":806,"phase":"fight","round":1,"php":62.048,"ehp":100,"pst":83.772,"est":13.7,"thrown":1,"landed":0,"cam":0,"guard":0}},"aiSpam":{"digests":["16ett6t","1xjpec6","5wtvca","ekli2x","1skh6t3","6dh2nc","w5om5j","1v6ikal","7co75u","vw97i0","1cd8wyq","1a4kltp","12eikyx","1qyclp1","1ri8jth","1tb3iib","l71f76","jsepu2","1ognha6","1lfggh3","1wsha68","17tnlp3","1aim6z","1s68b3h","1rcav2l"],"startTick":171,"hitTick":176,"seen":"feint,punch,stun","final":{"t":770,"phase":"fight","round":1,"php":71.955,"ehp":85.553,"pst":30.13,"est":51.913,"thrown":28,"landed":5,"cam":0,"guard":0}},"touchPunch":{"digests":["1p22zd7","aa7kee","17r4u1o","r31eov","22iwfb","9z4bwt","vfpe2b","1aepp52","528azn"],"startTick":3,"hitTick":8,"seen":"punch,stun","final":{"t":265,"phase":"fight","round":1,"php":100,"ehp":83.96,"pst":87.12,"est":100,"thrown":3,"landed":3,"cam":0,"guard":0}},"touchActions":{"digests":["18y3loc","1b6ojbz","1bf5jjj","12czlq0","t622jk","wpgw5q","ap3rdu","15o29tx","12a07zc","1h4flte","6n9qls","1x9g498","7b5g36","15djcl6","1bdw7gi","tmq72m"],"startTick":null,"hitTick":null,"seen":"clinch,side,stun","final":{"t":336,"phase":"fight","round":1,"php":100,"ehp":100,"pst":98.66,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"touchGuardMove":{"digests":["1c6vj0j","1fnvgoz","z19ul8","1sel0jk","1cl7cak","jt0n0y","lp4qb8"],"startTick":null,"hitTick":null,"seen":"blk,low","final":{"t":247,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"bufLastWins":{"digests":["16g0iz4","172uscw","iekr9f","28gfbd","sqdk2r","h4g6zl"],"startTick":1,"hitTick":6,"seen":"punch,stun","seenX":"","punches":"1:lead:straight 13:lead:hook","buf":"3+ 13-","final":{"t":235,"phase":"fight","round":1,"php":100,"ehp":90.407,"pst":92.98,"est":100,"thrown":2,"landed":2,"cam":0,"guard":0}},"bufEarlyCross":{"digests":["p4pd8x","12byzyn","ii6r9a","g9pee3","1iagids","1r7fb99"],"startTick":1,"hitTick":6,"seen":"punch,stun","seenX":"","punches":"1:lead:straight 13:rear:straight","buf":"4+ 13-","final":{"t":234,"phase":"fight","round":1,"php":100,"ehp":90.382,"pst":93.92,"est":100,"thrown":2,"landed":2,"cam":0,"guard":0}},"bufLateCross":{"digests":["jf8lbf","12byzyn","ii6r9a","g9pee3","1iagids","1r7fb99","126sr53"],"startTick":1,"hitTick":6,"seen":"punch,stun","seenX":"","punches":"1:lead:straight 13:rear:straight","buf":"12+ 13-","final":{"t":242,"phase":"fight","round":1,"php":100,"ehp":90.382,"pst":94.96,"est":100,"thrown":2,"landed":2,"cam":0,"guard":0}},"bufAgeIn":{"digests":["1jwf5fs","15qksni","8uxu86","d17v8c","1v92jab"],"startTick":14,"hitTick":26,"seen":"power,punch,stun","seenX":"","punches":"14:rear:hookP","buf":"1+ 14-","final":{"t":223,"phase":"fight","round":1,"php":100,"ehp":88.953,"pst":81.5,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"bufAgeOut":{"digests":["1jwf5fs","jyyne3","1lsivpg","991jye","hzp49o"],"startTick":null,"hitTick":null,"seen":"","seenX":"","punches":"","buf":"1+ 15-","final":{"t":224,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"bufHoldTaunt":{"digests":["1kd480n","12yi5qa","88bxa8","adwq9t","ofqvuq","9exa4b","1bky5n8","1rlg40t","1289r4f","1kgh79w","8gy81o","g4gl68"],"startTick":90,"hitTick":95,"seen":"punch,stun,taunt","seenX":"","punches":"90:lead:straight","buf":"5+ 90-","final":{"t":295,"phase":"fight","round":1,"php":100,"ehp":97.103,"pst":98.9,"est":100,"thrown":1,"landed":1,"cam":0,"guard":0}},"bufClearHit":{"digests":["o18pb5","137yso7","1qr78lb","uwo9l2","1evhpdm","1tl4ixl"],"startTick":1,"hitTick":null,"seen":"punch,stun","seenX":"","punches":"1:lead:straight","buf":"3+ 5-","final":{"t":233,"phase":"fight","round":1,"php":95.521,"ehp":100,"pst":100,"est":100,"thrown":1,"landed":0,"cam":0,"guard":0}},"bufClearTaunt":{"digests":["1lxa1ll","16q29zy","h234aa","5u6hv7","eekdns"],"startTick":null,"hitTick":null,"seen":"taunt","seenX":"","punches":"","buf":"1+ 5-","final":{"t":220,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"bufClearSide":{"digests":["uv5rnh","1156hgz","bgvszj","1585w37","jfcry4","1fer65q"],"startTick":null,"hitTick":null,"seen":"side","seenX":"","punches":"","buf":"1+ 5-","final":{"t":236,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"bufClearPivot":{"digests":["1vsfd0","103tnry","1pvz4un","1du2d8o","1mvgio8","900g94"],"startTick":null,"hitTick":null,"seen":"piv","seenX":"","punches":"","buf":"1+ 5-","final":{"t":236,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"bufClearClinch":{"digests":["k4gmrk","1gd1fw5","e4yd8x","106hncm","17t21nj","1pealia","1tr40z7"],"startTick":null,"hitTick":null,"seen":"clinch,stun","seenX":"","punches":"","buf":"1+ 5-","final":{"t":244,"phase":"fight","round":1,"php":97.63,"ehp":100,"pst":93.104,"est":96.942,"thrown":0,"landed":0,"cam":0,"guard":0}},"bufClearPush":{"digests":["npfaei","160nfgg","1wr2bsq","s6alna","8kege7","fj6egh","1n7mgca"],"startTick":null,"hitTick":null,"seen":"push,stun","seenX":"","punches":"","buf":"1+ 5-","final":{"t":244,"phase":"fight","round":1,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"bufNoFlow":{"digests":["1i37b67","186cz5f","1h33hzi","1wv3hsv","1580wud","1i01z7h","i0tfsi","4zf2rd"],"startTick":1,"hitTick":10,"seen":"punch","seenX":"","punches":"1:rear:hook 34:rear:hook","buf":"4+ 34-","final":{"t":254,"phase":"fight","round":1,"php":100,"ehp":92.308,"pst":80.24,"est":100,"thrown":2,"landed":1,"cam":0,"guard":0}},"bufClearKnockdown":{"digests":["gm17qv","1gjvp9f","10zdgxw","nma9f4","u5layk","1r1hgv9"],"startTick":1,"hitTick":null,"seen":"punch","seenX":"down","punches":"1:lead:straight","buf":"3+ 5-","final":{"t":233,"phase":"fight","round":1,"php":0,"ehp":100,"pst":96.1,"est":100,"thrown":1,"landed":0,"cam":0,"guard":0}},"bufClearRound":{"digests":["1fgma1z","w5v8x9","13i1bla","1t9bxn8","1xfygau","it43wo","nj6wx9","1nz7zrf","1dg3qc5","u9dnjz","1i6irwd","wtoywz","1m84xwy","qs1foo","1hx7xx6","ga1p30","llqkz3","duoerr","uettmb","6a47e3","c9vi8f","hmw907","1ac9fd8","1cjqahw","5kvzvw","1aytua8","155yn46","awq15e","k468zy","9mo0wl","1xoaakn","1l83gh5","1utoj0g","mtame","nn9lpo","1lsbl1y","r6grug","1p00ewu","nwty60","1xh8zjl"],"startTick":null,"hitTick":null,"seen":"","seenX":"round2","punches":"","buf":"1+ 264-","final":{"t":572,"phase":"fight","round":2,"php":100,"ehp":100,"pst":100,"est":100,"thrown":0,"landed":0,"cam":0,"guard":0}},"autoBuf":{"digests":["65tnc8","ill1xt","1vqtui6","z3wjky","towynm","1hfbvcy","hgblj7","plh4g","njhzao","11shyy0","thenya","14u49vs","17nui9f","1h50ijx","1chnc83","r4ptg9","13y0hhr","1shn4ik","1741m6j","1588drt","1e4ewzs","1jlk43p","syowlw","1fj5bfe","1tg1850","qn5241","eyscf5","zlxlah","iikua2","1m5oduz","1h5mucm","1e3p3k7","6yyaya","tbozbe","969ug8","18tq2nh","1rgiqs","14tg0p","1p4k1r4","1iuo85p"],"startTick":7,"hitTick":11,"seen":"blk,punch,stun","seenX":"","punches":"7:lead:straight 23:lead:straight 45:lead:straight 74:lead:straight 86:rear:straight 107:lead:hook 129:rear:hook 200:lead:straight 216:lead:straight 267:lead:straight 279:rear:straight 398:rear:upper","buf":"","final":{"t":570,"phase":"fight","round":1,"php":100,"ehp":55.373,"pst":54.8,"est":98.216,"thrown":12,"landed":11,"cam":0,"guard":0}},"touchBufLastWins":{"digests":["7kvhya","1s1jqij","1gb8dvg","12zmici","4n3wkq","1ikzmut"],"startTick":3,"hitTick":8,"seen":"punch,stun","seenX":"","punches":"3:lead:straight 15:lead:hook","buf":"5+ 15-","final":{"t":237,"phase":"fight","round":1,"php":100,"ehp":90.407,"pst":92.98,"est":100,"thrown":2,"landed":2,"cam":0,"guard":0}}};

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
  const G = await createGame(); try { assert.deepEqual(G.applied, origHtml().includes(BRIDGE_IMPORT) ? ['three', 'mocap', 'hooks', 'bridge', 'noai'] : ['three', 'mocap', 'hooks', 'noai']); } finally { G.dispose(); }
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
// CP1.1 + CP2a: per-tick regression verification (dual 32-bit hash = 64-bit effective chain).
// CHAIN was captured from the unmodified original game (blob c727556). Each scenario's chain is a cumulative hash over the COMPLETE
// state of EVERY tick (warm-up included), checkpointed every 10 ticks; each checkpoint is "fnv.murmur" (two independent hashes).
// The first 17 checkpoints (the 170-tick warm-up) are identical for most scenarios and are stored once as PRE ("*" = PRE).
// rng = number of Math.random calls (diagnostic only; it never replaces a state comparison).
// SCHEMA = every key the original game ever puts on the game object and on a fighter.
// ================================================================================================================
const PRE = "1xkivsr.1ptcvny 13d8cfm.wvjm91 o4smcy.ssghu3 1v9fosz.scyr39 7utj2w.151dbij 1bj79fh.zbu2x8 1isc4bd.1c8ze72 1mqq46.whk24f 8r53en.trz789 e7iyue.ik0v2k n3xoh8.fwyfvs ckvmue.3p0me m2tcci.1dv47wz tjaiyz.xdb3rl 12jabes.3g82w3 1466vti.vvowy3 1lzqaq.1jyr5cl";
const CHAIN = {"idle":{"n":230,"end":"4f0l9v.sjhok","rng":23402,"cp":"* np5o9d.taq2el cdhqop.1ps6hhw bqh6s8.1edfyju sjx2lb.1w644hc 11lf8o3.w2neem 4f0l9v.sjhok"},"move":{"n":330,"end":"23gtr1.fk7mvz","rng":23402,"cp":"* 1vuho4k.v55pxf ulxihi.15boyqc 12nwjtj.1ohl0bn j6bza0.1oqrfw4 jn3x0z.1yi56j5 1yhu1tq.6qwpkb 1je45nn.me1t3z 9z42bz.t01yih 16o5h5t.1tma0il 1y06ou.1pfzwtk d42mrb.1m7iosf 1p3qnaw.1llbrko 1s6pj4r.nvoaqh 5na9x4.1t3gg7 jehta1.xaq95h 23gtr1.fk7mvz"},"headGuard":{"n":290,"end":"1eujh6b.17b9m0g","rng":23402,"cp":"* exb07c.1wdivco 1y7i8f.1klqoe6 kz3s9n.1qucgze ot793v.nwms9b 1tildzg.1qdinbo 118n0xf.kq042p 12t8dj7.grwc9z 1nyd0c7.icgr97 ubrkiy.7aehny 1sotin5.1lkd6ce jnn226.1mg133z 1eujh6b.17b9m0g"},"jab":{"n":211,"end":"1hh8lb0.1ys4kxd","rng":23440,"cp":"* 1we8ew8.8pm10m k3qc0l.f3z1wr q6gl1.1ge4z63 1jeg03c.1gtzp4"},"cross":{"n":221,"end":"16nuys8.1izh5hx","rng":23458,"cp":"* 1ie6moh.hvj1q5 1rdpcf5.1vy8wuq drrvjm.1l806l0 1we3zi0.g44zh8 geltno.1a1epmv"},"leadHook":{"n":221,"end":"1tkjuku.1qcr9e1","rng":23458,"cp":"* svtmqi.zs6vlk fmg0d5.1os001c f4ccsh.l0e2pd u16ths.1nez0vm vvzxbh.c5c4f1"},"rearHook":{"n":221,"end":"3jxzzv.zo0mma","rng":23465,"cp":"* 13uhwnc.quppcb 77kb2l.5z9l4x yr7gbp.lfaj1c rqk4to.q2wxiz 1xtje31.157q9kh"},"leadUpper":{"n":221,"end":"179oem0.1yxj9t5","rng":23452,"cp":"* mcxuvw.nvychp 1pn3adx.8td1uz 1vrowlu.1lygv7i 4cixbj.5m3iwb 1sqr89d.100cwt1"},"rearUpper":{"n":221,"end":"ye1oyr.1jchxnl","rng":23465,"cp":"* ex4jid.1slkwkv 1soef14.1a5dk8 c5swp0.co1101 2oiq4z.qh3daz rub8lb.zdi1yj"},"power":{"n":231,"end":"gk3jrv.d067az","rng":23446,"cp":"* bhqgz1.tossmf pyqwpn.4lzhvs yd3uw4.r5hnge izjoa8.1ur9yv3 5i3xyq.gz4wlz 1x9cod4.u0zzk9"},"body":{"n":221,"end":"1xddy2g.1asjmbp","rng":23403,"cp":"* dbkbny.1o5bkez in1znt.1ur0kv2 yz2rqb.wibva2 jqipi7.1u3d9jy 1un7w6y.15xelej"},"feintChord":{"n":222,"end":"9i896z.1cdmbtq","rng":23402,"cp":"* 141mhn1.1gt2uws 8ortu7.1vj3my whjqyp.6pkcwx 1vngkl4.jltcti 61reh8.6s6m64"},"feintPreIn":{"n":224,"end":"d7g9ud.svy0gb","rng":23402,"cp":"* vbzujs.1ck8wmd f9j5lo.6ejgel 1dc4r5s.mh95nb 137g5wa.1pp7g31 1bk5zqg.1bi6hh4"},"feintPreOut":{"n":225,"end":"gmltop.ra42og","rng":23440,"cp":"* 1p88owp.bt24xo 1w2etgs.bm0qom 7zzmkh.yhla0e 7kyzr5.1m8wf3v 1frcays.8pniyl"},"combo":{"n":229,"end":"tskn0j.cjrps3","rng":23496,"cp":"* 1qzmxhx.qygwq6 1icxe0w.1dk9wt4 1c7lisz.18wvyuu fok6kj.14bqa4n 1bb40dv.qzhbcg"},"sidestepJab":{"n":240,"end":"19162ty.1bchhg6","rng":23440,"cp":"* np5o9d.taq2el 1k6kyvh.1ax9bml 1yq3moq.10nap8a 1ke0njk.epu32a yj6c3e.11612mo m0ufct.59y5fr 19162ty.1bchhg6"},"pivotJab":{"n":234,"end":"h87kvh.1wcd6ws","rng":23446,"cp":"* np5o9d.taq2el wk8dpc.vv0plj 1oxmfdw.n5aj75 12o7r3x.d15c4p 1fxh6pe.lh6b5m 15yvtdc.10ssr59"},"tauntHit":{"n":211,"end":"1ukld8i.q8pjch","rng":23446,"cp":"* 19cngev.agdzno 1jae2i6.i9ajid gat671.hrpwvc 1l7yy1v.a9m6nb"},"openHit":{"n":211,"end":"3e1cul.pr25tt","rng":23446,"cp":"* kenkc6.1q3h9nq 59zgqk.1g50e1k e2u8y8.otyvmd 1d97g4.r5vc5z"},"counterHit":{"n":211,"end":"1sk69ll.1w671mo","rng":23447,"cp":"* 18elhn4.1pen6if 1oe9fz1.pxkmm8 y5964a.nefsw8 rkbt95.r6n5xq"},"bufLastWins":{"n":235,"end":"1rq6vsg.1gmi9b6","rng":23496,"cp":"* 6mtviz.azs1rc uaac83.kv41md x2jtf7.ontjl2 1jginhh.hzej1t h8odpc.nkm1uj xe3luz.162emd5"},"bufEarlyCross":{"n":234,"end":"azjypf.sjslgv","rng":23496,"cp":"* t0ssk7.iapbgw 1f0e3bh.1iaj5mg ecf1g7.1fionca 1ma55u7.imrzxy tbfh8c.ade5bf 9hq365.12dnmw3"},"bufLateCross":{"n":242,"end":"1s9ukup.1b4idfn","rng":23496,"cp":"* 1we8ew8.8pm10m k37rsj.1h0fmf3 wngjky.1pzd2zt iwx8hk.i2aydl 1qcc4zw.8vkyig tgevq4.63fai6 10ps8il.1ditimb"},"bufAgeIn":{"n":223,"end":"yawn0y.9y3bcz","rng":23482,"cp":"* 61tiyx.x5ct2x l54z90.krh4e2 8upcf.18klbn4 zzb7ix.47t23o 10vu35x.10hhr4v"},"bufAgeOut":{"n":224,"end":"1wrcye3.i0bnn0","rng":23402,"cp":"* 61tiyx.x5ct2x ljigx8.1j8uqyl wm5spw.14xu08j wnsj2v.1vbsl5g 8cnb3l.zykxwt"},"bufHoldTaunt":{"n":295,"end":"19c2tmd.x8zx15","rng":23440,"cp":"* lj5r69.1hhy817 15hhujw.w03l98 gkuygc.mlg2p9 yv4g0a.np2ec4 blfp7l.1986a8f 1utbmv0.19c5ltb ofdzzq.cb5v6r k5spom.wg5x6s 5p40mu.105gaq7 1gv5nr8.zlfo2k 1q58lif.1oqhzgm csriuu.rkgrbi"},"bufClearHit":{"n":233,"end":"1e0nzvt.1c8mwgi","rng":23447,"cp":"* 13y8gj2.1cy8fnm ql9i33.1pziyu 1bvm3lr.1nponlu 14f04a1.3y6ki4 1h4ow7l.1nysfh6 1axveo8.10cds37"},"bufClearTaunt":{"n":220,"end":"1mrfeos.71mp7l","rng":23402,"cp":"* 1buefep.12y3f43 7y1xul.zg43qd o8ad1.1s1eail 34cn9b.uit75c 1mrfeos.71mp7l"},"bufClearSide":{"n":236,"end":"d9y4er.1s18rfr","rng":23402,"cp":"* el8tom.o0uw4b 1fofnw3.cu0jf5 y22x1t.ubkju7 1y00brg.ztp643 15h3e6t.2kwdsw 17hpoqc.8cbf86"},"bufClearPivot":{"n":236,"end":"3d3b8o.1mgoafu","rng":23402,"cp":"* 12vogza.1lh3ojx 108ftr4.1h7ilp 10hmwn5.ut5hnu 1d199tc.1823co7 11863hi.1k22iar 45wgvd.s05jer"},"bufClearClinch":{"n":244,"end":"osswjo.1hvoq0n","rng":23471,"cp":"* 4obpu4.1ewz2os pw096v.i3ep8s snbz19.kx5fq8 5tr1r7.19qhsyv vyccvz.80jj8v bkb2ij.2bhutv tq45ya.nnz5h"},"bufClearPush":{"n":244,"end":"1lvtqgj.q229sv","rng":23402,"cp":"* 12nxx07.1k4oim2 b3x7cp.11873j7 m4e2ns.1yfxlc1 1c4ub7w.1rf0ifh 1v6vmkf.omfuai 1mi00ep.1e3rs28 o8arba.1eylyqq"},"bufNoFlow":{"n":254,"end":"1x4ywcr.3nnqus","rng":23465,"cp":"* tejm1q.m7k4sq hzmjkh.1y10h0g 1a7rcss.pqq9xx z5k4tz.1yx6iwy 15yc2z0.nv3xo0 18mxe7k.u9i3gl 5q1s76.qf6dx6 pjawxq.1x69db0"},"bufClearKnockdown":{"n":233,"end":"wboflb.n5gomp","rng":23447,"cp":"* 1eiberi.1yml5re 1yvm9p5.1yg89ds 17f7y6r.xgl675 137y1pz.11knmlu q8i221.y8n2lg knxxbg.14t5kzs"},"bufClearRound":{"n":572,"end":"jhw6z4.sigtbi","rng":23408,"cp":"* 1347nw.xlspqm nc6fcf.cnqbyl o0gx68.16w9ymv 1auayoa.1nu0qmr m667j7.1i4oxzr 1dgdg3x.1avu9pq loydvm.1se1wii 10i6vri.1oxbtwf jeproa.iapxpj l3sih8.vwaqvp 1btajpo.1qxhy2m 1i00206.sv84t5 1yzfu98.vbrurx 5km0z9.79yrs7 1mf036m.2usizr d2jit1.a9zki7 o1nful.14tfif3 18zfn21.19pwz6c yl46xj.bqf3on 1c40ubp.e6ic6l 47fdvm.1hpa1k3 1al1xha.i07h63 wuzrz8.rk5ase 1lckmlu.1er7k1g 536v6z.1vhianp 1946f4t.11vkteo xfkxdw.1n2l438 19wngg4.1g4uz85 1qfc05s.ujwb50 12fmtde.1ntrrj7 uc0bzv.b3irp9 18azv63.dvhx1x 1qy33ah.h23113 xf5kgb.2vkc9r 1hxjj9u.1ihvxjw 1c3bb5e.14rj2zf y5rpli.cv9pzm 7am5i9.tqpd6l cs5cp5.d3jobs whmn4m.1fpzvhf"},"autoBuf":{"n":570,"end":"lu8ev3.1v5ej5b","rng":24547,"cp":"* 1j5pwyo.twzl7w h11shd.1rsowvs 1e7plvs.nhnq9n einrxd.1jqzrun ec72kx.j5qtgn 1xgndau.yrdraz bqb8t6.5z8qn2 1b2ckgd.1c0f0mz hlwxuu.8vibop 1ttr54w.43174g 3lf5d1.12vlhw6 3h0ejj.15bus63 ocvvep.mlwmwn 1k4j40t.1n016dq 1awtcol.18h721 17emnli.1k5hflg 17gocoz.btpn9i y9kzh.nbhp7v xz4mu6.1x2z5s3 13ffu2i.1bar5uo iys7ak.158a6bk dx14r8.1urduod 5ujbce.cs097j 1otv0ne.o6b8g7 vh9q7u.1j49kxo 9td3ik.bvwi4h 1d63u2r.l0pnpm 12jij4w.ef7wgy 1lkvsdk.qf23f2 7alnjt.1rjc8e0 g9y6oi.1wry8aw 1qca4et.t5nsj0 1m54bu6.ie7vp8 1ae6u0v.nl6ile 1a09mfi.1beeoz4 61eycz.c3u03z 1gxoa5o.1qpqnta 1jx1h6q.4zscwx bo8elf.1ts3yrg lu8ev3.1v5ej5b"},"touchBufLastWins":{"n":237,"end":"47sa06.c3cupx","rng":23496,"cp":"* 1xmfafa.1kazkzh kfkgqu.15k0fpc vqjo1m.1rpnzvp fj4hxp.15k5r4x 1n917dp.dsxilo 5azo1h.5r6oah"},"clinchPush":{"n":293,"end":"5mlj9b.6tk3k3","rng":23464,"cp":"* 1sq4kwj.1253w27 spx6hi.v9w7m2 1rixcx9.12zktt5 ud3pmp.1swuuhy p7a65.xx58x7 1hh5kjb.iqlu52 u89ash.1sw8mq9 pgsz3g.xtmill p98tqc.pvyguu 1gootkj.1x8l9te 1tt8gf3.1qcssjw 169kxxt.sa6asu"},"push":{"n":211,"end":"1dzvn52.139qcna","rng":23402,"cp":"* 898y16.1yowri 1lo7f53.dofzdw q7elaw.1wzp8mj 1dyib5t.35szlf"},"dpad":{"n":300,"end":"1q8dzjr.1ntsqyz","rng":23402,"cp":"* lc8eke.15r5qnt l9dzne.53to2j 1n30xn9.1pavess 1qed0xi.hkz2vy 1g6r4ji.1t7w9lq w6e759.13hqzpx v05z62.op7inq 1inm3as.hx8lu7 6uocjg.u6ta9y 3ifl4n.143cj7m 162y9mo.1d5itb c6mjs2.1ks6c71 1q8dzjr.1ntsqyz"},"sidestep":{"n":213,"end":"1c7k4pq.1tgvbws","rng":23402,"cp":"* np5o9d.taq2el 1k6kyvh.1ax9bml iktwan.4c6f4q 1n4kgda.glwguk"},"pivot":{"n":213,"end":"20jvue.2w1u1y","rng":23402,"cp":"* np5o9d.taq2el wk8dpc.vv0plj hf9cw2.qsbsmk cyhqqt.1pg4gro"},"aiIdle":{"n":900,"end":"kejlho.w3dosu","rng":24103,"cp":"8ohz7u.1o615v4 35ihwb.18lih59 1ppbd25.13ihypf 99tlt.7ky2av cgrjg2.1gx8kmy 1x8ghyp.l54zas 1i6iue4.1hswnck c7i5wg.1mghm7 1a4zc8j.fi12lv 1ejizkf.v4gaqb 71pq7g.l791jg 1dyczx0.mizbcb iej83h.1nj6mnt 1rvwf4f.1klzito 7cf7j1.1rp99y7 uem0jk.1u26vzd yhi3kp.f4hqho hty3ia.bdqex 1a344r.1ubk48f 1euob0z.iqcl58 1f5xer4.1ygrx6f 18ofkl0.s61vq0 28tdfw.1pe6vl2 19kqp00.32f7nv 1f28p4f.pcr4zz xbapjn.jsnb3c 19ojq8s.q9kmk3 4wpcws.qixul0 7oakuk.xjm4t5 1ju7brt.4ked1f 1n8w6mh.5vgzgn x2skdd.9l2mv1 1pagmjf.sa2c3v 57w25o.1okdm01 m35cd6.1asqlst 6nyofn.jpqbun bbpv2p.6iitnm 6305f5.zxuvri 1f1gf2g.valxd 39vjtt.yqx8vc 9fn9k6.11smyoc 1vc7gi2.23n2y7 1gomp5a.1gp6b3u 1wco5bo.1whkywh fd7arv.1ficet3 135ayqw.2mn4cf 1vipmlr.1ym27xw 4l5chp.vus5w4 fgc8hj.1dvn2ks 13z21h9.kfejwr 7dk121.h27nvo ytt576.lh72um 12dbh31.baeh9c 13nttn9.1udvb8k 1ir2ot2.1sfn86 1hp51vt.1a9c0ns n3dbe2.1fe8fh2 q6k002.1u0aluh eyxbuz.dk0p94 1jud6i7.nw88p4 1gk0krc.1r5ujcs 609x04.rnmpro 1hvxskk.1ksw5je rxd7ex.8o5az7 2tmvci.m1sw20 xm0u2k.ig216y 8wyqpx.sbg1wo cxdz6a.3zcuo2 vl5g5s.17hre25 4mpdmc.18zztki 12af16q.1qqfqcz p2v9gr.18pjj1z 1l20bnz.8334pi b8qfxh.18wckck ykygyg.1jy67n8 1wmrekb.t294am x3o5ho.elhojz 1qb26q6.9eiwop tw6ika.1g4x8ue 17zhl9a.atyypb 2dx1pg.103t855 17rkg91.6o0j7d 1u1roem.dt54h9 40gf3t.5r1kki kjpaky.1j1vi53 13is8a4.wwop9t zdkz94.yofik2 1uyxrfw.1ar1atb 1jqya6f.lhy8bw kejlho.w3dosu"},"aiClose":{"n":806,"end":"1e71u7f.1k89p63","rng":24357,"cp":"nmb9b3.17pxcgk pn58rb.q5x0bp 1126oss.12ixiyx 1okk2my.v0s6vd 7attd.1nr3f53 1ny4kdi.15tkfa 5ffpf6.dl87uh wb6me6.1bvhzv9 s9eeie.1kknafi 71yfbi.a2ow3t 1bwilir.tt1ugk 1r5ezbz.mrtgbc 12k1gl4.ph2ula n5ihle.1yvievj c50pei.1a7evtg 1gqx99z.i4l75i 1o63z9y.gwswru ngo3m7.jstlmz oh53r0.193r02a bvp68b.1454ju0 zrp8o.bnj9mw 1bscm69.1ro9uvs gcmi95.6kq2wf 1n9xlnf.xlt9un 1ohkbc7.16gnbon rulpho.7lh1qn 1juld2o.1980r4z b9htu.1o6m63c cpyetf.13o6xdm 1pp5fu9.ffmywn iam8oq.1t3we19 139g95v.1jf2q1e qz9llk.6g6vqt lge876.4h4qg1 p6cckh.1yceeol athtqx.15gdub7 g3ps8q.g1t42f 1eyupey.hucl8t 5gr1u9.16mf7x4 9uysci.hn17ql 418u8i.a4wp9t yubtq3.t7cz00 1lgmrhc.11y309 13kclma.1iw0oho rp4mru.1jfcpg4 1sq6d9q.1gb1vr4 h4ykog.1p0lpam yf78xp.110lh28 10c97gg.1oatqz2 1yav986.1trchmo hdlnk0.i9k8aw lgfxy0.yt3sfw 1g8erzg.1hvbn1w 8brcgd.omqi6n io6ld5.173jmx6 dkv7pb.zkyud 1f047ap.10zd2qc 1d30njo.1ropr15 1qby7yv.1d66h7z nczq09.gxkhd0 15f6bsm.1vt7lsd ytkgil.k1fpnn 5jyhoh.1gpk3ld 1l2s1y1.1bdayh xzophf.1emhn0l 13fzawo.zid0gv hfajsh.1jorsjb l1sfev.1p8trqz 5cg5wx.1ib0isl 128vqn2.2zwok5 wwnxgv.ywlznj 16d6phn.1nw1emf 11njql5.15dcozm m7ecnv.r4v9ru o64k42.jni8jf 14biek2.11qajw8 3rxh2f.ng9pac 1ehc5e2.1viq8w1 i2e1mo.bvonx6 nwn37k.178wi8q"},"aiSpam":{"n":770,"end":"1qxp1i6.ikkxno","rng":24033,"cp":"1qcg36p.hhw7tl zsng2e.1cbwpbp x1fvqh.fl6g0o xdxr24.1epia5y nfxos6.p7gajb 1hdaaen.1dtn3rl dibngd.1de3mq6 1fe8eb0.17m9sc7 1f6nmai.jbxswt wya7.1rell9h hwbrxo.1a7sqik 114rrq3.bvxijc 14im1jq.h5m3ar 1din7gn.15rtalc 20pb7g.wn16dv ff15w0.17w1cbr r6x5ix.kcsz5z rmv9qa.yzu3s7 1d7i5bf.jmwat7 1453ty6.i6q4u7 arth5u.x35p7s 147ud99.5970ii 1feir6w.7t6rqg 1vw7yq8.n956f9 1tgx89w.6285b8 15bz6j5.3a2mkm 1xgn3ha.3l1bfb vbvcmg.bxb0n8 qjt418.gaak9y ln80by.shixjk ooxbtv.a1rwoi 1923d40.79bfqn 1n3qwpw.vd9p5q ddau14.1skqqg4 1yzzyl1.15nd2uj 1ry8db5.1dtqdjm bbj0o4.1a7aycs 1mrh5zf.1gaww2l 8xmfxg.udlvwk 16hu0l7.15cglcl 1jx2cue.g5tz9w 1efhiw3.sg2w1 ptr641.1s30nzp 1g78tia.11px2im 1rkomz6.1vrg1mg 1g7vel1.1r6vwb4 167adl8.o8qwzc 1o3yopg.jpnwn6 13afncs.1us60mj stjoky.1tczxhs 1456rjd.qqcj9w 145m4i6.1bgj9q1 1wuod6r.19hbpm7 174age6.15rtpcg 14bobny.10bcyth qma1g7.1q6tcuk 1hl2l93.1um5hk0 71p51n.1o1d6vq vsmvyg.iauc26 u2u65u.12uvh7k 48hkwc.ai1lq5 yamfg3.jqhwmd hdvf4n.10bih0t d6tzqq.i100i4 sb879q.1avsk08 56r73x.kbawlv zeqn5e.x6md2j 1shr2va.an6xa3 d4ibw9.ka2pr ekuasu.10orc93 vjf0on.1aip47s 1a5jykc.x7wy2l wgtxzc.vaq50t 1e3af2u.121ep1v 1tn3slq.bipjdo 1khp62s.fuz2jy 1qxp1i6.ikkxno"},"touchPunch":{"n":265,"end":"18zdjpc.1scg7ui","rng":23552,"cp":"* 1jbrgxj.plx77e 17p0yqj.1d8vgh 1ozx19t.6qy5wr 1vyn12r.eq2jcq a3ooig.eltqgx 19z5tfe.16mofdy e0in9w.1u5hmgv x8bt6b.fzfr8q 1r1d9rr.1rswx9f"},"touchActions":{"n":336,"end":"ckgnzk.xtpxq6","rng":23445,"cp":"* d5myoi.12bpb8c 1k64bhe.vip5nz 6xd6zh.1qch4ix qyn01v.1mpp7kx 1yukqkx.1bdbdsh 1a5uxal.1omjerh 5ofxzl.jftdcw 1vka62r.gnorkt 198pd09.4reuop 1kr6g27.bq1dxs 82nz8z.qcfv67 6o7d3q.1jd1rk6 vn9wwk.zgh5jh 1xhogx6.1xlu9c9 156uf41.1mhoav 1g26sp4.1szxx4k"},"touchGuardMove":{"n":247,"end":"14pb56d.1dprqyb","rng":23402,"cp":"* yd2bpg.1xajsnc 4y0nml.1v89oxl 1pzjoua.1at5zfe 1snr7n0.f6e88f 3mx2od.6b8fis pldhz5.web5u5 ybaxk9.vw5sko"}};
const SCHEMA = {"g":["cl","e","fxs","how","hs","maxR","msg","p","parts","phase","pt","round","rt","shake","t","tot","winner"],"f":["advT","ai","ang","bd","blk","blkT","buf","build","cd","chain","chainT","circ","col","combo","counterT","cpAnim","cpCd","cpHand","dealt","def","dn","downT","downs","evade","flash","flow","fx","fz","getUp","gh","gl","guard","hair","hd","hit","hp","hx","hy","id","in","kds","kx","kz","landed","lost","low","mc","o","open","phase","piv","pivCd","pivReq","pt","punch","pushCd","pushT","pw","rdealt","rdowns","reacted","rkds","side","sideCd","sideReq","skin","spd","st","state","stepAmp","stun","taps","taunt","thrown","trail","turnT","x","z"]};
const CP1_BASELINE_FP = 'stntmz.9thvx6';  // hash64 of the 31 original BASELINE entries exactly as committed in CP1/CP1.1
const CP11_CHAIN_FP = '1dtwsrp.1awwwlr';  // hash64 of the CP1.1 (32-bit) chain data of the 31 original scenarios
const HERE = fileURLToPath(new URL('.', import.meta.url));
const cpOf = name => { const s = CHAIN[name].cp; return (s === '*' ? PRE : s.startsWith('* ') ? PRE + ' ' + s.slice(2) : s).split(' '); };
const cpStr = name => cpOf(name).join(' ');
const origHtml = () => readFileSync(GAME_PATH, 'utf8');
const ORIGINAL_31 = Object.keys(BASELINE).slice(0, 31), BUFFER_SCENARIOS = Object.keys(BASELINE).slice(31);
const CV = "const cv=document.getElementById('c'),ctx=cv.getContext('2d');";
const inject = (html, code) => { assert.equal(html.split(CV).length, 2); return html.replace(CV, () => code + CV); };

// ---- per-tick baseline of the original game (state only)
for (const name of Object.keys(SCENARIOS)) {
  test(`per-tick baseline: ${name}`, async () => {
    const got = await runScenario(name), want = CHAIN[name];
    assert.equal(got.chain.n, want.n, 'tick count');
    assert.equal(got.chain.cp.length, Math.floor(want.n / 10), 'checkpoint count');
    assert.equal(got.chain.cp.join(' '), cpStr(name), 'state chain; first differing window: ' + JSON.stringify(chainWindow(cpOf(name), got.chain.cp)));
    assert.equal(got.chain.end, want.end);
  });
}
for (const name of BUFFER_SCENARIOS) {
  test(`buffer baseline: ${name}`, async () => {
    const got = await runScenario(name), want = BASELINE[name];
    assert.equal(got.punches, want.punches, 'punch sequence'); assert.equal(got.buf, want.buf, 'buffer set/clear ticks'); assert.equal(got.seenX, want.seenX);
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
    await runScenario(name, { onTick: G => { ticks++; if (G.traceCompat() !== G.trace() || G.digestCompat() !== G.digest()) bad++; } });
    assert.ok(ticks > 200); assert.equal(bad, 0, name);
  }
});
test('legacy-mode support: the flag is plumbed through location.search and has no effect on the original game', async () => {
  const a = await runScenario('aiSpam', { legacy: true }); assert.equal(a.chain.end, CHAIN.aiSpam.end); assert.equal(a.chain.cp.join(' '), cpStr('aiSpam'));
  const G1 = await createGame({ legacy: true, query: 'preroll=2' }); try { assert.equal(G1.location().search, '?legacyinput=1&preroll=2'); } finally { G1.dispose(); }
  const G2 = await createGame({ query: '?newinput=1' }); try { assert.equal(G2.location().search, '?newinput=1'); } finally { G2.dispose(); }
  const G3 = await createGame(); try { assert.equal(G3.location().search, ''); } finally { G3.dispose(); }
});

// ---- CP2a: preservation of CP1 / CP1.1, and the dual hash
test('index.html is pinned: the original game or an explicitly approved integrated blob, nothing else', () => {
  const sha = blobSha(readFileSync(GAME_PATH));
  assert.ok(sha === ORIGINAL_INDEX_BLOB || INTEGRATED_BLOBS.includes(sha), `index.html blob ${sha} is not pinned`);
  assert.ok(INTEGRATED_BLOBS.every(b => /^[0-9a-f]{40}$/.test(b) && b !== ORIGINAL_INDEX_BLOB), 'pins must be full blob hashes other than the original');
});
test('CP1 preservation: the 31 original scenarios keep exactly their committed expected digests, and the CP1.1 chain is the first hash of the new chain', () => {
  assert.equal(ORIGINAL_31.length, 31);
  assert.equal(hash64(JSON.stringify(Object.fromEntries(ORIGINAL_31.map(k => [k, BASELINE[k]])))), CP1_BASELINE_FP);
  const proj = Object.fromEntries(ORIGINAL_31.map(k => [k, { n: CHAIN[k].n, end: CHAIN[k].end.split('.')[0], rng: CHAIN[k].rng, cp: cpOf(k).map(x => x.split('.')[0]).join(' ') }]));
  assert.equal(hash64(JSON.stringify(proj)), CP11_CHAIN_FP);
  for (const k of ORIGINAL_31) assert.ok(k in SCENARIOS, k);
});
test('dual hash: a 32-bit FNV collision is not a 64-bit collision, and every checkpoint carries both hashes', () => {
  const [a, b] = ['lsexqzd', 'ztxtxde'];
  assert.notEqual(a, b); assert.equal(hash64(a).split('.')[0], hash64(b).split('.')[0], 'the pair collides in FNV-1a');
  assert.notEqual(hash64(a), hash64(b), 'but not in the dual hash');
  for (const name of Object.keys(CHAIN)) for (const c of cpOf(name)) assert.match(c, /^[0-9a-z]+\.[0-9a-z]+$/);
});

// ---- CP2a: harness upgrades (events, document events, bridge loader)
test('harness events: capture listeners run before bubble listeners, stopImmediatePropagation blocks the rest, document events dispatch', async () => {
  const html = inject(origHtml(), "globalThis.__ev=[];window.addEventListener('pointerdown',()=>__ev.push('bubble'));window.addEventListener('pointerdown',()=>__ev.push('cap'),true);window.addEventListener('pointerup',e=>{__ev.push('cap-stop');e.stopImmediatePropagation()},{capture:true});window.addEventListener('pointerup',()=>__ev.push('never'));document.addEventListener('visibilitychange',()=>__ev.push(document.hidden?'hidden':'visible'));");
  const G = await createGame({ html }); try {
    G.pointer('pointerdown', 1, 0, 0); G.pointer('pointerup', 1, 0, 0); G.fireDoc('visibilitychange', { hidden: true }); G.fireDoc('visibilitychange', { hidden: false });
    assert.deepEqual(globalThis.__ev, ['cap', 'bubble', 'cap-stop', 'hidden', 'visible']);
  } finally { G.dispose(); delete globalThis.__ev; }
});
test('harness events: a capture listener that stops propagation really prevents the game\'s own pointer handlers', async () => {
  const jabDown = async html => { const G = await createGame({ html }); try { G.T.start(); G.tick(170); G.disconnect(); G.tick(2);
    const b = G.HK.BTN().find(q => q.id === 'jab'); G.pointer('pointerdown', 1, b.x + b.w / 2, b.y + b.h / 2); return !!G.HK.held().jab; } finally { G.dispose(); } };
  assert.equal(await jabDown(origHtml()), true);
  assert.equal(await jabDown(inject(origHtml(), "window.addEventListener('pointerdown',e=>e.stopImmediatePropagation(),true);")), false);
});
test('harness bridge loader: the optional rewrite applies only when the game imports the bridge; real/missing/mock modes behave', async () => {
  const plainHtml = origHtml().split(BRIDGE_IMPORT).join('null');
  const G0 = await createGame({ html: plainHtml }); try { assert.ok(!G0.applied.includes('bridge')); } finally { G0.dispose(); }
  const html = inject(plainHtml, "globalThis.__BR=await import('./input-bridge.js').catch(()=>null);");
  const mock = { create() {}, tag: 'mock' };
  const run = async o => { const G = await createGame({ html, ...o }); try { return { applied: G.applied, br: globalThis.__BR }; } finally { G.dispose(); delete globalThis.__BR; } };
  let r = await run({ bridge: 'mock', mockBridge: mock }); assert.ok(r.applied.includes('bridge')); assert.equal(r.br, mock);
  r = await run({ bridge: 'fail' }); assert.equal(r.br, null);
  r = await run({}); assert.ok(existsSync(BRIDGE_PATH) ? typeof r.br?.create === 'function' : r.br === null);
});

// ---- CP2a: the original game's strike-buffer semantics, characterized so CP3+ can be proven equivalent
// KNOWN LIMITATION: the buffer clear inside knockdown() is NOT independently verified. A hit clears the buffer in resolve() before
// knockdown() runs, so removing the clear in knockdown() changes nothing in any scenario here (that mutation survives, which is why it
// is deliberately absent from MUTANTS). Do not claim that every clear site has independent regression coverage. Revisit with a scenario
// that reaches knockdown() with a pending buffer without resolve() clearing it first (for example a fatal clinch punch), without
// changing gameplay behavior. The bufClearKnockdown assertions below show only that the hit path clears the buffer.
test('buffer characterization (original game): last press wins, aging, holding, flow-cancel and the taunt, sidestep, pivot, clinch, push, hit and round-reset clear sites', () => {
  const seq = n => BASELINE[n].punches.split(' ').filter(Boolean).map(x => x.split(':').slice(1).join(':'));
  const at = (n, i) => +BASELINE[n].punches.split(' ')[i].split(':')[0];
  assert.deepEqual(seq('bufLastWins'), ['lead:straight', 'lead:hook'], 'the rear cross pressed in between was replaced');
  assert.deepEqual(seq('touchBufLastWins'), ['lead:straight', 'lead:hook'], 'touch buffer: last press wins too');
  assert.equal(at('bufEarlyCross', 1), 13); assert.equal(at('bufLateCross', 1), 13, 'a matching follow-up cancels the jab at 62% of its length');
  assert.equal(at('bufNoFlow', 1), 34, 'a non-matching follow-up waits for the punch to finish');
  assert.equal(BASELINE.bufAgeIn.punches, '14:rear:hookP'); assert.equal(BASELINE.bufAgeIn.buf, '1+ 14-', 'fires on its 14th tick of age');
  assert.equal(BASELINE.bufAgeOut.punches, ''); assert.equal(BASELINE.bufAgeOut.buf, '1+ 15-', 'dropped on its 15th tick');
  assert.equal(BASELINE.bufHoldTaunt.buf, '5+ 90-'); assert.equal(at('bufHoldTaunt', 0), 90, 'held without aging for the whole taunt, then fires');
  for (const n of ['bufClearTaunt', 'bufClearSide', 'bufClearPivot', 'bufClearClinch', 'bufClearPush']) { assert.equal(BASELINE[n].punches, '', n); assert.equal(BASELINE[n].buf, '1+ 5-', n); }
  assert.equal(BASELINE.bufClearHit.punches.split(' ').length, 1); assert.equal(BASELINE.bufClearHit.buf, '3+ 5-');
  assert.equal(BASELINE.bufClearKnockdown.seenX, 'down'); assert.equal(BASELINE.bufClearKnockdown.buf, '3+ 5-', 'cleared by the hit; the knockdown() site itself is not isolated (known limitation)');
  assert.equal(BASELINE.bufClearRound.buf, '1+ 264-'); assert.equal(BASELINE.bufClearRound.seenX, 'round2');
  assert.ok(seq('autoBuf').length >= 6, 'the __AUTO test mode writes the player buffer');
});

// ---- mutation tests (note: no mutant targets the knockdown() buffer clear; see KNOWN LIMITATION above)
const MUTANTS = [["aging limit 14 -> 15","if(f.buf.t>14)f.buf=null","if(f.buf.t>15)f.buf=null","bufAgeOut"],["last press no longer wins (gamepad)","function queueS(f,s){f.buf={s:s,t:0};return s}","function queueS(f,s){if(!f.buf)f.buf={s:s,t:0};return s}","bufLastWins"],["last press no longer wins (touch)","function queuePunch(f,h,k,z){f.buf={s:sp(h,k,z),t:0};","function queuePunch(f,h,k,z){if(f.buf)return;f.buf={s:sp(h,k,z),t:0};","touchBufLastWins"],["flow-cancel threshold .62 -> .7","f.pt/f.punch.dur>.62","f.pt/f.punch.dur>.7","bufEarlyCross"],["buffer ages while busy","else if(can&&f.buf){f.buf.t++","else if(f.buf){f.buf.t++","bufHoldTaunt"],["taunt no longer clears","f.taunt=90;f.buf=null;","f.taunt=90;","bufClearTaunt"],["sidestep no longer clears","f.sideCd=24;f.buf=null;","f.sideCd=24;","bufClearSide"],["pivot no longer clears","f.advT=30;if(f.o)f.o.turnT=22;f.buf=null}","f.advT=30;if(f.o)f.o.turnT=22}","bufClearPivot"],["clinch no longer clears","q.state='clinch';q.punch=null;q.buf=null;","q.state='clinch';q.punch=null;","bufClearClinch"],["push no longer clears","f.st=Math.max(0,f.st-8);f.buf=null;","f.st=Math.max(0,f.st-8);","bufClearPush"],["hit no longer clears","d.punch=null;d.buf=null;d.side=null;d.pushT=0;d.state='stun'","d.punch=null;d.side=null;d.pushT=0;d.state='stun'","bufClearHit"],["round reset no longer clears","f.punch=null;f.buf=null;f.blk=false;f.def=null;f.combo=[];f.dn=0","f.punch=null;f.blk=false;f.def=null;f.combo=[];f.dn=0","bufClearRound"],["auto-buffer rate .01 -> .05","window.__AUTO&&Math.random()<.01","window.__AUTO&&Math.random()<.05","autoBuf"]];
for (const [label, from, to, scen] of MUTANTS) {
  test(`MUTATION buffer: "${label}" is detected by ${scen}`, async () => {
    const html = origHtml(); assert.equal(html.split(from).length - 1, 1, 'mutation target must exist exactly once');
    const got = await runScenario(scen, { html: html.replace(from, () => to) });
    assert.notEqual(got.chain.end, CHAIN[scen].end);
  });
}
test('MUTATION temporary state change (3 ticks, gone before any periodic digest): periodic digests are blind, the chain and reporter are not', async () => {
  const inject = [{ at: 192, fn: g => { g.p.flash = 3; } }];
  const got = await runScenario('jab', { inject });
  assert.deepEqual(got.digests, BASELINE.jab.digests, 'CP1 periodic digests cannot see it');
  assert.notEqual(got.chain.end, CHAIN.jab.end); assert.notEqual(got.chain.cp.join(' '), cpStr('jab'));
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
  assert.equal(got.chain.cp.join(' '), cpStr('idle')); assert.equal(got.chain.end, CHAIN.idle.end);
  assert.equal(got.rng, CHAIN.idle.rng + 1);
  const d = await firstDivergence('idle', {}, { inject }); assert.equal(d.tick, null); assert.equal(d.rngTick, 230);
});
test('MUTATION undocumented new field is a difference and a schema problem; documented new fields are tolerated and nothing else', async () => {
  const bad = await runScenario('jab', { inject: [{ at: 192, fn: g => { g.p.zzz = 1; } }] });
  assert.notEqual(bad.chain.end, CHAIN.jab.end); assert.deepEqual(schemaProblems(bad.keys, SCHEMA), ['undocumented new f.zzz']);
  const ok = await runScenario('jab', { inject: [{ at: 175, fn: g => { g.p.loose = true; g.p.stance = 'southpaw'; g.p.sid = 7; g.e.loose = false; g.paused = true; } }] });
  assert.equal(ok.chain.end, CHAIN.jab.end); assert.equal(ok.chain.cp.join(' '), cpStr('jab')); assert.deepEqual(schemaProblems(ok.keys, SCHEMA), []);
  const gone = await runScenario('jab', { inject: [{ at: 192, fn: g => { delete g.p.hx; } }] });
  assert.equal(schemaProblems(gone.keys, SCHEMA).length, 0, 'keys are a union over all ticks, so a later deletion is caught by the state chain instead');
  assert.notEqual(gone.chain.end, CHAIN.jab.end);
});
test('MUTATION a documented-name field cannot hide a change to a real gameplay field', async () => {
  const inj = [{ at: 192, fn: g => { g.p.sid = 1; g.p.hp -= 0.001; } }];
  const got = await runScenario('jab', { inject: inj });
  assert.notEqual(got.chain.end, CHAIN.jab.end);
  const d = await firstDivergence('jab', {}, { inject: inj });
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
