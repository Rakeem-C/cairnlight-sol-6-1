import test from 'node:test';
import assert from 'node:assert/strict';
import {Simulation} from '../src/simulation.js';
import {
  updateRegionConsequences,regionConsequenceChoices,interactRegionConsequence,
  regionScheduleOverride,regionReturnLine,ORCHARD_SAPLINGS,HARBOR_BEACON,
  SAPLING_GROW_SECONDS,REGIONAL_DAY_SECONDS,
} from '../src/region-consequences.js';

const update=(s,seconds=0)=>{s.elapsed+=seconds;updateRegionConsequences(s,seconds,()=>{});};
const moveTo=(s,p)=>Object.assign(s.player,{x:p.x,z:p.z});
const chooseFlag=(sim,npcId,flag)=>{
  const npc=sim.state.entities.find(e=>e.id===npcId);assert.ok(npc);moveTo(sim.state,npc);sim.talk(npc);
  const index=sim.state.dialogue.choices.findIndex(c=>c.action==='storyChoice'&&c.payload.flag===flag);
  assert.ok(index>=0,`The actual NPC must offer ${flag}`);assert.equal(sim.chooseDialogue({index}),true);sim.state.dialogue=null;
};
const plant=sim=>{sim.state.completed.push('d2');sim.state.inventory.herbs=3;chooseFlag(sim,'eska','savedOrchard');update(sim.state);};
const reconcile=sim=>{
  Object.assign(sim.state.questFlags,{'claimed:gulltower':true,'cave:seacave':true,'talked:petrel':true,'talked:orrin':true});
  sim.state.inventory.coins=20;chooseFlag(sim,'petrel','reconciledSiblings');update(sim.state);
};

test('before actual paid choices there are no consequence props, rewards or schedule overrides',()=>{
  const sim=new Simulation(),s=sim.state;update(s,500);
  assert.equal(s.entities.filter(e=>e.consequenceActor).length,0);
  assert.deepEqual(regionConsequenceChoices(s,ORCHARD_SAPLINGS[0].id),[]);
  assert.equal(regionScheduleOverride(s,'eska'),null);assert.equal(regionScheduleOverride(s,'orrin'),null);
  assert.equal(s.questFlags.savedOrchard,undefined);assert.equal(s.questFlags.reconciledSiblings,undefined);
});

test('actual dungeon-gated Eska choice pays herbs and creates growing living saplings',()=>{
  const sim=new Simulation(),s=sim.state;plant(sim);
  assert.equal(s.questFlags.savedOrchard,true);assert.equal(s.inventory.herbs,0);
  const trees=s.entities.filter(e=>e.kind==='sapling'&&e.consequenceActor);assert.equal(trees.length,4);
  assert.equal(trees[0].growth,0);update(s,SAPLING_GROW_SECONDS/2);assert.ok(trees[0].growth>.4&&trees[0].growth<.6);
  assert.equal(trees[0].fruitReady,false);assert.equal(regionConsequenceChoices(s,trees[0].id)[0].id,'read');
  update(s,SAPLING_GROW_SECONDS/2);assert.equal(trees[0].growth,1);assert.equal(trees[0].fruitReady,true);
});

test('orchard harvest is material, day bounded, and cannot be replayed after save',()=>{
  const sim=new Simulation(),s=sim.state;plant(sim);update(s,SAPLING_GROW_SECONDS);moveTo(s,ORCHARD_SAPLINGS[0]);
  assert.equal(interactRegionConsequence(s,ORCHARD_SAPLINGS[0].id,'harvest').ok,true);assert.equal(s.inventory.herbs,2);
  assert.equal(interactRegionConsequence(s,ORCHARD_SAPLINGS[0].id,'harvest').ok,false);
  const restored=new Simulation(sim.snapshot());update(restored.state);moveTo(restored.state,ORCHARD_SAPLINGS[0]);
  assert.equal(restored.state.questFlags.savedOrchard,true);
  assert.equal(interactRegionConsequence(restored.state,ORCHARD_SAPLINGS[0].id,'harvest').ok,false);
  update(restored.state,REGIONAL_DAY_SECONDS);assert.equal(interactRegionConsequence(restored.state,ORCHARD_SAPLINGS[0].id,'harvest').ok,true);
  assert.equal(restored.state.inventory.herbs,4);
});

test('actual harbor evidence and paid reconciliation repair a lit physical beacon',()=>{
  const sim=new Simulation(),s=sim.state;reconcile(sim);
  assert.equal(s.questFlags.reconciledSiblings,true);assert.equal(s.inventory.coins,10);
  const beacon=s.entities.find(e=>e.id===HARBOR_BEACON.id);assert.equal(beacon.kind,'beacon');assert.equal(beacon.lit,true);
  assert.match(regionReturnLine(s,'petrel'),/repairing the light together/);
});

