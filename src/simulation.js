import { WORLD_SIZE, heightAt, regions, dungeons, landmarks, npcs, quests, enemyTypes, TONES, toneNames, ending, resolveEnding, getStoryStage } from './content.js';
import { updateWorldEvents, worldEventChoices, interactWorldEvent, worldEventPrice } from './world-events.js';
import { updateRegionConsequences, regionConsequenceChoices, interactRegionConsequence, regionScheduleOverride, regionReturnLine } from './region-consequences.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const finite = (v, fallback = 0) => Number.isFinite(v) ? v : fallback;
const projection = (x, z, a, b) => {
  const dx = b.x - a.x, dz = b.z - a.z, lengthSquared = dx * dx + dz * dz;
  const t = lengthSquared ? clamp(((x - a.x) * dx + (z - a.z) * dz) / lengthSquared, 0, 1) : 0;
  return { t, distance: Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)) };
};
const copy = (v) => JSON.parse(JSON.stringify(v));
const WEATHER = ['clear', 'cloudy', 'rain', 'storm', 'fog', 'wind'];
const ROOM_POSITIONS = [[0, 0], [-24, 0], [24, 0], [-24, -24], [24, -24], [0, -24], [0, -48], [0, -72]];
const ROOM_LINKS = [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 5], [5, 6], [6, 7], [0, 5]];
const CAVE_KINDS = ['hush', 'cistern', 'mine', 'crypt'];
const WATER_LEVEL = -2.8;
const isCave = l => /cave|mine|crypt|tunnel|grotto|vault/.test(l.type) || /hushcave|flute-mouth|dry-room/.test(l.id);
const CAVE_LAYOUTS = {
  hush: { positions: [[0, 0], [-22, 0], [-22, -22], [0, -22], [22, -22]], links: [[0, 1], [1, 2], [2, 3], [3, 4], [0, 3]],
    names: ['The Hidden Mouth', 'Footprints in Silt', 'The Hollow Wall', 'The Unwritten Stair', 'A Voice Kept Safe'] },
  cistern: { positions: [[0, 0], [22, 0], [22, -22], [0, -22], [-22, -22]], links: [[0, 1], [1, 2], [2, 3], [3, 4], [0, 3]],
    names: ['The Dry Mouth', 'The High Water Mark', 'The Drowned Crossing', 'The Breath Drain', 'The Air Kept Inside'] },
  mine: { positions: [[0, 0], [-22, 0], [-22, -22], [0, -22], [22, -22]], links: [[0, 1], [1, 2], [2, 3], [3, 4], [0, 3]],
    names: ['The Cooling Shaft', 'The Last Shift', 'Pitch and Copper', 'The Root Seal', 'The Workers’ Refuge'] },
  crypt: { positions: [[0, 0], [22, 0], [22, -22], [0, -22], [-22, -22], [-22, -44]], links: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [0, 3]],
    names: ['The Unnamed Door', 'The First Pallbearer', 'The Empty Niche', 'The Weight of Memory', 'The Lower Stair', 'The Name That Remains'] },
};
const WEAPONS = {
  sabre: { name: 'Copper sabre', damage: 24, reach: 5.7, cooldown: 0.36, cost: 9 },
  spear: { name: 'Tuning spear', damage: 20, reach: 8, cooldown: 0.48, cost: 11 },
  hammer: { name: 'Bell hammer', damage: 39, reach: 5, cooldown: 0.75, cost: 18 },
};

