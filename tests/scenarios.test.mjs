import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/simulation.js';
import { landmarks, dungeons, npcs, TONES, getStoryStage, getNextObjective } from '../src/content.js';

// Checkpoints set position/time/weather only, never outcomes, abilities, entities,
// HP, stamina, solved rooms, boss phases, or rewards. All later travel uses step().
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function checkpoint(sim, x, z, weather = 'clear', time = 8) {
  Object.assign(sim.state.player, { x, z, y: sim.ground(x, z), vy: 0, grounded: true });
  sim.state.weather = weather;
  sim.state.time = time;
  sim.updateContext();
}
function tick(sim, seconds, input = {}) {
  for (let t = 0; t < seconds; t += 0.05) sim.step(Math.min(0.05, seconds - t), input);
}
function walk(sim, x, z, options = {}) {
  const target = { x, z };
  for (let frames = 0; frames < 12000 && near(sim.state.player, target) > 0.6; frames++) {
    const p = sim.state.player, dx = x - p.x, dz = z - p.z, length = Math.hypot(dx, dz);
    if (p.stamina < 12) tick(sim, 3);
    sim.step(0.05, { moveX: dx / Math.max(1, length), moveZ: dz / Math.max(1, length), climb: true, ...options });
  }
  assert.ok(near(sim.state.player, target) < 0.8, `Actual movement must reach ${x},${z}; got ${sim.state.player.x},${sim.state.player.z}`);
}
function note(sim, tone) {
  assert.equal(sim.act('setTone', { tone }), true);
  assert.equal(sim.act('resonate'), true, `Enough earned stamina to sound ${tone}`);
  tick(sim, 0.75);
}
function interact(sim, id) {
  assert.equal(sim.act('interact', { id }), true, `${id} must be reachable and usable`);
  sim.act('closeDialogue');
}
function fight(sim, enemy, phases = new Set()) {
  let strikes = 0;
  while (enemy.hp > 0 && strikes++ < 100) {
    assert.equal(sim.state.statistics.deaths, 0, 'Combat proof may not respawn past a failure');
    if (sim.state.player.hp < 45) sim.act('heal');
    if (sim.state.location === 'world' && !sim.state.cave && near(sim.state.player, enemy) > 4.2) walk(sim, enemy.x, enemy.z - 3);
    const p = sim.state.player;
    if (enemy.behavior === 'burrow' && near(p, enemy) > 4.2) {
      const distance = near(p, enemy);
      walk(sim, enemy.x + (p.x - enemy.x) / distance * 3.5, enemy.z + (p.z - enemy.z) / distance * 3.5);
    }
    p.yaw = Math.atan2(enemy.x - p.x, enemy.z - p.z); // mouse/camera facing input
    if (enemy.type === 'boss') {
      phases.add(enemy.bossPhase);
      const index = dungeons.findIndex(d => d.id === sim.state.dungeon.id);
      note(sim, TONES[((enemy.bossPhase || 1) - 1 + index) % 4]);
      assert.ok(enemy.vulnerable > 0, 'Resonance must expose the live boss core');
    } else if (enemy.elite) {
      if (near(p, enemy) > 12) {
        const distance = near(p, enemy);
        walk(sim, enemy.x + (p.x - enemy.x) / distance * 3.5, enemy.z + (p.z - enemy.z) / distance * 3.5);
      }
      if (strikes === 1) {
        note(sim, enemy.armourTone === 'ice' ? 'wind' : 'ice');
        assert.equal(enemy.vulnerable || 0, 0, 'A mismatched note must leave the miniboss armour closed');
      }
      note(sim, enemy.armourTone);
      assert.ok(enemy.vulnerable > 0, `Matching resonance must expose the live miniboss armour within range (distance=${near(p, enemy)})`);
      if (near(p, enemy) > 4.2) {
        const distance = near(p, enemy);
        walk(sim, enemy.x + (p.x - enemy.x) / distance * 3.5, enemy.z + (p.z - enemy.z) / distance * 3.5);
      }
      p.yaw = Math.atan2(enemy.x - p.x, enemy.z - p.z);
    } else note(sim, 'ice');
    if (enemy.hp <= 0) break;
    const attack = enemy.elite || enemy.behavior === 'burrow' ? 'heavy' : near(p, enemy) > 5 ? 'ranged' : 'attack';
    assert.equal(sim.act(attack), true, `Attack must execute through normal cooldown/stamina: arrows=${sim.state.inventory.arrows}, stamina=${p.stamina}, cooldown=${p.attackTime}, target=${enemy.id}, distance=${near(p, enemy)}, HP=${enemy.hp}`);
    tick(sim, attack === 'heavy' ? 0.9 : 0.6);
    if (sim.state.player.stamina < 30) tick(sim, 2);
  }
  assert.equal(enemy.hp, 0, 'Live attacks must defeat the enemy');
}
function enter(sim, id = 'd0') {
  const source = dungeons.find(d => d.id === id);
  checkpoint(sim, source.x, source.z);
  interact(sim, id);
  assert.equal(sim.state.location, 'dungeon');
}
function room(sim, id, tone) {
  const target = sim.state.dungeon.rooms[id];
  walk(sim, target.x, target.z);
  assert.equal(sim.state.dungeon.room, id, `Room ${id} reached through connected movement`);
  if (tone) note(sim, tone);
}
function solveConservatory(sim) {
  enter(sim);
  assert.equal(sim.walkable(0, -48), false, 'Heart gate starts closed');
  assert.equal(sim.walkable(0, -12), false, 'Shortcut starts closed');
  note(sim, 'fire'); // entrance hearth powers the west bellows
  room(sim, 1, 'wind');
  room(sim, 3);
  const crate = sim.state.entities.find(e => e.id === 'conductor-crate');
  walk(sim, crate.x, crate.z + 3);
  interact(sim, crate.id);
  interact(sim, crate.id);
  assert.equal(sim.state.dungeon.platePressed, true, 'Actual crate pushing holds the pressure plate');
  room(sim, 3, 'memory');
  room(sim, 5, 'wind');
  assert.equal(sim.state.dungeon.shortcutOpen, true);
  assert.ok(sim.has('glide'), 'Sky loom grants a real traversal ability');
  room(sim, 0); // take the newly opened shortcut
  room(sim, 2);
  fight(sim, sim.state.entities.find(e => e.id === 'd0-guard-2'));
  room(sim, 2, 'ice');
  room(sim, 4);
  fight(sim, sim.state.entities.find(e => e.id === 'd0-guard-4'));
  room(sim, 4, 'fire');
  assert.equal(sim.state.dungeon.gateOpen, true, 'Both branches must feed the heart gate');
  room(sim, 5);
  room(sim, 6);
  fight(sim, sim.state.entities.find(e => e.id === 'd0-guard-6'));
  room(sim, 6, 'ice');
  assert.ok(sim.state.dungeon.solved.includes(6));
  room(sim, 7);
}
function exploreHush(sim) {
  const cave = landmarks.find(l => l.id === 'hushcave');
  const outside = { x: sim.state.player.x, z: sim.state.player.z };
  const worldIds = sim.state.entities.map(e => e.id).sort();
  interact(sim, cave.id);
  assert.equal(sim.state.cave?.id, 'hushcave', 'The cave must be a navigable interior');
  assert.equal(sim.has('memory'), false, 'Entering alone must not grant the deep treasure');
  assert.equal(sim.walkable(0, -22), false, 'The hollow wall initially blocks the deep passage');
  walk(sim, 0, 0); walk(sim, -22, 0); walk(sim, -22, -22);
  assert.equal(sim.state.cave.room, 2);
  const reloaded = new Simulation(sim.snapshot());
  assert.equal(reloaded.state.cave?.id, 'hushcave', 'Saving local cave coordinates must preserve their interior context');
  assert.equal(reloaded.walkable(0, -22), false, 'A save reload may not bypass the unsolved door');
  assert.deepEqual(reloaded.state.worldEntities.map(e => e.id).sort(), worldIds, 'Reload must preserve the suspended overworld');
  note(sim, 'fire');
  assert.equal(sim.state.cave.gateOpen, false, 'An incorrect note must not open the hidden passage');
  note(sim, 'memory');
  assert.equal(sim.state.cave.gateOpen, true);
  assert.equal(sim.has('memory'), false, 'Opening the door alone must not claim the fork');
  walk(sim, 0, -22); walk(sim, 22, -22);
  assert.equal(sim.act('exitCave'), false, 'A player must physically return to the mouth to exit');
  interact(sim, 'cave-treasure');
  assert.ok(sim.has('memory'));
  assert.ok(sim.state.questFlags['cave:hushcave']);
  const coins = sim.state.inventory.coins;
  interact(sim, 'cave-treasure');
  assert.equal(sim.state.inventory.coins, coins, 'Treasure may not be duplicated by repeated interaction');
  walk(sim, 0, -22); walk(sim, 0, 0); walk(sim, 0, 6);
  interact(sim, 'cave-exit');
  assert.equal(sim.state.cave, null);
  assert.equal(sim.state.location, 'world');
  assert.ok(near(sim.state.player, outside) < 4, 'Exit returns to the actual overworld entrance');
  assert.deepEqual(sim.state.entities.map(e => e.id).sort(), worldIds, 'The same living world survives an interior trip');
}

