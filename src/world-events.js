import { heightAt } from './content.js';

// Event routes are authored geography, never offsets from the player. Progress is
// measured in world metres and saved, so loading cannot restart a journey.
export const CARAVAN_ROUTE = [
  {x:-244,z:267,name:'Warmwick loading yard',shelter:true},
  {x:-185,z:245,name:'Mossmender bridge alcove',shelter:true},
  {x:-155,z:260,name:'Copper road bend'},
  {x:-110,z:278,name:'Ochre road'},
  {x:-70,z:295,name:'Ochrewick covered market',shelter:true},
  {x:-15,z:305,name:'Reed road lean-to',shelter:true},
  {x:45,z:296,name:'The old toll road'},
  {x:100,z:285,name:'Reedwake causeway'},
  {x:140,z:285,name:'Reedwake floating market',shelter:true},
];
export const HERD_ROUTE = [
  {x:-20,z:90},{x:8,z:122},{x:40,z:155},
  {x:72,z:185},{x:108,z:214},{x:145,z:235},
];
const lengths = CARAVAN_ROUTE.slice(1).map((p,i)=>Math.hypot(p.x-CARAVAN_ROUTE[i].x,p.z-CARAVAN_ROUTE[i].z));
const distances = [0];
for (const length of lengths) distances.push(distances.at(-1)+length);
export const CARAVAN_DISTANCE = distances.at(-1);
const AMBUSH_DISTANCE = distances[5]+7;
const HERD_COUNT = 5;
const CARAVAN_SPEED = 2.8;
const clamp = (v,min,max)=>Math.max(min,Math.min(max,v));
const finite = (v,fallback=0)=>Number.isFinite(v)?v:fallback;
const distance = (a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const outdoor = state=>state.location==='world'&&!state.dungeon&&!state.cave;
const ground = (state,x,z)=>heightAt(x,z,state.phase||0);
const enemyAlive = e=>e&&e.type==='enemy'&&e.hp>0&&e.action!=='dead'&&!e.surrendered;
const send = (emit,type,data)=>{if(typeof emit==='function')emit(type,data);};
const notify = (state,point,emit,message)=>{
  if(state.player&&distance(state.player,point)<75)send(emit,'toast',message);
};

export function caravanPointAt(progress) {
  const s=clamp(finite(progress),0,CARAVAN_DISTANCE);
  let i=0;
  while(i<lengths.length-1&&s>distances[i+1])i++;
  const a=CARAVAN_ROUTE[i],b=CARAVAN_ROUTE[i+1];
  const t=clamp((s-distances[i])/lengths[i],0,1);
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:Math.atan2(b.x-a.x,b.z-a.z)};
}

function nearestShelter(progress) {
  let best=0,error=Infinity;
  CARAVAN_ROUTE.forEach((p,i)=>{
    if(p.shelter&&Math.abs(distances[i]-progress)<error){best=distances[i];error=Math.abs(best-progress);}
  });
  return best;
}