/** Deterministic gameplay. The renderer never owns world or progression state. */
export class Simulation {
  constructor(save = null) {
    this.events = [];
    this.systemEmit = (type, data) => type === 'toast' ? this.toast(typeof data === 'string' ? data : data?.text || '') : this.emit(type, typeof data === 'string' ? { text: data } : data || {});
    this._jumpHeld = false;
    this.state = {
      version: 3, elapsed: 0, seed: 7319,
      player: { x: -250, y: heightAt(-250, 260), z: 260, yaw: Math.PI, hp: 100, maxHp: 100,
        stamina: 100, maxStamina: 100, vy: 0, grounded: true, action: 'idle', attackTime: 0,
        invulnerable: 0, mounted: false, weapon: 'sabre', blockTime: 0, combo: 0, dodgeTime: 0 },
      time: 8, weather: 'clear', weatherClock: 0, phase: 0, location: 'world', dungeon: null, cave: null, caveProgress: {},
      entities: [], worldEntities: null, dungeonProgress: {},
      inventory: { coins: 18, herbs: 4, ore: 0, potions: 3, arrows: 30 },
      abilities: ['resonance'], discoveries: ['warmwick'], completed: [],
      questFlags: { home: true }, activeQuests: [], tone: 'fire', target: null, interact: null,
      dialogue: null, notification: 'Warmwick wakes. Find Vesper beside the copper lanterns.', ending: null,
      checkpoint: { x: -250, z: 260 }, statistics: { kills: 0, parries: 0, secrets: 0, deaths: 0, campSolutions: {} },
      mapOpen: false, mapMarkers: [], worldEvent: null, eventClock: 0, journal: [], weaponUpgrades: { sabre: 0, spear: 0, hammer: 0 },
    };
    this.state.entities = this.makeWorld();
    if (save) this.restore(save);
    this.updateContext();
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  toast(text) { this.state.notification = text; this.emit('toast', { text }); }
  drainEvents() { const events = this.events; this.events = []; return events; }
  snapshot() { return copy(this.state); }
  ground(x, z) {
    const s = this.state;
    if (s.cave) return 0;
    if (s.location !== 'dungeon') return finite(heightAt(x, z, s.phase));
    const d = s.dungeon;
    const room = d.rooms.find(r => Math.abs(x - r.x) <= 8.5 && Math.abs(z - r.z) <= 8.5);
    if (room) return finite(room.y);
    let nearest = { distance: Infinity, y: 0 };
    for (const [a, b] of d.connections) {
      const aa = d.rooms[a], bb = d.rooms[b], point = projection(x, z, aa, bb);
      if (point.distance < nearest.distance) {
        const padding = Math.min(.45, 8.5 / Math.max(Math.abs(aa.x - bb.x), Math.abs(aa.z - bb.z)));
        nearest = { distance: point.distance, y: finite(aa.y) + (finite(bb.y) - finite(aa.y)) * clamp((point.t - padding) / (1 - 2 * padding), 0, 1) };
      }
    }
    return nearest.y;
  }
  has(ability) { return this.state.abilities.includes(ability); }
  unlock(ability) {
    if (!ability || this.has(ability)) return;
    this.state.abilities.push(ability);
    this.emit('cinematic', { title: 'A new way through', text: `Nera learned ${ability}. Old places now hold new possibilities.` });
    this.toast(`Ability awakened: ${ability}`);
  }
  random() { this.state.seed = (1664525 * this.state.seed + 1013904223) >>> 0; return this.state.seed / 4294967296; }

  makeWorld() {
    const result = [];
    for (const npc of npcs) result.push({ ...copy(npc), type: 'npc', y: heightAt(npc.x, npc.z), yaw: 0, schedule: 'work' });
    const camps = landmarks.filter(l => /camp|den|lair/.test(l.type));
    for (let i = 0; i < Math.max(32, camps.length * 3); i++) {
      const source = camps[Math.floor(i / 3) % Math.max(1, camps.length)];
      const angle = i * 2.39996;
      const x = source ? source.x + Math.sin(angle) * (5 + i % 3 * 3) : -140 + (i % 8) * 72;
      const z = source ? source.z + Math.cos(angle) * (5 + i % 3 * 3) : 200 - Math.floor(i / 8) * 125;
      const archetype = enemyTypes[i % enemyTypes.length];
      result.push({ ...copy(archetype), id: `enemy-${i}`, archetype: archetype.id, type: 'enemy',
        x, z, y: heightAt(x, z), homeX: x, homeZ: z, yaw: angle, hp: archetype.hp || 60,
        maxHp: archetype.hp || 60, speed: archetype.speed || 3.5, damage: archetype.damage || 10,
        action: 'patrol', cooldown: i % 4, telegraph: 0, stagger: 0, camp: source?.id || null, phase: null });
    }
    for (let i = 0; i < 3; i++) {
      const archetype = enemyTypes[(i * 3 + 5) % enemyTypes.length], x = -100 + i * 180, z = 90 - i * 160;
      result.push({ ...copy(archetype), id: `memory-guard-${i}`, type: 'enemy', x, z, y: heightAt(x, z, 1), homeX: x, homeZ: z,
        hp: archetype.hp, maxHp: archetype.hp, phase: 1, yaw: Math.PI, action: 'patrol', cooldown: 2, telegraph: 0, stagger: 0 });
    }
    for (let i = 0; i < 26; i++) {
      const x = -330 + (i % 7) * 103, z = 270 - Math.floor(i / 7) * 160;
      result.push({ id: `wildlife-${i}`, type: 'wildlife', name: i % 3 ? 'Lantern hare' : 'Silt stag',
        kind: i % 3 ? 'hare' : 'stag', x, z, y: heightAt(x, z), homeX: x, homeZ: z,
        yaw: i * 2, action: 'graze', speed: i % 3 ? 7 : 10 });
    }
    for (const camp of camps) for (let j = 0; j < 5; j++) {
      const x = camp.x + (j - 2) * 3, z = camp.z + 5;
      result.push({ id: `${camp.id}-prop-${j}`, type: 'prop', kind: ['grass', 'barrel', 'metal', 'grass', 'crate'][j],
        name: ['Dry reed', 'Pitch barrel', 'Copper conductor', 'Dry reed', 'Supply crate'][j],
        x, z, y: heightAt(x, z), yaw: 0, hp: j === 1 ? 20 : 40, camp: camp.id, burning: 0, wet: 0 });
    }
    for (const camp of camps) result.push({ id: `captive:${camp.id}`, type: 'npc', role: 'captive', name: 'A lantern-road traveler',
      x: camp.x, z: camp.z + 2, y: heightAt(camp.x, camp.z + 2), yaw: 0, camp: camp.id, freed: false,
      lines: { intro: ['The traveler’s wrists are tied with pitch cord. “I heard the machines. They heard me first.”'] } });
    // A readable outdoor laboratory lets players discover the elemental rules near home.
    for (const [kind, x, z] of [['grass', -240, 221], ['grass', -237, 221], ['barrel', -233, 221], ['metal', -230, 221]]) {
      result.push({ id: `home-${kind}-${x}`, type: 'prop', kind, name: kind === 'metal' ? 'Copper weather-vane' : kind === 'barrel' ? 'Pitch barrel' : 'Dry reeds',
        x, z, y: heightAt(x, z), yaw: 0, hp: 30, burning: 0, wet: 0 });
    }
    return result;
  }

  restore(save) {
    // Treat local persistence as untrusted input; reject malformed roots and bound numeric state.
    if (!save || typeof save !== 'object' || !save.player || !Array.isArray(save.entities) || ![2, 3].includes(save.version)) {
      this.toast('This save could not be read. A fresh journey is ready.'); return false;
    }
    const s = this.state;
    for (const key of ['elapsed', 'seed', 'time', 'weatherClock', 'eventClock']) s[key] = finite(save[key], s[key]);
    s.time = ((s.time % 24) + 24) % 24;
    s.weather = WEATHER.includes(save.weather) ? save.weather : 'clear'; s.phase = save.phase === 1 ? 1 : 0;
    for (const key of ['abilities', 'discoveries', 'completed', 'activeQuests', 'journal']) if (Array.isArray(save[key])) s[key] = save[key].filter(x => typeof x === 'string').slice(0, 500);
    for (const key of ['questFlags', 'dungeonProgress', 'caveProgress', 'eventRuntime', 'consequenceRuntime']) if (save[key] && typeof save[key] === 'object' && !Array.isArray(save[key])) s[key] = copy(save[key]);
    for (const key of Object.keys(s.inventory)) s.inventory[key] = clamp(finite(save.inventory?.[key], s.inventory[key]), 0, 99999);
    for (const key of Object.keys(s.weaponUpgrades)) s.weaponUpgrades[key] = clamp(Math.trunc(finite(save.weaponUpgrades?.[key])), 0, 3);
    for (const key of ['x', 'y', 'z', 'yaw', 'hp', 'maxHp', 'stamina', 'maxStamina']) s.player[key] = finite(save.player[key], s.player[key]);
    s.player.maxHp = clamp(s.player.maxHp, 100, 300); s.player.hp = clamp(s.player.hp, 1, s.player.maxHp);
    s.player.maxStamina = clamp(s.player.maxStamina, 100, 200); s.player.stamina = clamp(s.player.stamina, 0, s.player.maxStamina);
    s.player.x = clamp(s.player.x, -WORLD_SIZE, WORLD_SIZE); s.player.z = clamp(s.player.z, -WORLD_SIZE, WORLD_SIZE);
    s.player.weapon = WEAPONS[save.player.weapon] ? save.player.weapon : 'sabre';
    s.player.mounted = Boolean(save.player.mounted); s.tone = TONES.includes(save.tone) ? save.tone : 'fire';
    const validEntity = e => e && typeof e.id === 'string' && typeof e.type === 'string' && Number.isFinite(e.x) && Number.isFinite(e.z);
    const entities = values => copy(values.filter(validEntity).slice(0, 1000)).map(e => {
      for (const key of ['y', 'yaw', 'hp', 'maxHp', 'speed', 'damage', 'cooldown', 'stagger', 'burning', 'frozen', 'vx', 'vz', 'life']) {
        if (key in e) e[key] = clamp(finite(e[key], key === 'hp' || key === 'maxHp' ? 60 : 0), -99999, 99999);
      }
      return e;
    });
    s.entities = entities(save.entities);
    s.worldEntities = Array.isArray(save.worldEntities) ? entities(save.worldEntities) : null;
    const validRooms = Array.isArray(save.dungeon?.rooms) && save.dungeon.rooms.length === 8 && save.dungeon.rooms.every((r, i) => r && r.id === i && Number.isFinite(r.x) && Number.isFinite(r.z) && r.resonator && Number.isFinite(r.resonator.x) && Number.isFinite(r.resonator.z) && TONES.includes(r.solution));
    if (save.location === 'dungeon' && save.dungeon && dungeons.some(d => d.id === save.dungeon.id) && validRooms && Array.isArray(save.dungeon.solved)) {
      s.location = 'dungeon'; s.dungeon = copy(save.dungeon); s.dungeon.room = clamp(Math.trunc(finite(s.dungeon.room)), 0, 7);
      s.dungeon.bossHp = clamp(finite(s.dungeon.bossHp, 220), 0, 1000);
      s.dungeon.connections = Array.isArray(s.dungeon.connections) ? s.dungeon.connections.filter(edge => Array.isArray(edge) && edge.length === 2 && edge.every(v => Number.isInteger(v) && v >= 0 && v < 8)) : copy(ROOM_LINKS);
      s.dungeon.shortcut = Array.isArray(s.dungeon.shortcut) && s.dungeon.shortcut.length === 2 ? s.dungeon.shortcut : [0, 5];
      s.dungeon.lensPhases = Array.isArray(s.dungeon.lensPhases) ? [...new Set(s.dungeon.lensPhases.filter(v => v === 0 || v === 1))] : [];
      s.dungeon.sequence = Array.isArray(s.dungeon.sequence) ? s.dungeon.sequence.filter(v => TONES.includes(v)).slice(0, 4) : [];
      s.dungeon.waterLevel = clamp(Math.trunc(finite(s.dungeon.waterLevel)), 0, 2);
    } else { s.location = 'world'; s.dungeon = null; if (s.worldEntities) { s.entities = s.worldEntities; s.worldEntities = null; } }
    if (save.cave && landmarks.some(l => l.id === save.cave.id && isCave(l)) && CAVE_KINDS.includes(save.cave.kind) && Array.isArray(save.cave.rooms) && save.cave.rooms.length >= 5 && save.cave.rooms.every((r, i) => r.id === i && Number.isFinite(r.x) && Number.isFinite(r.z)) && Array.isArray(save.cave.connections)) {
      s.cave = copy(save.cave); s.location = 'world'; s.dungeon = null;
      s.entities = entities(save.entities); s.worldEntities = Array.isArray(save.worldEntities) ? entities(save.worldEntities) : this.makeWorld();
    }
    if (save.location === 'dungeon' && s.location !== 'dungeon' && !s.cave || save.cave && !s.cave) {
      s.player.x = clamp(finite(save.returnPosition?.x, finite(save.checkpoint?.x, -250)), -515, 515);
      s.player.z = clamp(finite(save.returnPosition?.z, finite(save.checkpoint?.z, 260)), -515, 515);
      s.player.y = this.ground(s.player.x, s.player.z);
      s.entities = Array.isArray(save.worldEntities) ? entities(save.worldEntities) : this.makeWorld(); s.worldEntities = null;
    }
    if (save.returnPosition && Number.isFinite(save.returnPosition.x) && Number.isFinite(save.returnPosition.z)) s.returnPosition = copy(save.returnPosition);
    s.checkpoint = save.checkpoint && Number.isFinite(save.checkpoint.x) && Number.isFinite(save.checkpoint.z) ? copy(save.checkpoint) : s.checkpoint;
    if (save.statistics && typeof save.statistics === 'object') s.statistics = { ...s.statistics, ...copy(save.statistics) };
    s.ending = typeof save.ending === 'string' ? save.ending : null;
    s.mapMarkers = Array.isArray(save.mapMarkers) ? save.mapMarkers.filter(m => Number.isFinite(m.x) && Number.isFinite(m.z)).slice(0, 40) : [];
    s.player.y = Math.max(this.ground(s.player.x, s.player.z), s.player.y);
    return true;
  }

  step(dt, input = {}) {
    dt = clamp(finite(dt), 0, 0.06);
    if (!dt) return;
    const s = this.state, p = s.player;
    s.elapsed += dt;
    if (s.worldEvent && s.worldEvent.until < s.elapsed) s.worldEvent = null;
    s.time = (s.time + dt / 42) % 24;
    s.weatherClock += dt;
    if (s.weatherClock > 170) { s.weatherClock = 0; s.weather = WEATHER[(WEATHER.indexOf(s.weather) + 1) % WEATHER.length]; this.emit('sound', { name: 'weather', weather: s.weather }); }
    p.attackTime = Math.max(0, p.attackTime - dt); p.invulnerable = Math.max(0, p.invulnerable - dt);
    p.dodgeTime = Math.max(0, p.dodgeTime - dt);
    if (!s.dialogue && !s.mapOpen) this.move(dt, input);
    this.updateNpcs(dt);
    this.updateEnemies(dt, input);
    this.updateSystems(dt);
    this.updateWildlife(dt);
    if (s.location === 'world' && !s.cave) { updateWorldEvents(s, dt, this.systemEmit); updateRegionConsequences(s, dt, this.systemEmit); }
    this.updateQuests();
    this.updateContext();
    if (s.location === 'world' && !s.cave) {
      this.discoverNearby();
    }
    if (p.hp <= 0) this.respawn();
  }

  move(dt, input) {
    const s = this.state, p = s.player;
    let mx = clamp(finite(input.moveX), -1, 1), mz = clamp(finite(input.moveZ), -1, 1);
    const length = Math.hypot(mx, mz); if (length > 1) { mx /= length; mz /= length; }
    const moving = length > 0.08;
    const oldGround = this.ground(p.x, p.z);
    const iceSurface = s.entities.find(e => e.type === 'ice' && distance(e, p) < e.radius);
    const swimming = (s.location === 'world' && !s.cave && oldGround < WATER_LEVEL - .2 || s.dungeon?.waterLevel === 2 && s.dungeon.room === 2 || s.cave?.waterLevel === 2 && s.cave.room === 2) && !iceSurface && !s.cave?.frozen;
    p.swimming = swimming;
    p.blockTime = input.block ? p.blockTime + dt : 0;
    p.blocking = Boolean(input.block && p.stamina > 0 && p.grounded);
    p.crouching = Boolean(input.crouch && !p.mounted);
    const sprint = input.sprint && p.stamina > 4 && moving && !p.blocking;
    let speed = p.mounted ? (sprint ? 27 : 17) : swimming ? 5.7 : p.crouching ? 3.2 : sprint ? 13 : 8.3;
    if (p.blocking) speed *= 0.38;
    if (p.attackTime > 0) speed *= 0.48;
    if (p.dodgeTime > 0) { mx = Math.sin(p.dodgeYaw); mz = Math.cos(p.dodgeYaw); speed = 27; }
    if (moving && p.dodgeTime === 0) p.yaw = Math.atan2(mx, mz);
    else if (p.dodgeTime === 0 && Number.isFinite(input.lookYaw) && !s.target) p.yaw = input.lookYaw + Math.PI;
    if (s.target) {
      const target = s.entities.find(e => e.id === s.target && e.hp > 0);
      if (target && distance(target, p) < 55) p.yaw = Math.atan2(target.x - p.x, target.z - p.z); else s.target = null;
    }
    const nx = clamp(p.x + mx * speed * dt, -WORLD_SIZE + 3, WORLD_SIZE - 3);
    const nz = clamp(p.z + mz * speed * dt, -WORLD_SIZE + 3, WORLD_SIZE - 3);
    const newGround = this.ground(nx, nz);
    const rise = newGround - oldGround;
    const steep = moving && rise > Math.max(0.055, speed * dt * 0.65);
    const climbing = Boolean(input.climb && steep && !swimming && p.stamina > 0);
    const canMove = !steep || climbing || !p.grounded || p.mounted;
    if (canMove && this.walkable(nx, nz)) {
      const factor = climbing ? (this.has('climb') ? .8 : s.weather === 'rain' || s.weather === 'storm' ? 0.34 : 0.61) : 1;
      p.x += (nx - p.x) * factor; p.z += (nz - p.z) * factor;
    }
    if (input.jump && !this._jumpHeld && p.grounded && p.stamina >= 12) {
      p.vy = p.mounted ? 11 : 13.4; p.grounded = false; p.stamina -= 12; this.emit('sound', { name: 'jump' });
    }
    this._jumpHeld = Boolean(input.jump);
    const gliding = !p.grounded && p.vy < 0 && input.glide && this.has('glide') && p.stamina > 0;
    p.vy -= (gliding ? 4 : 31) * dt;
    if (gliding) { p.vy = Math.max(p.vy, -2.3); p.x += Math.sin(p.yaw) * dt * 7; p.z += Math.cos(p.yaw) * dt * 7; }
    const terrainGround = this.ground(p.x, p.z);
    const ground = swimming ? Math.max(terrainGround, s.location === 'dungeon' || s.cave ? 1.2 : WATER_LEVEL - .8) : Math.max(terrainGround, iceSurface?.y ?? -Infinity);
    p.y += p.vy * dt;
    if (climbing) { p.y = Math.max(p.y, this.ground(p.x, p.z)); p.vy = 0; }
    if (p.y <= ground) {
      if (p.vy < -21 && !swimming) this.damagePlayer(Math.floor((-p.vy - 20) * 1.1), 'fall');
      p.y = ground; p.vy = 0; p.grounded = true;
    } else p.grounded = false;
    const cost = climbing ? (this.has('climb') ? 8 : ['rain', 'storm'].includes(s.weather) ? 26 : 16) : gliding ? 10 : swimming && moving ? 5 : sprint ? (p.mounted ? 7 : 12) : 0;
    p.stamina = clamp(p.stamina + (cost ? -cost : p.blocking ? 2 : 20) * dt, 0, p.maxStamina);
    p.action = p.dodgeTime > 0 ? 'dodge' : p.attackTime > 0 ? 'attack' : climbing ? 'climb' : gliding ? 'glide' : swimming ? 'swim' : !p.grounded ? 'jump' : p.blocking ? 'block' : moving ? p.crouching ? 'crouch' : sprint ? 'sprint' : 'run' : 'idle';
    if (swimming && p.stamina === 0) this.damagePlayer(dt * 5, 'exhaustion');
    if (s.location === 'dungeon') this.updateRoom();
    if (s.cave) this.updateCaveRoom();
  }

  walkable(x, z) {
    const s = this.state;
    if (s.cave) {
      const c = s.cave;
      const room = c.rooms.find(r => Math.abs(x - r.x) < 9 && Math.abs(z - r.z) < 9);
      if (room) {
        if ((c.kind === 'hush' && room.id >= 3 || c.kind === 'mine' && room.id === 4 || c.kind === 'crypt' && room.id >= 4) && !c.gateOpen) return false;
        return true;
      }
      return c.connections.some(([a, b]) => {
        if (a === 0 && b === 3 && !c.gateOpen && c.kind !== 'cistern') return false;
        if (!c.gateOpen && (c.kind === 'hush' && b >= 3 || ['mine', 'crypt'].includes(c.kind) && b >= 4)) return false;
        const aa = c.rooms[a], bb = c.rooms[b];
        return x >= Math.min(aa.x, bb.x) - 3 && x <= Math.max(aa.x, bb.x) + 3 && z >= Math.min(aa.z, bb.z) - 3 && z <= Math.max(aa.z, bb.z) + 3;
      });
    }
    if (s.location !== 'dungeon') {
      const p = s.player;
      const ringBase = this.ground(-296, 70);
      if (p.y < ringBase + 23.5 && p.y + 2 > ringBase && [-313.5, -278.5].some(px => Math.hypot(x - px, z - 70) < 2.3)) return false;
      for (const l of landmarks) if (/village|settlement|town|home/.test(l.type)) {
        const homeNear = Math.hypot(l.x + 250, l.z - 260) < 30 || l.id === 'home';
        const count = homeNear ? 8 : 5;
        for (let i = 0; i < count; i++) {
          const bx = l.x + (i % 2 ? 1 : -1) * (18 + Math.floor(i / 4) * 5), bz = l.z + (Math.floor(i / 2) - 1.5) * 13;
          if (Math.hypot(x - bx, z - bz) < 6.1 && p.y < this.ground(bx, bz) + 12) return false;
        }
        if (Math.hypot(x - (l.x - 11), z - (l.z - 2)) < 2.8 && p.y < this.ground(l.x - 11, l.z - 2) + 14) return false;
      }
      return true;
    }
    const d = s.dungeon;
    const room = d.rooms.find(r => Math.abs(x - r.x) < (r.id === 7 ? 14 : 9) && Math.abs(z - r.z) < (r.id === 7 ? 14 : 9));
    if (room) {
      if (room.id === 6 && !d.gateOpen) return false;
      if (room.id === 7 && !d.solved.includes(6)) return false;
      return true;
    }
    return d.connections.some(([a, b]) => {
      if (a === d.shortcut[0] && b === d.shortcut[1] && !d.shortcutOpen) return false;
      if ((a === 6 || b === 6) && a !== 7 && b !== 7 && !d.gateOpen || (a === 7 || b === 7) && !d.solved.includes(6)) return false;
      const aa = d.rooms[a], bb = d.rooms[b];
      return projection(x, z, aa, bb).distance < 3;
    });
  }

  act(action, payload = {}) {
    const s = this.state, p = s.player;
    switch (action) {
      case 'attack': return this.attack(false);
      case 'heavy': return this.attack(true);
      case 'ranged': return this.ranged();
      case 'dodge':
        if (p.stamina < 22 || p.dodgeTime > 0 || s.dialogue) return false;
        p.stamina -= 22; p.dodgeTime = 0.38; p.invulnerable = 0.42; p.dodgeYaw = finite(payload.yaw, p.yaw); p.attackTime = 0;
        if (this.has('echoStep')) { const x = p.x + Math.sin(p.dodgeYaw) * 5, z = p.z + Math.cos(p.dodgeYaw) * 5; if (this.walkable(x, z)) { p.x = x; p.z = z; p.invulnerable = .75; this.emit('resonance', { tone: 'memory', x, z }); } }
        this.emit('sound', { name: 'dodge' }); return true;
      case 'lock': case 'target': {
        if (s.target) { s.target = null; return true; }
        const enemies = s.entities.filter(e => ['enemy', 'boss'].includes(e.type) && e.hp > 0 && distance(e, p) < 50).sort((a, b) => distance(a, p) - distance(b, p));
        s.target = enemies[0]?.id || null; return Boolean(s.target);
      }
      case 'interact': return this.interact(payload.id);
      case 'resonate': return this.resonate();
      case 'tone': s.tone = TONES.includes(payload.tone) ? payload.tone : TONES[(TONES.indexOf(s.tone) + 1) % TONES.length]; this.toast(`${toneNames?.[s.tone] || s.tone} tone selected`); return true;
      case 'setTone': { const tone = typeof payload === 'string' ? payload : payload.tone; if (!TONES.includes(tone)) return false; s.tone = tone; return true; }
      case 'phase':
        if (!this.has('memory') && !this.has('phase')) { this.toast('The memory fork lies beneath Hushcave.'); return false; }
        if (s.location === 'dungeon') { s.phase = 1 - s.phase; this.emit('resonance', { tone: 'memory' }); return true; }
        s.phase = 1 - s.phase; p.y = Math.max(p.y, this.ground(p.x, p.z));
        this.emit('cinematic', { title: s.phase ? 'The world remembers' : 'The living world', text: s.phase ? 'Lost bridges mend. Voices that slept in copper return.' : 'The old roads fade, but their promise remains.' });
        this.emit('resonance', { tone: 'memory' }); return true;
      case 'mount':
        if (s.location !== 'world' || s.cave || !p.grounded || p.swimming) { this.toast('The reedstrider needs open, dry ground.'); return false; }
        p.mounted = !p.mounted; this.emit('sound', { name: 'mount' }); this.toast(p.mounted ? 'Pip answers your call. Sprint to ride the wind.' : 'Pip waits among the reeds.'); return true;
      case 'heal':
        if (s.inventory.potions < 1 || p.hp >= p.maxHp) return false;
        s.inventory.potions--; p.hp = Math.min(p.maxHp, p.hp + 55); this.emit('sound', { name: 'heal' }); return true;
      case 'equip': case 'weapon': {
        let weapon = typeof payload === 'string' ? payload : payload.weapon;
        if (weapon === 'blade') weapon = 'sabre';
        p.weapon = WEAPONS[weapon] ? weapon : Object.keys(WEAPONS)[(Object.keys(WEAPONS).indexOf(p.weapon) + 1) % 3];
        this.toast(WEAPONS[p.weapon].name); return true;
      }
      case 'map': s.mapOpen = !s.mapOpen; return true;
      case 'marker': if (Number.isFinite(payload.x) && Number.isFinite(payload.z)) { s.mapMarkers.push({ x: payload.x, z: payload.z }); s.mapMarkers = s.mapMarkers.slice(-40); return true; } return false;
      case 'rest': {
        const hostile = s.entities.some(e => ['enemy', 'boss'].includes(e.type) && e.hp > 0 && distance(e, p) < 25);
        if (hostile) { this.toast('It is unsafe to rest with hunters nearby.'); return false; }
        s.time = (s.time + 6) % 24; s.weather = WEATHER[(WEATHER.indexOf(s.weather) + 1) % WEATHER.length];
        if (this.has('crown') && WEATHER.includes(payload.weather)) s.weather = payload.weather;
        p.hp = p.maxHp; p.stamina = p.maxStamina;
        if (s.location === 'world' && !s.cave) s.checkpoint = { x: p.x, z: p.z };
        this.toast(`${s.time < 6 || s.time > 19 ? 'Night' : 'Day'} arrives under ${s.weather} skies.`); return true;
      }
      case 'craft': return this.craft(typeof payload === 'string' ? payload : payload.recipe || 'potion');
      case 'upgrade': {
        const key = payload.weapon === 'blade' ? 'sabre' : WEAPONS[payload.weapon] ? payload.weapon : p.weapon;
        const level = s.weaponUpgrades[key];
        if (level >= 3) { this.toast('This weapon carries its finest tuning.'); return false; }
        const coins = 25 + level * 20, ore = 3 + level * 2;
        if (s.inventory.coins < coins || s.inventory.ore < ore) { this.toast(`This tuning needs ${coins} copper and ${ore} ore.`); return false; }
        s.inventory.coins -= coins; s.inventory.ore -= ore; s.weaponUpgrades[key]++; this.toast(`${WEAPONS[key].name} tuned to rank ${level + 1}.`); return true;
      }
      case 'dialogue': return this.chooseDialogue(payload);
      case 'closeDialogue': s.dialogue = null; return true;
      case 'enterDungeon': return this.enterDungeon(typeof payload === 'string' ? payload : payload.id);
      case 'exitDungeon': return this.exitDungeon();
      case 'enterCave': return this.enterCave(typeof payload === 'string' ? payload : payload.id);
      case 'exitCave': return this.exitCave();
      case 'respawn': this.respawn(); return true;
      case 'postgame': s.dialogue = null; s.endingSeen = true; return true;
      default: return false;
    }
  }

  attack(heavy) {
    const s = this.state, p = s.player, weapon = WEAPONS[p.weapon];
    if (p.attackTime > 0 || s.dialogue || p.stamina < weapon.cost * (heavy ? 1.5 : 1)) return false;
    p.stamina -= weapon.cost * (heavy ? 1.5 : 1); p.attackTime = weapon.cooldown * (heavy ? 1.45 : 1);
    p.combo = (p.combo + 1) % 3; p.action = heavy ? 'heavy' : 'attack';
    this.emit('sound', { name: heavy ? 'heavy' : 'swing' });
    const reach = weapon.reach + (heavy ? 1 : 0) + (p.mounted ? 2 : 0);
    let hit = false;
    for (const e of s.entities) {
      if (!['enemy', 'boss', 'prop'].includes(e.type) || !Number.isFinite(e.hp) || e.hp <= 0 || distance(e, p) > reach || Math.abs((e.y || 0) - p.y) > 8) continue;
      const facing = Math.sin(p.yaw) * (e.x - p.x) + Math.cos(p.yaw) * (e.z - p.z);
      if (facing < -1.5 && s.target !== e.id) continue;
      const stealth = p.crouching && e.action === 'patrol';
      let damage = weapon.damage * (1 + (s.weaponUpgrades[p.weapon] || 0) * .2) * (heavy ? 1.8 : 1) * (stealth ? 3 : 1) * (!p.grounded ? 1.3 : 1);
      if (e.behavior === 'shield' && !heavy && !e.stagger) damage *= 0.25;
      this.damageEntity(e, damage, { stagger: heavy ? 1.4 : 0.45, source: stealth ? 'stealth' : 'combat' }); hit = true;
    }
    this.emit('sound', { name: hit ? 'impact' : 'swing-air' }); return true;
  }

  ranged() {
    const s = this.state, p = s.player;
    const bow = this.has('bow');
    if (p.attackTime > 0 || s.inventory.arrows <= 0 || p.stamina < 8) return false;
    s.inventory.arrows--; p.stamina -= 8; p.attackTime = 0.55;
    const target = s.entities.find(e => e.id === s.target && e.hp > 0);
    const yaw = target ? Math.atan2(target.x - p.x, target.z - p.z) : p.yaw;
    s.entities.push({ id: `bolt-${s.elapsed}-${s.inventory.arrows}`, type: 'projectile', owner: 'player',
      x: p.x, y: p.y + 1.5, z: p.z, yaw, vx: Math.sin(yaw) * (bow ? 66 : 31), vz: Math.cos(yaw) * (bow ? 66 : 31), life: bow ? 1.8 : .8, damage: bow ? 28 : 14, tone: bow ? s.tone : null });
    this.emit('sound', { name: 'bow' }); return true;
  }

  damageEntity(e, damage, { stagger = 0, source = 'combat' } = {}) {
    if (!Number.isFinite(e.hp) || e.hp <= 0) return;
    if (e.burrowed && source === 'combat' && stagger < 1) { this.emit('sound', { name: 'stone' }); return; }
    if (e.type === 'boss' && !(e.vulnerable > 0)) damage *= 0.22;
    if (e.elite && !(e.vulnerable > 0)) damage *= .28;
    e.hp = Math.max(0, e.hp - damage); e.stagger = Math.max(e.stagger || 0, stagger);
    e.flash = 0.18; e.lastSource = source;
    if (e.type === 'enemy' && e.hp > 0 && e.hp <= e.maxHp * .25 && /melee|shield|ranged|healer/.test(e.behavior) && !e.surrendered) {
      e.surrendered = true; e.action = 'surrender'; e.telegraph = 0;
      this.toast(`${e.name} lowers their weapon. Approach to hear their surrender.`);
    }
    this.emit('damage', { target: e.id, amount: Math.round(damage), x: e.x, y: e.y + 3, z: e.z });
    if (e.type === 'boss') {
      this.state.dungeon.bossHp = e.hp;
      if (e.hp <= 0) this.finishDungeon();
    } else if (e.hp <= 0 && e.type === 'enemy') {
      e.action = 'dead'; this.state.statistics.kills++; this.state.inventory.coins += 4;
      if (this.random() > 0.65) this.state.inventory.herbs++;
      this.emit('sound', { name: 'enemy-fall' });
      if (e.camp) this.checkCamp(e.camp, source);
      if (e.behavior === 'exploder' && source !== 'explosion') this.explode(e);
    } else if (e.hp <= 0 && e.type === 'prop' && e.kind === 'barrel') this.explode(e);
    if (e.id === 'cave-root-seal' && e.hp <= 0 && this.state.cave) { this.state.cave.gateOpen = true; this.syncCaveGate(); this.toast('The root seal breaks. Warm air escapes from the workers’ refuge.'); }
  }

  damagePlayer(amount, source = 'enemy', attacker = null) {
    const p = this.state.player;
    if (p.invulnerable > 0 || amount <= 0) return;
    if (p.blocking && attacker) {
      const incoming = Math.atan2(attacker.x - p.x, attacker.z - p.z);
      if (Math.cos(incoming - p.yaw) > -0.15) {
        if (p.blockTime < 0.24) {
          attacker.stagger = 2.2; attacker.telegraph = 0; p.stamina = Math.min(p.maxStamina, p.stamina + 12);
          this.state.statistics.parries++; this.emit('sound', { name: 'parry' }); this.toast('Perfect parry — their guard is open.'); return;
        }
        const cost = amount * 1.3;
        if (p.stamina >= cost) { p.stamina -= cost; this.emit('sound', { name: 'block' }); return; }
        p.stamina = 0; amount *= 0.55;
      }
    }
    p.hp = Math.max(0, p.hp - amount); p.invulnerable = source === 'exhaustion' ? 0 : 0.72;
    this.emit('damage', { target: 'player', amount: Math.round(amount), source });
    this.emit('sound', { name: 'hurt' });
  }

  updateEnemies(dt) {
    const s = this.state, p = s.player;
    for (const e of s.entities) {
      if (!['enemy', 'boss'].includes(e.type) || e.hp <= 0 || (e.phase != null && e.phase !== s.phase)) continue;
      if (e.surrendered) { e.action = 'surrender'; continue; }
      if (e.type === 'boss' && s.dungeon?.room !== 7) continue;
      const dist = distance(e, p); if (dist > 105) continue;
      e.cooldown = Math.max(0, (e.cooldown || 0) - dt); e.flash = Math.max(0, (e.flash || 0) - dt);
      e.vulnerable = Math.max(0, (e.vulnerable || 0) - dt);
      if (e.type === 'boss') {
        const phase = e.hp < e.maxHp * 0.35 ? 3 : e.hp < e.maxHp * 0.67 ? 2 : 1;
        if (phase !== e.bossPhase) { e.bossPhase = phase; e.vulnerable = 0; s.dungeon.bossPhase = phase; this.emit('boss', { phase, name: e.name }); this.toast(`${e.name} — phase ${phase}. Listen for its new core tone.`); }
      }
      if (e.frozen > 0 || e.stagger > 0) { e.stagger = Math.max(0, (e.stagger || 0) - dt); e.action = 'stagger'; continue; }
      if (e.behavior === 'burrow') { e.burrowed = dist > 7 && !e.lastSource; e.action = e.burrowed ? 'burrow' : 'emerge'; }
      if (e.behavior === 'healer' && e.cooldown <= 0) {
        const ally = s.entities.filter(a => a.type === 'enemy' && a !== e && a.hp > 0 && a.hp < a.maxHp && distance(e, a) < 23).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (ally) { ally.hp = Math.min(ally.maxHp, ally.hp + 18); e.cooldown = 5; e.action = 'heal'; this.emit('resonance', { tone: 'heal', x: ally.x, z: ally.z }); continue; }
      }
      if (e.telegraph > 0) {
        e.telegraph -= dt; e.action = 'telegraph';
        if (e.telegraph <= 0) {
          const ranged = /archer|ranged|mage|caster/.test(e.behavior);
          if (ranged && dist > 6) {
            const yaw = Math.atan2(p.x - e.x, p.z - e.z);
            s.entities.push({ id: `shot-${e.id}-${s.elapsed}`, type: 'projectile', owner: 'enemy', x: e.x, z: e.z, y: e.y + 1.4,
              vx: Math.sin(yaw) * 19, vz: Math.cos(yaw) * 19, yaw, life: 3, damage: e.damage });
          } else if (e.behavior === 'exploder') {
            e.hp = 0; e.action = 'dead'; this.explode(e); this.state.statistics.kills++;
            if (e.camp) this.checkCamp(e.camp, 'resonance');
          } else if (e.behavior === 'charger') {
            const target = e.attackPoint || { x: p.x, z: p.z };
            if (distance(target, p) < 3.5) this.damagePlayer(e.damage * 1.3, 'charge', e);
            if (this.walkable(target.x, target.z)) { e.x = target.x; e.z = target.z; } e.stagger = .6;
          } else if ((e.type === 'boss' || e.elite) && e.attackMode === 'slam') {
            if (distance(p, e.attackPoint) < 6.5) this.damagePlayer(e.damage * 1.35, 'boss-slam', e);
            this.emit('resonance', { tone: 'impact', x: e.attackPoint.x, z: e.attackPoint.z });
          } else if ((e.type === 'boss' || e.elite) && e.attackMode === 'charge') {
            const target = e.attackPoint, dx = target.x - e.x, dz = target.z - e.z, length = Math.hypot(dx, dz) || 1;
            const along = ((p.x - e.x) * dx + (p.z - e.z) * dz) / (length * length);
            const lineDistance = Math.abs((p.x - e.x) * dz - (p.z - e.z) * dx) / length;
            if (along > -0.1 && along < 1.2 && lineDistance < 3) this.damagePlayer(e.damage * 1.2, 'boss-charge', e);
            if (this.walkable(target.x, target.z)) { e.x = target.x; e.z = target.z; }
            e.stagger = 0.8;
          } else if (dist < (e.type === 'boss' ? e.bossPhase === 3 ? 13 : 9 : e.elite ? 8 : 4.3)) this.damagePlayer(e.damage * (e.bossPhase || 1) ** 0.3, 'enemy', e);
          e.cooldown = e.type === 'boss' ? Math.max(0.65, 1.8 - e.bossPhase * 0.3) : 1.3 + this.random();
          this.emit('sound', { name: e.type === 'boss' ? 'boss-impact' : 'enemy-swing' });
        }
        continue;
      }
      const detection = p.crouching ? 8 : s.weather === 'fog' ? 16 : 28;
      const ranged = /archer|ranged|mage|caster|healer/.test(e.behavior);
      if (dist < detection || e.type === 'boss' || e.lastSource) {
        e.yaw = Math.atan2(p.x - e.x, p.z - e.z);
        if (dist < (ranged ? 24 : e.type === 'boss' ? 11 : e.elite ? 10 : e.behavior === 'charger' ? 13 : 4) && e.cooldown <= 0) {
          e.telegraph = e.type === 'boss' ? 0.95 - (e.bossPhase || 1) * 0.1 : e.elite ? 1 : 0.7;
          e.attackPoint = { x: p.x, z: p.z };
          if (e.type === 'boss') { e.attackMode = ['sweep', 'slam', 'charge'][(Math.floor(s.elapsed / 3) + dungeons.findIndex(d => d.id === s.dungeon.id) + e.bossPhase) % 3]; e.attackPoint = { x: p.x, z: p.z }; }
          if (e.elite) e.attackMode = ['slam', 'charge', 'sweep'][(e.attackCount = (e.attackCount || 0) + 1) % 3];
          e.action = 'telegraph'; this.emit('sound', { name: 'telegraph', x: e.x, z: e.z });
        } else {
          e.action = 'chase'; const retreat = ranged && dist < 10 || /coward/.test(e.behavior) && e.hp < e.maxHp * 0.3;
          const speed = finite(e.speed, 3.5) * (e.type === 'boss' ? 0.6 : 1) * (retreat ? -1 : 1);
          const side = /flank|hunter/.test(e.behavior) ? Math.sin(s.elapsed + e.homeX) * 0.7 : 0;
          const nx = e.x + Math.sin(e.yaw + side) * speed * dt, nz = e.z + Math.cos(e.yaw + side) * speed * dt;
          if (s.location === 'world' && !s.cave || this.walkable(nx, nz)) { e.x = nx; e.z = nz; }
        }
      } else {
        e.action = 'patrol'; const angle = s.elapsed * 0.18 + (e.homeX || 0);
        const tx = finite(e.homeX, e.x) + Math.sin(angle) * 5, tz = finite(e.homeZ, e.z) + Math.cos(angle) * 5;
        e.yaw = Math.atan2(tx - e.x, tz - e.z); e.x += Math.sin(e.yaw) * dt * 0.8; e.z += Math.cos(e.yaw) * dt * 0.8;
      }
      e.y = this.ground(e.x, e.z) + (e.behavior === 'flying' ? 2.3 + Math.sin(s.elapsed * 2 + e.homeX) * .8 : e.burrowed ? -1.5 : 0);
    }
  }

  resonate() {
    const s = this.state, p = s.player;
    if (p.stamina < 14) { this.toast('Catch your breath before sounding the fork.'); return false; }
    p.stamina -= 14; p.action = 'resonate'; p.attackTime = 0.5;
    this.emit('resonance', { tone: s.tone, x: p.x, y: p.y, z: p.z }); this.emit('sound', { name: 'resonance', tone: s.tone });
    let affected = false;
    if (s.cave) {
      const c = s.cave;
      if (c.kind === 'hush' && distance(p, { x: -11, z: -22 }) < 14 && s.tone === 'memory') {
        c.gateOpen = true; this.syncCaveGate(); this.toast('The hollow wall remembers a doorway. The old stair returns.'); affected = true;
      }
      if (c.kind === 'cistern' && s.tone === 'ice' && c.room === 2) { c.frozen = true; this.toast('The drowned crossing holds still. A fragile path reaches the dry refuge.'); affected = true; }
      if (c.kind === 'cistern' && s.tone === 'wind' && distance(p, { x: 0, z: -22 }) < 13) { c.waterLevel = 0; c.gateOpen = true; this.toast('Air turns the old drain. Water falls throughout the cistern.'); affected = true; }
    }
    if (s.location === 'dungeon') {
      const d = s.dungeon, room = d.rooms[d.room];
      if (distance(p, { x: 4, z: 0 }) < 9 && d.room === 0) {
        if (d.mechanic === 'fire' && s.tone === 'fire') { d.hearthLit = true; this.toast('The hearth wakes. Bellows Walk can carry its flame through the whole machine.'); affected = true; }
        if (d.mechanic === 'ice' && s.tone === 'ice') { d.lensFrozen = true; this.toast('The great lens holds still. Its light can now survive a change of worlds.'); affected = true; }
        if (d.mechanic === 'wind' && s.tone === 'wind') { d.windActive = true; this.toast('The central updraft turns every counterweight. The sap lift now carries weight.'); affected = true; }
        if (d.mechanic === 'convergence') {
          const sequence = ['fire', 'ice', 'wind', 'memory'];
          if (s.tone === sequence[d.sequence.length]) d.sequence.push(s.tone); else d.sequence = s.tone === 'fire' ? ['fire'] : [];
          d.converged = d.sequence.length === 4;
          this.toast(d.converged ? 'Four voices make an open circle. The final machine begins to breathe.' : `The map answers ${d.sequence.length}/4 notes: hearth, river, breath, remembrance.`); affected = true;
        }
      }
      if (d.room > 0 && d.room < 7 && distance(p, room.resonator) < 10) {
        if (s.tone !== room.solution) this.toast(`The chamber answers in dissonance. ${room.hint}`);
        else if (d.room === 3 && !d.platePressed) this.toast('The conductor is silent. A weight must hold the bronze plate.');
        else if (d.room === 4 && s.entities.some(e => e.elite && e.hp > 0)) this.toast(`The ${room.name} still holds the conduit. Sound ${room.solution} to expose its armour, then defeat it.`);
        else if (d.id === 'd0' && d.room === 1 && !d.hearthLit) this.toast('The bellows draw cold air. Kindle the hearth beside the entrance first.');
        else if (d.id === 'd1' && d.room === 6 && d.lensPhases.length < 2) {
          if (d.lensFrozen && !d.lensPhases.includes(s.phase)) d.lensPhases.push(s.phase);
          if (d.lensPhases.length < 2) this.toast('One sky reaches the lens. Shift worlds and sound Rime again so both skies meet.');
          else this.solveRoom(d, room);
        }
        else if (d.id === 'd2' && d.room === 2 && !d.windActive) this.toast('The frozen sap holds, but the lift has no breath. Sound Gale at the entrance mechanism.');
        else if (d.id === 'd3' && [2, 5].includes(d.room) && s.phase === 0) this.toast('The witness stand exists in the remembered world. Shift worlds before listening.');
        else if (d.id === 'd4' && d.room === 2 && d.waterLevel !== 2) this.toast('The boats are below the quay. Raise the central tide wheel to its highest mark.');
        else if (d.id === 'd4' && d.room === 3 && d.waterLevel !== 0) this.toast('The furnace is drowned. Lower the tide wheel at the entrance to drain this chamber.');
        else if (d.id === 'd4' && d.room === 6 && d.waterLevel !== 1) this.toast('The six-tide wheel needs balance. Set the entrance tide wheel to its middle mark.');
        else if (d.id === 'd5' && !d.converged) this.toast('The open map is silent. At the entrance sound hearth, river, breath, then remembrance.');
        else if (!d.solved.includes(d.room)) {
          this.solveRoom(d, room); affected = true;
        }
      }
      const boss = s.entities.find(e => e.type === 'boss' && e.hp > 0);
      if (d.room === 7 && boss && distance(boss, p) < 23) {
        const tone = TONES[((boss.bossPhase || 1) - 1 + dungeons.findIndex(dd => dd.id === d.id)) % 4];
        if (s.tone === tone) { boss.vulnerable = 6.5; boss.stagger = 1.1; this.toast('The armour rings open — strike now!'); affected = true; }
        else this.toast(`The guardian's ${toneNames?.[tone] || tone} core rejects this note.`);
      }
    }
    for (const e of s.entities) {
      if (distance(e, p) > 15 || e.hp === 0) continue;
      if (e.type === 'prop') {
        if (s.tone === 'fire' && e.wet <= 0 && (['grass', 'barrel', 'crate'].includes(e.kind) || e.flammable)) { e.burning = 10; affected = true; }
        if (s.tone === 'ice') { e.burning = 0; e.frozen = 12; affected = true; }
        if (s.tone === 'wind') {
          if (['grass', 'barrel', 'crate'].includes(e.kind)) {
            const x = e.x + Math.sin(p.yaw) * 5, z = e.z + Math.cos(p.yaw) * 5;
            if (this.walkable(x, z)) { e.x = x; e.z = z; e.y = this.ground(x, z); }
          }
          if (e.kind === 'metal') this.shock(e); affected = true;
        }
        if (s.tone === 'memory' && e.kind === 'metal') { this.shock(e); affected = true; }
      }
      if (e.type === 'enemy') {
        if (e.elite && s.tone === e.armourTone) { e.vulnerable = 5; e.stagger = 1; this.toast(`${e.name}'s armour opens. Strike before the conduit closes.`); }
        if (s.tone === 'ice') { e.frozen = 3; e.wet = 8; }
        if (s.tone === 'fire' && !e.wet) e.burning = 6;
        if (s.tone === 'wind') { e.stagger = 1.5; e.x += Math.sin(p.yaw) * 4; e.z += Math.cos(p.yaw) * 4; }
        if (s.tone === 'memory' && (e.wet || s.weather === 'rain' || s.weather === 'storm')) this.damageEntity(e, 32, { stagger: 1, source: 'resonance' });
        e.lastSource = 'resonance'; affected = true;
      }
    }
    if (s.tone === 'ice' && s.location === 'world') {
      s.entities.push({ id: `ice-${s.elapsed}`, type: 'ice', x: p.x + Math.sin(p.yaw) * 8, z: p.z + Math.cos(p.yaw) * 8, y: s.cave ? 1.3 : WATER_LEVEL + .12, radius: 9, life: 30 }); affected = true;
    }
    if (s.tone === 'wind' && !p.grounded) { p.vy += 8; affected = true; }
    if (this.has('crown') && s.tone === 'wind' && !s.cave && s.location === 'world') { s.weather = WEATHER[(WEATHER.indexOf(s.weather) + 1) % WEATHER.length]; this.toast(`The open crown carries your breath. ${s.weather} weather gathers.`); affected = true; }
    for (const l of landmarks) if (s.location === 'world' && !s.cave && distance(l, p) < 15 && !isCave(l) && (/memory|shrine|echo|bridge|secret/.test(l.type) || /memory/.test(l.id))) {
      if ((l.requires === s.tone || l.requires === 'phase' && s.phase || s.tone === 'memory' && /memory|echo/.test(l.type))) { this.discover(l, true); affected = true; }
    }
    if (!affected && s.location === 'world') this.toast('The note travels across the valley. Dry reeds, copper and old stones may answer.');
    return true;
  }

  shock(source) {
    this.emit('resonance', { tone: 'shock', x: source.x, z: source.z });
    for (const e of this.state.entities) if (e.type === 'enemy' && e.hp > 0 && distance(e, source) < (this.has('storm') ? 24 : e.wet ? 15 : 9)) { e.shocked = 2; this.damageEntity(e, (e.wet ? 55 : 36) * (this.has('storm') ? 1.6 : 1), { stagger: 2, source: 'resonance' }); }
  }
  explode(source) {
    source.exploded = true; source.burning = 0;
    this.emit('resonance', { tone: 'explosion', x: source.x, z: source.z }); this.emit('sound', { name: 'explosion' });
    for (const e of this.state.entities) if (e !== source && ['enemy', 'boss', 'prop'].includes(e.type) && e.hp > 0 && distance(e, source) < 12) this.damageEntity(e, 65, { stagger: 2, source: 'resonance' });
    if (distance(source, this.state.player) < 9) this.damagePlayer(20, 'explosion');
  }

  updateSystems(dt) {
    const s = this.state, p = s.player, rain = s.location === 'world' && !s.cave && ['rain', 'storm'].includes(s.weather);
    const additions = [];
    for (const e of s.entities) {
      if (e.type === 'projectile') {
        const old = { x: e.x, z: e.z }; e.x += e.vx * dt; e.z += e.vz * dt; e.life -= dt;
        if (s.weather === 'wind') e.x += 3 * dt;
        if (e.owner === 'enemy') { if (distance(e, p) < 1.9) { this.damagePlayer(e.damage, 'projectile', e); e.life = 0; } }
        else for (const target of s.entities) if (['enemy', 'boss', 'prop'].includes(target.type) && target.hp > 0 && Math.min(distance(e, target), distance(old, target)) < 2.7) {
          this.damageEntity(target, e.damage, { stagger: 0.5 }); if (e.tone === 'fire' && !target.wet) target.burning = 4; if (e.tone === 'ice') target.frozen = 2; e.life = 0; break;
        }
        if ((s.cave || s.location === 'dungeon') && !this.walkable(e.x, e.z)) e.life = 0;
      }
      if (rain && ['enemy', 'prop', 'boss'].includes(e.type)) { e.wet = 8; e.burning = 0; }
      else e.wet = Math.max(0, (e.wet || 0) - dt);
      e.frozen = Math.max(0, (e.frozen || 0) - dt); e.shocked = Math.max(0, (e.shocked || 0) - dt);
      if (e.burning > 0 && e.hp > 0) {
        e.burning -= dt; this.damageEntity(e, dt * (e.type === 'prop' ? 8 : 7), { source: 'resonance' });
        if (!e.spreadClock || e.spreadClock < s.elapsed) {
          e.spreadClock = s.elapsed + 0.7;
          for (const other of s.entities) if (other !== e && other.type === 'prop' && other.hp > 0 && !other.wet && ['grass', 'barrel', 'crate'].includes(other.kind) && distance(e, other) < (s.weather === 'wind' ? 7 : 4)) additions.push(other);
        }
      }
      if (e.type === 'ice') e.life -= dt;
      if (e.type === 'prop' && e.kind === 'crate' && (s.location === 'dungeon' || s.cave)) {
        const plate = s.entities.find(v => v.kind === 'plate'); if (plate && distance(e, plate) < 3.5) { (s.cave || s.dungeon).platePressed = true; if (s.cave) { s.cave.gateOpen = true; this.syncCaveGate(); } }
      }
    }
    for (const e of additions) e.burning = Math.max(e.burning || 0, 8);
    s.entities = s.entities.filter(e => !['projectile', 'ice'].includes(e.type) || e.life > 0);
    if (rain && s.weather === 'storm' && Math.floor(s.elapsed / 12) !== Math.floor((s.elapsed - dt) / 12)) {
      const metal = s.entities.find(e => e.kind === 'metal' && distance(e, p) < 60); if (metal) this.shock(metal);
      this.emit('sound', { name: 'thunder' });
    }
  }

  updateNpcs(dt) {
    if (this.state.location !== 'world' || this.state.cave) return;
    const s = this.state;
    for (const e of s.entities) if (e.type === 'npc') {
      if (e.eventActor) continue;
      if (['freed', 'spared'].includes(e.role)) {
        const target = e.role === 'freed' ? { x: -250, z: 260 } : { x: e.x + (e.x - s.player.x), z: e.z + (e.z - s.player.z) };
        const dx = target.x - e.x, dz = target.z - e.z, length = Math.hypot(dx, dz);
        if (length > 3) { e.x = clamp(e.x + dx / length * dt * 3, -515, 515); e.z = clamp(e.z + dz / length * dt * 3, -515, 515); e.yaw = Math.atan2(dx, dz); e.action = 'walk'; }
        else e.action = 'idle';
        e.y = this.ground(e.x, e.z); continue;
      }
      const source = npcs.find(n => n.id === e.id); if (!source) continue;
      const home = source.home || [source.x, source.z], work = source.work || [source.x, source.z];
      const night = s.time < 6 || s.time >= 20;
      const evening = s.time >= 17 && s.time < 20;
      const override = regionScheduleOverride(s, e.id);
      const destination = override?.destination || (night ? home : evening ? [home[0] + 7, home[1] - 9] : work);
      e.schedule = override?.schedule || (night ? 'home' : evening ? 'tavern' : 'work'); e.activity = override?.activity || null;
      const dx = destination[0] - e.x, dz = destination[1] - e.z, length = Math.hypot(dx, dz);
      if (length > 0.4 && s.dialogue?.npc !== e.id) { e.x += dx / length * Math.min(length, dt * 2.2); e.z += dz / length * Math.min(length, dt * 2.2); e.yaw = Math.atan2(dx, dz); e.action = 'walk'; } else e.action = 'idle';
      e.y = this.ground(e.x, e.z);
    }
  }
  updateWildlife(dt) {
    const s = this.state, p = s.player;
    for (const e of s.entities) if (e.type === 'wildlife' && !e.eventActor && distance(e, p) < 90) {
      const flee = distance(e, p) < (p.crouching ? 5 : 15) || p.attackTime > 0 && distance(e, p) < 25;
      const angle = flee ? Math.atan2(e.x - p.x, e.z - p.z) : s.elapsed * 0.11 + e.homeX;
      e.action = flee ? 'flee' : 'graze'; e.yaw = angle;
      const speed = flee ? e.speed : 0.35;
      e.x = clamp(e.x + Math.sin(angle) * speed * dt, -WORLD_SIZE + 3, WORLD_SIZE - 3);
      e.z = clamp(e.z + Math.cos(angle) * speed * dt, -WORLD_SIZE + 3, WORLD_SIZE - 3); e.y = this.ground(e.x, e.z);
    }
  }

  updateContext() {
    const s = this.state, p = s.player;
    const choices = [];
    if (s.cave) {
      const c = s.cave;
      if (distance(p, { x: 0, z: 6 }) < 7) choices.push({ id: 'cave-exit', label: 'Return to the daylight', distance: distance(p, { x: 0, z: 6 }) });
      if (c.kind === 'hush' && c.room === 2 && !c.gateOpen) choices.push({ id: 'cave-hint', label: 'The hollow wall remembers a missing doorway. Sound Remembrance.', distance: 10 });
      if (c.kind === 'cistern') choices.push({ id: 'cave-hint', label: c.room === 3 ? 'The copper drain turns with a strong breath.' : c.room === 2 ? 'Rime can hold a drowned crossing. Or seek the drain.' : 'The flood hides the old crossing. A shaft carries air from below.', distance: 12 });
    } else if (s.location === 'dungeon') {
      const d = s.dungeon, r = d.rooms[d.room];
      if (distance(p, { x: 0, z: 4 }) < 7) choices.push({ id: 'dungeon-exit', label: 'Leave the temple', distance: distance(p, { x: 0, z: 4 }) });
      if (r && r.id > 0 && r.id < 7 && !d.solved.includes(r.id) && distance(p, r.resonator) < 10) choices.push({ id: `resonator-${r.id}`, label: `${r.name} • ${r.hint}`, distance: distance(p, r.resonator) });
      if (d.room === 7) choices.push({ id: 'boss-hint', label: d.bossHp > 0 ? `Expose the core with ${TONES[((d.bossPhase || 1) - 1 + dungeons.findIndex(x => x.id === d.id)) % 4]} resonance, then strike.` : 'The engine is quiet. Return to the entrance.', distance: 10 });
    } else {
      for (const l of landmarks) {
        if (distance(l, p) > 10 || !this.available(l)) continue;
        choices.push({ id: l.id, label: s.questFlags[`claimed:${l.id}`] ? `Read ${l.name}` : `Explore ${l.name}`, distance: distance(l, p) });
      }
      for (const d of dungeons) if (distance(d, p) < 14) choices.push({ id: d.id, label: `${s.completed.includes(d.id) ? 'Revisit' : 'Enter'} ${d.name}`, distance: distance(d, p) - 1 });
    }
    for (const e of s.entities) {
      if (distance(e, p) > 6) continue;
      if (e.type === 'npc') choices.push({ id: e.id, label: `Talk to ${e.name}`, distance: distance(e, p) - 1 });
      if (e.eventActor && e.id === 'event-cargo') choices.push({ id: e.id, label: `Inspect ${e.name || 'the caravan cargo'}`, distance: distance(e, p) - 1 });
      if (e.consequenceActor) choices.push({ id: e.id, label: e.kind === 'sapling' ? `${e.fruitReady ? 'Harvest' : 'Read'} ${e.name}` : `Visit ${e.name}`, distance: distance(e, p) - 1 });
      if (e.type === 'enemy' && e.surrendered && e.hp > 0) choices.push({ id: e.id, label: `Hear ${e.name}'s surrender`, distance: distance(e, p) - 2 });
      if (e.type === 'prop' && e.kind === 'crate' && (s.location === 'dungeon' || s.cave)) choices.push({ id: e.id, label: 'Push conductor crate toward the bronze plate', distance: distance(e, p) - 1 });
      if (e.type === 'prop' && e.kind === 'treasure') choices.push({ id: e.id, label: s.cave?.treasureClaimed ? 'Read the chamber’s story' : 'Open the hidden reliquary', distance: distance(e, p) - 1 });
      if (e.id === 'central-mechanism') choices.push({ id: e.id, label: s.dungeon.mechanic === 'tide' ? `Turn tide wheel • ${['low', 'middle', 'high'][s.dungeon.waterLevel]} water` : `Read ${e.name}`, distance: distance(e, p) - 1 });
    }
    choices.sort((a, b) => a.distance - b.distance); s.interact = choices[0] || null;
  }
  available(l) {
    if (!l.requires) return true;
    if (Array.isArray(l.requires)) return l.requires.every(a => a === 'phase' ? this.state.phase === 1 : this.has(a));
    return l.requires === 'phase' ? this.state.phase === 1 : this.has(l.requires) || l.requires === this.state.tone;
  }

  interact(id = null) {
    const s = this.state, p = s.player;
    id = id || s.interact?.id; if (!id) { this.toast('There is nothing within reach.'); return false; }
    if (id === 'cave-exit') return this.exitCave();
    if (id === 'cave-hint') { this.toast(s.interact?.label || 'Listen to the stone.'); return true; }
    if (id === 'dungeon-exit') return this.exitDungeon();
    if (id.startsWith('resonator-') || id === 'boss-hint') { this.toast(s.interact?.label || 'Listen to the chamber.'); return true; }
    const dungeon = dungeons.find(d => d.id === id); if (dungeon && s.location === 'world' && distance(dungeon, p) < 18) return this.enterDungeon(id);
    const e = s.entities.find(entity => entity.id === id);
    if (e && distance(e, p) < 8 && e.eventActor && ['event-caravan', 'event-cargo'].includes(e.id)) return this.openSystemDialogue(e, 'world');
    if (e && distance(e, p) < 8 && e.consequenceActor) return this.openSystemDialogue(e, 'region');
    if (e && distance(e, p) < 8 && e.type === 'enemy' && e.surrendered && e.hp > 0) {
      s.dialogue = { name: e.name, text: 'They set their weapon on the ground. “I thought the old orders still meant something. Let me leave. I can learn a different road.”', choices: [
        { label: 'Let them leave their weapon and go', action: 'spareEnemy', payload: { id: e.id } },
        { label: 'Step away and decide later', action: 'closeDialogue' },
      ] }; return true;
    }
    if (e && distance(e, p) < 8 && e.kind === 'treasure' && s.cave) return this.claimCaveTreasure();
    if (e && distance(e, p) < 8 && e.type === 'npc') return this.talk(e);
    if (e?.id === 'central-mechanism' && distance(e, p) < 8) {
      const d = s.dungeon;
      if (d.mechanic === 'tide') { d.waterLevel = (d.waterLevel + 1) % 3; this.toast(`The whole harbor ${d.waterLevel === 0 ? 'drains to its lowest mark' : d.waterLevel === 1 ? 'balances at the middle mark' : 'rises to the high quay'}.`); this.emit('sound', { name: 'stone' }); return true; }
      const instructions = {
        fire: 'Kindle the entrance hearth with fire. The west bellows carry that heat. Five linked chambers feed the heart; the northwest conductor needs a crate on its plate.',
        ice: 'Rime the lens here before you leave. The final lens must receive both living sun and remembered moon: learn Phase in the sky loom, then sound Rime in the final room in both worlds.',
        wind: 'Sound Gale here to power every counterweight. The east sap lift needs the central updraft. A crate in the northwest chapel holds the copper conduit.',
        memory: 'Each witness must be heard. Some stands survive only in memory: shift worlds in the east archive and sky loom. The northwest clock needs a weight on its plate.',
        convergence: 'An open map asks for four notes in order: hearth, river held still, breath, remembrance. Play them here. Then restore the five voices around the map.',
      };
      s.dialogue = { name: e.name, text: instructions[d.mechanic] || 'Five rooms feed the heart. A bronze plate remembers a weight.', choices: [{ label: 'Listen', action: 'closeDialogue' }] }; return true;
    }
    if (e && distance(e, p) < 8 && e.kind === 'crate' && (s.location === 'dungeon' || s.cave)) {
      const plate = s.entities.find(v => v.kind === 'plate');
      const dx = plate.x - e.x, dz = plate.z - e.z, length = Math.hypot(dx, dz);
      if (length > 0) { e.x += dx / length * Math.min(4, length); e.z += dz / length * Math.min(4, length); }
      if (distance(e, plate) < 3.5) { (s.cave || s.dungeon).platePressed = true; if (s.cave) { s.cave.gateOpen = true; this.syncCaveGate(); } this.toast('The bronze plate sinks. Copper begins to sing.'); }
      this.emit('sound', { name: 'stone' }); return true;
    }
    const l = landmarks.find(v => v.id === id);
    if (l && s.location === 'world' && !s.cave && distance(l, p) < 14 && this.available(l)) {
      if (isCave(l)) return this.enterCave(l.id);
      if (/camp|den|lair/.test(l.type) && s.entities.some(e => e.camp === l.id && e.type === 'enemy' && e.hp > 0)) {
        const stealth = p.crouching && !s.entities.some(e => e.camp === l.id && e.type === 'enemy' && e.hp > 0 && distance(e, p) < 7);
        if (!stealth) { this.toast('The supplies are guarded. Fight, use the environment, or approach unseen.'); return false; }
        if (!this.releaseCaptive(l.id)) return false;
        s.statistics.campSolutions[l.id] = 'stealth';
      }
      if (/camp|den|lair/.test(l.type)) this.releaseCaptive(l.id);
      this.discover(l, true);
      if (/bellpeak/.test(l.id)) this.unlock('glide');
      if (/home.memory|home-memory/.test(l.id)) { this.unlock('echoStep'); s.statistics.secrets++; }
      s.dialogue = { name: l.name, text: l.description || 'A trace of the old engine survives here.', choices: [{ label: 'Continue', action: 'closeDialogue' }] };
      return true;
    }
    return false;
  }

  talk(npc) {
    const s = this.state;
    const lines = npc.lines || {};
    s.questFlags[`talked:${npc.id}`] = true;
    const pick = value => Array.isArray(value) ? value[(Math.floor(s.elapsed / 30) + s.completed.length) % value.length] : value;
    const localProgress = quests.some(q => (q.giver === npc.id || q.id === npc.quest) && (s.completed.includes(q.id) || this.questReady(q)));
    let text = s.phase ? 'You carry a living warmth into this memory. We waited so long for a listener.' :
      ['rain', 'storm'].includes(s.weather) && lines.rain ? pick(lines.rain) : s.time < 6 || s.time > 19 ? pick(lines.night || lines.intro) :
      lines.acts?.[getStoryStage(s.completed)] ? pick(lines.acts[getStoryStage(s.completed)]) :
      localProgress && lines.progress ? pick(lines.progress) : pick(lines.intro);
    text = typeof text === 'string' ? text : `${npc.name} watches the valley. “Every road remembers a different home.”`;
    text = regionReturnLine(s, npc.id) || text;
    const choices = [];
    if (npc.role === 'captive' && !npc.freed) {
      s.dialogue = { name: npc.name, npc: npc.id, text: 'The traveler holds out their bound wrists. The camp’s watch turns slowly around the fire.', choices: [
        { label: 'Cut the pitch cord and show a safe route', action: 'releaseCaptive', payload: { id: npc.camp } },
        { label: 'Wait for a safer moment', action: 'closeDialogue' },
      ] }; return true;
    }
    const quest = quests.find(q => (q.id === npc.quest || q.npc === npc.id || q.giver === npc.id) && !s.completed.includes(q.id));
    if (quest && !s.completed.includes(quest.id)) {
      if (!s.activeQuests.includes(quest.id)) choices.push({ label: quest.title || quest.name || 'Ask what is wrong', action: 'acceptQuest', payload: { id: quest.id } });
      else if (this.questReady(quest)) choices.push({ label: 'Tell them what you found', action: 'completeQuest', payload: { id: quest.id } });
      else text += `\n\n${quest.description || quest.objective || 'The answer is somewhere beyond the village.'}`;
    }
    if (/merchant|smith|craft|keeper|trader/.test(npc.role || '')) {
      const price = worldEventPrice(s, 12);
      choices.push({ label: `Buy tonic • ${price} copper`, action: 'buy', payload: { item: 'potions', cost: price } });
      choices.push({ label: 'Forge a heart ring • 25 copper + 3 ore', action: 'craft', payload: { recipe: 'heart' } });
    }
    const harborEvidence = s.questFlags['claimed:gulltower'] && s.questFlags['cave:seacave'] && s.questFlags['talked:petrel'] && s.questFlags['talked:orrin'];
    if (['petrel', 'orrin'].includes(npc.id) && harborEvidence && !s.questFlags.reconciledSiblings) choices.push({ label: 'Share both accounts and mend the harbor lamp • 10 copper', action: 'storyChoice', payload: { flag: 'reconciledSiblings', cost: { coins: 10 }, text: 'Petrel and Orrin place their accounts beside each other. You help them relight the harbor lamp. Neither story erases the other.' } });
    if (npc.id === 'eska' && s.completed.includes('d2') && !s.questFlags.savedOrchard) choices.push({ label: 'Plant a living tree for the fallen names • 3 herbs', action: 'storyChoice', payload: { flag: 'savedOrchard', cost: { herbs: 3 }, text: 'Eska ties a blank nameplate to a new branch. The old names will be carried, and new names will have room to grow.' } });
    choices.push({ label: 'Ask about the valley', action: 'rumor', payload: { npc: npc.id } });
    choices.push({ label: 'Leave', action: 'closeDialogue' });
    s.dialogue = { name: npc.name, npc: npc.id, text, choices }; this.emit('sound', { name: 'talk' });
    return true;
  }
  chooseDialogue(payload) {
    const s = this.state;
    const index = typeof payload === 'number' ? payload : payload.index;
    // UI actions are resolved against the currently offered choices, never arbitrary commands.
    const choice = s.dialogue?.choices?.[index] || (payload.action ? s.dialogue?.choices?.find(c => c.action === payload.action && (!payload.payload?.id || c.payload?.id === payload.payload.id)) : null);
    if (!choice) return false;
    const data = choice.payload || {};
    if (['worldEventChoice', 'regionConsequenceChoice'].includes(choice.action)) {
      const action = choice.action === 'worldEventChoice' ? interactWorldEvent : interactRegionConsequence;
      const result = action(s, data.id, data.choice, this.systemEmit);
      const actor = s.entities.find(e => e.id === data.id);
      if (actor) this.openSystemDialogue(actor, choice.action === 'worldEventChoice' ? 'world' : 'region', result?.message);
      else s.dialogue = null;
      return Boolean(result?.ok);
    }
    if (choice.action === 'acceptQuest') {
      if (!s.activeQuests.includes(data.id)) s.activeQuests.push(data.id);
      s.questFlags[`accepted:${data.id}`] = true;
      const q = quests.find(v => v.id === data.id); s.dialogue.text = q?.description || q?.objective || 'Keep your eyes open on the road.';
      s.dialogue.choices = [{ label: 'I will look', action: 'closeDialogue' }]; this.emit('quest', { id: data.id, text: 'Quest discovered' }); return true;
    }
    if (choice.action === 'completeQuest') { this.completeQuest(quests.find(v => v.id === data.id)); s.dialogue = null; return true; }
    if (choice.action === 'buy') {
      if (s.inventory.coins < data.cost) { this.toast('You need more copper.'); return false; }
      s.inventory.coins -= data.cost; s.inventory[data.item]++; this.toast('A fresh tonic joins your pack.'); return true;
    }
    if (choice.action === 'rumor') {
      const rumors = ['Hushcave, southwest of Bellpeak, remembers voices older than the village. Listen with the memory tone.',
        'Bellpeak is a climb north from home. Its keeper left a sail for anyone brave enough to earn the view.',
        'The first engine waits east of Warmwick. Five chambers feed its heart. Copper opens where ordinary fire cannot.',
        'Rain drowns flame and wets copper. A storm can turn a camp’s own conductor against its guards.',
        'When the memory fork wakes, return to the house behind Warmwick. Some goodbyes were never spoken.'];
      s.dialogue.text = rumors[Math.floor(s.elapsed / 20 + s.completed.length) % rumors.length]; return true;
    }
    if (choice.action === 'craft') return this.craft(data.recipe);
    if (choice.action === 'releaseCaptive') { const released = this.releaseCaptive(data.id); if (released) s.dialogue = null; return released; }
    if (choice.action === 'spareEnemy') {
      const enemy = s.entities.find(e => e.id === data.id && e.type === 'enemy' && e.surrendered && e.hp > 0);
      if (!enemy || distance(enemy, s.player) > 10) return false;
      enemy.type = 'npc'; enemy.role = 'spared'; enemy.action = 'flee'; enemy.lines = { intro: ['“I left my weapon where you found me. I will carry a lantern instead.”'] };
      s.questFlags.mercy = true; s.dialogue = null;
      if (enemy.camp) this.checkCamp(enemy.camp, 'mercy');
      this.toast('They leave their weapon, and take the road you kept open.');
      if (s.questFlags.postgame) s.ending = resolveEnding(s.questFlags).paragraphs.join('\n\n'); return true;
    }
    if (choice.action === 'storyChoice') {
      if (Object.entries(data.cost || {}).some(([key, value]) => s.inventory[key] < value)) { this.toast('You need the offered materials to carry this promise out.'); return false; }
      if (!['reconciledSiblings', 'savedOrchard'].includes(data.flag)) return false;
      for (const [key, value] of Object.entries(data.cost || {})) s.inventory[key] -= value;
      s.questFlags[data.flag] = true; s.dialogue = { name: s.dialogue.name, text: data.text, choices: [{ label: 'Let the story continue', action: 'closeDialogue' }] };
      this.emit('quest', { id: data.flag, text: data.text }); if (s.questFlags.postgame) s.ending = resolveEnding(s.questFlags).paragraphs.join('\n\n'); return true;
    }
    return this.act(choice.action, data);
  }

  discoverNearby() {
    for (const l of landmarks) if (!this.state.discoveries.includes(l.id) && distance(l, this.state.player) < 14 && !/secret|memory|cave/.test(l.type) && this.available(l)) this.discover(l, false);
    const region = regions.reduce((a, b) => distance(a, this.state.player) < distance(b, this.state.player) ? a : b);
    if (region && !this.state.discoveries.includes(`region:${region.id}`)) {
      this.state.discoveries.push(`region:${region.id}`); this.emit('discovery', { id: region.id, name: region.name, text: region.description });
    }
  }
  inRegion(r) { const p = this.state.player; if (Array.isArray(r.bounds)) return p.x >= r.bounds[0] && p.x < r.bounds[1] && p.z >= r.bounds[2] && p.z < r.bounds[3]; return Math.hypot(p.x - finite(r.x), p.z - finite(r.z)) < 180; }
  discover(l, claim) {
    const s = this.state;
    if (!s.discoveries.includes(l.id)) { s.discoveries.push(l.id); this.emit('discovery', { id: l.id, name: l.name, text: l.description }); }
    if (claim && !s.questFlags[`claimed:${l.id}`]) {
      s.questFlags[`claimed:${l.id}`] = true; this.reward(l.reward || { coins: 8, herbs: 1 });
      s.journal.push(`${l.name}: ${l.description || 'A place worth remembering.'}`);
      if (/secret|memory|cave/.test(l.type)) s.statistics.secrets++;
      this.toast(`Discovered ${l.name}`);
    }
  }
  reward(reward) {
    if (typeof reward === 'string') {
      if (['glide', 'memory', 'phase', 'climb', 'echoStep', 'grapple', 'storm', 'swim', 'bow', 'wind', 'frost'].includes(reward)) this.unlock(reward);
      else if (!this.state.journal.includes(`Keepsake: ${reward}`)) this.state.journal.push(`Keepsake: ${reward}`);
      return;
    }
    for (const [key, amount] of Object.entries(reward || {})) {
      if (key === 'ability') this.unlock(amount);
      else if (key in this.state.inventory && Number.isFinite(amount)) this.state.inventory[key] += amount;
      else if (key === 'maxHp' && Number.isFinite(amount)) { this.state.player.maxHp += amount; this.state.player.hp += amount; }
    }
  }
  questReady(q) {
    if (!q) return false;
    const s = this.state, requirement = q.requires || q.requirement || q.objectiveId;
    const evidence = id => {
      if (dungeons.some(d => d.id === id)) return s.completed.includes(id);
      if (landmarks.some(l => l.id === id && isCave(l))) return Boolean(s.questFlags[`cave:${id}`]);
      return Boolean(s.questFlags[id] || s.questFlags[`claimed:${id}`] || s.discoveries.includes(id) || s.completed.includes(id) || this.has(id));
    };
    if (typeof requirement === 'string') return evidence(requirement);
    if (Array.isArray(requirement)) return requirement.every(evidence);
    if (requirement && typeof requirement === 'object') return Object.entries(requirement).every(([key, value]) => key in s.inventory ? s.inventory[key] >= value : key === 'discoveries' ? s.discoveries.length >= value : key === 'dungeons' ? dungeons.filter(d => s.completed.includes(d.id)).length >= value : Boolean(s.questFlags[key]));
    return s.discoveries.length >= 3 || s.statistics.kills >= 3;
  }
  completeQuest(q) {
    if (!q || this.state.completed.includes(q.id) || !this.questReady(q)) return false;
    this.state.completed.push(q.id); this.state.activeQuests = this.state.activeQuests.filter(id => id !== q.id);
    this.reward(q.rewardData || { coins: 25, potions: 1 }); this.reward(q.reward); this.emit('quest', { id: q.id, text: `${q.title || q.name}: complete` });
    this.toast(`Quest complete: ${q.title || q.name}`); return true;
  }
  updateQuests() {
    for (const id of this.state.activeQuests) {
      const q = quests.find(v => v.id === id);
      if (q && this.questReady(q) && !this.state.questFlags[`ready:${id}`]) { this.state.questFlags[`ready:${id}`] = true; this.emit('quest', { id, text: 'Return to your friend — you found an answer.' }); }
    }
  }
  checkCamp(id, source) {
    const s = this.state;
    if (s.entities.some(e => e.camp === id && e.type === 'enemy' && e.hp > 0)) return;
    s.statistics.campSolutions[id] = source; s.questFlags[`cleared:${id}`] = true; s.inventory.coins += 20;
    this.toast(source === 'resonance' ? 'The camp falls to its own machinery. A captive waits beside the fire.' : 'The guards fall. Find the traveler beside the campfire.');
    this.emit('quest', { id, text: 'Camp liberated', method: source });
  }
  releaseCaptive(id) {
    const s = this.state, captive = s.entities.find(e => e.camp === id && e.role === 'captive' && !e.freed);
    if (!captive) return Boolean(s.questFlags[`rescued:${id}`]);
    if (distance(captive, s.player) > 10) { this.toast('The bound traveler waits beside the campfire. Move close enough to cut the cord.'); return false; }
    const guards = s.entities.filter(e => e.camp === id && e.type === 'enemy' && e.hp > 0 && !e.surrendered);
    if (guards.length && (!s.player.crouching || guards.some(e => distance(e, s.player) < 7))) { this.toast('The watch is too close. Free the traveler unseen, draw the guards away, or clear the camp.'); return false; }
    captive.freed = true; captive.role = 'freed'; captive.action = 'walk'; captive.lines = { intro: ['“There will be a lamp for you on the road. I promise.”'] };
    s.questFlags.rescuedCamp = true; s.questFlags[`rescued:${id}`] = true;
    this.toast('You cut the cord. The traveler takes a safe road out of the camp.'); this.emit('quest', { id, text: 'A traveler rescued' }); return true;
  }
  openSystemDialogue(actor, kind, message = '') {
    const offered = kind === 'world' ? worldEventChoices(this.state, actor.id) : regionConsequenceChoices(this.state, actor.id);
    const choices = offered.map(choice => ({ label: choice.label, action: choice.id === 'leave' ? 'closeDialogue' : kind === 'world' ? 'worldEventChoice' : 'regionConsequenceChoice', payload: { id: actor.id, choice: choice.id } }));
    if (!choices.some(choice => choice.action === 'closeDialogue')) choices.push({ label: 'Leave', action: 'closeDialogue' });
    this.state.dialogue = { name: actor.name || 'The lantern road', npc: actor.id,
      text: message || offered.map(choice => choice.description).filter(Boolean).join('\n\n') || (kind === 'world' ? 'The lantern road carries a life of its own. Your choices can change this journey.' : 'The work you chose continues in this place.'), choices };
    return true;
  }
  craft(recipe) {
    const s = this.state;
    const recipes = {
      potion: { cost: { herbs: 2 }, grant: { potions: 1 }, text: 'Two bitter leaves make one bright tonic.' },
      arrows: { cost: { ore: 1 }, grant: { arrows: 15 }, text: 'Fifteen copper-fletched darts.' },
      heart: { cost: { coins: 25, ore: 3 }, grant: { maxHp: 10 }, text: 'A heart ring. Maximum health increased.' },
      meal: { cost: { herbs: 1, coins: 3 }, grant: {}, text: 'A warm meal restores strength.' },
    };
    const r = recipes[recipe]; if (!r) return false;
    if (Object.entries(r.cost).some(([key, amount]) => s.inventory[key] < amount)) { this.toast('Not enough materials for this recipe.'); return false; }
    for (const [key, amount] of Object.entries(r.cost)) s.inventory[key] -= amount;
    this.reward(r.grant); if (recipe === 'meal') { s.player.hp = Math.min(s.player.maxHp, s.player.hp + 30); s.player.stamina = s.player.maxStamina; }
    this.toast(r.text); this.emit('sound', { name: 'craft' }); return true;
  }

  enterCave(id) {
    const s = this.state, source = landmarks.find(l => l.id === id && isCave(l));
    if (!source || s.cave || s.location !== 'world' || distance(source, s.player) > 16 || !this.available(source)) return false;
    const caveIndex = landmarks.filter(isCave).findIndex(l => l.id === id);
    const kind = id === 'hushcave' ? 'hush' : /water|flood|tide|dry|flute|reed/.test(`${id} ${source.name}`) ? 'cistern' : /mine|kiln|ember|furnace/.test(`${id} ${source.name} ${source.type}`) ? 'mine' : /crypt|vault|tomb/.test(`${id} ${source.name} ${source.type}`) ? 'crypt' : CAVE_KINDS[caveIndex % 4];
    const layout = CAVE_LAYOUTS[kind], progress = s.caveProgress[id] || {};
    this.discover(source, false);
    s.returnPosition = { x: s.player.x, z: s.player.z }; s.worldEntities = s.entities;
    s.cave = { id, name: source.name, kind, room: 0,
      rooms: layout.positions.map(([x, z], i) => ({ id: i, x, z, y: 0, radius: 9, name: layout.names[i] })),
      connections: layout.links.map(v => [...v]), blockedGates: [], gateOpen: Boolean(progress.gateOpen),
      waterLevel: kind === 'cistern' ? progress.waterLevel ?? 2 : 0, frozen: Boolean(progress.frozen),
      barrierHp: progress.barrierHp ?? 64, platePressed: Boolean(progress.platePressed), treasureClaimed: Boolean(progress.treasureClaimed) };
    s.entities = []; s.player.mounted = false; s.target = null; s.dialogue = null;
    Object.assign(s.player, { x: 0, z: 6, y: 0, vy: 0, grounded: true });
    const last = s.cave.rooms.at(-1);
    s.entities.push({ id: 'cave-treasure', type: 'prop', kind: 'treasure', name: kind === 'hush' ? 'The Hushglass Fork' : `${source.name} reliquary`, x: last.x, z: last.z - 3, y: 0, yaw: 0, hp: 10000 });
    if (kind === 'mine') {
      s.entities.push({ id: 'cave-root-seal', type: 'prop', kind: 'wall', name: 'Pitch-black root seal', x: 11, z: -22, y: 0, yaw: Math.PI / 2, hp: s.cave.gateOpen ? 0 : s.cave.barrierHp, flammable: true, wet: 0 },
        { id: 'cave-pitch-barrel', type: 'prop', kind: 'barrel', name: 'Old pitch barrel', x: 7, z: -25, y: 0, yaw: 0, hp: 20, wet: 0 });
    }
    if (kind === 'crypt') {
      s.entities.push({ id: 'cave-conductor-crate', type: 'prop', kind: 'crate', name: 'The pallbearer’s weight', x: 5, z: -18, y: 0, yaw: 0, hp: 10000 },
        { id: 'cave-bronze-plate', type: 'prop', kind: 'plate', name: 'The empty plinth', x: -2, z: -26, y: 0, yaw: 0, hp: 10000 });
      if (s.cave.platePressed) { s.entities[1].x = -2; s.entities[1].z = -26; }
    }
    if (kind === 'cistern') s.entities.push({ id: 'cave-drain', type: 'prop', kind: 'lever', name: 'The breath drain', x: 0, z: -25, y: 0, yaw: 0, hp: 10000 });
    // Hush Hollow is a quiet discovery; the other mini-adventures have a real guardian.
    if (kind !== 'hush' && !progress.treasureClaimed) {
      const archetype = enemyTypes[(caveIndex * 3 + 1) % enemyTypes.length];
      s.entities.push({ ...copy(archetype), id: 'cave-guardian', type: 'enemy', x: last.x + 2, z: last.z + 2, y: 0, yaw: Math.PI,
        hp: 76 + caveIndex * 3, maxHp: 76 + caveIndex * 3, speed: 3, damage: 10,
        homeX: last.x + 2, homeZ: last.z + 2, cooldown: 2, telegraph: 0, stagger: 0, action: 'patrol' });
    }
    this.syncCaveGate(); this.updateContext();
    this.emit('cinematic', { title: source.name, text: source.description });
    this.toast(kind === 'hush' ? 'Follow the footprints. The hollow wall remembers a way through.' : kind === 'mine' ? 'Pitch roots seal the refuge. Fire, a barrel, or a heavy blow can break them.' : kind === 'crypt' ? 'The empty plinth waits for a weight. The lower crypt remains sealed.' : 'The crossing is drowned. Freeze a path, swim for the drain, or find the upper air shaft.');
    return true;
  }
  updateCaveRoom() {
    const s = this.state, c = s.cave;
    const nearest = c.rooms.reduce((a, b) => distance(a, s.player) < distance(b, s.player) ? a : b);
    if (distance(nearest, s.player) < 12 && c.room !== nearest.id) { c.room = nearest.id; this.toast(nearest.name); }
  }
  syncCaveGate() {
    const c = this.state.cave; if (!c) return;
    const link = c.kind === 'hush' ? [2, 3] : c.kind === 'mine' || c.kind === 'crypt' ? [3, 4] : [2, 3];
    const a = c.rooms[link[0]], b = c.rooms[link[1]];
    c.blockedGates = [{ from: link[0], to: link[1], x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, open: c.gateOpen || c.kind === 'cistern' }];
    if (c.kind !== 'cistern') c.blockedGates.push({ from: 0, to: 3, x: 0, z: -11, open: c.gateOpen });
  }
  claimCaveTreasure() {
    const s = this.state, c = s.cave, treasure = s.entities.find(e => e.id === 'cave-treasure');
    if (!c || !treasure || distance(treasure, s.player) > 8) return false;
    if (s.entities.some(e => e.type === 'enemy' && e.hp > 0 && distance(e, treasure) < 17)) { this.toast('The guardian still holds this refuge. Defeat it or draw it away.'); return false; }
    if (c.kind === 'cistern' && c.waterLevel > 0 && !c.frozen) { this.toast('The reliquary is sealed by the current. Drain the water or hold the crossing in Rime.'); return false; }
    if (!c.treasureClaimed) {
      c.treasureClaimed = true; s.statistics.secrets++;
      s.inventory.coins += 45; s.inventory.ore += 3; s.inventory.herbs += 2;
      const source = landmarks.find(l => l.id === c.id); this.discover(source, true);
      s.questFlags[`cave:${c.id}`] = true;
      if (c.kind === 'hush') this.unlock('memory');
      else if (c.kind === 'cistern') { s.player.maxStamina += 10; s.player.stamina = s.player.maxStamina; }
      else if (c.kind === 'mine') { s.player.maxHp += 8; s.player.hp = s.player.maxHp; }
      else if (c.kind === 'crypt') this.unlock('echoStep');
    }
    const stories = {
      hush: 'The footprints belong to Edrin. He hid a fork of hushglass here for a student who might someday ask the right question. When Nera lifts it, a second doorway appears inside the first. You can now shift between the living world and its preserved memory. Return to the room behind your childhood home.',
      cistern: 'The builders kept this air chamber for strangers caught by a flood. A reedlung charm hangs above a child’s drawing of an open door. Maximum stamina increased. The crossing remains yours to explore.',
      mine: 'Inside the refuge, every worker carved the name of the person waiting at home. One name was crossed out and written again. A copper heart ring lies beneath it. Maximum health increased.',
      crypt: 'The last sarcophagus is empty. Its nameplate says: a life is not a debt that somebody else must finish. Nera takes the copper thread left inside. Echo Step now carries a dodge farther through the remembered air.',
    };
    s.dialogue = { name: treasure.name, text: stories[c.kind], choices: [{ label: 'Carry the story into daylight', action: 'closeDialogue' }] };
    this.emit('quest', { id: c.id, text: 'Hidden refuge restored' }); return true;
  }
  exitCave() {
    const s = this.state, c = s.cave;
    if (!c || distance(s.player, { x: 0, z: 6 }) > 12) { this.toast('Follow the passage back to the cave mouth.'); return false; }
    const root = s.entities.find(e => e.id === 'cave-root-seal');
    s.caveProgress[c.id] = { kind: c.kind, gateOpen: c.gateOpen, waterLevel: c.waterLevel, frozen: c.frozen, barrierHp: root?.hp ?? c.barrierHp, platePressed: c.platePressed, treasureClaimed: c.treasureClaimed };
    const source = landmarks.find(l => l.id === c.id), pos = s.returnPosition || source;
    s.cave = null; s.entities = s.worldEntities || this.makeWorld(); s.worldEntities = null;
    Object.assign(s.player, { x: pos.x, z: pos.z + 3, y: heightAt(pos.x, pos.z + 3, s.phase), vy: 0, grounded: true });
    s.dialogue = null; s.target = null; this.updateContext(); this.emit('sound', { name: 'door' }); return true;
  }

  enterDungeon(id) {
    const s = this.state, p = s.player, source = dungeons.find(d => d.id === id);
    if (!source || s.location !== 'world' || s.cave || distance(source, p) > 20) return false;
    if (id === 'd5' && !dungeons.slice(0, 5).every(d => s.completed.includes(d.id))) { this.toast('Five cairnlights must answer before the Quiet Engine opens.'); return false; }
    s.worldEntities = s.entities; s.returnPosition = { x: p.x, z: p.z };
    const saved = s.dungeonProgress[id];
    const layout = source.layout || { positions: ROOM_POSITIONS.map(([x, z]) => [x, z, 0]), connections: ROOM_LINKS, shortcut: [0, 5] };
    const rooms = source.rooms.map((room, i) => ({ ...copy(room), id: i, x: layout.positions[i][0], z: layout.positions[i][1], y: layout.positions[i][2] || 0,
      solution: TONES.includes(room.solution) ? room.solution : TONES[(i + dungeons.indexOf(source)) % 4],
      resonator: { x: layout.positions[i][0], z: layout.positions[i][1] - 3 },
      connections: layout.connections.filter(([a, b]) => a === i || b === i).map(([a, b]) => a === i ? b : a), solved: false }));
    s.dungeon = { id, name: source.name, rooms, room: 0, solved: saved?.solved || [], keys: saved?.keys || 0, gateOpen: Boolean(saved?.gateOpen),
      shortcutOpen: Boolean(saved?.shortcutOpen), platePressed: Boolean(saved?.platePressed), bossPhase: 1,
      bossHp: s.completed.includes(id) ? 0 : saved?.bossHp || 220 + dungeons.indexOf(source) * 35,
      connections: layout.connections.map(v => [...v]), shortcut: [...layout.shortcut], blockedGates: [], color: source.color, mechanic: source.mechanic,
      waterLevel: saved?.waterLevel || 0, hearthLit: Boolean(saved?.hearthLit), lensFrozen: Boolean(saved?.lensFrozen),
      lensPhases: saved?.lensPhases || [], windActive: Boolean(saved?.windActive), sequence: saved?.sequence || [], converged: Boolean(saved?.converged) };
    for (const room of rooms) room.solved = s.dungeon.solved.includes(room.id);
    s.location = 'dungeon'; p.x = 0; p.z = 4; p.y = 0; p.vy = 0; p.mounted = false; s.target = null;
    s.entities = [];
    for (const room of rooms.slice(1, 7)) s.entities.push({ id: `resonator-${room.id}`, type: 'resonator', x: room.resonator.x, z: room.resonator.z, y: room.y, yaw: 0, tone: room.solution, name: room.name, room: room.id });
    const plateRoom = rooms[3];
    s.entities.push({ id: 'conductor-crate', type: 'prop', kind: 'crate', x: plateRoom.x - 4, z: plateRoom.z + 2, y: plateRoom.y, yaw: 0, hp: 10000, name: 'Conductor crate' },
      { id: 'bronze-plate', type: 'prop', kind: 'plate', x: plateRoom.x + 3, z: plateRoom.z - 3, y: plateRoom.y, yaw: 0, hp: 10000, name: 'Bronze pressure plate' });
    s.entities.push({ id: 'central-mechanism', type: 'prop', kind: 'lever', x: 4, z: 0, y: 0, yaw: 0, hp: 10000,
      name: source.mechanic === 'tide' ? 'Central tide wheel' : source.mechanic === 'ice' ? 'Great sky lens' : source.mechanic === 'wind' ? 'Root counterweight' : source.mechanic === 'convergence' ? 'The open map' : 'Copper hearth mechanism' });
    if (saved?.platePressed) { s.entities[6].x = plateRoom.x + 3; s.entities[6].z = plateRoom.z - 3; }
    for (const roomIndex of [2, 4, 6]) {
      const room = rooms[roomIndex], archetype = enemyTypes[(dungeons.indexOf(source) * 3 + roomIndex) % enemyTypes.length];
      s.entities.push({ ...copy(archetype), id: `${id}-guard-${roomIndex}`, archetype: archetype.id, type: 'enemy', x: room.x + 4, z: room.z + 2, y: room.y,
        homeX: room.x + 4, homeZ: room.z + 2, yaw: Math.PI, hp: 55 + roomIndex * 6, maxHp: 55 + roomIndex * 6,
        speed: 2.7, damage: 9, action: 'patrol', cooldown: 1, telegraph: 0, stagger: 0,
        ...(roomIndex === 4 ? { elite: true, name: room.name, hp: 145 + dungeons.indexOf(source) * 15, maxHp: 145 + dungeons.indexOf(source) * 15,
          size: 2.1, damage: 16, behavior: 'elite', armourTone: room.solution, vulnerable: 0 } : {}) });
      if (roomIndex === 4 && saved?.solved?.includes(4)) s.entities.at(-1).hp = 0;
    }
    if (s.dungeon.bossHp > 0) s.entities.push({ id: `${id}-boss`, type: 'boss', name: source.boss, x: rooms[7].x, z: rooms[7].z - 4, y: rooms[7].y,
      homeX: rooms[7].x, homeZ: rooms[7].z - 4, yaw: 0, hp: s.dungeon.bossHp, maxHp: 220 + dungeons.indexOf(source) * 35,
      speed: 3, damage: 17 + dungeons.indexOf(source), bossPhase: 1, action: 'idle', cooldown: 2, telegraph: 0, stagger: 0, vulnerable: 0, color: source.color });
    this.syncGates(); this.emit('cinematic', { title: source.name, text: source.mechanic });
    this.toast(`${source.name}. Read each chamber, sound its answer, and reconnect the heart.`); this.updateContext(); return true;
  }
  updateRoom() {
    const s = this.state, d = s.dungeon;
    const nearest = d.rooms.reduce((a, b) => distance(a, s.player) < distance(b, s.player) ? a : b);
    if (distance(nearest, s.player) < 13 && d.room !== nearest.id) {
      d.room = nearest.id; this.toast(`${nearest.name} — ${nearest.description || nearest.hint}`);
      if (nearest.id === 7 && d.bossHp > 0) this.emit('boss', { name: dungeons.find(v => v.id === d.id).boss, phase: 1 });
    }
  }
  solveRoom(d, room) {
    if (d.solved.includes(room.id)) return false;
    d.solved.push(room.id); room.solved = true; d.keys++;
    d.shortcutOpen = d.solved.includes(5); d.gateOpen = [1, 2, 3, 4, 5].every(id => d.solved.includes(id)); this.syncGates();
    this.reward(room.reward || { coins: 10, ore: 1 });
    if (room.id === 5 && d.id === 'd1') this.unlock('phase');
    this.toast(room.id === 6 ? 'The guardian seal breaks. The final chamber is open.' : d.gateOpen ? 'Five voices agree. The heart gate opens.' : `${room.name} restored. ${d.keys}/5 heart keys.`);
    this.emit('quest', { id: `${d.id}-room-${room.id}`, text: room.name }); return true;
  }
  syncGates() {
    const d = this.state.dungeon; if (!d) return;
    d.blockedGates = d.connections.filter(([a, b]) => a === d.shortcut[0] && b === d.shortcut[1] || a === 6 || b === 6 || a === 7 || b === 7).map(([from, to]) => {
      const a = d.rooms[from], b = d.rooms[to];
      return { from, to, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: (a.y + b.y) / 2,
        open: from === 7 || to === 7 ? d.solved.includes(6) : from === 6 || to === 6 ? d.gateOpen : d.shortcutOpen };
    });
  }
  finishDungeon() {
    const s = this.state, d = s.dungeon, source = dungeons.find(v => v.id === d.id);
    d.bossHp = 0; d.bossPhase = 0; s.target = null;
    if (s.completed.includes(d.id)) return;
    s.completed.push(d.id); this.unlock(source.ability); s.inventory.coins += 90; s.inventory.ore += 4;
    s.player.maxHp += 8; s.player.hp = s.player.maxHp; s.player.stamina = s.player.maxStamina;
    this.emit('cinematic', { title: `${source.name} restored`, text: source.bossLore || 'The engine chooses to listen. A new voice returns to the valley.' });
    this.emit('quest', { id: d.id, text: 'Engine restored' });
    if (dungeons.every(v => s.completed.includes(v.id))) {
      const resolved = resolveEnding(s.questFlags);
      s.ending = resolved.paragraphs.join('\n\n');
      s.questFlags.postgame = true; this.emit('cinematic', { title: 'The Quiet Engine', text: s.ending });
      this.toast('The six voices converge. Your journey continues in the changed kingdom.');
    } else this.toast(`${dungeons.filter(v => s.completed.includes(v.id)).length}/6 engines restored. A new road is waiting.`);
  }
  exitDungeon() {
    const s = this.state;
    if (s.location !== 'dungeon' || distance(s.player, { x: 0, z: 4 }) > 14) { this.toast('Return to the temple entrance to leave.'); return false; }
    return this.returnToWorld();
  }
  returnToWorld() {
    const s = this.state, d = s.dungeon;
    if (!d) return false;
    s.dungeonProgress[d.id] = { solved: [...d.solved], keys: d.keys, gateOpen: d.gateOpen, shortcutOpen: d.shortcutOpen, platePressed: d.platePressed, bossHp: d.bossHp,
      waterLevel: d.waterLevel, hearthLit: d.hearthLit, lensFrozen: d.lensFrozen, lensPhases: d.lensPhases, windActive: d.windActive, sequence: d.sequence, converged: d.converged };
    const source = dungeons.find(v => v.id === d.id), pos = s.returnPosition || source;
    s.location = 'world'; s.entities = s.worldEntities || this.makeWorld(); s.worldEntities = null; s.dungeon = null;
    s.player.x = pos.x; s.player.z = pos.z + 3; s.player.y = this.ground(s.player.x, s.player.z); s.player.vy = 0; s.target = null;
    this.emit('sound', { name: 'door' }); this.updateContext(); return true;
  }

  respawn() {
    const s = this.state; s.statistics.deaths++;
    if (s.cave) { s.player.x = 0; s.player.z = 6; s.player.y = 0; s.cave.room = 0; }
    else if (s.location === 'dungeon') { s.player.x = 0; s.player.z = 4; s.player.y = 0; s.dungeon.room = 0; }
    else { s.player.x = s.checkpoint.x; s.player.z = s.checkpoint.z; s.player.y = this.ground(s.player.x, s.player.z); }
    s.player.hp = s.player.maxHp; s.player.stamina = s.player.maxStamina; s.player.vy = 0; s.player.invulnerable = 4;
    s.player.mounted = false; s.inventory.coins = Math.floor(s.inventory.coins * 0.9); s.target = null;
    this.toast('A familiar lantern calls you back. Your discoveries remain.'); this.emit('cinematic', { title: 'The lantern remembers', text: 'Rest. Breathe. Try another way.' });
  }
}

export { WEAPONS, ROOM_POSITIONS, ROOM_LINKS, CAVE_LAYOUTS, isCave };
