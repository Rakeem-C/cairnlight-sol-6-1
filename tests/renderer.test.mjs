import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {GameRenderer} from '../src/renderer.js';
import {Simulation} from '../src/simulation.js';
import {dungeons,enemyTypes,heightAt} from '../src/content.js';
import {maskDistantTerrain,createTuftGeometry,sampleGridHeight} from '../src/terrain-detail.js';
import {solveCameraOrbit} from '../src/camera-orbit.js';

// These checks execute the actual procedural builders in Node. They do not create
// a browser or WebGL context and are explicitly not visual-rendering proof.
function fixture(){
  const r=Object.create(GameRenderer.prototype);
  Object.assign(r,{materials:[],tex:{stone:null,cloth:null,copper:null},world:new THREE.Group(),scene:new THREE.Scene(),dynamic:[],cameraSolids:[],entityMeshes:new Map(),chunks:new Map(),dungeonGroup:new THREE.Group(),caveGroup:new THREE.Group(),phase:0,quality:'high',clock:0});
  r.m=Object.fromEntries(['stone','stoneDark','copper','gold','wood','cloth','teal','skin','hair','boot','dark','leaf','leafGold','leafDark','grass','glow','fire','ice','violet'].map(k=>[k,new THREE.MeshStandardMaterial()]));
  r.waterMaterial=new THREE.MeshBasicMaterial();
  return r;
}
function release(group){const seen=new Set();group.traverse(o=>{if(o.geometry&&!seen.has(o.geometry)){seen.add(o.geometry);o.geometry.dispose();}});group.clear();}
function finiteBounds(group,label){
  group.updateMatrixWorld(true);let meshes=0;
  group.traverse(o=>{if(!o.isMesh)return;meshes++;const p=o.geometry.attributes.position;assert.ok(p?.count,`${label}: missing geometry`);for(const value of p.array)assert.ok(Number.isFinite(value),`${label}: nonfinite vertex`);});
  const bounds=new THREE.Box3().setFromObject(group);
  assert.ok(meshes>0,`${label}: empty model`);
  assert.ok(!bounds.isEmpty(),`${label}: empty bounds`);
  assert.ok([...bounds.min,...bounds.max].every(Number.isFinite),`${label}: invalid bounds`);
  return bounds.getSize(new THREE.Vector3());
}
function enter(source){const sim=new Simulation();sim.state.player.x=source.x;sim.state.player.z=source.z;sim.state.completed=dungeons.slice(0,5).map(d=>d.id);assert.equal(sim.enterDungeon(source.id),true);return sim.state.dungeon;}

test('all six authored bosses have finite, distinct three-dimensional silhouettes',()=>{
  const r=fixture(),signatures=new Set();
  for(const source of dungeons){const g=r.makeBoss({id:`${source.id}-boss`,name:source.boss});const size=finiteBounds(g,source.boss);assert.ok(size.y>3&&size.x>1&&size.z>1);signatures.add(size.toArray().map(x=>x.toFixed(1)).join(','));release(g);}
  assert.ok(signatures.size>=5,'boss models should retain materially different silhouettes');
});

test('all six actual dungeon layouts build with raised floors, gates and finite geometry',()=>{
  const r=fixture();
  for(const source of dungeons){const dungeon=enter(source);r.buildDungeon(dungeon);finiteBounds(r.dungeonGroup,source.name);for(const room of dungeon.rooms){const actual=r.dungeonGroup.children.find(g=>g.isGroup&&g.position.x===room.x&&g.position.z===room.z&&g.position.y===(room.y||0));assert.ok(actual,`${source.id}: room ${room.id} floor elevation is represented`);}assert.equal(r.dungeonGates.length,dungeon.blockedGates.length);}
  release(r.dungeonGroup);
});

test('every enemy behavior family and biome chunk produces finite geometry',()=>{
  const r=fixture();for(const enemy of enemyTypes){const g=r.makeEnemy(enemy);finiteBounds(g,enemy.id);release(g);}
  for(const cell of [[-4,4],[-5,-3],[3,-3],[2,3]]){const g=r.makeChunk(...cell);finiteBounds(g,`biome ${cell}`);release(g);}
});