function ensureRuntime(state) {
  if(!state.eventRuntime||typeof state.eventRuntime!=='object'||Array.isArray(state.eventRuntime))state.eventRuntime={};
  const r=state.eventRuntime;
  r.version=1;
  r.elapsed=finite(r.elapsed);
  r.reputation=clamp(finite(r.reputation),-10,10);
  if(!r.caravan||typeof r.caravan!=='object'||Array.isArray(r.caravan))r.caravan={};
  const c=r.caravan;
  if(!['travel','ambushed','seeking-shelter','sheltered','delivered','lost','stolen'].includes(c.status))c.status='travel';
  c.progress=clamp(finite(c.progress),0,CARAVAN_DISTANCE);
  c.cargo=clamp(finite(c.cargo,100),0,100);
  c.escortTime=Math.max(0,finite(c.escortTime));
  c.escortPledged=!!c.escortPledged;
  c.rewardClaimed=!!c.rewardClaimed;
  c.donated=!!c.donated;
  c.stolen=!!c.stolen;
  c.threatTriggered=!!c.threatTriggered;
  c.outcome=['delivered','lost','stolen'].includes(c.outcome)?c.outcome:null;
  if(['delivered','lost','stolen'].includes(c.status))c.outcome=c.status;
  if(c.outcome)c.status=c.outcome;
  c.attacks=[0,1].map(i=>Math.max(0,finite(c.attacks?.[i])));
  c.ambushers=[0,1].map(i=>({
    hp:clamp(finite(c.ambushers?.[i]?.hp,68),0,68),
    surrendered:!!c.ambushers?.[i]?.surrendered,
    spared:!!c.ambushers?.[i]?.spared,
  }));
  if(!r.herd||typeof r.herd!=='object'||Array.isArray(r.herd))r.herd={};
  const h=r.herd;
  h.cycle=Math.max(0,Math.floor(finite(h.cycle)));
  h.lastHour=finite(h.lastHour,finite(state.time,12));
  h.active=!!h.active;
  h.progress=clamp(finite(h.progress),0,HERD_ROUTE.length-1);
  h.fleeTimer=Math.max(0,finite(h.fleeTimer));
  h.arrived=!!h.arrived;
  h.members=Array.isArray(h.members)?h.members.slice(0,HERD_COUNT):[];
  state.entities=Array.isArray(state.entities)?state.entities:[];
  state.questFlags=state.questFlags&&typeof state.questFlags==='object'?state.questFlags:{};
  state.inventory=state.inventory&&typeof state.inventory==='object'?state.inventory:{};
  return r;
}

function actor(state,id,data) {
  let entity=state.entities.find(e=>e.id===id);
  if(!entity){entity={id,...data};state.entities.push(entity);}
  // A restore may contain an old actor schema, but never create a second actor.
  entity.eventActor=true;
  return entity;
}

function caravanActors(state,c) {
  const point=caravanPointAt(c.progress);
  const merchant=actor(state,'event-caravan',{
    type:'npc',name:'Ilex',role:'Caravan keeper',x:point.x,z:point.z,
    y:ground(state,point.x,point.z),yaw:point.yaw,
    lines:{intro:['Reedwake needs glass for its floating kitchens. I need somebody who sees a wagon as more than a box of valuable things.']},
  });
  Object.assign(merchant,point,{y:ground(state,point.x,point.z),eventRole:'caravan-merchant'});
  const cargo=actor(state,'event-cargo',{
    type:'prop',kind:'cart',name:'Reedwake glass cargo',x:point.x,z:point.z,
    y:ground(state,point.x,point.z),yaw:point.yaw,eventRole:'caravan-cargo',
  });
  const dx=Math.sin(point.yaw)*-3,dz=Math.cos(point.yaw)*-3;
  Object.assign(cargo,{x:point.x+dx,z:point.z+dz,y:ground(state,point.x+dx,point.z+dz),yaw:point.yaw,hp:c.cargo,maxHp:100});
  cargo.broken=c.status==='lost'||c.status==='stolen';
  cargo.hidden=c.status==='delivered'&&c.rewardClaimed;
  return {point,merchant,cargo};
}

