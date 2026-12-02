import { heightAt } from './content.js';

// Consequences consume paid, evidence-gated choices from Simulation.talk and
// chooseDialogue. This module never creates a story-choice flag of its own.
export const ORCHARD_SAPLINGS = [
  {id:'consequence-sapling-0',x:-104,z:-55,name:'The First New Name'},
  {id:'consequence-sapling-1',x:-98,z:-62,name:'The Name We Share'},
  {id:'consequence-sapling-2',x:-109,z:-65,name:'Room for Tomorrow'},
  {id:'consequence-sapling-3',x:-94,z:-53,name:'The Open Branch'},
];
export const HARBOR_BEACON = {id:'consequence-harbor-beacon',x:350,z:159,name:'The Repaired Harbor Light'};
export const SAPLING_GROW_SECONDS = 90;
// The simulation advances one game hour per 42 real seconds.
export const REGIONAL_DAY_SECONDS = 24*42;
const ids=new Set(ORCHARD_SAPLINGS.map(p=>p.id));
const finite=(v,fallback=0)=>Number.isFinite(v)?v:fallback;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const outdoor=s=>s&&s.location==='world'&&!s.dungeon&&!s.cave;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const emitNear=(state,point,emit,text)=>{
  if(typeof emit==='function'&&state.player&&distance(state.player,point)<65)emit('toast',text);
};

function runtime(state,dt=0) {
  if(!object(state.consequenceRuntime))state.consequenceRuntime={version:1,clock:0};
  const r=state.consequenceRuntime;r.version=1;
  // Use the game's saved clock, including time spent away. Optional callers
  // without a simulation clock can still advance a deterministic test state.
  r.clock=Number.isFinite(state.elapsed)?Math.max(finite(r.clock),state.elapsed):finite(r.clock)+clamp(finite(dt),0,60);
  state.entities=Array.isArray(state.entities)?state.entities:[];
  return r;
}

function upsert(state,spec,extra) {
  let actor=state.entities.find(e=>e.id===spec.id);
  if(!actor){actor={id:spec.id,type:'prop'};state.entities.push(actor);}
  Object.assign(actor,spec,extra,{type:'prop',consequenceActor:true,y:heightAt(spec.x,spec.z,state.phase||0)});
  return actor;
}

function orchardState(state,r) {
  if(!state.questFlags?.savedOrchard)return null;
  if(!object(r.orchard))r.orchard={plantedAt:r.clock,harvests:[0,0,0,0],nextHarvest:[r.clock+SAPLING_GROW_SECONDS,r.clock+SAPLING_GROW_SECONDS+15,r.clock+SAPLING_GROW_SECONDS+30,r.clock+SAPLING_GROW_SECONDS+45]};
  const o=r.orchard;
  o.plantedAt=Math.min(r.clock,Math.max(0,finite(o.plantedAt,r.clock)));
  o.harvests=[0,1,2,3].map(i=>Math.max(0,Math.floor(finite(o.harvests?.[i]))));
  o.nextHarvest=[0,1,2,3].map(i=>Math.max(o.plantedAt+SAPLING_GROW_SECONDS+i*15,finite(o.nextHarvest?.[i],o.plantedAt+SAPLING_GROW_SECONDS+i*15)));
  return o;
}

function harborState(state,r) {
  if(!state.questFlags?.reconciledSiblings)return null;
  if(!object(r.harbor))r.harbor={repairedAt:r.clock,stock:2,restockAt:r.clock+REGIONAL_DAY_SECONDS};
  const h=r.harbor;
  h.repairedAt=Math.min(r.clock,Math.max(0,finite(h.repairedAt,r.clock)));
  h.stock=clamp(Math.floor(finite(h.stock,2)),0,2);
  h.restockAt=Math.max(h.repairedAt+REGIONAL_DAY_SECONDS,finite(h.restockAt,h.repairedAt+REGIONAL_DAY_SECONDS));
  if(r.clock>=h.restockAt){h.stock=2;h.restockAt=r.clock+REGIONAL_DAY_SECONDS;}
  return h;
}

export function regionScheduleOverride(state,npcId) {
  if(!outdoor(state))return null;
  const hour=((finite(state.time,12)%24)+24)%24;
  if(npcId==='eska'&&state.questFlags?.savedOrchard){
    if(hour>=7&&hour<17)return {destination:[-101,-58],schedule:'tend-new-orchard',activity:'tend'};
    if(hour>=17&&hour<20)return {destination:[-94,-47],schedule:'sort-living-fruit',activity:'sort'};
    return null;
  }
  if(['petrel','orrin'].includes(npcId)&&state.questFlags?.reconciledSiblings){
    if(hour>=7&&hour<18)return {destination:npcId==='petrel'?[347,162]:[353,162],schedule:'repair-harbor-light',activity:'repair'};
    if(hour>=18&&hour<21)return {destination:npcId==='petrel'?[352,181]:[357,181],schedule:'shared-harbor-supper',activity:'rest'};
    return null;
  }
  return null;
}

export function regionReturnLine(state,npcId) {
  if(npcId==='eska'&&state.questFlags?.savedOrchard)return 'These trees belong to people who have not been born. I tend them beside the names we kept. Come back when the new fruit is ready; the first harvest is for travelers.';
  if(npcId==='petrel'&&state.questFlags?.reconciledSiblings)return 'Orrin and I are repairing the light together. We still disagree about the evacuation. Now we do it over supper, where a person can answer back. The beacon keeps supplies for you.';
  if(npcId==='orrin'&&state.questFlags?.reconciledSiblings)return 'Petrel keeps adjusting my lens. I keep telling her it was correct. Yesterday we argued until the lamp came on, and then we both laughed. There is a warm place here if you need one.';
  return null;
}