test('all cave templates build connected rooms and cistern water remains in the swimming chamber',()=>{
  const r=fixture();for(const kind of ['hush','cistern','mine','crypt']){
    const cave={id:kind,kind,rooms:[{id:0,x:0,z:0,radius:9},{id:1,x:0,z:-22,radius:9},{id:2,x:22,z:-22,radius:9}],connections:[[0,1],[1,2]],blockedGates:[{from:0,to:1,x:0,z:-11,open:false}]};
    r.buildCave(cave);finiteBounds(r.caveGroup,kind);assert.equal(r.caveGates.length,1);assert.equal(r.cavePools.length,kind==='cistern'?1:0);if(kind==='cistern'){const water=r.cavePools[0];assert.equal(water.parent.position.x,22);assert.equal(water.parent.position.z,-22);}
  }release(r.caveGroup);
});

test('rebuilding an indoor location disposes its previous geometry',()=>{
  const r=fixture();r.buildDungeon(enter(dungeons[0]));let disposed=0,total=0;r.dungeonGroup.traverse(o=>{if(o.geometry){total++;o.geometry.addEventListener('dispose',()=>disposed++);}});r.buildDungeon(enter(dungeons[1]));assert.ok(total>0);assert.equal(disposed,total);release(r.dungeonGroup);
});

test('static batching preserves animated joints, eyes, cloth and equipment',()=>{
  const r=fixture(),hero=r.makeHumanoid(true),d=hero.userData;finiteBounds(hero,'Nera');
  for(const part of [d.body,d.hips,d.torso,d.head,d.scarfTail,d.staff,...d.eyes,...d.legs.flatMap(l=>[l.leg,l.knee]),...d.arms.flatMap(a=>[a.arm,a.elbow])]){assert.ok(part.parent,'animated part was detached by batching');let root=part;while(root.parent)root=root.parent;assert.equal(root,hero);}
  r.animateHumanoid(hero,{action:'attack',attackTime:.2,speed:5},.016,4.6,true);assert.ok(d.scarfTail.geometry.attributes.position.array.every(Number.isFinite));release(hero);
});

test('screen shake respects its setting while resonance and cinematic events remain active',()=>{
  const r=fixture();r.makeEffects();r.setSettings({shake:false});r.event({type:'damage',x:0,y:1,z:0});assert.equal(r.shakeAmount,0);assert.ok(r.sparks.length>0);r.setSettings({shake:true});r.event({type:'damage'});assert.ok(r.shakeAmount>0);r.setSettings({shake:false});assert.equal(r.shakeAmount,0);r.event({type:'resonance',tone:'ice'});assert.ok(r.pulseEffect);r.event({type:'cinematic',title:'The world remembers'});assert.equal(r.director.kind,'memory');release(r.scene);
});

test('the actual frame update safely transitions world, dungeon, cave and world using local coordinates',()=>{
  const r=fixture();Object.assign(r,{options:{},clock:0,elapsed:0,frame:0,cameraYaw:0,cameraPitch:.11,distance:10.5,camera:new THREE.PerspectiveCamera(58,1,.1,1600),cameraRay:new THREE.Raycaster(),lastPlayer:new THREE.Vector3(-250,5,260),entityMeshes:new Map(),chunks:new Map(),landmarkGroups:[],windMaterials:[],streamKey:'fixed',_stats:{},usePost:false});
  r.renderer={info:{reset(){},render:{calls:0,triangles:0},memory:{geometries:0,textures:0}},render(){}};r.scene.fog=new THREE.FogExp2('#aacccc',.003);r.makeLighting();r.makeSky();r.makeWater();r.hero=r.makeHumanoid(true);r.scene.add(r.hero);r.makeParticles();r.makeWeather();r.makeWildlife();r.makeEffects();r.setSettings({shake:false});
  const base={player:{x:-250,y:5,z:260,yaw:0,hp:100,action:'idle'},time:8,weather:'clear',phase:0,location:'world',dungeon:null,cave:null,entities:[]};
  r.update(base,.016);assert.equal(r.world.visible,true);
  const dungeon=enter(dungeons[0]);r.update({...base,location:'dungeon',dungeon,player:{...base.player,x:0,y:0,z:4}},.016);assert.equal(r.dungeonGroup.visible,true);assert.equal(r.world.visible,false);assert.ok(Math.abs(r.camera.position.x)<20&&Math.abs(r.camera.position.z)<25,'camera must use local dungeon coordinates immediately');
  const cave={id:'frame-cave',kind:'cistern',rooms:[{id:0,x:0,z:0,radius:9},{id:1,x:0,z:-22,radius:9},{id:2,x:22,z:-22,radius:9}],connections:[[0,1],[1,2]],blockedGates:[],waterLevel:2};
  r.update({...base,cave,player:{...base.player,x:0,y:0,z:0},target:'target',entities:[{id:'target',type:'prop',kind:'plate',x:1,y:0,z:0}]},.016);assert.equal(r.caveGroup.visible,true);assert.equal(r.dungeonGroup.visible,false);assert.equal(r.targetRing.position.y,.12,'a local target at y=0 must stay at floor level');
  r.update(base,.016);assert.equal(r.world.visible,true);assert.equal(r.caveGroup.visible,false);assert.ok(r.camera.position.toArray().every(Number.isFinite));assert.ok(r.camera.position.x<-200&&r.camera.position.z>200,'returning camera must use world coordinates immediately');release(r.scene);release(r.world);release(r.dungeonGroup);release(r.caveGroup);
});