test('reconciliation changes both existing sibling routines to a shared workplace',()=>{
  const sim=new Simulation(),s=sim.state;s.time=10;assert.equal(regionScheduleOverride(s,'petrel'),null);reconcile(sim);
  const p=regionScheduleOverride(s,'petrel'),o=regionScheduleOverride(s,'orrin');
  assert.equal(p.schedule,'repair-harbor-light');assert.equal(o.schedule,'repair-harbor-light');
  assert.ok(Math.hypot(p.destination[0]-o.destination[0],p.destination[1]-o.destination[1])<8);
  const orrin=s.entities.find(e=>e.id==='orrin');const before=Math.hypot(orrin.x-o.destination[0],orrin.z-o.destination[1]);
  sim.updateNpcs(5);const after=Math.hypot(orrin.x-o.destination[0],orrin.z-o.destination[1]);assert.ok(after<before,'Integrated ordinary NPC update must use the override');
  s.time=19;assert.equal(regionScheduleOverride(s,'orrin').schedule,'shared-harbor-supper');s.time=23;assert.equal(regionScheduleOverride(s,'orrin'),null);
});

test('the repaired lamp changes actual access and supply price without free infinite stock',()=>{
  const sim=new Simulation(),s=sim.state;reconcile(sim);moveTo(s,HARBOR_BEACON);s.inventory.coins=30;const potions=s.inventory.potions;
  assert.equal(interactRegionConsequence(s,HARBOR_BEACON.id,'supplies').ok,true);assert.equal(s.inventory.coins,24);assert.equal(s.inventory.potions,potions+1);
  assert.equal(interactRegionConsequence(s,HARBOR_BEACON.id,'supplies').ok,true);assert.equal(interactRegionConsequence(s,HARBOR_BEACON.id,'supplies').ok,false);
  assert.equal(interactRegionConsequence(s,HARBOR_BEACON.id,'refuge').ok,true);assert.deepEqual(s.checkpoint,{x:350,z:180});
  update(s,REGIONAL_DAY_SECONDS);assert.equal(interactRegionConsequence(s,HARBOR_BEACON.id,'supplies').ok,true);
});

test('local cave and dungeon entity lists and suspended world actors are untouched',()=>{
  const sim=new Simulation(),s=sim.state;plant(sim);reconcile(sim);const world=s.entities;s.worldEntities=world;
  s.entities=[{id:'local-cave-prop',type:'prop',x:0,z:0}];s.cave={id:'hushcave'};
  const localBefore=JSON.stringify(s.entities),worldBefore=JSON.stringify(s.worldEntities),runtimeBefore=JSON.stringify(s.consequenceRuntime);
  update(s,200);assert.equal(JSON.stringify(s.entities),localBefore);assert.equal(JSON.stringify(s.worldEntities),worldBefore);assert.equal(JSON.stringify(s.consequenceRuntime),runtimeBefore);
  assert.equal(regionScheduleOverride(s,'eska'),null);assert.deepEqual(regionConsequenceChoices(s,HARBOR_BEACON.id),[]);
  s.cave=null;s.location='dungeon';s.dungeon={id:'d0'};update(s,200);assert.equal(JSON.stringify(s.entities),localBefore);
  s.location='world';s.dungeon=null;s.entities=world;s.worldEntities=null;update(s);assert.equal(s.entities.filter(e=>e.consequenceActor).length,5);
});

test('idempotent restoration never duplicates props or grants flags from scenery',()=>{
  const sim=new Simulation(),s=sim.state;plant(sim);reconcile(sim);for(let i=0;i<50;i++)update(s,1);
  const props=s.entities.filter(e=>e.consequenceActor);assert.equal(props.length,5);assert.equal(new Set(props.map(e=>e.id)).size,5);
  const flags=JSON.stringify(s.questFlags);update(s,100);assert.equal(JSON.stringify(s.questFlags),flags);
  const restored=new Simulation(sim.snapshot());update(restored.state);assert.equal(restored.state.entities.filter(e=>e.consequenceActor).length,5);
});

test('insufficient materials cannot activate the actual planting choice',()=>{
  const sim=new Simulation(),s=sim.state;s.completed.push('d2');s.inventory.herbs=2;const eska=s.entities.find(e=>e.id==='eska');sim.talk(eska);
  const index=s.dialogue.choices.findIndex(c=>c.action==='storyChoice'&&c.payload.flag==='savedOrchard');assert.ok(index>=0);
  assert.equal(sim.chooseDialogue({index}),false);update(s);assert.equal(s.questFlags.savedOrchard,undefined);assert.equal(s.entities.filter(e=>e.kind==='sapling'&&e.consequenceActor).length,0);
});

test('remote interaction and stale harvest commands cannot alter inventory',()=>{
  const sim=new Simulation(),s=sim.state;plant(sim);update(s,SAPLING_GROW_SECONDS);moveTo(s,{x:490,z:490});
  assert.equal(interactRegionConsequence(s,ORCHARD_SAPLINGS[0].id,'harvest').ok,false);assert.equal(s.inventory.herbs,0);
  assert.equal(interactRegionConsequence(s,'missing','harvest').ok,false);
});