function ambushers(state,c,point) {
  if(!c.threatTriggered)return [];
  return c.ambushers.map((record,i)=>{
    const id=`event-ambusher-${i}`;
    let entity=state.entities.find(e=>e.id===id);
    if(!entity&&record.hp>0&&!record.spared){
      const camp=caravanPointAt(AMBUSH_DISTANCE);
      entity=actor(state,id,{
        type:'enemy',kind:'lostsurveyor',enemyType:'lostsurveyor',name:i?'Toll-road glass thief':'Toll-road copper thief',
        x:camp.x+(i?13:-11),z:camp.z+(i?-9:10),y:ground(state,camp.x,camp.z),yaw:0,
        hp:record.hp,maxHp:68,speed:4.2,damage:10,behavior:'melee',
        homeX:camp.x,homeZ:camp.z,action:'patrol',cooldown:0,telegraph:0,stagger:0,
        eventRole:'caravan-ambusher',surrendered:record.surrendered,
      });
    }
    if(entity){
      // Mercy converts the existing enemy to an NPC with the same ID. Its
      // saved tombstone must never turn that person back into an attacker.
      if(entity.type==='npc'&&entity.role==='spared'){
        record.spared=true;record.surrendered=true;record.hp=0;
        entity.eventActor=true;entity.eventRole='spared-caravan-thief';
        return entity;
      }
      record.hp=clamp(finite(entity.hp,0),0,68);
      record.surrendered=record.surrendered||!!entity.surrendered;
      if(record.surrendered)entity.surrendered=true;
      if(entity.action==='dead')record.hp=0;
      entity.eventActor=true;
      entity.eventRole='caravan-ambusher';
      entity.eventCargoTarget='event-cargo';
      if(record.hp===0){entity.hp=0;entity.action='dead';}
    }
    return entity;
  }).filter(Boolean);
}

function resolveOutcome(state,c,outcome,emit) {
  if(c.outcome)return;
  c.outcome=outcome;
  const point=caravanPointAt(c.progress),r=state.eventRuntime;
  if(outcome==='delivered'){
    c.status='delivered';state.questFlags.caravanDelivered=true;
    const protectedCargo=c.escortPledged&&c.escortTime>=12&&c.ambushers.every(e=>e.hp<=0||e.surrendered||e.spared);
    if(protectedCargo){r.reputation=clamp(r.reputation+2,-10,10);state.questFlags.caravanProtected=true;}
    else state.questFlags.caravanUnescorted=true;
    notify(state,point,emit,protectedCargo?'Ilex’s glass reaches Reedwake intact. Speak to her for your escort payment.':'The caravan reaches Reedwake. The floating kitchens have their glass.');
  }else if(outcome==='lost'){
    c.status='lost';state.questFlags.caravanLost=true;
    if(c.escortPledged)r.reputation=clamp(r.reputation-1,-10,10);
    notify(state,point,emit,'The last glass crate breaks. Ilex’s delivery cannot be recovered.');
  }else if(outcome==='stolen'){
    c.status='stolen';c.stolen=true;state.questFlags.caravanStolen=true;
    r.reputation=clamp(r.reputation-3,-10,10);
    notify(state,point,emit,'You take the cargo. Ilex remembers who emptied the wagon.');
  }
}