test('spawn decoration stays out of the near-camera frustum and structural ray blockers exclude cloth',()=>{
  const r=fixture();r.makeLandmarks();const home=r.landmarkGroups.find(g=>Math.hypot(g.position.x+250,g.position.z-260)<1);assert.ok(home);r.batchStatic(home);r.world.updateMatrixWorld(true);
  const banners=r.dynamic.filter(d=>d.kind==='banner'&&r.belongsTo(d.o,home));assert.ok(banners.length>0);
  for(const {o} of banners){assert.ok(Math.abs(o.position.x)>=10,'cloth must not straddle the main spawn street');assert.ok(!r.cameraSolids.includes(o),'decorative cloth is not solid camera collision');}
  assert.ok(r.cameraSolids.every(h=>h.visible===false&&h.userData.cameraHull),'camera hulls must remain invisible and separate from decorative batches');
  // Retain the actual old failing geometry. Its central camera ray can narrowly
  // miss the bottom edge while its upper-frustum coverage still hides the vista.
  for(const aspect of [662/893,1440/900]){const camera=new THREE.PerspectiveCamera(58,aspect,.15,1600);camera.position.set(0,2.1+Math.sin(.11)*10.5,Math.cos(.11)*10.5);camera.lookAt(0,1.6,0);camera.updateMatrixWorld(true);const corners=[];for(const x of [-1.1,1.1])for(const y of [3.2,4.8])for(const z of [9.97,10.03])corners.push(new THREE.Vector3(x,y,z).project(camera));const xs=corners.map(v=>v.x),ys=corners.map(v=>v.y);assert.ok(Math.max(...xs)-Math.min(...xs)>2,'historical banner spans the viewport');assert.ok(Math.max(...ys)>1&&Math.min(...ys)<.3,'historical banner hides the upper frame');}
  release(r.world);
});

test('coarse terrain is absent under loaded fine cells and restored when those cells unload',()=>{
  const g=new THREE.PlaneGeometry(128,128,16,16);g.rotateX(-Math.PI/2);const count=g.index.count,loaded=new Map([['-1,-1',true],['0,0',true]]);const result=maskDistantTerrain(g,loaded);assert.ok(result.visibleTriangles<result.originalTriangles);const p=g.attributes.position,a=g.index.array;for(let i=0;i<a.length;i+=3){const x=(p.getX(a[i])+p.getX(a[i+1])+p.getX(a[i+2]))/3,z=(p.getZ(a[i])+p.getZ(a[i+1])+p.getZ(a[i+2]))/3;assert.ok(!loaded.has(`${Math.floor(x/64)},${Math.floor(z/64)}`),'coarse terrain intersects a loaded fine cell');}maskDistantTerrain(g,new Map());assert.equal(g.index.count,count);g.dispose();
});

test('terrain-aware upward orbit retains useful elevation and stays above the actual ground',()=>{
  const player={x:0,y:0,z:0},flat=()=>0,normal=solveCameraOrbit(player,0,.11,10.5,flat),up=solveCameraOrbit(player,0,-1.1,10.5,flat);assert.ok(Math.abs(normal.radius-10.5)<.001);assert.ok(up.radius<normal.radius);assert.ok(up.position.y>=.32);const elevation=Math.atan2(up.look.y-up.position.y,Math.hypot(up.look.x-up.position.x,up.look.z-up.position.z));assert.ok(elevation>.75,'upward inspection must provide more than43 degrees of usable aim');assert.ok(up.position.toArray().every(Number.isFinite));
});