export function updateRegionConsequences(state,dt,emit) {
  // Cave/temple entity lists are local scenes. Never insert world props into
  // them or touch suspended worldEntities: reconcile on the actual return.
  if(!outdoor(state))return;
  const r=runtime(state,dt),o=orchardState(state,r),h=harborState(state,r);
  if(o){
    ORCHARD_SAPLINGS.forEach((spec,i)=>{
      const growth=clamp((r.clock-o.plantedAt)/(SAPLING_GROW_SECONDS+i*15),0,1);
      upsert(state,spec,{kind:'sapling',growth,fruitReady:growth>=1&&r.clock>=o.nextHarvest[i],harvests:o.harvests[i],nameplate:'A name left open',region:'orchard'});
    });
    if(!o.witnessed&&state.player&&distance(state.player,ORCHARD_SAPLINGS[0])<65){o.witnessed=true;emitNear(state,ORCHARD_SAPLINGS[0],emit,'Four living saplings stand beside the old name trees. Eska has left their copper plates blank.');}
  }
  if(h){
    upsert(state,HARBOR_BEACON,{kind:'beacon',lit:true,glow:0xffce76,repaired:true,stock:h.stock,region:'coast'});
    if(!h.witnessed&&state.player&&distance(state.player,HARBOR_BEACON)<65){h.witnessed=true;emitNear(state,HARBOR_BEACON,emit,'The repaired harbor light is burning. Two sets of tools lie beside its lens.');}
  }
  for(const npc of state.entities){
    if(npc.type!=='npc')continue;
    const override=regionScheduleOverride(state,npc.id);
    npc.consequenceRoutine=override?.schedule||null;
    npc.consequenceLine=regionReturnLine(state,npc.id);
  }
}

export function regionConsequenceChoices(state,actorId) {
  if(!outdoor(state))return [];
  if(ids.has(actorId)){
    if(!state.questFlags?.savedOrchard)return [];
    const r=runtime(state),o=orchardState(state,r),i=ORCHARD_SAPLINGS.findIndex(p=>p.id===actorId);
    return r.clock>=o.nextHarvest[i]?[{id:'harvest',label:'Gather living fruit · 2 healing herbs',description:'The new grove shares its fruit. This tree needs a full day before another harvest.'}]:[{id:'read',label:'Read the blank nameplate',description:o.harvests[i]?'Fresh fruit will grow after a full day.':'The young tree is still growing. No old name has been removed to make room for it.'}];
  }
  if(actorId===HARBOR_BEACON.id&&state.questFlags?.reconciledSiblings){
    const r=runtime(state),h=harborState(state,r);
    const choices=[{id:'refuge',label:'Make the harbor your refuge',description:'Set your return checkpoint beside the repaired lamp.'}];
    if(h.stock>0)choices.unshift({id:'supplies',label:'Buy shared harbor tonic · 6 copper',description:`A tonic costs half the usual price here. ${h.stock} remain until the next day.`});
    choices.push({id:'read',label:'Read the two repair accounts',description:'Petrel and Orrin have signed the same maintenance book in different inks.'});
    return choices;
  }
  return [];
}

export function interactRegionConsequence(state,actorId,choice,emit) {
  if(!outdoor(state))return {ok:false,message:'Return to the open world first.'};
  const actor=state.entities?.find(e=>e.id===actorId&&e.consequenceActor);
  if(!actor||!state.player||distance(actor,state.player)>10)return {ok:false,message:'Move closer to the new grove or harbor lamp.'};
  if(object(choice))choice=choice.id;
  if(!regionConsequenceChoices(state,actorId).some(c=>c.id===choice))return {ok:false,message:'That choice is no longer available.'};
  const r=runtime(state),inv=state.inventory||(state.inventory={});
  const result=(ok,message)=>{emitNear(state,actor,emit,message);return {ok,message,choices:regionConsequenceChoices(state,actorId)};};
  if(choice==='harvest'){
    const i=ORCHARD_SAPLINGS.findIndex(p=>p.id===actorId),o=orchardState(state,r);
    if(i<0||!o||r.clock<o.nextHarvest[i])return result(false,'This tree has not borne new fruit.');
    inv.herbs=Math.max(0,finite(inv.herbs))+2;o.harvests[i]++;o.nextHarvest[i]=r.clock+REGIONAL_DAY_SECONDS;
    actor.fruitReady=false;actor.harvests=o.harvests[i];
    return result(true,'You gather living fruit worth two healing herbs. Eska leaves the remaining branches for tomorrow.');
  }
  if(choice==='supplies'){
    const h=harborState(state,r);if(!h||h.stock<=0)return result(false,'The shared supply box is empty until tomorrow.');
    if(finite(inv.coins)<6)return result(false,'The shared harbor tonic costs six copper.');
    inv.coins-=6;inv.potions=Math.max(0,finite(inv.potions))+1;h.stock--;actor.stock=h.stock;
    return result(true,'You pay six copper. Petrel and Orrin’s shared supply box yields a fresh tonic.');
  }
  if(choice==='refuge'){
    state.checkpoint={x:350,z:180};return result(true,'The repaired harbor lamp is your refuge. Its light marks a safe road back.');
  }
  return result(true,ids.has(actorId)?'The copper plate has no name yet. Eska has left room for somebody who has not arrived.':'Two accounts share a page: “I took the boats.” “I kept the light.” Neither has been crossed out.');
}