function updateCaravan(state,dt,emit,r) {
  const c=r.caravan;
  let {point}=caravanActors(state,c);
  const foes=ambushers(state,c,point);
  if(c.outcome)return;
  if(c.cargo<=0){resolveOutcome(state,c,'lost',emit);return;}
  const storm=state.weather==='storm';
  if(storm&&c.status!=='seeking-shelter'&&c.status!=='sheltered'){
    c.resumeProgress=c.progress;c.shelterProgress=nearestShelter(c.progress);
    c.status='seeking-shelter';
    notify(state,point,emit,'Ilex turns toward a covered market. The glass cannot travel safely in this storm.');
  }
  if(c.status==='seeking-shelter'){
    const target=finite(c.shelterProgress,c.progress),delta=target-c.progress;
    c.progress+=Math.sign(delta)*Math.min(Math.abs(delta),dt*CARAVAN_SPEED*1.25);
    if(Math.abs(c.progress-target)<.05){c.progress=target;c.status='sheltered';notify(state,caravanPointAt(c.progress),emit,'The caravan is under cover. Ilex waits for the storm to pass.');}
    if(!storm)c.status='travel';
  }else if(c.status==='sheltered'){
    if(!storm){c.status='travel';notify(state,point,emit,'The storm has passed. Ilex rolls the glass crates back onto the road.');}
  }else{
    if(!c.threatTriggered&&c.progress>=AMBUSH_DISTANCE-25){
      c.threatTriggered=true;c.status='ambushed';
      ambushers(state,c,point);
      notify(state,point,emit,'Glass thieves step onto the toll road. Ilex stops the wagon.');
    }
    if(c.threatTriggered){
      const live=ambushers(state,c,point).filter(enemyAlive);
      if(live.length){
        c.status='ambushed';
        for(const enemy of live){
          // Far-off cargo fights remain deterministic even when normal enemy AI
          // sleeps. Nearby enemies keep normal combat AI and can be distracted.
          if(!state.player||distance(state.player,enemy)>45){
            const gap=distance(enemy,point),step=Math.min(gap,dt*enemy.speed);
            if(gap>1){enemy.x+=(point.x-enemy.x)/gap*step;enemy.z+=(point.z-enemy.z)/gap*step;enemy.y=ground(state,enemy.x,enemy.z);}
          }
          const index=enemy.id.endsWith('-1')?1:0;
          c.attacks[index]=Math.max(0,finite(c.attacks[index])-dt);
          if(distance(enemy,point)<15&&(!state.player||distance(state.player,enemy)>12)&&c.attacks[index]<=0){
            c.cargo=Math.max(0,c.cargo-7);c.attacks[index]=3;
            if(c.cargo<=0)break;
          }
        }
      }else if(c.status==='ambushed'){
        c.status='travel';state.questFlags.caravanRoadCleared=true;
        notify(state,point,emit,'The toll road is clear. Ilex starts toward Reedwake again.');
      }
    }
    if(c.status==='travel')c.progress=Math.min(CARAVAN_DISTANCE,c.progress+dt*CARAVAN_SPEED);
  }
  point=caravanPointAt(c.progress);
  if(c.escortPledged&&state.player&&distance(state.player,point)<32&&!['sheltered','seeking-shelter'].includes(c.status))c.escortTime+=dt;
  caravanActors(state,c);
  if(c.cargo<=0)resolveOutcome(state,c,'lost',emit);
  else if(c.progress>=CARAVAN_DISTANCE-.01)resolveOutcome(state,c,'delivered',emit);
}

function herdPoint(progress,index) {
  const p=clamp(progress,0,HERD_ROUTE.length-1),i=Math.min(HERD_ROUTE.length-2,Math.floor(p));
  const a=HERD_ROUTE[i],b=HERD_ROUTE[i+1],t=p-i;
  const yaw=Math.atan2(b.x-a.x,b.z-a.z),side=(index%2?1:-1)*(2+index*.7),back=Math.floor(index/2)*3;
  return {x:a.x+(b.x-a.x)*t+Math.cos(yaw)*side-Math.sin(yaw)*back,z:a.z+(b.z-a.z)*t-Math.sin(yaw)*side-Math.cos(yaw)*back,yaw};
}