test('curved grass, distinct equipment, cart and lasting consequence props have real geometry',()=>{
  const r=fixture(),tuft=createTuftGeometry();assert.ok(tuft.attributes.position.count>20);assert.ok(tuft.index.count>30);tuft.dispose();const hero=r.makeHumanoid(true);r.makeHeroEquipment(hero);for(const weapon of ['sabre','spear','hammer']){r.animateHumanoid(hero,{weapon,action:'idle'},.016,1,true);for(const [name,form]of Object.entries(hero.userData.weaponForms))assert.equal(form.visible,name===weapon);finiteBounds(hero.userData.weaponForms[weapon],weapon);}for(let i=0;i<30;i++)r.animateHumanoid(hero,{weapon:'sabre',action:'swim',swimming:true},.016,i*.016,true);assert.ok(hero.userData.body.rotation.x>.9);assert.equal(hero.userData.staff.visible,false);r.animateHumanoid(hero,{action:'glide'},.016,1,true);assert.equal(hero.userData.gliderGroup.visible,true);release(hero);
  const cart=r.makeEntity({id:'cart-fixture',type:'prop',kind:'cart'});assert.ok(finiteBounds(cart,'caravan').y>2);assert.ok(cart.userData.cargo);const hind=r.makeAnimal('wildlife',{species:'lantern-hind'});assert.ok(hind.userData.lantern);finiteBounds(hind,'lantern hind');release(hind);for(const kind of ['sapling','beacon']){const prop=r.makeEntity({id:kind,type:'prop',kind});finiteBounds(prop,kind);assert.ok(kind==='sapling'?prop.userData.fruit:prop.userData.flame);}release(r.scene);
});

test('reapplying the active graphics preset preserves streamed cells and render buffers',()=>{
  const r=fixture(),priorWindow=globalThis.window;let allocations=0,resizes=0;globalThis.window={devicePixelRatio:1};r.makeLighting();r.renderer={setPixelRatio(){allocations++;},shadowMap:{}};r.resize=()=>resizes++;try{r.setQuality('medium');const chunk=new THREE.Group();r.chunks.set('0,0',chunk);r.setQuality('medium');assert.equal(r.chunks.get('0,0'),chunk);assert.equal(allocations,1);assert.equal(resizes,1);}finally{if(priorWindow===undefined)delete globalThis.window;else globalThis.window=priorWindow;}
});

test('roads follow the exact active triangulated surface and refresh when streaming changes its LOD',()=>{
  assert.equal(sampleGridHeight(2,2,0,0,8,(x,z)=>x*x+z*z),32,'coarse planar interpolation differs from analytic curved ground');assert.equal(sampleGridHeight(2,2,0,0,1,(x,z)=>x*x+z*z),8);
  const r=fixture(),material=new THREE.MeshBasicMaterial();material.userData.roadSurface=true;r.paths=new THREE.Group();const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute([-220.9,0,146.8,-220.4,0,146.8,-220.9,0,147.3],3));r.paths.add(new THREE.Mesh(geometry,material));
  const p=geometry.attributes.position,x=p.getX(0),z=p.getZ(0),key=`${Math.floor(x/64)},${Math.floor(z/64)}`;r.updateRoadHeights();const far=p.getY(0),expectedFar=sampleGridHeight(x,z,-560,-560,8,heightAt)-.025+.12;assert.ok(Math.abs(far-expectedFar)<.0001);
  r.chunks.set(key,new THREE.Group());r.updateRoadHeights();const fine=p.getY(0),expectedFine=sampleGridHeight(x,z,Math.floor(x/64)*64,Math.floor(z/64)*64,64/56,heightAt)+.12;assert.ok(Math.abs(fine-expectedFine)<.0001);assert.ok(Math.abs(fine-far)>.01,'the regression fixture must expose coarse/fine height divergence');r.chunks.clear();r.updateRoadHeights();assert.ok(Math.abs(p.getY(0)-far)<.0001,'unloading restores the coarse road surface');release(r.paths);material.dispose();
});
