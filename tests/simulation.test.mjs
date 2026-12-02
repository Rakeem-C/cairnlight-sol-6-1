import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation, ROOM_LINKS, isCave } from '../src/simulation.js';
import { dungeons, landmarks, npcs, quests, TONES, heightAt, dungeonLayouts, getStoryStage, getNextObjective } from '../src/content.js';

function tick(sim, seconds, input = {}) { for (let n = 0; n < Math.ceil(seconds / .05); n++) sim.step(.05, input); }
function place(sim, x, z) { Object.assign(sim.state.player, { x, z, y: sim.ground(x, z), vy: 0, grounded: true }); sim.updateContext(); }
function enter(sim, index = 0) { const d = dungeons[index]; place(sim, d.x, d.z); assert.equal(sim.act('enterDungeon', { id: d.id }), true); return sim.state.dungeon; }
function room(sim, index) { const r = sim.state.dungeon.rooms[index]; place(sim, r.x, r.z); sim.state.dungeon.room = index; sim.state.player.stamina = 100; return r; }
function sound(sim, tone) { sim.act('setTone', { tone }); return sim.act('resonate'); }
function central(sim, tone) { room(sim, 0); place(sim, 4, 0); sound(sim, tone); }
function tide(sim, level) { room(sim, 0); place(sim, 4, 0); while (sim.state.dungeon.waterLevel !== level) sim.act('interact', { id: 'central-mechanism' }); }
function plate(sim) {
  room(sim, 3);
  const crate = sim.state.entities.find(e => e.id === 'conductor-crate');
  for (let i = 0; i < 4 && !sim.state.dungeon.platePressed; i++) { place(sim, crate.x, crate.z + 2); sim.act('interact', { id: crate.id }); }
  assert.equal(sim.state.dungeon.platePressed, true);
}
function solveDungeon(sim, index) {
  const d = enter(sim, index);
  if (index === 0) central(sim, 'fire');
  if (index === 1) central(sim, 'ice');
  if (index === 2) central(sim, 'wind');
  if (index === 3) { sim.unlock('memory'); if (sim.state.phase === 0) sim.act('phase'); }
  if (index === 5) for (const tone of TONES) central(sim, tone);
  for (let n = 1; n <= 5; n++) {
    if (n === 3) plate(sim);
    if (index === 4 && n === 2) tide(sim, 2);
    if (index === 4 && n === 3) tide(sim, 0);
    const r = room(sim, n);
    if (n === 4) {
      const elite = sim.state.entities.find(e => e.elite); sim.state.player.invulnerable = 1000;
      for (let i = 0; i < 50 && elite.hp > 0; i++) {
        place(sim, elite.x, elite.z + 3); sim.state.player.yaw = Math.PI;
        if (!(elite.vulnerable > .8)) sound(sim, elite.armourTone);
        sim.act('heavy'); tick(sim, .8);
      }
      assert.equal(elite.hp, 0, `${d.id} elite miniboss is defeated`); room(sim, n);
    }
    sound(sim, r.solution);
    assert.ok(d.solved.includes(n), `${d.id} room ${n} solved: ${sim.state.notification}`);
  }
  assert.equal(d.gateOpen, true); assert.equal(d.shortcutOpen, true);
  if (index === 4) tide(sim, 1);
  let r = room(sim, 6); sound(sim, r.solution);
  if (index === 1) { sim.act('phase'); sim.state.player.stamina = 100; sound(sim, r.solution); }
  assert.ok(d.solved.includes(6), `${d.id} final seal: ${sim.state.notification}`);
  room(sim, 7);
  const boss = sim.state.entities.find(e => e.type === 'boss');
  sim.state.player.invulnerable = 1000;
  let iterations = 0;
  while (boss.hp > 0 && iterations++ < 180) {
    const phase = boss.hp < boss.maxHp * .35 ? 3 : boss.hp < boss.maxHp * .67 ? 2 : 1;
    tick(sim, .05); // The real runtime, rather than the test, owns boss phase transitions.
    place(sim, boss.x, boss.z + 4); sim.state.player.yaw = Math.PI;
    if (!boss.vulnerable || boss.bossPhase !== phase) sound(sim, TONES[(boss.bossPhase - 1 + index) % 4]);
    sim.act('attack'); tick(sim, .42);
  }
  assert.equal(boss.hp, 0, `${d.id} boss defeated through combat`);
  assert.ok(sim.state.completed.includes(d.id));
  room(sim, 0); place(sim, 0, 4); assert.equal(sim.act('exitDungeon'), true);
  return d;
}