test('Scenario A: leave Warmwick and climb the reachable Bellpeak for a traversal reward', () => {
  const sim = new Simulation(), peak = landmarks.find(l => l.id === 'bellpeak');
  const startHeight = sim.state.player.y;
  assert.equal(sim.has('glide'), false);
  walk(sim, peak.x, peak.z);
  assert.ok(sim.state.player.y > startHeight + 50, 'Mountain has material vertical traversal');
  interact(sim, peak.id);
  assert.ok(sim.has('glide'));
  assert.ok(sim.state.questFlags['claimed:bellpeak']);
  assert.equal(sim.state.statistics.deaths, 0);
});

test('Scenario B: the same live camp supports opposed stealth, combat and elemental entries', () => {
  const camp = landmarks.find(l => l.id === 'barleycamp');
  const stealth = new Simulation();
  checkpoint(stealth, camp.x - 5, camp.z - 25);
  walk(stealth, camp.x - 5, camp.z - 6, { crouch: true });
  interact(stealth, camp.id);
  assert.equal(stealth.state.statistics.campSolutions[camp.id], 'stealth');
  assert.equal(stealth.state.questFlags.rescuedCamp, true, 'Freeing captives by stealth must retain the rescue consequence too');
  assert.ok(stealth.state.entities.some(e => e.camp === camp.id && e.type === 'enemy' && e.hp > 0), 'Stealth bypasses living guards');
  const combat = new Simulation();
  checkpoint(combat, camp.x + 28, camp.z);
  walk(combat, camp.x + 13, camp.z);
  for (const e of combat.state.entities.filter(e => e.camp === camp.id && e.type === 'enemy')) fight(combat, e);
  assert.equal(combat.state.statistics.campSolutions[camp.id], 'combat');
  assert.equal(Boolean(combat.state.questFlags.rescuedCamp), false, 'Clearing guards alone may not fabricate a rescue');
  walk(combat, camp.x, camp.z + 2);
  assert.equal(combat.act('interact', { id: `captive:${camp.id}` }), true);
  const release = combat.state.dialogue.choices.findIndex(c => c.action === 'releaseCaptive');
  assert.ok(release >= 0);
  assert.equal(combat.act('dialogue', { index: release }), true);
  assert.equal(combat.state.questFlags.rescuedCamp, true);
  const elemental = new Simulation();
  checkpoint(elemental, camp.x, camp.z + 28);
  walk(elemental, camp.x, camp.z + 13);
  for (let attempts = 0; attempts < 20 && !elemental.state.questFlags[`cleared:${camp.id}`]; attempts++) {
    note(elemental, 'ice'); note(elemental, 'memory'); tick(elemental, 1.5);
  }
  assert.equal(elemental.state.statistics.campSolutions[camp.id], 'resonance');
});

