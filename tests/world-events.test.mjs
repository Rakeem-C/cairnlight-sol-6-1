import test from 'node:test';
import assert from 'node:assert/strict';
import {
  updateWorldEvents,interactWorldEvent,worldEventChoices,worldEventPrice,
  CARAVAN_ROUTE,CARAVAN_DISTANCE,caravanPointAt,HERD_ROUTE,
} from '../src/world-events.js';

const fresh=()=>({player:{x:-244,z:267,hp:100},entities:[],inventory:{coins:100,herbs:0,ore:0,arrows:0},questFlags:{},location:'world',cave:null,time:12,weather:'clear',phase:0});
const step=(state,seconds,emit=()=>{})=>{for(let t=0;t<seconds;t+=.5)updateWorldEvents(state,Math.min(.5,seconds-t),emit);};
const init=state=>updateWorldEvents(state,.01,()=>{});
const nearby=state=>{const p=caravanPointAt(state.eventRuntime.caravan.progress);state.player.x=p.x;state.player.z=p.z;};
const killAmbushers=state=>{for(const e of state.entities)if(e.eventRole==='caravan-ambusher'){e.hp=0;e.action='dead';}};

test('caravan follows fixed settlement geography while player is far away',()=>{
  const a=fresh(),b=fresh();a.player={x:-490,z:-490};b.player={x:490,z:490};
  step(a,30);step(b,30);
  assert.equal(a.eventRuntime.caravan.progress,b.eventRuntime.caravan.progress);
  const x=a.entities.find(e=>e.id==='event-caravan'),y=b.entities.find(e=>e.id==='event-caravan');
  assert.equal(x.x,y.x);assert.equal(x.z,y.z);assert.ok(a.eventRuntime.caravan.progress>70);
  assert.deepEqual(CARAVAN_ROUTE[0].name,'Warmwick loading yard');assert.match(CARAVAN_ROUTE.at(-1).name,/Reedwake/);
});

test('storm causes an actual walk to shelter, a wait, and a resumed route',()=>{
  const s=fresh();step(s,16);const before=s.eventRuntime.caravan.progress;
  s.weather='storm';step(s,.5);assert.equal(s.eventRuntime.caravan.status,'seeking-shelter');
  step(s,25);assert.equal(s.eventRuntime.caravan.status,'sheltered');
  const shelter=s.eventRuntime.caravan.progress;step(s,15);assert.equal(s.eventRuntime.caravan.progress,shelter);
  assert.notEqual(before,shelter);s.weather='clear';step(s,5);assert.equal(s.eventRuntime.caravan.status,'travel');
  assert.ok(s.eventRuntime.caravan.progress>shelter);
});

test('ignoring the ambush destroys cargo with a persistent outcome',()=>{
  const s=fresh();s.player={x:-490,z:-490};const messages=[];step(s,210,(type,data)=>messages.push([type,data]));
  assert.equal(s.eventRuntime.caravan.status,'lost');assert.equal(s.questFlags.caravanLost,true);
  assert.equal(s.eventRuntime.caravan.cargo,0);assert.equal(messages.length,0,'No omniscient distant notifications');
  const saved=JSON.parse(JSON.stringify(s));step(saved,180);
  assert.equal(saved.eventRuntime.caravan.outcome,'lost');assert.equal(saved.inventory.coins,100);
  assert.equal(saved.entities.filter(e=>e.id==='event-caravan').length,1);
});

test('escort, combat protection and arrival produce one collectible reward',()=>{
  const s=fresh();init(s);assert.equal(interactWorldEvent(s,'event-caravan','escort').ok,true);
  for(let i=0;i<500&&!s.eventRuntime.caravan.outcome;i++){nearby(s);step(s,.5);killAmbushers(s);}
  assert.equal(s.eventRuntime.caravan.status,'delivered');assert.equal(s.questFlags.caravanProtected,true);
  nearby(s);const before=s.inventory.coins;assert.equal(interactWorldEvent(s,'event-caravan','claim').ok,true);
  assert.equal(s.inventory.coins,before+55);assert.equal(s.inventory.herbs,3);
  assert.equal(interactWorldEvent(s,'event-caravan','claim').ok,false);
  const restored=JSON.parse(JSON.stringify(s));init(restored);nearby(restored);
  assert.equal(interactWorldEvent(restored,'event-caravan','claim').ok,false);assert.equal(restored.inventory.coins,before+55);
});

test('theft pays once, cancels delivery and changes real trade availability',()=>{
  const s=fresh();init(s);assert.equal(interactWorldEvent(s,'event-caravan','steal').ok,true);
  assert.equal(s.inventory.coins,135);assert.equal(s.inventory.ore,4);assert.equal(s.questFlags.caravanStolen,true);
  assert.equal(s.eventRuntime.reputation,-3);assert.deepEqual(worldEventChoices(s,'event-caravan').map(c=>c.id),['leave']);
  assert.equal(interactWorldEvent(s,'event-caravan','steal').ok,false);assert.equal(s.inventory.coins,135);
  step(s,300);assert.equal(s.eventRuntime.caravan.status,'stolen');assert.equal(s.questFlags.caravanDelivered,undefined);
});

test('supplies and repair exchange actual inventory and reputation affects price',()=>{
  const s=fresh();init(s);const cost=worldEventPrice(s,8);
  assert.equal(interactWorldEvent(s,'event-caravan','buy').ok,true);assert.equal(s.inventory.coins,100-cost);
  assert.equal(s.inventory.herbs,2);assert.equal(s.inventory.arrows,4);
  s.eventRuntime.caravan.cargo=40;assert.equal(interactWorldEvent(s,'event-caravan','repair').ok,true);
  assert.equal(s.eventRuntime.caravan.cargo,70);assert.equal(s.eventRuntime.reputation,1);
  s.eventRuntime.reputation=4;assert.ok(worldEventPrice(s,8)<cost);
});