test('new journey contains living world, authored NPCs, wildlife and a safe central street', () => {
  const sim = new Simulation(); const s = sim.state;
  assert.ok(s.entities.filter(e => e.type === 'npc').length >= 12);
  assert.ok(s.entities.filter(e => e.type === 'enemy').length >= 30);
  assert.ok(s.entities.some(e => e.type === 'wildlife'));
  tick(sim, 2, { moveZ: -1 }); assert.ok(s.player.z < 245);
  assert.ok(Number.isFinite(s.player.y));
});

test('rendered settlement footprints block movement while the street remains open', () => {
  const sim = new Simulation(); place(sim, -268, 240.5);
  assert.equal(sim.walkable(-268, 240.5), false);
  assert.equal(sim.walkable(-250, 240.5), true);
});

test('vista pillars are solid while the passage beneath its suspended bell remains open', () => {
  const sim = new Simulation(); place(sim, -296, 70);
  assert.equal(sim.walkable(-313.5, 70), false); assert.equal(sim.walkable(-278.5, 70), false);
  assert.equal(sim.walkable(-296, 70), true);
});

test('delta cap, sprint stamina and edge-triggered jump keep movement bounded', () => {
  const sim = new Simulation(), start = sim.state.player.z;
  sim.step(1000, { moveZ: -1, sprint: true }); assert.ok(start - sim.state.player.z < 1);
  assert.ok(sim.state.player.stamina < 100);
  sim.step(.05, { jump: true }); const velocity = sim.state.player.vy;
  sim.step(.05, { jump: true }); assert.ok(sim.state.player.vy < velocity);
  assert.equal(sim.state.player.grounded, false);
});

test('steep climbs require grip and rain consumes more grip stamina', () => {
  const dry = new Simulation(), wet = new Simulation();
  place(dry, -220, 194); place(wet, -220, 194); wet.state.weather = 'rain';
  tick(dry, .5, { moveZ: -1, climb: true }); tick(wet, .5, { moveZ: -1, climb: true });
  assert.equal(dry.state.player.action, 'climb'); assert.ok(wet.state.player.stamina < dry.state.player.stamina);
});

test('glide has a real unlock gate and reduces falling speed', () => {
  const sim = new Simulation(); place(sim, -200, 210); sim.state.player.y += 30; sim.state.player.grounded = false; sim.state.player.vy = -8;
  sim.step(.05, { glide: true }); assert.ok(sim.state.player.vy < -8);
  sim.unlock('glide'); sim.step(.05, { glide: true }); assert.equal(sim.state.player.vy, -2.3); assert.equal(sim.state.player.action, 'glide');
});

test('memory discovery unlocks phase and enables a meaningful home revisit', () => {
  const sim = new Simulation(); assert.equal(sim.act('phase'), false);
  const cave = landmarks.find(l => l.id === 'hushcave'); place(sim, cave.x, cave.z); sim.act('interact', { id: cave.id });
  assert.ok(!sim.has('memory')); place(sim, -22, -22); sim.updateCaveRoom(); sound(sim, 'memory');
  assert.ok(sim.state.cave.gateOpen); place(sim, 22, -25); sim.updateCaveRoom(); sim.act('interact', { id: 'cave-treasure' });
  sim.act('closeDialogue'); place(sim, 0, 6); sim.act('exitCave');
  assert.ok(sim.has('memory')); assert.equal(sim.act('phase'), true);
  const secret = landmarks.find(l => l.id === 'home-memory'); place(sim, secret.x, secret.z);
  assert.equal(sim.act('interact', { id: secret.id }), true); assert.ok(sim.has('echoStep'));
  assert.ok(sim.state.questFlags[`claimed:${secret.id}`]);
});

test('landmark rewards are idempotent and descriptive keepsakes are not abilities', () => {
  const sim = new Simulation(), l = landmarks.find(l => l.id === 'warmwick');
  sim.act('interact', { id: l.id }); const coins = sim.state.inventory.coins;
  sim.act('closeDialogue'); sim.act('interact', { id: l.id }); assert.equal(sim.state.inventory.coins, coins);
  assert.ok(!sim.state.abilities.includes(l.reward));
});