test('Scenario C: rain materially slows an actual steep climb and increases stamina cost', () => {
  const dry = new Simulation(), wet = new Simulation();
  checkpoint(dry, -220, 190); checkpoint(wet, -220, 190, 'rain');
  tick(dry, 2, { moveZ: -1, climb: true });
  tick(wet, 2, { moveZ: -1, climb: true });
  assert.equal(dry.state.player.action, 'climb');
  assert.equal(wet.state.player.action, 'climb');
  assert.ok(190 - wet.state.player.z < (190 - dry.state.player.z) * 0.75);
  assert.ok(wet.state.player.stamina < dry.state.player.stamina - 10);
});

test('Scenario D: discover an unmarked cave, navigate its rooms, solve its hidden door and return with treasure', () => {
  const sim = new Simulation(), cave = landmarks.find(l => l.id === 'hushcave');
  assert.equal(cave.hidden, true);
  assert.ok(!sim.state.discoveries.includes(cave.id));
  assert.deepEqual(sim.state.activeQuests, []);
  walk(sim, -245, 220); walk(sim, -300, 220); walk(sim, cave.x, cave.z);
  assert.ok(!sim.state.discoveries.includes(cave.id), 'Hidden cave must not be revealed by automatic map proximity');
  exploreHush(sim);
  assert.ok(sim.state.discoveries.includes(cave.id));
  assert.ok(sim.state.questFlags['claimed:hushcave']);
});