test('restoring live event state cannot duplicate actors or reset route progress',()=>{
  const s=fresh();step(s,35);const restored=JSON.parse(JSON.stringify(s));const progress=restored.eventRuntime.caravan.progress;
  for(let i=0;i<20;i++)updateWorldEvents(restored,.1,()=>{});
  assert.ok(restored.eventRuntime.caravan.progress>progress);
  const ids=restored.entities.filter(e=>e.eventActor).map(e=>e.id);assert.equal(new Set(ids).size,ids.length);
});

test('indoor and cave time pauses events without spawning actors',()=>{
  const s=fresh();s.location='dungeon';step(s,20);assert.equal(s.eventRuntime,undefined);assert.equal(s.entities.length,0);
  s.location='world';s.cave={id:'hidden'};step(s,20);assert.equal(s.eventRuntime,undefined);
  s.cave=null;step(s,1);const before=JSON.stringify(s.eventRuntime);s.cave={};step(s,20);assert.equal(JSON.stringify(s.eventRuntime),before);
});

test('lantern herd walks a fixed dusk migration independent of player position',()=>{
  const s=fresh();s.time=18;s.player={x:490,z:-490};step(s,1);
  const first=s.entities.find(e=>e.id==='event-herd-0');const origin={x:first.x,z:first.z};
  step(s,35);assert.ok(Math.hypot(first.x-origin.x,first.z-origin.z)>30);assert.equal(first.action,'migrate');
  step(s,100);assert.equal(s.eventRuntime.herd.arrived,true);assert.equal(first.action,'drink');
  assert.ok(Math.hypot(first.x-HERD_ROUTE.at(-1).x,first.z-HERD_ROUTE.at(-1).z)<15);
  assert.equal(s.entities.filter(e=>e.eventRole==='lantern-herd').length,5);
  s.time=0;step(s,1);s.time=8;step(s,1);s.time=18;step(s,1);assert.equal(s.entities.filter(e=>e.eventRole==='lantern-herd').length,5);
});

test('herd visibly flees nearby combat then returns toward the watering route',()=>{
  const s=fresh();s.time=18;step(s,1);const hind=s.entities.find(e=>e.id==='event-herd-0');
  s.player={x:hind.x+3,z:hind.z,attacking:true};const start=hind.x;step(s,1);
  assert.equal(hind.action,'flee');assert.ok(hind.x<start);
  s.player.attacking=false;s.player.x=490;s.player.z=490;step(s,12);assert.equal(hind.action,'migrate');
});

test('invalid interactions cannot grant remote rewards or create duplicate theft',()=>{
  const s=fresh();init(s);s.player={x:490,z:490};assert.equal(interactWorldEvent(s,'event-caravan','steal').ok,false);
  assert.equal(s.inventory.coins,100);assert.equal(interactWorldEvent(s,'missing','buy').ok,false);
});

test('route end is clamped rather than walking past the delivery settlement',()=>{
  assert.deepEqual(caravanPointAt(CARAVAN_DISTANCE+999),caravanPointAt(CARAVAN_DISTANCE));
  assert.deepEqual(caravanPointAt(-999),caravanPointAt(0));
});

test('malformed restored counts cannot spawn an unbounded event army',()=>{
  const s=fresh();s.time=18;
  s.eventRuntime={caravan:{threatTriggered:true,ambushers:Array(100).fill({hp:68}),progress:NaN,cargo:Infinity},herd:{members:Array(100).fill({x:0,z:0})}};
  init(s);assert.equal(s.eventRuntime.caravan.ambushers.length,2);
  assert.equal(s.eventRuntime.herd.members.length,5);assert.ok(s.entities.filter(e=>e.eventActor).length<=9);
  assert.ok(Number.isFinite(s.eventRuntime.caravan.progress));assert.ok(Number.isFinite(s.eventRuntime.caravan.cargo));
});

test('surrender ends the cargo threat and a spared thief stays an NPC after restore',()=>{
  const s=fresh();init(s);interactWorldEvent(s,'event-caravan','escort');
  for(let i=0;i<250&&!s.eventRuntime.caravan.threatTriggered;i++){nearby(s);step(s,.5);}
  const thieves=s.entities.filter(e=>e.eventRole==='caravan-ambusher');assert.equal(thieves.length,2);
  for(const e of thieves){e.hp=12;e.surrendered=true;}
  const cargo=s.eventRuntime.caravan.cargo;step(s,10);assert.equal(s.eventRuntime.caravan.cargo,cargo);
  assert.equal(s.eventRuntime.caravan.status,'travel');
  Object.assign(thieves[0],{type:'npc',role:'spared',action:'flee'});step(s,.5);
  assert.equal(s.eventRuntime.caravan.ambushers[0].spared,true);
  const restored=JSON.parse(JSON.stringify(s));step(restored,20);
  const spared=restored.entities.find(e=>e.id==='event-ambusher-0');assert.equal(spared.type,'npc');assert.equal(spared.role,'spared');assert.notEqual(spared.action,'dead');
  assert.equal(restored.eventRuntime.caravan.cargo,cargo);
  restored.entities=restored.entities.filter(e=>e.id!=='event-ambusher-0');step(restored,1);
  assert.equal(restored.entities.some(e=>e.id==='event-ambusher-0'&&e.type==='enemy'),false);
});