test('perfect block parries; ordinary block spends stamina; dodge grants temporary invulnerability', () => {
  const sim = new Simulation(); const p = sim.state.player;
  const attacker = { x: p.x, z: p.z - 2, stagger: 0 }; p.yaw = Math.PI;
  sim.step(.05, { block: true }); sim.damagePlayer(20, 'enemy', attacker);
  assert.equal(p.hp, 100); assert.ok(attacker.stagger > 2); assert.equal(sim.state.statistics.parries, 1);
  p.blockTime = 1; const stamina = p.stamina; sim.damagePlayer(20, 'enemy', attacker);
  assert.equal(p.hp, 100); assert.ok(p.stamina < stamina);
  assert.equal(sim.act('dodge'), true); sim.damagePlayer(20); assert.equal(p.hp, 100);
});

test('weapon reach, stealth and ranged projectiles damage actual enemies', () => {
  const sim = new Simulation(); place(sim, 0, 0); const p = sim.state.player; p.yaw = 0;
  const enemy = { id: 'test-enemy', type: 'enemy', x: 0, y: p.y, z: 7, hp: 100, maxHp: 100, action: 'patrol', speed: 0, damage: 0, cooldown: 100 };
  sim.state.entities = [enemy]; sim.act('attack'); assert.equal(enemy.hp, 100);
  tick(sim, .5); sim.act('equip', { weapon: 'spear' }); sim.act('attack'); assert.ok(enemy.hp < 100);
  tick(sim, .6); sim.state.target = enemy.id; sim.act('ranged'); tick(sim, .2); assert.ok(enemy.hp < 80);
});

test('dry fire spreads, rain extinguishes and wet copper conducts shock', () => {
  const sim = new Simulation(); place(sim, 0, 0);
  const y = sim.state.player.y;
  const reed = { id: 'reed', type: 'prop', kind: 'grass', x: 0, z: 3, y, hp: 100, wet: 0 };
  const second = { id: 'reed2', type: 'prop', kind: 'grass', x: 0, z: 6, y, hp: 100, wet: 0 };
  const metal = { id: 'copper', type: 'prop', kind: 'metal', x: 2, z: 3, y, hp: 100 };
  const enemy = { id: 'wet-enemy', type: 'enemy', x: 4, z: 3, y, hp: 100, maxHp: 100, wet: 8, speed: 0, damage: 0, cooldown: 100 };
  sim.state.entities = [reed, second, metal, enemy]; sound(sim, 'fire'); tick(sim, .8);
  assert.ok(second.burning > 0); assert.ok(reed.hp < 100);
  sim.state.weather = 'rain'; sim.step(.05); assert.equal(reed.burning, 0); assert.ok(enemy.wet > 0);
  sim.state.player.stamina = 100; sound(sim, 'memory'); assert.ok(enemy.hp < 50);
});

test('ice creates a temporary traversable surface and then melts', () => {
  const sim = new Simulation(); place(sim, 500, 10); sound(sim, 'ice');
  assert.ok(sim.state.entities.some(e => e.type === 'ice'));
  tick(sim, 31); assert.ok(!sim.state.entities.some(e => e.type === 'ice'));
});

test('NPC schedules and dialogue react to time, weather and story', () => {
  const sim = new Simulation(), npc = sim.state.entities.find(e => e.type === 'npc');
  sim.state.time = 22; tick(sim, 1); assert.equal(npc.schedule, 'home');
  sim.state.weather = 'rain'; sim.talk(npc); assert.equal(typeof sim.state.dialogue.text, 'string');
  assert.ok(sim.state.questFlags[`talked:${npc.id}`]);
  assert.ok(sim.state.dialogue.choices.length > 0);
});

test('quest rewards require authored evidence and cannot be claimed twice', () => {
  const sim = new Simulation(), q = quests.find(q => q.id === 'bell-without-voice');
  assert.equal(sim.questReady(q), false); sim.state.discoveries.push('bellpeak');
  assert.equal(sim.questReady(q), true); assert.equal(sim.completeQuest(q), true);
  const coins = sim.state.inventory.coins; assert.equal(sim.completeQuest(q), false); assert.equal(sim.state.inventory.coins, coins);
  sim.state.discoveries.push('d0'); sim.state.questFlags['claimed:d0'] = true;
  assert.equal(sim.questReady(quests.find(q => q.id === 'first-light')), false, 'discovering an engine is not restoring it');
});