test('Scenario E: solve both branches, physical pressure plate, shortcut, gate and guardian in one connected dungeon', () => {
  const sim = new Simulation();
  solveConservatory(sim);
  assert.deepEqual([...sim.state.dungeon.solved].sort(), [1, 2, 3, 4, 5, 6]);
  fight(sim, sim.state.entities.find(e => e.type === 'boss'));
  assert.ok(sim.state.completed.includes('d0'));
  room(sim, 6); room(sim, 5); room(sim, 0);
  walk(sim, 0, 4);
  assert.equal(sim.act('exitDungeon'), true);
  assert.equal(sim.state.location, 'world');
  assert.equal(sim.state.statistics.deaths, 0);
});

test('Scenario F: real attacks and resonance expose and defeat all three boss phases', () => {
  const sim = new Simulation();
  solveConservatory(sim);
  const boss = sim.state.entities.find(e => e.type === 'boss'), phases = new Set();
  note(sim, 'memory');
  assert.equal(boss.vulnerable || 0, 0, 'Wrong tone must not expose the initial core');
  fight(sim, boss, phases);
  assert.deepEqual([...phases].sort(), [1, 2, 3]);
  assert.ok(sim.state.completed.includes('d0'));
  assert.equal(sim.state.dungeon.bossHp, 0);
});

test('Scenario G: resonance changes objects and an acquired memory phase changes geography', () => {
  const sim = new Simulation();
  checkpoint(sim, -240, 230);
  const prop = sim.state.entities.find(e => e.id === 'home-grass--240');
  note(sim, 'fire'); assert.ok(prop.burning > 0);
  note(sim, 'ice'); assert.equal(prop.burning, 0); assert.ok(prop.frozen > 0);
  const oldX = prop.x, oldZ = prop.z;
  note(sim, 'wind'); assert.ok(Math.hypot(prop.x - oldX, prop.z - oldZ) > 4);
  const cave = landmarks.find(l => l.id === 'hushcave');
  walk(sim, cave.x, cave.z); exploreHush(sim);
  assert.ok(sim.has('memory'));
  walk(sim, -300, 220); walk(sim, -245, 220); walk(sim, -257, 237);
  const secret = landmarks.find(l => l.id === 'home-memory');
  assert.equal(sim.available(secret), false, 'The living geography does not expose the remembered room');
  const livingGround = sim.ground(sim.state.player.x, sim.state.player.z);
  assert.equal(sim.act('phase'), true);
  const memoryGround = sim.ground(sim.state.player.x, sim.state.player.z);
  assert.ok(memoryGround > livingGround + 1, 'The remembered terrain materially rises beneath the player');
  assert.ok(sim.state.player.y >= memoryGround, 'Phase change must keep the player above the changed terrain');
  assert.equal(sim.available(secret), true, 'The acquired phase exposes actual previously inaccessible content');
});

test('Scenario H: gain the memory ability, return home and enter previously unavailable content', () => {
  const sim = new Simulation(), secret = landmarks.find(l => l.id === 'home-memory');
  walk(sim, secret.x + 8, secret.z + 8);
  assert.equal(sim.act('interact', { id: secret.id }), false);
  const cave = landmarks.find(l => l.id === 'hushcave');
  walk(sim, -245, 230); walk(sim, -245, 220); walk(sim, -300, 220); walk(sim, cave.x, cave.z); exploreHush(sim);
  assert.ok(sim.has('memory'));
  assert.equal(sim.act('phase'), true);
  walk(sim, -300, 220); walk(sim, -245, 220); walk(sim, secret.x + 8, secret.z - 8);
  interact(sim, secret.id);
  assert.ok(sim.has('echoStep'));
  assert.ok(sim.state.questFlags['claimed:home-memory']);
});

test('Scenario I: an NPC physically goes to work, an evening gathering and home at night', () => {
  const sim = new Simulation(), source = npcs.find(n => n.id === 'vesper');
  const npc = sim.state.entities.find(e => e.id === source.id);
  tick(sim, 20);
  assert.equal(npc.schedule, 'work');
  assert.ok(near(npc, { x: source.work[0], z: source.work[1] }) < 0.7);
  sim.state.time = 18; tick(sim, 20);
  assert.equal(npc.schedule, 'tavern');
  assert.ok(near(npc, { x: source.home[0] + 7, z: source.home[1] - 9 }) < 0.7);
  sim.state.time = 22; tick(sim, 20);
  assert.equal(npc.schedule, 'home');
  assert.ok(near(npc, { x: source.home[0], z: source.home[1] }) < 0.7);
});