function updateHerd(state,dt,emit,r) {
  const h=r.herd,hour=((finite(state.time,12)%24)+24)%24;
  if(hour<h.lastHour-12)h.cycle++;
  const dusk=hour>=17&&hour<23;
  if(dusk&&h.lastStartedCycle!==h.cycle){
    h.active=true;h.arrived=false;h.returning=false;h.fleeTimer=0;h.lastStartedCycle=h.cycle;
    notify(state,HERD_ROUTE[0],emit,'Lantern hinds leave the high meadow for the evening water.');
  }
  h.lastHour=hour;
  if(!h.active)return;
  if(hour>=6&&hour<17)h.returning=true;
  const group=herdPoint(h.progress,0);
  let threat=null;
  for(const enemy of state.entities){if(enemyAlive(enemy)&&distance(enemy,group)<26){threat=enemy;break;}}
  if(!threat&&state.player&&distance(state.player,group)<23&&(state.player.attacking||state.player.attackTimer>0||state.player.action==='attack'))threat=state.player;
  if(threat){
    if(h.fleeTimer<=0)notify(state,group,emit,'The lantern herd scatters from the fighting.');
    h.fleeTimer=5;h.fleeX=threat.x;h.fleeZ=threat.z;
  }else h.fleeTimer=Math.max(0,h.fleeTimer-dt);
  // Walking speed derives from segment length, so no waypoint causes a jump.
  if((!h.arrived||h.returning)&&h.fleeTimer<=0){
    const i=Math.min(HERD_ROUTE.length-2,Math.floor(h.progress));
    const segment=Math.max(1,distance(HERD_ROUTE[i],HERD_ROUTE[i+1]));
    h.progress=clamp(h.progress+dt*2.1/segment*(h.returning?-1:1),0,HERD_ROUTE.length-1);
    if(!h.returning&&h.progress>=HERD_ROUTE.length-1){h.arrived=true;state.questFlags.lanternMigrationObserved=!!(state.player&&distance(state.player,HERD_ROUTE.at(-1))<65)||!!state.questFlags.lanternMigrationObserved;notify(state,HERD_ROUTE.at(-1),emit,'The lantern hinds lower their heads at the Fen shallows.');}
  }
  for(let i=0;i<HERD_COUNT;i++){
    const desired=herdPoint(h.progress,i),record=h.members[i]||{x:desired.x,z:desired.z};
    record.x=finite(record.x,desired.x);record.z=finite(record.z,desired.z);
    if(h.fleeTimer>0){
      let dx=record.x-finite(h.fleeX,record.x-1),dz=record.z-finite(h.fleeZ,record.z);
      const length=Math.hypot(dx,dz)||1;dx/=length;dz/=length;
      // Stay within a bounded meadow, never sprint endlessly beyond the map.
      record.x=clamp(record.x+dx*dt*7,-65,205);record.z=clamp(record.z+dz*dt*7,55,285);record.yaw=Math.atan2(dx,dz);
    }else{
      const gap=distance(record,desired),step=Math.min(gap,dt*2.8);
      if(gap>.01){record.x+=(desired.x-record.x)/gap*step;record.z+=(desired.z-record.z)/gap*step;}
      record.yaw=desired.yaw;
    }
    h.members[i]=record;
    const animal=actor(state,`event-herd-${i}`,{type:'wildlife',kind:'deer',species:'lantern-hind',name:'Lantern hind',hp:20,maxHp:20,size:1.1,eventRole:'lantern-herd'});
    Object.assign(animal,{x:record.x,z:record.z,y:Math.max(-2.65,ground(state,record.x,record.z)),yaw:record.yaw+(h.returning?Math.PI:0),action:h.fleeTimer>0?'flee':h.returning?'migrate':h.arrived?'drink':'migrate',glow:0xffd47b});
  }
  // Walk back at dawn; the same five animals rest at their actual destination.
  // A second dusk never teleports or appends another herd.
  if(h.returning&&h.progress<=0&&h.members.every((p,i)=>distance(p,herdPoint(0,i))<2)){
    h.active=false;h.returning=false;
    for(let i=0;i<HERD_COUNT;i++){const animal=state.entities.find(e=>e.id===`event-herd-${i}`);if(animal)animal.action='graze';}
  }
}

export function updateWorldEvents(state,dt,emit) {
  if(!state||!outdoor(state))return;
  const r=ensureRuntime(state);
  let remaining=clamp(finite(dt),0,60);
  // Stable cargo damage and route transitions under a long resumed frame.
  while(remaining>0){const slice=Math.min(.5,remaining);r.elapsed+=slice;updateCaravan(state,slice,emit,r);updateHerd(state,slice,emit,r);remaining-=slice;}
}

export function worldEventPrice(state,basePrice) {
  const reputation=finite(state?.eventRuntime?.reputation);
  return Math.max(1,Math.ceil(Math.max(0,finite(basePrice))*clamp(1-reputation*.04,.7,1.4)));
}