test('crafting atomically consumes costs and fails without materials', () => {
  const sim = new Simulation(); sim.state.inventory.herbs = 2;
  const before = sim.state.inventory.potions; assert.equal(sim.act('craft', { recipe: 'potion' }), true);
  assert.equal(sim.state.inventory.herbs, 0); assert.equal(sim.state.inventory.potions, before + 1);
  assert.equal(sim.act('craft', { recipe: 'potion' }), false); assert.equal(sim.state.inventory.potions, before + 1);
});

test('dungeon geometry has real loops, blocked gates and a physical crate plate', () => {
  const sim = new Simulation(), d = enter(sim);
  assert.equal(d.rooms.length, 8); assert.equal(ROOM_LINKS.length, 9); assert.equal(sim.walkable(0, -48), false);
  const r = room(sim, 3); sound(sim, r.solution); assert.ok(!d.solved.includes(3));
  plate(sim); room(sim, 3); sound(sim, r.solution); assert.ok(d.solved.includes(3));
});

test('wrong tones and unpowered bellows do not grant puzzle success', () => {
  const sim = new Simulation(), d = enter(sim), r = room(sim, 1);
  sound(sim, 'fire'); assert.equal(d.solved.length, 0);
  sim.state.player.stamina = 100; sound(sim, r.solution); assert.equal(d.solved.length, 0);
  central(sim, 'fire'); room(sim, 1); sound(sim, r.solution); assert.ok(d.solved.includes(1));
});

test('final engine entrance requires five restored engines', () => {
  const sim = new Simulation(), source = dungeons[5]; place(sim, source.x, source.z);
  assert.equal(sim.act('enterDungeon', { id: source.id }), false); assert.equal(sim.state.location, 'world');
});

test('six distinct dungeon mechanisms and multi-phase bosses lead to a playable postgame', () => {
  const sim = new Simulation();
  for (let i = 0; i < 6; i++) solveDungeon(sim, i);
  assert.equal(dungeons.filter(d => sim.state.completed.includes(d.id)).length, 6);
  assert.equal(typeof sim.state.ending, 'string'); assert.ok(sim.state.ending.length > 100);
  assert.equal(sim.state.questFlags.postgame, true); assert.equal(sim.state.location, 'world');
  const z = sim.state.player.z; tick(sim, .3, { moveZ: 1 }); assert.notEqual(sim.state.player.z, z);
});

test('save round trip preserves phase, inventory, dungeon geometry and puzzle progress', () => {
  const sim = new Simulation(); enter(sim); central(sim, 'fire'); room(sim, 1); sound(sim, 'wind');
  sim.state.inventory.ore = 8; const restored = new Simulation(sim.snapshot());
  assert.equal(restored.state.location, 'dungeon'); assert.equal(restored.state.inventory.ore, 8);
  assert.ok(restored.state.dungeon.solved.includes(1)); assert.equal(restored.state.dungeon.rooms.length, 8);
  assert.equal(restored.state.dungeon.hearthLit, true);
});

test('corrupt saves fail safely and nonfinite numeric fields are repaired', () => {
  const fresh = new Simulation({ player: { x: NaN } }); assert.equal(fresh.state.player.hp, 100);
  const valid = fresh.snapshot(); valid.player.x = Infinity; valid.player.hp = -500; valid.weather = 'invalid';
  const repaired = new Simulation(valid); assert.ok(Number.isFinite(repaired.state.player.x));
  assert.ok(repaired.state.player.hp >= 1); assert.equal(repaired.state.weather, 'clear');
});

test('death preserves discoveries and recovery remains in a valid room', () => {
  const sim = new Simulation(); enter(sim); room(sim, 4); sim.state.player.hp = 0; sim.step(.05);
  assert.equal(sim.state.dungeon.room, 0); assert.equal(sim.state.player.x, 0); assert.ok(sim.state.player.hp > 0);
  assert.ok(sim.state.discoveries.includes('warmwick')); assert.equal(sim.state.statistics.deaths, 1);
});