test('Quest consequences: completing the home story cannot fabricate a spared-enemy choice', () => {
  const sim = new Simulation();
  walk(sim, -245, 220); walk(sim, -300, 220); walk(sim, -300, 180);
  exploreHush(sim);
  sim.act('phase');
  walk(sim, -300, 220); walk(sim, -245, 220); walk(sim, -257, 237);
  interact(sim, 'home-memory');
  walk(sim, -245, 220); walk(sim, -300, 220); walk(sim, -310, 290);
  walk(sim, -295, 290); interact(sim, 'hearthshrine');
  walk(sim, -300, 310); walk(sim, -250, 310); walk(sim, -253, 287);
  assert.equal(sim.act('interact', { id: 'aunt-sell' }), true);
  const acceptance = sim.state.dialogue.choices.findIndex(c => c.action === 'acceptQuest' && c.payload.id === 'empty-bowl');
  assert.ok(acceptance >= 0);
  assert.equal(sim.act('dialogue', { index: acceptance }), true);
  sim.act('closeDialogue');
  assert.equal(sim.act('interact', { id: 'aunt-sell' }), true);
  const completion = sim.state.dialogue.choices.findIndex(c => c.action === 'completeQuest' && c.payload.id === 'empty-bowl');
  assert.ok(completion >= 0);
  assert.equal(sim.act('dialogue', { index: completion }), true);
  assert.ok(sim.state.completed.includes('empty-bowl'));
  assert.equal(Boolean(sim.state.questFlags.mercy), false, 'No enemy was met or spared during this quest');
});

test('Story progression: out-of-order victories and side quests cannot invent unplayed chapter events', () => {
  const cases = [
    [[], 0], [['empty-bowl', 'bell-without-voice'], 0], [['d4'], 0], [['d5'], 0],
    [['d0', 'd4'], 1], [['d0', 'd2', 'd3', 'd4'], 1],
    [['d0', 'd1', 'd4'], 2], [['d0', 'd1', 'd2', 'd4'], 3],
    [['d0', 'd1', 'd2', 'd3', 'd5'], 4],
    [['d4', 'd2', 'd0', 'd3', 'd1'], 5],
    [['d3', 'd0', 'd5', 'd1', 'd4', 'd2'], 6],
    [['d0', 'd0', 'd0', 'd4', 'empty-bowl'], 1],
  ];
  for (const [completed, expectedStage] of cases) {
    assert.equal(getStoryStage(completed), expectedStage, `Played chapters: ${completed.join(', ') || '(none)'}`);
    if (expectedStage < 6) {
      assert.ok(getNextObjective(completed).toLowerCase().includes(dungeons[expectedStage].name.toLowerCase()), 'The next objective must name the actual unplayed dungeon');
    }
  }
  assert.equal(getStoryStage(['d0', 'd1', 'd2']), getStoryStage(['d2', 'd0', 'd1']), 'Equivalent accomplishments must be independent of order');
});

test('Scenario J: free fire spreads beyond the pulse, rain extinguishes, and storm copper shocks living entities', () => {
  const sim = new Simulation();
  checkpoint(sim, -254.5, 221);
  const first = sim.state.entities.find(e => e.id === 'home-grass--240');
  const second = sim.state.entities.find(e => e.id === 'home-grass--237');
  sim.act('resonate');
  assert.ok(first.burning > 0);
  assert.equal(second.burning, 0, 'Second reed lies outside the original resonance radius');
  tick(sim, 1);
  assert.ok(second.burning > 0, 'Fire propagation crosses the pulse boundary');
  sim.state.weather = 'rain'; tick(sim, 0.1);
  assert.equal(first.burning, 0); assert.equal(second.burning, 0);
  assert.ok(second.wet > 0);
  const blast = new Simulation(); checkpoint(blast, -246, 221);
  const barrel = blast.state.entities.find(e => e.id === 'home-barrel--233');
  const weatherVane = blast.state.entities.find(e => e.id === 'home-metal--230');
  note(blast, 'fire'); tick(blast, 4);
  assert.equal(barrel.exploded, true, 'Burning pitch detonates through damage over real simulation time');
  assert.equal(weatherVane.hp, 0, 'The explosion damages an unlit copper object outside quest scripting');
  const camp = landmarks.find(l => l.id === 'barleycamp');
  const storm = new Simulation(); checkpoint(storm, camp.x - 15, camp.z + 5, 'storm');
  const guards = storm.state.entities.filter(e => e.camp === camp.id && e.type === 'enemy');
  const totalHp = () => guards.reduce((sum, e) => sum + e.hp, 0);
  const before = totalHp(); tick(storm, 12.1, { crouch: true });
  assert.ok(totalHp() < before, 'Weather-driven copper conduction damages real camp guards without a quest action');
  assert.deepEqual(storm.state.activeQuests, []);
});