export function worldEventChoices(state,actorId) {
  if(!['event-caravan','event-cargo'].includes(actorId))return [];
  const r=ensureRuntime(state),c=r.caravan;
  if(c.status==='stolen')return [{id:'leave',label:'Leave',description:'Ilex will not trade with the person who took her delivery.'}];
  if(c.status==='lost')return [{id:'leave',label:'Leave the broken wagon',description:'The glass is gone. This delivery cannot be restarted.'}];
  const choices=[];
  if(!c.outcome&&!c.escortPledged)choices.push({id:'escort',label:'Offer an escort',description:'Keep close to the wagon and protect it on the toll road. Payment is collected in Reedwake.'});
  if(c.status==='delivered'&&state.questFlags.caravanProtected&&!c.rewardClaimed)choices.push({id:'claim',label:'Collect escort payment',description:'Receive 55 copper and three healing herbs. Only one payment is owed.'});
  choices.push({id:'buy',label:`Buy traveling supplies · ${worldEventPrice(state,8)} copper`,description:'Receive two herbs and four arrows. The price reflects Ilex’s trust.'});
  if(!c.outcome&&c.cargo<100)choices.push({id:'repair',label:'Repack broken crates · 12 copper',description:'Restore 30 cargo integrity. Your money pays for padding and fresh lashings.'});
  if(!c.outcome)choices.push({id:'steal',label:'Steal the glass cargo',description:'Take 35 copper and four ore. End the delivery, lose the escort payment, and become unwelcome to Ilex.'});
  choices.push({id:'leave',label:'Leave',description:c.outcome?'The journey has ended.':'The caravan continues whether you follow it or not.'});
  return choices;
}

export function interactWorldEvent(state,actorId,choice,emit) {
  if(!state||!outdoor(state))return {ok:false,message:'This event is outside.'};
  const r=ensureRuntime(state),c=r.caravan;
  const entity=state.entities.find(e=>e.id===actorId);
  if(!entity||!['event-caravan','event-cargo'].includes(actorId))return {ok:false,message:'There is nobody here to answer.'};
  if(!state.player||distance(state.player,entity)>12)return {ok:false,message:'Move closer to the caravan.'};
  if(choice&&typeof choice==='object')choice=choice.id;
  if(!worldEventChoices(state,actorId).some(c=>c.id===choice))return {ok:false,message:'That choice is no longer available.'};
  const inv=state.inventory;
  inv.coins=Math.max(0,finite(inv.coins));
  const result=(ok,message)=>{if(message)notify(state,entity,emit,message);return {ok,message,choices:worldEventChoices(state,actorId)};};
  if(choice==='escort'){c.escortPledged=true;state.questFlags.caravanEscortPledged=true;return result(true,'Ilex: “Stay near the glass. A safe arrival is worth 55 copper.”');}
  if(choice==='claim'){
    if(c.rewardClaimed)return result(false,'The escort has already been paid.');
    c.rewardClaimed=true;inv.coins+=55;inv.herbs=finite(inv.herbs)+3;state.questFlags.caravanEscortPaid=true;
    return result(true,'Ilex pays 55 copper and adds three herbs. The kitchens will have their windows.');
  }
  if(choice==='buy'){
    const cost=worldEventPrice(state,8);if(inv.coins<cost)return result(false,'You do not have enough copper.');
    inv.coins-=cost;inv.herbs=finite(inv.herbs)+2;inv.arrows=finite(inv.arrows)+4;
    return result(true,'Ilex hands you two herbs and four arrows.');
  }
  if(choice==='repair'){
    if(inv.coins<12)return result(false,'You need 12 copper to replace the packing.');
    inv.coins-=12;c.cargo=Math.min(100,c.cargo+30);
    if(!c.donated){c.donated=true;r.reputation=clamp(r.reputation+1,-10,10);state.questFlags.caravanRepaired=true;}
    caravanActors(state,c);return result(true,'You wrap the surviving glass in fresh padding. Cargo integrity rises.');
  }
  if(choice==='steal'){
    c.cargo=0;inv.coins+=35;inv.ore=finite(inv.ore)+4;
    resolveOutcome(state,c,'stolen',emit);caravanActors(state,c);
    return result(true,'You sell the glass ties for 35 copper and take four ore. Ilex closes her trade book.');
  }
  return result(true,'');
}