function defeatGuardian(sim) {
  const guard = sim.state.entities.find(e => e.type === 'enemy'); if (!guard) return;
  sim.state.player.invulnerable = 1000;
  for (let i = 0; i < 60 && guard.hp > 0; i++) {
    place(sim, guard.x, guard.z + 3); sim.state.player.yaw = Math.PI; sim.state.player.stamina = 100;
    sim.act('heavy'); tick(sim, 1.3);
  }
  assert.equal(guard.hp, 0);
}
function solveCave(sim, id) {
  const source = landmarks.find(l => l.id === id); place(sim, source.x, source.z); sim.act('interact', { id });
  const c = sim.state.cave; assert.ok(c, `${id} enters an interior`);
  if (c.kind === 'hush') { place(sim, -22, -22); sim.updateCaveRoom(); sound(sim, 'memory'); }
  if (c.kind === 'mine') { place(sim, 0, -22); sim.updateCaveRoom(); sound(sim, 'fire'); tick(sim, 3); assert.equal(c.gateOpen, true); }
  if (c.kind === 'cistern') { place(sim, 0, -22); sim.updateCaveRoom(); sound(sim, 'wind'); assert.equal(c.waterLevel, 0); }
  if (c.kind === 'crypt') {
    const crate = sim.state.entities.find(e => e.kind === 'crate');
    for (let i = 0; i < 5 && !c.platePressed; i++) { place(sim, crate.x, crate.z + 2); sim.act('interact', { id: crate.id }); }
    assert.equal(c.platePressed, true); assert.equal(c.gateOpen, true);
  }
  defeatGuardian(sim);
  const treasure = sim.state.entities.find(e => e.kind === 'treasure'); place(sim, treasure.x, treasure.z);
  sim.act('interact', { id: treasure.id }); assert.equal(c.treasureClaimed, true);
  sim.act('closeDialogue'); place(sim, 0, 6); sim.act('exitCave'); assert.equal(sim.state.cave, null); return c;
}

test('eight authored mini-adventures use four navigable puzzle templates with persistent treasures', () => {
  const sim = new Simulation(), kinds = new Set();
  sim.unlock('phase'); sim.unlock('storm'); sim.unlock('glide'); sim.state.phase = 1;
  for (const l of landmarks.filter(isCave)) {
    const c = solveCave(sim, l.id); kinds.add(c.kind); assert.ok(sim.state.questFlags[`cave:${l.id}`]);
    const source = landmarks.find(x => x.id === l.id); place(sim, source.x, source.z); sim.act('enterCave', { id: l.id });
    assert.equal(sim.state.cave.treasureClaimed, true); const copper = sim.state.inventory.coins;
    const chest = sim.state.entities.find(e => e.kind === 'treasure'); place(sim, chest.x, chest.z); sim.act('interact', { id: chest.id });
    assert.equal(sim.state.inventory.coins, copper); sim.act('closeDialogue'); place(sim, 0, 6); sim.act('exitCave');
  }
  assert.equal(kinds.size, 4);
});

test('a cave save resumes its actual underground geometry and returns to the right world entrance', () => {
  const sim = new Simulation(), source = landmarks.find(l => l.id === 'hushcave'); place(sim, source.x, source.z); sim.act('enterCave', { id: source.id });
  place(sim, -22, -22); sim.updateCaveRoom(); sound(sim, 'memory');
  const restored = new Simulation(sim.snapshot()); assert.equal(restored.state.cave.kind, 'hush'); assert.equal(restored.ground(-22, -22), 0);
  assert.equal(restored.state.cave.gateOpen, true); place(restored, 0, 6); restored.act('exitCave');
  assert.equal(restored.state.player.x, source.x); assert.equal(restored.state.player.z, source.z + 3);
});

test('mercy requires a real combat surrender and an explicit spare choice', () => {
  const sim = new Simulation(); place(sim, 0, 0); sim.state.player.yaw = 0;
  const enemy = { id: 'surrender-test', type: 'enemy', name: 'Lost Surveyor', behavior: 'melee', hp: 80, maxHp: 80, x: 0, z: 3, y: sim.ground(0, 3), speed: 0, damage: 0, cooldown: 100 };
  sim.state.entities = [enemy];
  sim.act('attack'); tick(sim, .4); sim.act('attack'); tick(sim, .4); sim.act('attack');
  assert.ok(enemy.hp > 0); assert.equal(enemy.surrendered, true); assert.ok(!sim.state.questFlags.mercy);
  sim.act('interact', { id: enemy.id }); const index = sim.state.dialogue.choices.findIndex(c => c.action === 'spareEnemy');
  assert.ok(index >= 0); sim.act('dialogue', { index }); assert.equal(sim.state.questFlags.mercy, true); assert.equal(enemy.role, 'spared');
});

test('quest discoveries cannot falsely grant mercy and orphan storyChoice payloads are rejected', () => {
  const sim = new Simulation(); sim.state.discoveries.push('hearthshrine', 'home-memory');
  assert.equal(sim.completeQuest(quests.find(q => q.id === 'empty-bowl')), true);
  assert.ok(!sim.state.questFlags.mercy); assert.equal(sim.act('dialogue', { action: 'storyChoice', payload: { flag: 'mercy' } }), false);
});

test('camp combat alone does not claim a rescue; cutting a real captive free does', () => {
  const sim = new Simulation(), captive = sim.state.entities.find(e => e.role === 'captive'); assert.ok(captive);
  for (const guard of sim.state.entities.filter(e => e.camp === captive.camp && e.type === 'enemy')) guard.hp = 0;
  sim.checkCamp(captive.camp, 'combat'); assert.ok(!sim.state.questFlags.rescuedCamp);
  place(sim, captive.x, captive.z); sim.act('interact', { id: captive.id }); sim.act('dialogue', { index: 0 });
  assert.equal(captive.freed, true); assert.equal(sim.state.questFlags.rescuedCamp, true);
});

test('bow upgrades starter darts, copper grip resists rain, echo step travels farther and crown steers weather', () => {
  const sim = new Simulation(); sim.act('ranged'); const dart = sim.state.entities.find(e => e.type === 'projectile'); assert.equal(dart.damage, 14); assert.equal(dart.tone, null);
  tick(sim, .6); sim.unlock('bow'); sim.act('ranged'); const bolt = sim.state.entities.find(e => e.type === 'projectile' && e.damage === 28); assert.ok(bolt); assert.equal(bolt.tone, 'fire');
  sim.unlock('climb'); sim.state.weather = 'rain'; place(sim, -220, 194); sim.state.player.stamina = 100; tick(sim, .5, { moveZ: -1, climb: true }); assert.ok(sim.state.player.stamina > 95);
  place(sim, 0, 0); sim.unlock('echoStep'); sim.state.player.yaw = 0; const z = sim.state.player.z; sim.act('dodge'); assert.ok(sim.state.player.z >= z + 5);
  sim.unlock('crown'); sim.state.player.stamina = 100; const weather = sim.state.weather; sound(sim, 'wind'); assert.notEqual(sim.state.weather, weather);
});

test('ten minutes of idle simulation cannot move or harm a fresh hero at the safe spawn', () => {
  const sim = new Simulation(), before = { ...sim.state.player };
  for (let i = 0; i < 10000; i++) sim.step(.06, {});
  assert.equal(sim.state.player.x, before.x); assert.equal(sim.state.player.z, before.z);
  assert.equal(sim.state.player.y, before.y); assert.equal(sim.state.player.hp, before.hp);
  assert.equal(sim.state.player.action, 'idle');
});

test('stationary camera aim uses camera forward and target lock remains authoritative', () => {
  const sim = new Simulation(); sim.step(.05, { lookYaw: Math.PI / 2 });
  assert.equal(sim.state.player.yaw, Math.PI * 1.5);
  const enemy = sim.state.entities.find(e => e.type === 'enemy'); place(sim, enemy.x, enemy.z + 10); sim.state.target = enemy.id;
  sim.step(.05, { lookYaw: 0 }); assert.ok(Math.abs(Math.cos(sim.state.player.yaw) + 1) < .1);
});

test('all visible camp guards are present in the living world and a rescued traveler actually retreats', () => {
  const sim = new Simulation(); assert.ok(sim.state.entities.filter(e => e.type === 'enemy' && e.camp).every(e => e.phase == null));
  const captive = sim.state.entities.find(e => e.role === 'captive');
  for (const guard of sim.state.entities.filter(e => e.type === 'enemy' && e.camp === captive.camp)) guard.hp = 0;
  place(sim, captive.x, captive.z); sim.releaseCaptive(captive.camp); const position = { x: captive.x, z: captive.z };
  sim.step(.05); assert.notDeepEqual({ x: captive.x, z: captive.z }, position);
});

test('indoor rest preserves the outdoor return checkpoint', () => {
  const sim = new Simulation(), checkpoint = { ...sim.state.checkpoint }; enter(sim);
  assert.equal(sim.act('rest'), true); assert.deepEqual(sim.state.checkpoint, checkpoint);
  place(sim, 0, 4); sim.act('exitDungeon');
  const cave = landmarks.find(l => l.id === 'hushcave'); place(sim, cave.x, cave.z); sim.act('enterCave', { id: cave.id });
  assert.equal(sim.act('rest'), true); assert.deepEqual(sim.state.checkpoint, checkpoint);
});

test('Fen water is real terrain and swimming and ice use the rendered water surface', () => {
  const sim = new Simulation(); assert.ok(heightAt(160, 245) < -3);
  place(sim, 160, 245); sim.step(.05); assert.equal(sim.state.player.action, 'swim'); assert.ok(Math.abs(sim.state.player.y + 3.6) < .01);
  sim.state.player.stamina = 100; sound(sim, 'ice'); sim.step(.05);
  assert.equal(sim.state.player.swimming, false); assert.ok(Math.abs(sim.state.player.y - (-2.68)) < 1e-8);
});

test('wind can move a crate but cannot move fixed plates or temple mechanisms', () => {
  const sim = new Simulation(); enter(sim); room(sim, 3);
  const plate = sim.state.entities.find(e => e.kind === 'plate'), before = { x: plate.x, z: plate.z };
  sound(sim, 'wind'); assert.deepEqual({ x: plate.x, z: plate.z }, before);
});

test('six authored layouts have distinct geometry and reachable first five circuits before the heart gate', () => {
  assert.equal(new Set(dungeonLayouts.map(l => JSON.stringify(l))).size, 6);
  for (const layout of dungeonLayouts) {
    const seen = new Set([0]); let changed = true;
    while (changed) { changed = false; for (const [a, b] of layout.connections) {
      if (a === layout.shortcut[0] && b === layout.shortcut[1] || a >= 6 || b >= 6) continue;
      if (seen.has(a) && !seen.has(b)) { seen.add(b); changed = true; }
      if (seen.has(b) && !seen.has(a)) { seen.add(a); changed = true; }
    } }
    assert.ok([0, 1, 2, 3, 4, 5].every(i => seen.has(i)));
  }
  const sim = new Simulation(), d = enter(sim, 2);
  assert.ok(Math.max(...d.rooms.map(r => r.y)) >= 25);
  const a = d.rooms[1], b = d.rooms[3];
  const midpointY = sim.ground((a.x + b.x) / 2, (a.z + b.z) / 2);
  assert.ok(midpointY > a.y && midpointY < b.y);
  for (const gate of d.blockedGates) assert.equal(gate.y, (d.rooms[gate.from].y + d.rooms[gate.to].y) / 2);
});

test('chronology depends on actual prerequisite engines, including nonlinear completion', () => {
  assert.equal(getStoryStage(['d4']), 0); assert.equal(getStoryStage(['d0', 'd2']), 1);
  assert.equal(getStoryStage(['d2', 'd1', 'd0']), 3); assert.match(getNextObjective(['d0', 'd2']), /Observatory/);
  const sim = new Simulation(); sim.state.completed = ['d4']; const vesper = sim.state.entities.find(e => e.id === 'vesper'); sim.talk(vesper);
  assert.ok(vesper.lines.acts[0].includes(sim.state.dialogue.text));
  const senn = sim.state.entities.find(e => e.id === 'senn'); sim.talk(senn);
  assert.ok(senn.lines.intro.includes(sim.state.dialogue.text), 'an unrelated engine cannot invent the local glassworkers outcome');
});

test('corrupt indoor geometry returns to the saved world entrance instead of leaking local coordinates', () => {
  const sim = new Simulation(); enter(sim); const save = sim.snapshot(); save.dungeon.rooms[2].x = NaN;
  const restored = new Simulation(save); assert.equal(restored.state.location, 'world'); assert.equal(restored.state.dungeon, null);
  assert.ok(Math.abs(restored.state.player.x - dungeons[0].x) < 1); assert.ok(restored.state.entities.some(e => e.id === 'vesper'));
});
