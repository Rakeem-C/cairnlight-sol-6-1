import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {createTuftGeometry,createCanopyGeometry,createTerrainMaterial,createAtmosphereMaterial,maskDistantTerrain,sampleGridHeight} from './terrain-detail.js';
import {createEquipmentForms,createCargoCart,addLanternHindDetails,createConsequenceProp} from './equipment-models.js';
import {solveCameraOrbit} from './camera-orbit.js';
import {CARAVAN_ROUTE} from './world-events.js';
import { heightAt, regions, landmarks, dungeons } from './content.js';

const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
const dummy = new THREE.Object3D();
const up = new THREE.Vector3(0, 1, 0);
const rng = (seed) => { let s = seed | 0; return () => { s = Math.imul(1664525, s) + 1013904223 | 0; return (s >>> 0) / 4294967296; }; };
const color = (hex) => new THREE.Color(hex);
const dist = (a,b,x,z) => Math.hypot(a-x,b-z);

function surfaceTexture(kind, size=256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d'); const r=rng(kind==='stone'?42:kind==='copper'?184:971);
  const palette = {stone:['#a99a7d','#b9aa8c','#8e8874'],copper:['#487c77','#5a9083','#ad8051'],cloth:['#d4c9a9','#ddd6b9','#aba68c'],earth:['#687445','#8b8a54','#4a6742'],bark:['#66584a','#80735a','#3c453c']}[kind] || ['#aaa','#ccc','#888'];
  ctx.fillStyle=palette[0];ctx.fillRect(0,0,size,size);
  for(let i=0;i<size*size/3;i++){ctx.globalAlpha=.05+r()*.18;ctx.fillStyle=palette[(r()*3)|0];ctx.fillRect(r()*size,r()*size,1+r()*7,1+r()*3);}
  ctx.globalAlpha=.12;ctx.strokeStyle='#302d29';ctx.lineWidth=1;
  if(kind==='stone')for(let y=0;y<size;y+=48){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(size,y+2);ctx.stroke();for(let x=(y%96?0:32);x<size;x+=65){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+3,y+48);ctx.stroke();}}
  if(kind==='cloth')for(let i=0;i<size;i+=3){ctx.fillStyle='#f4ecd6';ctx.fillRect(i,0,1,size);ctx.fillRect(0,i,size,1);}
  if(kind==='copper')for(let i=0;i<100;i++){ctx.globalAlpha=.12;ctx.fillStyle='#d3aa68';ctx.beginPath();ctx.ellipse(r()*size,r()*size,r()*10,r()*20,0,0,TAU);ctx.fill();}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}

function mesh(g,m,x=0,y=0,z=0,parent) { const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent?.add(o);return o; }
function box(w,h,d,m,x,y,z,p){return mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);}
function sphere(rx,ry,rz,m,x,y,z,p,detail=16){const o=mesh(new THREE.SphereGeometry(1,detail,Math.max(8,detail/2)),m,x,y,z,p);o.scale.set(rx,ry,rz);return o;}
function cyl(rt,rb,h,m,x,y,z,p,n=12){return mesh(new THREE.CylinderGeometry(rt,rb,h,n),m,x,y,z,p);}
function torus(r,t,m,x,y,z,p,arc=TAU){return mesh(new THREE.TorusGeometry(r,t,8,48,arc),m,x,y,z,p);}
function limb(a,b,r,m,p,r2=r){const d=new THREE.Vector3().subVectors(b,a);const o=cyl(r2,r,d.length(),m,0,0,0,p,10);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(up,d.normalize());return o;}

export class GameRenderer {
  constructor(canvas, options={}) {
    this.canvas=canvas;this.options=options;this.clock=0;this.phase=0;this.cameraYaw=0;this.cameraPitch=.11;this.distance=10.5;this.quality='high';this.entityMeshes=new Map();this.chunks=new Map();this.materials=[];this.dynamic=[];this.cameraSolids=[];this.elapsed=0;this.frame=0;this.lastPlayer=new THREE.Vector3(-250,0,260);this._stats={};
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.12;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.info.autoReset=false;
    this.scene=new THREE.Scene();this.scene.background=color('#acb8ac');this.scene.fog=new THREE.FogExp2('#b8c4b4',.0026);
    this.camera=new THREE.PerspectiveCamera(58,1,.15,1600);this.camera.position.set(-250,15,278);this.camera.lookAt(-250,8,250);
    this.world=new THREE.Group();this.scene.add(this.world);this.dungeonGroup=new THREE.Group();this.scene.add(this.dungeonGroup);this.dungeonGroup.visible=false;this.caveGroup=new THREE.Group();this.scene.add(this.caveGroup);this.caveGroup.visible=false;
    this.makeMaterials();this.makeLighting();this.makeSky();this.makeWater();this.makeDistantWorld();this.makeLandmarks();
    for(const g of this.landmarkGroups)this.batchStatic(g);
    this.batchStatic(this.horizonEngine);this.makePaths();this.cameraRay=new THREE.Raycaster();
    this.hero=this.makeHumanoid(true);this.makeHeroEquipment(this.hero);this.scene.add(this.hero);this.makeParticles();this.makeWeather();this.makeWildlife();this.makeEffects();this.setSettings(options.settings||{});
    this.composer=new EffectComposer(this.renderer);this.composer.addPass(new RenderPass(this.scene,this.camera));this.bloom=new UnrealBloomPass(new THREE.Vector2(800,600),.23,.65,1.1);this.composer.addPass(this.bloom);this.composer.addPass(new OutputPass());
    this.setQuality(options.quality||'high');this.resize();this.stream(-250,260,true);
  }
  mat(c,extra={}){const m=new THREE.MeshStandardMaterial({color:c,roughness:.9,...extra});this.materials.push(m);return m;}
  makeMaterials(){
    this.tex={stone:surfaceTexture('stone'),copper:surfaceTexture('copper'),cloth:surfaceTexture('cloth'),earth:surfaceTexture('earth'),bark:surfaceTexture('bark')};
    this.m={stone:this.mat('#c6bea0',{map:this.tex.stone,bumpMap:this.tex.stone,bumpScale:.12}),stoneDark:this.mat('#6c796f',{map:this.tex.stone}),copper:this.mat('#70a196',{map:this.tex.copper,metalness:.62,roughness:.5}),gold:this.mat('#d8b775',{metalness:.72,roughness:.35}),wood:this.mat('#665849',{map:this.tex.bark}),cloth:this.mat('#e3d9bb',{map:this.tex.cloth,side:THREE.DoubleSide}),teal:this.mat('#236b71',{map:this.tex.cloth,side:THREE.DoubleSide}),skin:this.mat('#ad7258'),hair:this.mat('#242e30'),boot:this.mat('#3f4641'),dark:this.mat('#253d3b'),leaf:this.mat('#68875b',{side:THREE.DoubleSide}),leafGold:this.mat('#baa66c',{side:THREE.DoubleSide}),leafDark:this.mat('#3c6758',{side:THREE.DoubleSide}),grass:this.mat('#81935e',{side:THREE.DoubleSide}),glow:this.mat('#b8e1c6',{emissive:'#6fc6ad',emissiveIntensity:1.5}),fire:this.mat('#ffc882',{emissive:'#ff7c38',emissiveIntensity:2}),ice:this.mat('#9dd7e6',{metalness:.3,roughness:.2,transparent:true,opacity:.75}),violet:this.mat('#a0a1c8',{emissive:'#585184',emissiveIntensity:.7})};
    this.m.leaf.color.set('#609a53');this.m.leafGold.color.set('#b9aa5c');this.m.leafDark.color.set('#42765c');this.m.grass.color.set('#8ca962');this.m.stone.color.set('#dad1b5');this.m.dark.color.set('#3e5a57');this.m.hair.color.set('#343b3c');this.m.leaf.roughness=.7;this.m.leafGold.roughness=.74;
    this.windMaterials=[this.m.leaf,this.m.leafGold,this.m.leafDark,this.m.grass];
    for(const m of this.windMaterials){m.emissive=m.color.clone();m.emissiveIntensity=m===this.m.grass?.22:.13;}
    for(const m of this.windMaterials){m.onBeforeCompile=(s)=>{s.uniforms.windTime={value:0};m.userData.shader=s;s.vertexShader='uniform float windTime;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vec4 wp=vec4(position,1.0);\n #ifdef USE_INSTANCING\n wp=instanceMatrix*wp;\n #endif\n transformed.x += sin(windTime*1.25+wp.x*.09+wp.z*.1)*.12*max(position.y,0.0); transformed.z+=cos(windTime+wp.x*.07)*.07*max(position.y,0.0);');};}
    const grassCompile=this.m.grass.onBeforeCompile;this.m.grass.onBeforeCompile=s=>{grassCompile(s);s.vertexShader=s.vertexShader.replace('transformed.x +=','float grassFade=1.0-smoothstep(28.0,65.0,distance((modelMatrix*wp).xyz,cameraPosition)); transformed.y *= grassFade; transformed.x +=');};
  }
  makeLighting(){
    this.hemi=new THREE.HemisphereLight('#d9e5d7','#35423c',2.1);this.scene.add(this.hemi);
    this.sun=new THREE.DirectionalLight('#ffe3ad',3.5);this.sun.position.set(-130,160,-80);this.sun.castShadow=true;this.sun.shadow.mapSize.set(2048,2048);Object.assign(this.sun.shadow.camera,{left:-65,right:65,top:65,bottom:-65,near:1,far:400});this.sun.shadow.bias=-.00025;this.sun.shadow.normalBias=.07;this.scene.add(this.sun,this.sun.target);
    this.rim=new THREE.DirectionalLight('#7ebcc5',.65);this.rim.position.set(120,60,100);this.scene.add(this.rim);
    this.heroLight=new THREE.PointLight('#aee1cb',.4,12);this.scene.add(this.heroLight);
  }
  makeSky(){
    const geo=new THREE.SphereGeometry(1200,48,24);
    this.skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{time:{value:0},sunDir:{value:new THREE.Vector3(-.5,.22,-.7)},night:{value:0},storm:{value:0}},vertexShader:'varying vec3 vWorld; void main(){vWorld=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`precision highp float;varying vec3 vWorld;uniform float time,night,storm;uniform vec3 sunDir;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}float fbm(vec2 p){float a=.5,v=0.;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+9.4;a*=.5;}return v;}
      void main(){vec3 d=normalize(vWorld);float h=max(d.y,0.);vec3 horizon=mix(vec3(.89,.77,.57),vec3(.56,.71,.73),smoothstep(0.,.6,h));vec3 c=mix(horizon,vec3(.19,.39,.49),pow(h,.7));float sun=max(dot(d,normalize(sunDir)),0.);c+=vec3(1.,.64,.27)*pow(sun,25.)*.35;c+=vec3(1.,.92,.68)*pow(sun,2400.)*2.;vec2 uv=d.xz/max(d.y+.14,.08)*1.6;float clouds=fbm(uv+vec2(time*.004,0.));float cloud=smoothstep(.46,.69,clouds)*smoothstep(.01,.3,d.y);c=mix(c,mix(vec3(.88,.83,.69),vec3(.52,.57,.56),storm),cloud*.75);c=mix(c,vec3(.025,.047,.095)+c*.09,night);float stars=step(.9975,hash(floor(d.xz/(d.y+.4)*750.)))*night*smoothstep(.05,.3,d.y);c+=stars*.8;c=mix(c,vec3(.23,.3,.32),storm*.55);gl_FragColor=vec4(c,1.);}`});
    this.skyMat.dispose();this.skyMat=createAtmosphereMaterial();this.sky=new THREE.Mesh(geo,this.skyMat);this.sky.frustumCulled=false;this.scene.add(this.sky);
    const sunMat=new THREE.MeshBasicMaterial({color:'#ffe6b8',transparent:true,opacity:.8,depthWrite:false});this.sunDisc=mesh(new THREE.SphereGeometry(8,24,16),sunMat,-400,120,-600,this.world);this.sunDisc.castShadow=false;
  }
  makeWater(){
    this.waterMaterial=new THREE.ShaderMaterial({transparent:true,uniforms:{time:{value:0},sun:{value:new THREE.Vector3(-.5,.4,-.6)},night:{value:0}},vertexShader:`varying vec3 vWorld;uniform float time;void main(){vec3 p=position;p.z+=sin(p.x*.04+time)*.12+cos(p.y*.035-time*.75)*.12;vec4 wp=modelMatrix*vec4(p,1.);vWorld=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}`,fragmentShader:`precision highp float;varying vec3 vWorld;uniform float time,night;uniform vec3 sun;void main(){vec3 v=normalize(cameraPosition-vWorld);float n=sin(vWorld.x*.23+time*1.4)*cos(vWorld.z*.16-time)*.5+sin(vWorld.x*.73+vWorld.z*.5+time)*.15;vec3 normal=normalize(vec3(n*.13,1.,cos(vWorld.x*.17+vWorld.z*.2+time)*.09));float f=pow(1.-max(dot(v,normal),0.),3.);vec3 c=mix(vec3(.10,.32,.32),vec3(.66,.71,.59),f);float s=pow(max(dot(reflect(-normalize(sun),normal),v),0.),95.);c+=vec3(1.,.68,.33)*s*2.;float ripple=pow(max(0.,sin(vWorld.x*.8+vWorld.z*.4+time*2.)),18.);c+=ripple*.05;c*=1.-night*.7;gl_FragColor=vec4(c,.91);}`});
    this.water=new THREE.Mesh(new THREE.PlaneGeometry(1450,1450,90,90),this.waterMaterial);this.water.rotation.x=-Math.PI/2;this.water.position.y=-2.8;this.water.receiveShadow=true;this.world.add(this.water);
  }
  terrainMaterial(){
    return createTerrainMaterial(this.tex.earth);
  }
  terrainPatch(cx,cz,size,segments){
    const g=new THREE.PlaneGeometry(size,size,segments,segments);g.rotateX(-Math.PI/2);const p=g.attributes.position;const cs=[];const a=color('#416e44'),b=color('#78964f'),rock=color('#8d968c'),snow=color('#d5d9cb');
    for(let i=0;i<p.count;i++){const x=p.getX(i)+cx,z=p.getZ(i)+cz,h=heightAt(x,z,this.phase||0);p.setXYZ(i,x,h,z);let col=a.clone();const grass=(Math.sin(x*.019)+Math.cos(z*.022))*.22+.45;col.lerp(b,clamp(grass,0,.7));const region=regions.reduce((best,v)=>dist(v.x,v.z,x,z)<dist(best.x,best.z,x,z)?v:best,regions[0]);if(region.id==='sere'||region.id==='kiln')col.lerp(color(region.color),.7);if(region.id==='fen')col.lerp(color('#407f75'),.5);if(region.id==='engine')col.lerp(color('#627a78'),.5);if(h>35)col.lerp(rock,clamp((h-35)/65,0,.8));if(h>91)col.lerp(snow,clamp((h-91)/35,0,1));if(region.id==='rime')col.lerp(snow,clamp((h-20)/60,0,.8));if(h<0)col.lerp(color('#777d65'),.6);const jitter=Math.sin(x*.8+z*.3)*.025;col.offsetHSL(0,0,jitter);cs.push(col.r,col.g,col.b);}
    g.setAttribute('color',new THREE.Float32BufferAttribute(cs,3));g.computeVertexNormals();return g;
  }
  makeDistantWorld(){
    this.terrainMat=this.terrainMaterial();this.distantTerrain=new THREE.Mesh(this.terrainPatch(0,0,1120,140),this.terrainMat);this.distantTerrain.position.y=-.025;this.distantTerrain.receiveShadow=true;this.world.add(this.distantTerrain);
    const r=rng(11);this.mountains=new THREE.Group();this.world.add(this.mountains);
    for(let i=0;i<42;i++){const theta=i/42*TAU;const x=Math.sin(theta)*(600+r()*180),z=Math.cos(theta)*(600+r()*180);const h=70+r()*190;const g=new THREE.ConeGeometry(70+r()*100,h,7,4);const p=g.attributes.position;for(let k=0;k<p.count;k++)p.setX(k,p.getX(k)+(r()-.5)*17);g.computeVertexNormals();const o=mesh(g,this.m.stoneDark,x,h*.35-15,z,this.mountains);o.rotation.y=r()*TAU;}
  }
  stream(x,z,force=false){
    const cell=64,cx=Math.floor(x/cell),cz=Math.floor(z/cell);if(!force&&this.streamKey===`${cx},${cz}`)return;this.streamKey=`${cx},${cz}`;
    const radius=this.quality==='low'?1:2;const wanted=new Set();
    for(let a=-radius;a<=radius;a++)for(let b=-radius;b<=radius;b++){if(a*a+b*b>radius*radius+1)continue;const ix=cx+a,iz=cz+b,key=`${ix},${iz}`;wanted.add(key);if(!this.chunks.has(key)){const group=this.makeChunk(ix,iz);this.chunks.set(key,group);this.world.add(group);}}
    for(const [key,g]of this.chunks)if(!wanted.has(key)){this.world.remove(g);g.traverse(o=>{if(o.geometry)o.geometry.dispose();});this.chunks.delete(key);}maskDistantTerrain(this.distantTerrain.geometry,this.chunks);this.updateRoadHeights();
  }
  makeChunk(ix,iz){
    const g=new THREE.Group(),r=rng(ix*107+iz*7919+60001),x0=ix*64,z0=iz*64;g.name=`cell:${ix},${iz}`;
    const region=regions.reduce((best,v)=>dist(v.x,v.z,x0+32,z0+32)<dist(best.x,best.z,x0+32,z0+32)?v:best,regions[0]);const alpine=region.id==='rime',desert=region.id==='sere',wetland=region.id==='fen';
    const segments={low:24,medium:40,high:56,ultra:80}[this.quality]||40;const t=new THREE.Mesh(this.terrainPatch(x0+32,z0+32,64,segments),this.terrainMat);t.receiveShadow=true;g.add(t);
    const grasses=[],ferns=[],trunks=[],crowns=[],rocks=[],flowers=[];
    const density=({low:180,medium:480,high:850,ultra:1400}[this.quality]||480)*(desert?.24:1);
    const nearLandmark=(x,z)=>Math.abs(x+250)<9&&z<285&&z>180||landmarks.some(l=>dist(x,z,l.x,l.z)<(l.type==='village'||l.type==='settlement'?15:6));
    for(let i=0;i<density;i++){const x=x0+r()*64,z=z0+r()*64,y=heightAt(x,z,this.phase||0);if(y<-2||y>100||nearLandmark(x,z))continue;grasses.push({x,y,z,s:.45+r()*.8,rot:r()*TAU});if(i%18===0)flowers.push({x,y:y+.35,z,s:.2+r()*.25,rot:0});}
    for(let i=0;i<(desert?6:region.id==='orchard'?24:15);i++){const x=x0+r()*64,z=z0+r()*64,y=heightAt(x,z,this.phase||0);if(y<-1||y>110||nearLandmark(x,z)||Math.hypot(x+250,z-260)<9)continue;const s=desert?1.3+r()*1.8:2+r()*4;trunks.push({x,y:y+s*.6,z,s,rot:r()*TAU});if(!desert)crowns.push({x,y:y+s*1.3,z,s,rot:r()*TAU});if(i%3===0)ferns.push({x:x+2,y,z:z+2,s:1.4,rot:r()*TAU});}
    for(let i=0;i<10;i++){const x=x0+r()*64,z=z0+r()*64,y=heightAt(x,z,this.phase||0);if(y<-3||nearLandmark(x,z))continue;rocks.push({x,y:y+.2,z,s:.5+r()*1.8,rot:r()*TAU});}
    const blade=createTuftGeometry(this.quality==='low'?3:4);
    this.instances(g,blade,this.m.grass,grasses,1,1,1);
    const barkGeos=[];for(let i=0;i<5;i++){const branch=new THREE.CylinderGeometry(i? .035:.1,i?.065:.17,i?.75:1.5,7);if(i){branch.rotateZ((i%2?1:-1)*.65);branch.rotateY(i*1.9);branch.translate(Math.sin(i*1.9)*.2,.3+(i%2)*.2,Math.cos(i*1.9)*.2);}barkGeos.push(branch);}const treeBark=mergeGeometries(barkGeos);barkGeos.forEach(g=>g.dispose());
    this.instances(g,treeBark,desert?this.m.leafDark:region.id==='orchard'?this.m.stone:this.m.wood,trunks,.8,1,.8,true);
    const canopy=createCanopyGeometry(alpine);
    this.instances(g,canopy,alpine?this.m.leafDark:wetland?this.m.leafDark:ix%3===0?this.m.leafGold:this.m.leaf,crowns,1.0,.7,.85,true);
    this.instances(g,new THREE.IcosahedronGeometry(1,0),this.m.stone,rocks,1,.65,.75,true);
    this.instances(g,new THREE.SphereGeometry(1,5,4),ix%2?this.m.leafGold:this.m.violet,flowers,.35,.12,.35);
    const fernGeo=new THREE.ConeGeometry(1,1,7,1,true);this.instances(g,fernGeo,this.m.leafDark,ferns,1,1,1);
    return g;
  }
  instances(g,geo,m,arr,sx=1,sy=1,sz=1,shadow=false){if(!arr.length){geo.dispose();return;}const im=new THREE.InstancedMesh(geo,m,arr.length);arr.forEach((a,i)=>{dummy.position.set(a.x,a.y,a.z);dummy.rotation.set(0,a.rot||0,0);dummy.scale.set(a.s*sx,a.s*sy,a.s*sz);dummy.updateMatrix();im.setMatrixAt(i,dummy.matrix);if(m===this.m.leaf||m===this.m.grass){const c=color('#ffffff');c.offsetHSL((i%7)*.006,0,(i%9)*.012-.05);im.setColorAt(i,c);}});im.castShadow=shadow;im.receiveShadow=true;im.computeBoundingSphere();g.add(im);}
  batchStatic(group,preserved=[]){
    group.updateMatrixWorld(true);const inv=group.matrixWorld.clone().invert(),dynamic=new Set([...this.dynamic.map(x=>x.o),...preserved]),batches=new Map(),remove=[];
    group.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||o.userData.cameraHull||Array.isArray(o.material)||dynamic.has(o))return;let a=o.parent;while(a&&a!==group){if(dynamic.has(a))return;a=a.parent;}const geom=o.geometry.clone();geom.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld));if(!geom.index){const count=geom.attributes.position.count;geom.setIndex(Array.from({length:count},(_,i)=>i));}if(!batches.has(o.material))batches.set(o.material,[]);batches.get(o.material).push(geom);remove.push(o);});
    for(const [material,geos]of batches){const merged=mergeGeometries(geos,false);if(merged){const o=new THREE.Mesh(merged,material);o.castShadow=true;o.receiveShadow=true;group.add(o);}geos.forEach(g=>g.dispose());}
    for(const o of remove){o.removeFromParent();o.geometry.dispose();}
  }
  cameraSolid(o){const hull=new THREE.Mesh(o.geometry.clone(),o.material);hull.position.copy(o.position);hull.quaternion.copy(o.quaternion);hull.scale.copy(o.scale);hull.visible=false;hull.userData.cameraHull=true;o.parent.add(hull);(this.cameraSolids??=[]).push(hull);return o;}
  belongsTo(o,root){for(let p=o;p;p=p.parent)if(p===root)return true;return false;}
  forgetCameraSolids(root){this.cameraSolids=(this.cameraSolids||[]).filter(o=>!this.belongsTo(o,root));}
  stoneColumn(p,x,z,h=8,r=1){
    cyl(r*1.35,r*1.45,.45,this.m.stone,x,.22,z,p);this.cameraSolid(cyl(r*.95,r*1.1,h,this.m.stone,x,h/2+.45,z,p,12));cyl(r*1.35,r*1.1,.5,this.m.stone,x,h+.45,z,p);cyl(r*1.25,r*1.25,.16,this.m.copper,x,h*.62,z,p);
    for(let i=0;i<5;i++){const y=1.5+i*(h-1.5)/5;const o=torus(r*1.05,.035,this.m.stoneDark,x,y,z,p);o.rotation.x=Math.PI/2;}
  }
  makePaths(){
    if(this.paths){this.paths.removeFromParent();this.paths.traverse(o=>o.geometry?.dispose());}const g=new THREE.Group();this.paths=g;this.world.add(g);const material=this.mat('#c0b088',{roughness:1,map:this.tex.stone,bumpMap:this.tex.stone,bumpScale:.04});material.userData.roadSurface=true;
    const routes=[[[ -250,295],[-250,260],[-250,220],[-240,190],[-220,145]],[[-250,260],[-215,260],[-180,250],[-145,240],[-110,240]],CARAVAN_ROUTE.map(p=>[p.x,p.z])];
    for(const [routeIndex,route] of routes.entries()){const points=route.map(([x,z])=>new THREE.Vector3(x,0,z));const curve=routeIndex===2?new THREE.CurvePath():new THREE.CatmullRomCurve3(points);if(routeIndex===2)for(let i=1;i<points.length;i++)curve.add(new THREE.LineCurve3(points[i-1],points[i]));const p=[],uv=[],indices=[];const n=routeIndex===2?420:240;for(let i=0;i<=n;i++){const t=i/n,c=curve.getPoint(t),tan=curve.getTangent(t),width=2.6+Math.sin(t*40)*.25;for(const side of [-1,1]){const x=c.x+tan.z*width*side,z=c.z-tan.x*width*side;p.push(x,heightAt(x,z)+.2,z);uv.push(side>0?1:0,t*30);}if(i<n){const j=i*2;indices.push(j,j+2,j+1,j+1,j+2,j+3);}}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();const m=new THREE.Mesh(geo,material);m.receiveShadow=true;g.add(m);}
    // Low copper-root railings and lavender beds frame a clear road out of home.
    for(const side of [-1,1])for(let i=0;i<10;i++){const x=-250+side*8.5,z=279-i*5,y=heightAt(x,z);cyl(.07,.1,1.1,this.m.wood,x,y+.55,z,g,7);sphere(.13,.13,.13,this.m.copper,x,y+1.15,z,g,8);if(i<9)limb(new THREE.Vector3(x,y+.85,z),new THREE.Vector3(x,heightAt(x,z-5)+.85,z-5),.035,this.m.copper,g);for(let j=0;j<3;j++){const fx=x+side*(1+j*.4),fz=z-1+j*.6,fy=heightAt(fx,fz);cyl(.014,.02,.6,this.m.leafDark,fx,fy+.3,fz,g,5);sphere(.1,.16,.1,this.m.violet,fx,fy+.65,fz,g,8);}}
    this.batchStatic(g);
  }
  renderedTerrainHeight(x,z){const ix=Math.floor(x/64),iz=Math.floor(z/64),fine=this.chunks.has(`${ix},${iz}`),segments={low:24,medium:40,high:56,ultra:80}[this.quality]||40;return sampleGridHeight(x,z,fine?ix*64:-560,fine?iz*64:-560,fine?64/segments:8,(a,b)=>heightAt(a,b,this.phase||0))+(fine?0:-.025);}
  updateRoadHeights(){this.paths?.traverse(o=>{if(!o.geometry||!o.material?.userData.roadSurface)return;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,this.renderedTerrainHeight(p.getX(i),p.getZ(i))+.12);p.needsUpdate=true;o.geometry.computeVertexNormals();o.geometry.computeBoundingSphere();});}
  arch(p,w=9,h=12,depth=1.7){
    this.stoneColumn(p,-w/2,0,h-w/2,.8);this.stoneColumn(p,w/2,0,h-w/2,.8);
    const a=torus(w/2,.85,this.m.stone,0,h-w/2,0,p,Math.PI);a.rotation.z=0;a.scale.z=depth/1.7;
    const trim=torus(w/2,.14,this.m.copper,0,h-w/2,depth*.51,p,Math.PI);
    for(let i=0;i<=10;i++){const theta=i/10*Math.PI;const s=box(.18,.7,depth+.15,this.m.stoneDark,Math.cos(theta)*w/2,h-w/2+Math.sin(theta)*w/2,0,p);s.rotation.z=theta-Math.PI/2;}
  }
  bell(p,x,y,z,s=1){
    const profile=[new THREE.Vector2(.2,0),new THREE.Vector2(1.85,0),new THREE.Vector2(1.8,.2),new THREE.Vector2(1.3,.7),new THREE.Vector2(.95,2.6),new THREE.Vector2(.45,3.2),new THREE.Vector2(.1,3.25)];const b=mesh(new THREE.LatheGeometry(profile,32),this.m.copper,x,y,z,p);b.scale.setScalar(s);
    for(const t of [0,.3,2.3]){const ring=torus(t>2?1:.0+1.75,.055,this.m.gold,x,y+t*s,z,p);ring.rotation.x=Math.PI/2;ring.scale.setScalar(s);}
    sphere(.17*s,.42*s,.17*s,this.m.gold,x,y+.1*s,z,p);cyl(.08,.08,4*s,this.m.dark,x,y+5*s,z,p);
    const em=torus(1.2*s,.035*s,this.m.glow,x,y-.2*s,z,p);em.rotation.x=Math.PI/2;
  }
  makeHouse(p,r,scale=1){
    const h=new THREE.Group();p.add(h);h.scale.setScalar(scale);const w=3+r()*1.5;
    cyl(w,w+.25,.5,this.m.stone,0,.25,0,h,10);this.cameraSolid(cyl(w*.95,w,4.1,this.m.stone,0,2.5,0,h,10));
    const roof=cyl(.2,w*1.35,2.5,this.m.copper,0,5.7,0,h,10);roof.rotation.y=Math.PI/10;this.cameraSolid(roof);
    cyl(.13,.16,1.5,this.m.gold,0,7.5,0,h);sphere(.25,.25,.25,this.m.glow,0,8.25,0,h);
    for(let i=0;i<10;i++){const a=i/10*TAU;limb(new THREE.Vector3(Math.sin(a)*w*1.35,4.45,Math.cos(a)*w*1.35),new THREE.Vector3(0,7,0),.055,this.m.gold,h);}
    for(let i=0;i<4;i++){const a=i*Math.PI/2;const frame=new THREE.Group();frame.position.set(Math.sin(a)*w,2.5,Math.cos(a)*w);frame.rotation.y=a;box(.9,1.6,.16,this.m.wood,0,0,0,frame);box(.65,1.3,.18,this.m.fire,0,0,.03,frame);box(.06,1.35,.22,this.m.dark,0,0,.06,frame);box(.7,.06,.22,this.m.dark,0,0,.06,frame);h.add(frame);}
    const door=new THREE.Group();door.position.set(0,1.45,w+.05);box(1.4,2.5,.2,this.m.wood,0,0,0,door);const a=torus(.7,.12,this.m.copper,0,1.25,0,door,Math.PI);a.scale.y=.7;sphere(.08,.08,.08,this.m.gold,.4,0,.2,door);h.add(door);
    for(let i=0;i<3;i++)box(1.7+i*.4,.18,1,this.m.stone,0,.4-i*.16,w+.7+i*.6,h);
    return h;
  }
  makeLandmarks(){
    this.landmarkGroups=[];
    const r=rng(831);for(const l of landmarks){if(!Number.isFinite(l.x)||!Number.isFinite(l.z))continue;const g=new THREE.Group();g.position.set(l.x,heightAt(l.x,l.z),l.z);g.name=l.name||l.id;this.world.add(g);this.landmarkGroups.push(g);const type=String(l.type||'ruin').toLowerCase();
      if(/village|settlement|town|home/.test(type)){
        const count=l.id==='home'||dist(l.x,l.z,-250,260)<30?8:5;
        for(let i=0;i<count;i++){const h=this.makeHouse(g,r,.8+r()*.3);h.position.set((i%2?1:-1)*(18+Math.floor(i/4)*5),0,(Math.floor(i/2)-1.5)*13);h.position.y=heightAt(l.x+h.position.x,l.z+h.position.z)-g.position.y;h.rotation.y=i%2?-Math.PI/2:Math.PI/2;}
        const plaza=cyl(9,9,.25,this.m.stone,0,.1,0,g,32);plaza.receiveShadow=true;
        for(let k=0;k<3;k++){const tr=torus(3+k*1.7,.04,this.m.copper,0,.25,0,g);tr.rotation.x=Math.PI/2;}
        this.bell(g,-11,3,-2,.7);for(const x of [-14.8,-7.2])this.stoneColumn(g,x,-2,8,.45);box(9,.4,1.1,this.m.wood,-11,8.5,-2,g);
        for(let i=0;i<5;i++){const side=i%2?1:-1;const o=box(1.4,1.8,.04,this.m.teal,side*12,4,(i-2)*9,g);o.rotation.y=-side*Math.PI/2;o.userData.cameraIgnore=true;this.dynamic.push({o,kind:'banner',base:o.rotation.z,seed:r()*6});}
      }else if(/dungeon|temple|engine|capital/.test(type)){
        for(let i=0;i<5;i++)box(22-i*1.4,.65,15-i*.7,this.m.stone,0,i*.65,0,g);
        const ar=new THREE.Group();ar.position.y=3;this.arch(ar,10,15,3);g.add(ar);
        for(const x of [-10,-7,7,10])this.stoneColumn(g,x,0,14,.8);
        box(24,1.4,5,this.m.stone,0,15.8,0,g);for(let i=0;i<9;i++)box(1.2,.8,5.3,this.m.copper,(i-4)*2.5,16.6,0,g);
        const ring=torus(8,.6,this.m.copper,0,23,-2,g);ring.scale.z=.6;const inner=torus(6.9,.12,this.m.gold,0,23,-2,g);this.bell(g,0,17,-2,1.25);this.dynamic.push({o:inner,kind:'ring',seed:0});
        for(let i=0;i<12;i++){const a=i/12*TAU;const s=box(.2,1.1,.3,this.m.glow,Math.cos(a)*8,23+Math.sin(a)*8,-1.4,g);s.rotation.z=a-Math.PI/2;}
      }else if(/tower|watch|spire/.test(type)){
        cyl(3.8,5,24,this.m.stone,0,12,0,g,12);for(let i=0;i<5;i++)cyl(4.2-i*.1,4.2-i*.1,.45,this.m.copper,0,2+i*5,0,g,12);const ar=new THREE.Group();ar.position.y=24;this.arch(ar,6,10);g.add(ar);this.bell(g,0,26,0,.9);
      }else if(/cave|mine|crypt/.test(type)){
        for(let i=0;i<7;i++){const a=i/6*Math.PI;const o=sphere(3.4,4.4,3.2,this.m.stoneDark,Math.cos(a)*5,Math.sin(a)*5,0,g,10);o.rotation.z=a;}
        const dark=mesh(new THREE.CircleGeometry(4.1,24),new THREE.MeshBasicMaterial({color:'#152b2b'}),0,2.2,2,g);dark.scale.y=1.3;
        for(const x of [-4,4]){this.stoneColumn(g,x,2.5,6,.45);sphere(.2,.5,.2,this.m.fire,x,4,3,g);}box(9,.5,1.5,this.m.copper,0,7,2,g);
      }else if(/bridge/.test(type)){
        for(let i=0;i<14;i++){const z=(i-7)*2;box(8,.4,1.9,this.m.wood,0,Math.sin(i/14*Math.PI)*2+1,z,g);for(const x of [-4.2,4.2]){cyl(.12,.12,2,this.m.copper,x,2+Math.sin(i/14*Math.PI)*2,z,g);}}
      }else if(/camp|farm|merchant/.test(type)){
        this.makeHouse(g,r,.65);for(let i=0;i<5;i++){box(1.1,1.1,1.1,this.m.wood,5+(i%2)*1.2,.5,Math.floor(i/2)*1.5,g);}sphere(.6,.9,.6,this.m.fire,-5,1,1,g);for(let i=0;i<6;i++){const a=i/6*TAU;sphere(.45,.3,.4,this.m.stone,Math.cos(a)*1.3-5,.2,Math.sin(a)*1.3+1,g);}
      }else if(/grove|spring|lake|waterfall/.test(type)){
        for(let i=0;i<7;i++){const a=i/7*TAU,x=Math.cos(a)*7,z=Math.sin(a)*7;cyl(.45,.85,8,this.m.wood,x,4,z,g);for(let j=0;j<3;j++)sphere(4,2,4,this.m.leafGold,x+Math.sin(j)*2,8+j,z,g,10);}
        this.bell(g,0,4,0,.75);for(let i=0;i<6;i++){const a=i/6*TAU;sphere(.4,1.2,.4,this.m.glow,Math.cos(a)*3,1,Math.sin(a)*3,g);}
      }else{
        const n=type==='ring'?6:3;for(let i=0;i<n;i++){const a=i/n*TAU;const column=new THREE.Group();column.position.set(Math.cos(a)*6,0,Math.sin(a)*6);this.stoneColumn(column,0,0,4+r()*6,.65);column.rotation.z=(r()-.5)*.16;g.add(column);}
        const a=new THREE.Group();this.arch(a,7,9);a.rotation.y=r()*TAU;g.add(a);const ring=torus(3,.3,this.m.copper,0,5,0,g);ring.rotation.x=.2;this.bell(g,0,1,0,.65);
        for(let i=0;i<8;i++){const x=(r()-.5)*16,z=(r()-.5)*16;const o=box(1+r()*2,.5+r(),1+r()*2,this.m.stone,x,.3,z,g);o.rotation.y=r()*TAU;}
      }
    }
    // The broken horizon engine is visible from the home threshold and reachable.
    const g=new THREE.Group();g.position.set(-220,heightAt(-220,145)+14,145);this.world.add(g);this.horizonEngine=g;
    const outer=torus(25,1.3,this.m.stone,0,30,0,g,Math.PI*1.77);outer.rotation.z=-.45;torus(22,.4,this.m.copper,0,30,-.4,g,Math.PI*1.8);torus(19,.12,this.m.gold,0,30,.4,g);
    for(const x of [-22,22]){const col=new THREE.Group();col.position.x=x;this.stoneColumn(col,0,0,24,2);g.add(col);}this.bell(g,0,25,0,3.8);
    for(let i=0;i<8;i++){const a=i/8*TAU;const block=box(2,3,2,this.m.stone,Math.cos(a)*29,30+Math.sin(a)*29,0,g);block.rotation.z=a;}
    // A lower broken instrument is framed left of the home road. The much taller
    // canonical peak engine remains in place and can be inspected with upward aim.
    const vista=new THREE.Group();vista.position.set(-296,heightAt(-296,70),70);this.secondaryEngine=vista;this.world.add(vista);const broken=torus(18,.72,this.m.stone,0,25,0,vista,Math.PI*1.74);broken.rotation.z=-.37;torus(16.9,.19,this.m.copper,0,25,.2,vista,Math.PI*1.75);for(const x of [-17.5,17.5])this.stoneColumn(vista,x,0,23,1.1);this.bell(vista,0,13,0,2);this.batchStatic(vista);
  }
  makeHumanoid(hero=false,variant=0){
    const g=new THREE.Group(),body=new THREE.Group();g.add(body);const skin=hero?this.m.skin:this.mat(['#b78363','#684b40','#c09b78','#99705e'][variant%4]);const cloth=hero?this.m.cloth:this.mat(['#a09874','#526e78','#a47756','#697b61'][variant%4],{map:this.tex.cloth});
    const hips=new THREE.Group();hips.position.y=.97;body.add(hips);sphere(.27,.23,.2,this.m.dark,0,0,0,hips);
    const legs=[];for(const side of [-1,1]){const leg=new THREE.Group();leg.position.set(side*.17,-.05,0);hips.add(leg);cyl(.105,.09,.45,this.m.dark,0,-.22,0,leg);const knee=new THREE.Group();knee.position.y=-.45;leg.add(knee);cyl(.09,.075,.4,this.m.dark,0,-.19,0,knee);sphere(.12,.13,.22,this.m.boot,0,-.41,.06,knee);cyl(.12,.1,.24,this.m.boot,0,-.3,0,knee);legs.push({leg,knee});}
    const torso=new THREE.Group();torso.position.y=1.15;body.add(torso);sphere(.29,.38,.2,cloth,0,.23,0,torso);cyl(.26,.34,.6,cloth,0,.2,0,torso,12);cyl(.11,.12,.17,skin,0,.66,0,torso);
    // Tailored poncho is a sculpted, open mesh with a scalloped woven hem.
    const pg=new THREE.CylinderGeometry(.27,.57,.65,28,5,true);const pp=pg.attributes.position;for(let i=0;i<pp.count;i++){const y=pp.getY(i),x=pp.getX(i),z=pp.getZ(i);pp.setY(i,y+Math.cos(Math.atan2(z,x)*7)*.035*(.4-y));pp.setZ(i,z*.76);}pg.computeVertexNormals();const poncho=mesh(pg,cloth,0,.29,0,torso);poncho.material.side=THREE.DoubleSide;
    const trim=torus(.49,.025,this.m.copper,0,-.02,0,torso);trim.rotation.x=Math.PI/2;trim.scale.z=.76;
    const belt=cyl(.33,.33,.09,this.m.wood,0,-.02,0,torso,12);sphere(.07,.11,.05,this.m.gold,.1,-.02,.26,torso);
    const arms=[];for(const side of [-1,1]){const arm=new THREE.Group();arm.position.set(side*.35,.48,0);torso.add(arm);sphere(.14,.18,.15,cloth,0,-.06,0,arm);cyl(.075,.09,.36,skin,0,-.27,0,arm);const elbow=new THREE.Group();elbow.position.y=-.42;arm.add(elbow);cyl(.07,.07,.32,skin,0,-.16,0,elbow);sphere(.075,.11,.055,skin,0,-.35,.015,elbow);for(let k=0;k<4;k++)sphere(.012,.045,.014,skin,(k-1.5)*.027,-.425,.03,elbow,8);sphere(.025,.055,.02,skin,side*.06,-.35,.035,elbow,8);cyl(.085,.085,.1,this.m.copper,0,-.26,0,elbow);arms.push({arm,elbow});}
    const head=new THREE.Group();head.position.y=1.94;body.add(head);sphere(.19,.245,.185,skin,0,0,0,head,24);sphere(.14,.1,.14,skin,0,-.14,.04,head);sphere(.035,.065,.06,skin,0,-.02,.18,head);for(const side of [-1,1])sphere(.038,.065,.028,skin,side*.185,-.02,0,head);
    const eyes=[];for(const side of [-1,1]){const eye=sphere(.045,.022,.017,this.m.cloth,side*.082,.035,.171,head);sphere(.016,.019,.012,this.m.dark,side*.082,.035,.188,head);sphere(.006,.007,.005,this.m.glow,side*.077,.04,.198,head,8);eyes.push(eye);const brow=box(.075,.013,.02,this.m.hair,side*.08,.08,.17,head);brow.rotation.z=-side*.13;}
    const mouth=mesh(new THREE.TorusGeometry(.035,.008,4,12,Math.PI),this.m.wood,0,-.105,.162,head);mouth.rotation.z=Math.PI;
    sphere(.205,.14,.19,this.m.hair,0,.15,-.015,head,20);for(let i=0;i<15;i++){const a=i/15*TAU;const x=Math.sin(a)*.175,z=Math.cos(a)*.16;const o=sphere(.045,.12+(i%3)*.025,.055,this.m.hair,x,.07,z,head,10);o.rotation.z=-x*2;}
    const braid=new THREE.Group();braid.position.set(-.13,.02,-.14);head.add(braid);for(let i=0;i<7;i++)sphere(.035,.047,.04,this.m.hair,Math.sin(i*2)*.02,-i*.055,-i*.009,braid,8);cyl(.04,.04,.05,this.m.gold,0,-.34,-.05,braid);
    const scarf=torus(.17,.08,hero?this.m.teal:this.m.copper,0,1.75,0,body);scarf.rotation.x=Math.PI/2;
    const scarfTailGeo=new THREE.PlaneGeometry(.26,.8,4,12);const scarfTail=mesh(scarfTailGeo,this.m.teal,-.13,1.4,-.24,body);scarfTail.rotation.x=.2;
    let staff=null;
    if(hero){
      // Copper half-mask leaves the eyes readable and breaks the silhouette.
      const mask=mesh(new THREE.SphereGeometry(.198,20,12,0,Math.PI,Math.PI*.45,Math.PI*.4),this.m.copper,0,-.025,.005,head);mask.rotation.y=-Math.PI/2;mask.scale.z=1.02;
      for(let i=0;i<3;i++)box(.11,.008,.012,this.m.gold,-.075,-.02-i*.035,.19,head);
      sphere(.042,.055,.02,this.m.gold,-.18,.03,.08,head);torus(.035,.009,this.m.gold,.18,-.08,.01,head);
      staff=new THREE.Group();staff.position.set(.03,-.32,.08);arms[1].elbow.add(staff);cyl(.028,.04,1.85,this.m.wood,0,.48,0,staff);cyl(.045,.045,.45,this.m.copper,0,.1,0,staff);const crook=torus(.2,.028,this.m.copper,0,1.48,0,staff,Math.PI*1.65);crook.rotation.z=-.4;sphere(.07,.11,.07,this.m.glow,-.08,1.42,0,staff);for(let i=0;i<4;i++)cyl(.052,.052,.025,this.m.gold,0,-.1+i*.08,0,staff);
      const pack=sphere(.24,.3,.12,this.m.wood,0,1.27,-.23,body);box(.4,.04,.06,this.m.copper,0,1.4,-.36,body);
    }
    g.userData={body,hips,legs,torso,arms,head,eyes,scarfTail,scarfBase:scarfTailGeo.attributes.position.array.slice(),staff,hero};
    this.batchStatic(head,eyes);for(const l of legs){this.batchStatic(l.knee);this.batchStatic(l.leg,[l.knee]);}for(const a of arms){this.batchStatic(a.elbow,staff?[staff]:[]);this.batchStatic(a.arm,[a.elbow]);}if(staff)this.batchStatic(staff);this.batchStatic(torso,arms.map(a=>a.arm));this.batchStatic(hips,legs.map(l=>l.leg));return g;
  }
  makeHeroEquipment(hero){const staff=hero.userData.staff;if(!staff)return;const forms=createEquipmentForms(this.m);for(const form of Object.values(forms)){staff.add(form);this.batchStatic(form);}hero.userData.weaponForms=forms;const canopy=new THREE.Group();canopy.position.set(0,1.9,.1);hero.userData.body.add(canopy);for(const side of [-1,1]){const p=[],uv=[],idx=[],nx=12,nz=6;for(let x=0;x<=nx;x++)for(let z=0;z<=nz;z++){const u=x/nx,v=z/nz,lead=-u*.4,trail=-1.5+u*.4;p.push(side*u*2.8,Math.sin(u*Math.PI)*.3+Math.sin(v*Math.PI)*.08,mix(lead,trail,v));uv.push(u,v);if(x<nx&&z<nz){const a=x*(nz+1)+z;idx.push(a,a+nz+1,a+1,a+1,a+nz+1,a+nz+2);}}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();mesh(geo,this.m.teal,0,0,0,canopy);for(let i=1;i<=4;i++){const u=i/4;limb(new THREE.Vector3(),new THREE.Vector3(side*u*2.8,Math.sin(u*Math.PI)*.3,-u*.4),.018,this.m.gold,canopy);}}this.batchStatic(canopy);canopy.visible=false;hero.userData.gliderGroup=canopy;}
  animateHumanoid(g,e,dt,t,hero=false){
    const d=g.userData;if(!d.legs)return;const action=e.action||'idle',speed=e.speed||this.heroSpeed||0;const walking=/walk|run|sprint|chase|patrol/.test(action)||hero&&speed>.2;const phase=t*(action==='sprint'?15:10);const stride=walking?clamp(speed/4,.15,.85):0;const roll=/roll|dodge/.test(action);const attacking=/attack|heavy|parry/.test(action)||e.attackTime>0;
    d.body.position.y=Math.sin(phase*2)*.035*stride+Math.sin(t*2)*.008;d.body.rotation.x=mix(d.body.rotation.x,e.swimming||action==='swim'?1.05:roll?-1:walking?.07:0,1-Math.exp(-dt*12));d.torso.rotation.y=mix(d.torso.rotation.y,attacking?Math.sin((e.attackTime||t)*17)*.5:Math.sin(phase)*.04*stride,.2);if(action!=='crouch'&&!e.crouching)d.torso.rotation.x=mix(d.torso.rotation.x,0,.2);
    d.legs.forEach(({leg,knee},i)=>{const wave=Math.sin(phase+i*Math.PI);leg.rotation.x=mix(leg.rotation.x,wave*stride,1-Math.exp(-dt*15));knee.rotation.x=mix(knee.rotation.x,Math.max(0,-wave)*stride*.85,.25);});
    d.arms.forEach(({arm,elbow},i)=>{arm.rotation.x=mix(arm.rotation.x,attacking&&i===1?-1.5+Math.sin((e.attackTime||t)*20)*1.4:Math.sin(phase+i*Math.PI)*stride*.55-(i===1&&hero?.2:0),.25);arm.rotation.z=mix(arm.rotation.z,(i===0?1:-1)*.07+(attacking&&i===1?-.5:0),.2);elbow.rotation.x=mix(elbow.rotation.x,attacking?-.7:-.12,.2);});
    d.head.rotation.y=Math.sin(t*.53)*.06;d.head.rotation.x=Math.sin(t*.71)*.025;const blink=(t%4.7)>4.54?.07:1;d.eyes.forEach(eye=>eye.scale.y=blink*.022);
    const p=d.scarfTail.geometry.attributes.position;for(let i=0;i<p.count;i++){const base=d.scarfBase;const w=1-(base[i*3+1]+.4)/.8;p.setZ(i,base[i*3+2]+Math.sin(t*5+w*5)*.08*w+stride*w*.25);p.setX(i,base[i*3]+Math.sin(t*3+w*3)*.04*w);}p.needsUpdate=true;d.scarfTail.geometry.computeVertexNormals();
    const swim=e.swimming||action==='swim',glide=action==='glide',climb=action==='climb',crouch=e.crouching||action==='crouch';
    if(swim){d.body.rotation.x=mix(d.body.rotation.x,1.05,.3);d.body.position.y+=Math.sin(t*4)*.035;d.head.rotation.x=-.8;d.arms.forEach(({arm,elbow},i)=>{arm.rotation.x=Math.sin(t*5+i*Math.PI)*1.1-1;arm.rotation.z=(i?-.7:.7);elbow.rotation.x=-.35;});d.legs.forEach(({leg,knee},i)=>{leg.rotation.x=Math.sin(t*7+i*Math.PI)*.22;knee.rotation.x=.25+Math.sin(t*7+i*Math.PI)*.15;});}
    else if(glide){d.body.rotation.x=.18;d.arms.forEach(({arm},i)=>{arm.rotation.z=i?-1.35:1.35;arm.rotation.x=-.2;});d.legs.forEach(({leg,knee})=>{leg.rotation.x=.1;knee.rotation.x=.3;});}
    else if(climb){d.body.rotation.x=-.12;d.arms.forEach(({arm,elbow},i)=>{arm.rotation.x=-2.1+Math.sin(t*6+i*Math.PI)*.5;elbow.rotation.x=-.5;});d.legs.forEach(({leg,knee},i)=>{leg.rotation.x=-.4+Math.sin(t*6+i*Math.PI)*.4;knee.rotation.x=.9;});}
    else if(crouch){d.body.position.y-=.3;d.torso.rotation.x=.2;d.legs.forEach(({leg,knee})=>{leg.rotation.x=-.7;knee.rotation.x=1.1;});}
    else if(e.mounted){d.legs.forEach(({leg,knee},i)=>{leg.rotation.x=-.9;leg.rotation.z=i?-.18:.18;knee.rotation.x=.8;});}
    else{d.torso.rotation.x=mix(d.torso.rotation.x,0,.2);d.legs.forEach(({leg})=>leg.rotation.z=mix(leg.rotation.z,0,.2));}
    if(d.staff)d.staff.visible=!swim&&!glide;
    if(d.gliderGroup){d.gliderGroup.visible=glide;d.gliderGroup.rotation.z=Math.sin(t*2)*.025;}
    if(d.weaponForms){const equipped=e.weapon==='blade'?'sabre':e.weapon||'sabre';for(const [key,form]of Object.entries(d.weaponForms))form.visible=key===equipped;}
  }
  makeCreature(type='enemy',seed=1){
    const g=new THREE.Group(),r=rng(seed),boss=type==='boss';const m=boss?this.m.copper:this.m.stoneDark;const size=boss?4:1;const body=sphere(.65,.58,.85,m,0,1.1,0,g,18);const chest=sphere(.5,.65,.4,this.m.stone,0,1.2,.3,g,16);const shell=sphere(.8,.48,.9,this.m.copper,0,1.4,-.15,g,16);
    for(let i=0;i<7;i++){const a=i/7*TAU;const spike=cyl(.015,.15,.6,this.m.gold,Math.sin(a)*.55,1.7+Math.cos(a)*.1,Math.cos(a)*.6,g,5);spike.rotation.z=-Math.sin(a)*.8;}
    const head=new THREE.Group();head.position.set(0,1.6,.65);g.add(head);sphere(.36,.4,.38,this.m.stone,0,0,0,head);for(const x of [-.18,.18]){sphere(.065,.045,.035,this.m.fire,x,.02,.34,head);const horn=cyl(.01,.08,.7,this.m.copper,x*1.6,.42,0,head,7);horn.rotation.z=-Math.sign(x)*.5;}
    const legs=[];for(let i=0;i<4;i++){const side=i%2?1:-1,z=i<2?.48:-.55;const leg=new THREE.Group();leg.position.set(side*.6,1.1,z);g.add(leg);limb(new THREE.Vector3(),new THREE.Vector3(side*.25,-.5,.14),.11,m,leg,.14);limb(new THREE.Vector3(side*.25,-.5,.14),new THREE.Vector3(side*.15,-1,.2),.075,this.m.copper,leg,.1);sphere(.17,.1,.25,this.m.dark,side*.15,-1,.27,leg);legs.push(leg);}
    const core=sphere(.18,.23,.13,this.m.fire,0,1.1,.72,g);if(boss){const ring=torus(1.35,.09,this.m.gold,0,2,.2,g);ring.rotation.x=.25;for(let i=0;i<5;i++){const a=i/5*TAU;this.bell(g,Math.sin(a)*1.15,2.4+Math.cos(a)*.6,-.3,.2);}g.scale.setScalar(size);}
    g.userData={legs,head,core,boss,baseScale:size,body};this.batchStatic(head);for(const leg of legs)this.batchStatic(leg);this.batchStatic(g,[head,core,...legs]);return g;
  }
  makeAnimal(type='wildlife',options={}){
    const g=new THREE.Group();sphere(.4,.5,.8,this.m.wood,0,.95,0,g);sphere(.22,.38,.22,this.m.cloth,0,1.45,.6,g);sphere(.2,.21,.32,this.m.wood,0,1.72,.72,g);for(const x of [-.15,.15]){sphere(.09,.2,.05,this.m.wood,x,1.98,.63,g);sphere(.025,.03,.018,this.m.dark,x*1.22,1.77,.87,g);}
    const legs=[];for(const x of [-.26,.26])for(const z of [-.47,.45]){const leg=new THREE.Group();leg.position.set(x,.9,z);cyl(.055,.035,.8,this.m.wood,0,-.38,0,leg);sphere(.07,.08,.1,this.m.boot,0,-.8,.03,leg);g.add(leg);legs.push(leg);}g.userData={legs,animal:true};if(options.species==='lantern-hind'||options.glow)addLanternHindDetails(g,this.m);const lantern=g.userData.lantern;this.batchStatic(g,[...legs,...(lantern?[lantern]:[])]);for(const leg of legs)this.batchStatic(leg);if(lantern)this.batchStatic(lantern);return g;
  }
  makeBoss(e){
    const index=clamp(Number(String(e.id).match(/d(\d)/)?.[1]||0),0,5),g=new THREE.Group(),legs=[];let core,head;
    if(index===0){
      // A glass hart: cathedral windows carried in a branching copper antler crown.
      sphere(1.15,1.25,2.1,this.m.copper,0,2.9,0,g,24);sphere(.8,1.6,.8,this.m.stone,0,4.1,1.5,g,20);head=new THREE.Group();head.position.set(0,5.3,1.8);g.add(head);sphere(.65,.7,1,this.m.copper,0,0,.3,head,20);for(const side of [-1,1]){sphere(.12,.09,.07,this.m.fire,side*.45,.1,.95,head);for(let i=0;i<4;i++){const a=new THREE.Vector3(side*.45,.4,-.2),b=new THREE.Vector3(side*(1.1+i*.35),1.5+i*.6,-.4-i*.4);limb(a,b,.08,this.m.gold,head);limb(b,b.clone().add(new THREE.Vector3(side*.65,.45,.2)),.045,this.m.copper,head);const shard=box(.45,.9,.06,this.m.ice,b.x,b.y-.6,b.z,head);shard.rotation.z=side*.25;}}
      for(const x of [-.8,.8])for(const z of [-1.3,1.2]){const leg=new THREE.Group();leg.position.set(x,2.6,z);limb(new THREE.Vector3(),new THREE.Vector3(x*.3,-1.2,-.2),.16,this.m.copper,leg);limb(new THREE.Vector3(x*.3,-1.2,-.2),new THREE.Vector3(0,-2.5,.2),.1,this.m.stone,leg);sphere(.24,.16,.35,this.m.dark,0,-2.5,.25,leg);g.add(leg);legs.push(leg);}core=sphere(.42,.55,.2,this.m.fire,0,3.3,1.9,g);
    }else if(index===1){
      head=new THREE.Group();head.position.y=7;g.add(head);sphere(.6,.9,.55,this.m.ice,0,0,0,head,24);sphere(.42,.55,.15,this.m.stone,0,-.1,.45,head);for(const side of [-1,1])sphere(.08,.05,.035,this.m.glow,side*.19,.1,.61,head);
      for(let i=0;i<6;i++){const a=i/6*TAU;limb(new THREE.Vector3(),new THREE.Vector3(Math.sin(a)*1.7,Math.cos(a)*1.7,0),.035,this.m.ice,head);for(const f of [.6,.8]){const end=new THREE.Vector3(Math.sin(a)*1.7*f,Math.cos(a)*1.7*f,0);limb(end,end.clone().add(new THREE.Vector3(Math.sin(a+.7)*.45,Math.cos(a+.7)*.45,0)),.025,this.m.ice,head);}}
      for(let i=0;i<7;i++){const rib=torus(1.2-i*.06,.08,this.m.stone,0,5.8-i*.4,0,g,Math.PI*1.6);rib.rotation.x=Math.PI/2;rib.rotation.z=.6;}
      const robe=cyl(.8,2,3.7,this.m.ice,0,2.2,0,g,14);for(const side of [-1,1]){limb(new THREE.Vector3(side,5.6,0),new THREE.Vector3(side*2.4,3.5,.6),.16,this.m.ice,g);sphere(.25,.45,.2,this.m.stone,side*2.4,3.4,.6,g);}const chair=new THREE.Group();chair.position.set(0,3.5,.5);box(.8,.1,.7,this.m.wood,0,0,0,chair);box(.8,1,.1,this.m.wood,0,.5,-.35,chair);g.add(chair);core=sphere(.35,.45,.2,this.m.glow,0,4.7,.8,g);
    }else if(index===2){
      const trunk=new THREE.CatmullRomCurve3([new THREE.Vector3(0,0,0),new THREE.Vector3(-.6,3,0),new THREE.Vector3(.3,6,0),new THREE.Vector3(0,7,0)]);mesh(new THREE.TubeGeometry(trunk,18,.8,10,false),this.m.wood,0,0,0,g);head=sphere(.65,.9,.65,this.m.stone,0,6.8,.2,g,18);for(const side of [-1,1]){sphere(.09,.07,.06,this.m.glow,side*.2,6.9,.8,g);for(let i=0;i<5;i++){const a=new THREE.Vector3(side*.6,4+i*.5,0),b=new THREE.Vector3(side*(2+i*.5),5+i*.55,Math.sin(i)*.8);limb(a,b,.15,this.m.wood,g);limb(b,b.clone().add(new THREE.Vector3(side*.7,.8,-.2)),.07,this.m.wood,g);sphere(.7,.4,.6,this.m.leafGold,b.x,b.y+.4,b.z,g,10);sphere(.17,.25,.17,this.m.fire,b.x,b.y-.6,b.z,g);}}
      for(let i=0;i<6;i++){const a=i/6*TAU;limb(new THREE.Vector3(0,1,0),new THREE.Vector3(Math.sin(a)*2.5,0,Math.cos(a)*2.5),.24,this.m.wood,g);}core=sphere(.35,.55,.2,this.m.glow,0,4.4,.8,g);
    }else if(index===3){
      const robe=cyl(.65,2,5,this.m.stoneDark,0,3.3,0,g,12);for(let i=0;i<12;i++){const a=i/12*TAU;limb(new THREE.Vector3(Math.sin(a)*.65,5.8,Math.cos(a)*.65),new THREE.Vector3(Math.sin(a)*2,.8,Math.cos(a)*2),.045,this.m.gold,g);}head=new THREE.Group();head.position.set(0,6.7,0);g.add(head);sphere(.65,.85,.4,this.m.stone,0,0,.1,head,24);torus(.95,.07,this.m.copper,0,0,-.1,head);box(.11,.22,.03,this.m.gold,0,-.1,.48,head);
      for(const side of [-1,1]){limb(new THREE.Vector3(side*.7,5.4,0),new THREE.Vector3(side*2.7,4,.5),.16,this.m.copper,g);const scale=torus(.7,.05,this.m.gold,side*2.7,3.3,.5,g);scale.rotation.x=Math.PI/2;limb(new THREE.Vector3(side*2.7,4,.5),new THREE.Vector3(side*2.7,3.3,.5),.02,this.m.gold,g);}for(let i=0;i<6;i++){const a=i/6*TAU;const face=sphere(.3,.45,.16,this.m.stone,Math.sin(a)*2,6.7+Math.cos(a)*1.3,-.7,g);face.rotation.z=-a*.4;}core=sphere(.28,.4,.16,this.m.violet,0,4.8,1,g);
    }else if(index===4){
      const profile=[new THREE.Vector2(.2,0),new THREE.Vector2(2.5,0),new THREE.Vector2(2.3,.5),new THREE.Vector2(1.5,3.2),new THREE.Vector2(.5,4.2)];mesh(new THREE.LatheGeometry(profile,32),this.m.copper,0,1,0,g);for(let i=0;i<6;i++){const a=i/6*TAU;const arm=new THREE.Group();arm.position.set(Math.sin(a)*1.5,2.4,Math.cos(a)*1.5);limb(new THREE.Vector3(),new THREE.Vector3(Math.sin(a)*1.2,-1.2,Math.cos(a)*1.2),.18,this.m.copper,arm);limb(new THREE.Vector3(Math.sin(a)*1.2,-1.2,Math.cos(a)*1.2),new THREE.Vector3(Math.sin(a)*1.7,-2.3,Math.cos(a)*1.7),.1,this.m.wood,arm);g.add(arm);legs.push(arm);}head=new THREE.Group();head.position.set(0,5.5,.2);g.add(head);sphere(.5,.6,.4,this.m.stone,0,0,0,head);const hat=cyl(.15,.8,.6,this.m.copper,0,.65,0,head,3);hat.rotation.y=Math.PI/2;for(const x of [-.2,.2])sphere(.08,.06,.05,this.m.glow,x,.05,.38,head);torus(2,.12,this.m.gold,0,3.3,-.4,g);core=sphere(.3,.4,.18,this.m.glow,0,3.3,2,g);
    }else{
      const figure=this.makeHumanoid(false,3);figure.scale.setScalar(2.4);figure.position.y=2;g.add(figure);head=figure.userData.head;for(const side of [-1,1])for(let i=0;i<5;i++){const a=.25+i*.2;const x=side*(1+i*.6),y=6-i*.7;const wing=box(.8,3.2,.08,i%2?this.m.ice:this.m.copper,x,y,-.4,g);wing.rotation.z=-side*a;for(let j=0;j<4;j++)box(.55,.025,.1,this.m.gold,x,y+j*.5-.8,-.3,g);}
      for(let i=0;i<3;i++){const ring=torus(3+i*.6,.07,this.m.gold,0,4.5,0,g);ring.rotation.set(.4+i*.5,i*.8,.3);}
      core=sphere(.4,.5,.2,this.m.glow,0,5.1,1,g);
    }
    g.userData={legs,head,core,boss:true,baseScale:1};if(head?.isGroup)this.batchStatic(head);for(const leg of legs)this.batchStatic(leg);this.batchStatic(g,[head,core,...legs].filter(Boolean));return g;
  }
  makeEnemy(e){
    if(e.behavior==='charger'||e.behavior==='melee')return this.makeCreature('enemy',String(e.id).length);
    const g=new THREE.Group(),m=this.mat(e.color||'#7f9a8f',{metalness:.25,roughness:.6}),legs=[];let head,core;
    if(e.behavior==='flying'){
      sphere(.16,.18,.55,m,0,1.4,0,g);head=sphere(.22,.2,.22,this.m.stone,0,1.45,.5,g);for(const x of [-.12,.12])sphere(.06,.05,.05,this.m.fire,x,1.5,.68,g);const wings=[];
      for(const side of [-1,1]){const w=new THREE.Group();w.position.set(0,1.4,0);g.add(w);const shape=new THREE.Shape();shape.moveTo(0,0);shape.bezierCurveTo(side*.4,.6,side*1.6,1,side*1.2,.1);shape.bezierCurveTo(side*1.3,-.7,side*.4,-.8,0,0);const wing=mesh(new THREE.ShapeGeometry(shape,18),m,0,0,0,w);wing.rotation.x=Math.PI/2;wing.material.side=THREE.DoubleSide;for(let i=1;i<4;i++)limb(new THREE.Vector3(),new THREE.Vector3(side*(.4+i*.18),0,(i-2)*.3),.012,this.m.gold,w);wings.push(w);}g.userData.wings=wings;
      core=sphere(.07,.12,.07,this.m.glow,0,1.5,-.2,g);
    }else if(e.behavior==='ranged'||e.behavior==='shield'){
      cyl(.25,.4,.95,m,0,1.45,0,g,10);head=new THREE.Group();head.position.set(0,2.2,0);g.add(head);sphere(.25,.35,.25,this.m.stone,0,0,0,head);const face=box(.3,.2,.05,this.m.copper,0,0,.24,head);for(const x of [-.08,.08])sphere(.04,.025,.02,this.m.fire,x,.02,.28,head);for(const side of [-1,1]){const leg=new THREE.Group();leg.position.set(side*.2,1,0);limb(new THREE.Vector3(),new THREE.Vector3(side*.07,-.8,.04),.07,this.m.copper,leg);sphere(.13,.12,.2,this.m.dark,side*.07,-.85,.1,leg);g.add(leg);legs.push(leg);limb(new THREE.Vector3(side*.3,1.85,0),new THREE.Vector3(side*.55,1.1,.2),.09,m,g);sphere(.15,.18,.16,this.m.copper,side*.36,1.9,0,g);}
      if(e.behavior==='shield'){const shield=mesh(new THREE.CylinderGeometry(.6,.6,.16,10),m,-.55,1.3,.6,g);shield.rotation.x=Math.PI/2;torus(.44,.035,this.m.gold,-.55,1.3,.7,g);sphere(.15,.15,.1,this.m.glow,-.55,1.3,.74,g);limb(new THREE.Vector3(.55,.8,.3),new THREE.Vector3(.55,2.6,.4),.035,this.m.copper,g);cyl(0,.11,.45,this.m.stone,.55,2.8,.4,g,4);}else{const bow=torus(.65,.035,this.m.copper,.55,1.4,.4,g,Math.PI);bow.rotation.z=-Math.PI/2;limb(new THREE.Vector3(.55,.75,.4),new THREE.Vector3(.55,2.05,.4),.008,this.m.gold,g);}
      core=sphere(.12,.18,.08,this.m.fire,0,1.5,.28,g);
    }else if(e.behavior==='healer'){
      const shell=cyl(.15,.55,1.1,m,0,1.8,0,g,8);sphere(.35,.45,.35,this.m.glow,0,1.5,0,g);head=sphere(.22,.25,.22,this.m.stone,0,2.5,0,g);for(let i=0;i<6;i++){const a=i/6*TAU;const strip=mesh(new THREE.PlaneGeometry(.2,1.7,2,7),this.m.cloth,Math.cos(a)*.3,.8,Math.sin(a)*.3,g);strip.rotation.y=-a;strip.rotation.z=Math.sin(a)*.15;}const halo=torus(.6,.035,this.m.gold,0,2.5,-.1,g);core=sphere(.12,.16,.12,this.m.glow,0,1.5,.4,g);
    }else if(e.behavior==='exploder'){
      sphere(.6,.7,.6,m,0,.75,0,g);for(let i=0;i<9;i++){const a=i/9*TAU;const spike=cyl(0,.09,.5,this.m.gold,Math.sin(a)*.5,1+Math.cos(a)*.4,Math.cos(a)*.4,g,5);spike.rotation.z=-Math.sin(a)*.7;}for(const side of [-1,1])sphere(.09,.06,.05,this.m.fire,side*.18,.95,.54,g);core=sphere(.18,.25,.13,this.m.fire,0,1.4,0,g);
    }else{
      for(let i=0;i<5;i++){sphere(.55-i*.065,.5-i*.04,.5,m,0,.5+i*.22,-i*.4,g);const ring=torus(.52-i*.055,.04,this.m.copper,0,.5+i*.22,-i*.4,g);ring.rotation.x=.4;}head=sphere(.55,.55,.45,this.m.stone,0,.8,.25,g);for(const side of [-1,1]){sphere(.08,.06,.04,this.m.fire,side*.2,.9,.65,g);const fang=cyl(0,.08,.45,this.m.gold,side*.3,.48,.6,g,6);fang.rotation.z=side*.25;}core=sphere(.14,.18,.08,this.m.fire,0,.75,.7,g);
    }
    g.userData={...g.userData,legs,head,core};if(head?.isGroup)this.batchStatic(head);for(const leg of legs)this.batchStatic(leg);this.batchStatic(g,[head,core,...legs,...(g.userData.wings||[])].filter(Boolean));return g;
  }
  makeEntity(e){
    let g;const type=e.type||'prop';
    if(type==='npc')g=this.makeHumanoid(false,Math.abs([...String(e.id)].reduce((a,c)=>a+c.charCodeAt(0),0)));
    else if(type==='boss')g=this.makeBoss(e);
    else if(type==='enemy')g=this.makeEnemy(e);
    else if(type==='wildlife'||type==='mount')g=this.makeAnimal(type,e);
    else if(e.kind==='cart'){g=createCargoCart(this.m);const cargo=g.userData.cargo;this.batchStatic(g,[cargo]);this.batchStatic(cargo);}
    else if(e.kind==='sapling'||e.kind==='beacon'){g=createConsequenceProp(e.kind,this.m);const movable=[g.userData.fruit,g.userData.flame].filter(Boolean);this.batchStatic(g,movable);for(const part of movable)this.batchStatic(part);}
    else{g=new THREE.Group();if(type==='resonator'){
      cyl(.65,.85,.45,this.m.stone,0,.22,0,g);cyl(.28,.5,1.7,this.m.copper,0,1.1,0,g);const ring=torus(.65,.08,this.m.gold,0,2.1,0,g);sphere(.18,.27,.18,this.m.glow,0,2.1,0,g);g.userData.ring=ring;
    }else if(type==='ice'){box(3,.7,3,this.m.ice,0,.1,0,g);for(let i=0;i<4;i++)cyl(0,.3,1,this.m.ice,(i%2)*2-1,.4,Math.floor(i/2)*2-1,g,5);}
    else if(type==='projectile'){sphere(.14,.14,.4,e.element==='ice'?this.m.ice:this.m.fire,0,0,0,g);}
    else if(e.kind==='grass'){for(let i=0;i<5;i++){const o=cyl(0,.2,1,this.m.leaf,(i-2)*.2,.5,0,g,4);o.rotation.z=(i-2)*.25;}}
    else if(e.kind==='barrel'){cyl(.45,.45,1.1,this.m.wood,0,.55,0,g);for(const y of [.15,.85]){const ring=torus(.46,.035,this.m.copper,0,y,0,g);ring.rotation.x=Math.PI/2;}}
    else if(e.kind==='plate'){cyl(1.1,1.1,.16,this.m.copper,0,.08,0,g,12);const ring=torus(.75,.055,this.m.glow,0,.18,0,g);ring.rotation.x=Math.PI/2;}
    else if(e.kind==='lever'){cyl(.7,.9,.4,this.m.stone,0,.2,0,g);cyl(.15,.2,1.3,this.m.copper,0,.95,0,g);const wheel=torus(.55,.075,this.m.gold,0,1.6,0,g);wheel.rotation.x=Math.PI/3;for(let i=0;i<4;i++){const a=i/4*TAU;limb(new THREE.Vector3(0,1.6,0),new THREE.Vector3(Math.cos(a)*.55,1.6+Math.sin(a)*.28,Math.sin(a)*.48),.035,this.m.copper,g);}sphere(.12,.12,.12,this.m.glow,0,1.6,0,g);}
    else if(/chest|treasure/.test(e.kind||e.type)){box(1.1,.65,.8,this.m.wood,0,.35,0,g);const lid=cyl(.45,.45,1.1,this.m.copper,0,.7,0,g,12);lid.rotation.z=Math.PI/2;sphere(.09,.13,.04,this.m.gold,0,.45,.43,g);}
    else if(e.kind==='wall'){for(let j=0;j<4;j++)for(let i=0;i<4;i++){const o=box(1.35,.85,.7,this.m.stoneDark,(i-1.5)*1.4+(j%2)*.12,j*.88+.44,0,g);o.rotation.z=((i+j)%3-1)*.025;}for(let i=0;i<5;i++){const o=box(.045,.7,.05,this.m.glow,(i-2)*.65,1.2+(i%2)*.7,.38,g);o.rotation.z=(i%2?1:-1)*.45;}}
    else if(e.kind==='metal'){sphere(.6,.6,.6,this.m.copper,0,.6,0,g);for(let i=0;i<3;i++){const t=torus(.61,.025,this.m.gold,0,.6,0,g);t.rotation.set(i*Math.PI/2,0,0);}}
    else {box(.9,.9,.9,this.m.wood,0,.45,0,g);for(const x of [-.4,.4])box(.07,1,.99,this.m.copper,x,.45,0,g);}}
    g.name=String(e.id);g.userData.entityType=type;this.scene.add(g);this.entityMeshes.set(e.id,g);return g;
  }
  buildDungeon(d){
    this.forgetCameraSolids(this.dungeonGroup);this.dungeonGroup.traverse(o=>o.geometry?.dispose());this.dungeonGroup.clear();this.dungeonKey=d?.id;this.dungeonGates=[];this.dungeonPools=[];if(!d)return;
    const index=Math.max(0,dungeons.findIndex(x=>x.id===d.id)),palette=['#4a8c87','#9baabd','#b47f54','#819968','#8b75a0','#aea16c'];const accent=this.mat(palette[index%6],{map:this.tex.copper,metalness:.4,roughness:.5});
    const roomDefs=d.rooms||[];const edges=d.connections||[[0,1],[0,2],[1,3],[2,4],[3,5],[4,5],[5,6],[6,7],[0,5]];
    for(const room of roomDefs){const roomG=new THREE.Group();roomG.position.set(room.x,room.y||0,room.z);this.dungeonGroup.add(roomG);const boss=room.id===7,w=boss?10:9;
      box(w*2,.7,w*2,this.m.stone,0,-.35,0,roomG);box(w*2-1,.04,w*2-1,this.m.stoneDark,0,.02,0,roomG);
      for(let i=-3;i<=3;i++){box(.04,.05,w*2-2,accent,i*2.3,.06,0,roomG);box(w*2-2,.05,.04,accent,0,.06,i*2.3,roomG);}
      const floorRing=torus(boss?7:4.8,.055,accent,0,.09,0,roomG);floorRing.rotation.x=Math.PI/2;
      const connected=new Set();for(const [a,b]of edges){if(a===room.id||b===room.id){const other=roomDefs.find(x=>x.id===(a===room.id?b:a));if(other){const dx=other.x-room.x,dz=other.z-room.z;connected.add(Math.abs(dx)>Math.abs(dz)?dx>0?'e':'w':dz>0?'s':'n');}}}
      for(const dir of ['n','e','s','w']){const side=new THREE.Group();side.rotation.y={n:0,e:-Math.PI/2,s:Math.PI,w:Math.PI/2}[dir];side.position.set(dir==='e'?w:dir==='w'?-w:0,0,dir==='n'?-w:dir==='s'?w:0);roomG.add(side);
        if(connected.has(dir)){for(const x of [-6,6])this.cameraSolid(box(6,9,1.2,this.m.stoneDark,x,4.5,0,side));this.arch(side,6,8,1.2);}else{this.cameraSolid(box(w*2,9,1.2,this.m.stoneDark,0,4.5,0,side));const niche=new THREE.Group();niche.position.z=.7;this.arch(niche,4,6,.6);side.add(niche);const disc=mesh(new THREE.CircleGeometry(1.3,32),accent,0,4.5,.72,side);torus(1.4,.12,this.m.gold,0,4.5,.8,side);}
        box(w*2,.6,1.7,this.m.stone,0,9.2,0,side);for(const x of [-w+1,w-1]){const pillar=new THREE.Group();pillar.position.set(x,0,.5);this.stoneColumn(pillar,0,0,9,.45);side.add(pillar);}
      }
      // Ribbed vaults leave navigable space visible and give every chamber a silhouette.
      for(const x of [-5,0,5]){const arch=torus(9,.22,this.m.stone,x,9,0,roomG,Math.PI);arch.rotation.y=Math.PI/2;arch.scale.y=.6;}
      const ceiling=box(w*2,.6,w*2,this.m.dark,0,15,0,roomG);ceiling.castShadow=false;
      this.bell(roomG,0,10,0,boss?1.7:.7);
      for(const x of [-7,7])for(const z of [-7,7]){cyl(.45,.6,2.7,this.m.stone,x,1.35,z,roomG);sphere(.22,.6,.22,this.m.fire,x,3.1,z,roomG);}
      const light=new THREE.PointLight(palette[index%6],boss?100:55,23,2);light.position.set(room.x,(room.y||0)+7,room.z);this.dungeonGroup.add(light);
      this.dungeonDecor(roomG,index,room,boss,accent);this.batchStatic(roomG);if(index===4){const water=new THREE.Mesh(new THREE.PlaneGeometry(w*2-1,w*2-1,12,12),this.waterMaterial);water.rotation.x=-Math.PI/2;water.position.set(room.x,(room.y||0)-.1,room.z);water.userData.baseY=room.y||0;this.dungeonGroup.add(water);this.dungeonPools.push(water);}
    }
    for(const [a,b]of edges){const ra=roomDefs.find(x=>x.id===a),rb=roomDefs.find(x=>x.id===b);if(!ra||!rb)continue;const dx=rb.x-ra.x,dz=rb.z-ra.z,len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len;const path=[new THREE.Vector3(ra.x,ra.y||0,ra.z),new THREE.Vector3(ra.x+ux*8.5,ra.y||0,ra.z+uz*8.5),new THREE.Vector3(rb.x-ux*8.5,rb.y||0,rb.z-uz*8.5),new THREE.Vector3(rb.x,rb.y||0,rb.z)];for(let i=0;i<3;i++)this.dungeonCorridor(path[i],path[i+1],accent);}
    for(const gate of d.blockedGates||[]){const gg=new THREE.Group();gg.position.set(gate.x,gate.y||0,gate.z);const ra=roomDefs.find(x=>x.id===gate.from),rb=roomDefs.find(x=>x.id===gate.to);if(ra&&rb)gg.rotation.y=Math.atan2(rb.x-ra.x,rb.z-ra.z);for(let i=-3;i<=3;i++)box(.18,6,.2,accent,i*.8,3,0,gg);for(const y of [1,4.8])box(5.4,.25,.3,this.m.gold,0,y,0,gg);this.dungeonGroup.add(gg);this.dungeonGates.push({o:gg,data:gate});}
  }
  dungeonCorridor(a,b,accent){const delta=b.clone().sub(a),horizontal=Math.hypot(delta.x,delta.z),len=delta.length();if(len<.1)return;const g=new THREE.Group();g.position.copy(a).add(b).multiplyScalar(.5);g.rotation.set(-Math.atan2(delta.y,horizontal),Math.atan2(delta.x,delta.z),0,'YXZ');this.dungeonGroup.add(g);box(6,.6,len,this.m.stone,0,-.3,0,g);for(const x of [-3.5,3.5]){this.cameraSolid(box(1,7,len,this.m.stoneDark,x,3.5,0,g));box(.2,.15,len,accent,x*.85,1,0,g);}this.cameraSolid(box(8,.6,len,this.m.dark,0,8.4,0,g));this.batchStatic(g);}
  dungeonDecor(p,index,room,boss,accent){
    const r=rng(room.id*71+index*900+31);
    if(index===0){
      for(const side of [-1,1]){for(let j=0;j<3;j++){const pipe=cyl(.12,.12,15,this.m.copper,side*(6+j*.4),2+j*.6,0,p,10);pipe.rotation.x=Math.PI/2;for(const z of [-5,5]){const band=torus(.17,.04,this.m.gold,side*(6+j*.4),2+j*.6,z,p);band.rotation.x=0;}}
        cyl(1.1,1.4,4,this.m.copper,side*6,2,-6,p,16);sphere(.65,.9,.08,this.m.fire,side*6,2,-4.9,p);torus(.9,.12,this.m.stone,side*6,2,-4.85,p);}
      for(let i=0;i<8;i++){const a=i/8*TAU;const pane=box(1.2,2.4,.06,i%2?this.m.fire:accent,Math.cos(a)*5,10,Math.sin(a)*5,p);pane.rotation.y=-a;}
    }else if(index===1){
      for(let i=0;i<20;i++){const x=(r()-.5)*16,z=(r()-.5)*16,h=1+r()*4;const ice=cyl(.25,0,h,this.m.ice,x,13-h/2,z,p,5);ice.rotation.z=(r()-.5)*.3;}
      const lens=torus(3,.18,this.m.copper,0,8,0,p);lens.rotation.x=Math.PI/2;const disc=sphere(2.8,.18,2.8,this.m.ice,0,8,0,p);for(let i=0;i<12;i++){const a=i/12*TAU;sphere(.06,.06,.06,this.m.glow,Math.sin(a)*4,9+Math.cos(a)*2,Math.cos(a)*4,p,8);}
    }else if(index===2){
      for(let i=0;i<10;i++){const a=i/10*TAU,x=Math.cos(a)*8,z=Math.sin(a)*8;const root=new THREE.CatmullRomCurve3([new THREE.Vector3(x,0,z),new THREE.Vector3(x*.9,5,z*.9),new THREE.Vector3(x*.4,10,z*.4),new THREE.Vector3(x*.1,13,z*.1)]);mesh(new THREE.TubeGeometry(root,16,.12,6,false),this.m.wood,0,0,0,p);sphere(1.8,.5,1.7,this.m.leafGold,x*.6,9,z*.6,p,10);}
      for(let i=0;i<4;i++){const sail=mesh(new THREE.PlaneGeometry(3,5,5,8),this.m.teal,Math.cos(i*Math.PI/2)*5,8,Math.sin(i*Math.PI/2)*5,p);sail.rotation.y=i*Math.PI/2;sail.rotation.z=.2;}
    }else if(index===3){
      for(const side of [-1,1])for(let i=0;i<4;i++){const plaque=new THREE.Group();plaque.position.set(side*7.8,3.5,-5+i*3.3);plaque.rotation.y=-side*Math.PI/2;p.add(plaque);sphere(.55,.8,.16,this.m.stone,0,0,0,plaque);for(const eye of [-.2,.2])sphere(.1,.05,.04,this.m.dark,eye,.12,.16,plaque);box(.04,.2,.12,this.m.copper,0,-.08,.2,plaque);const halo=torus(.9,.035,this.m.gold,0,.15,0,plaque);}
      for(let i=0;i<8;i++){const pane=box(.8,1.6,.07,this.m.ice,(r()-.5)*11,7+r()*3,(r()-.5)*11,p);pane.rotation.set(r(),r()*TAU,.3);}
    }else if(index===4){
      for(let i=0;i<7;i++){const rib=torus(7,.18,this.m.wood,0,1,-6+i*2,p,Math.PI);rib.scale.y=1.3;}
      for(const side of [-1,1]){cyl(.4,.6,7,this.m.copper,side*6,3.5,0,p);const sail=mesh(new THREE.PlaneGeometry(2.3,5,4,8),this.m.cloth,side*5.8,5,.1,p);sail.rotation.y=side*.35;}
    }else{
      for(let i=0;i<3;i++){const ring=torus(4+i*.8,.12,accent,0,7+i,0,p);ring.rotation.set(Math.PI*.45+i*.25,i*.8,0);}
      for(let i=0;i<6;i++){const a=i/6*TAU;limb(new THREE.Vector3(Math.cos(a)*7,1,Math.sin(a)*7),new THREE.Vector3(Math.cos(a)*3,10,Math.sin(a)*3),.13,this.m.copper,p);sphere(.18,.4,.18,this.m.glow,Math.cos(a)*3,10,Math.sin(a)*3,p);}
    }
  }
  buildCave(cave){
    this.forgetCameraSolids(this.caveGroup);this.caveGroup.traverse(o=>o.geometry?.dispose());this.caveGroup.clear();this.caveKey=cave.id;this.caveGates=[];this.cavePools=[];
    const palettes={hush:['#53727e','#8fd6df'],cistern:['#3d7770','#81d7ba'],mine:['#786448','#eab978'],crypt:['#63576f','#b7a0da']},pal=palettes[cave.kind]||palettes.hush;const rock=this.mat(pal[0],{map:this.tex.stone,roughness:.95,side:THREE.BackSide}),crystal=this.mat(pal[1],{emissive:pal[1],emissiveIntensity:.55,metalness:.25,roughness:.35});
    const rooms=cave.rooms||[];for(const room of rooms){const g=new THREE.Group();g.position.set(room.x,0,room.z);this.caveGroup.add(g);const radius=room.radius||10,r=rng(room.id*197+13);const directions=[];for(const [a,b]of cave.connections||[]){if(a===room.id||b===room.id){const o=rooms.find(v=>v.id===(a===room.id?b:a));if(o)directions.push(new THREE.Vector2(o.x-room.x,o.z-room.z).normalize());}}
      const dome=new THREE.SphereGeometry(radius,40,20,0,TAU,0,Math.PI/2);dome.scale(1,.9,1);const p=dome.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),n=1+Math.sin(x*1.3+z*.6)*.025+Math.cos(z*1.5+y)*.018;p.setXYZ(i,x*n,y*n,z*n);}const idx=dome.index.array,keep=[];for(let i=0;i<idx.length;i+=3){const x=(p.getX(idx[i])+p.getX(idx[i+1])+p.getX(idx[i+2]))/3,z=(p.getZ(idx[i])+p.getZ(idx[i+1])+p.getZ(idx[i+2]))/3,y=(p.getY(idx[i])+p.getY(idx[i+1])+p.getY(idx[i+2]))/3;const v=new THREE.Vector2(x,z).normalize();if(y<4.9&&directions.some(d=>d.dot(v)>.935))continue;keep.push(idx[i],idx[i+1],idx[i+2]);}dome.setIndex(keep);dome.computeVertexNormals();const shell=mesh(dome,rock,0,0,0,g);shell.castShadow=false;
      this.cameraSolid(shell);cyl(radius+.1,radius+.1,.5,this.m.stoneDark,0,-.25,0,g,40);
      for(let i=0;i<18;i++){const a=r()*TAU,rad=4+r()*4,x=Math.sin(a)*rad,z=Math.cos(a)*rad,h=.5+r()*1.5;const spike=cyl(.22,0,h,cave.kind==='mine'&&i%3===0?crystal:this.m.stoneDark,x,5.5+r()*1.5,z,g,5);spike.rotation.z=(r()-.5)*.4;if(i%3===0){const cluster=cyl(0,.15,.8+r(),crystal,x*.83,.5,z*.83,g,5);cluster.rotation.z=(r()-.5)*.4;}}
      if(cave.kind==='mine'){for(const side of [-1,1]){box(.18,.12,radius*1.6,this.m.copper,side*.9,.12,0,g);for(let i=-4;i<=4;i++)box(2.4,.12,.2,this.m.wood,0,.06,i*1.8,g);}for(const side of [-1,1]){box(.3,4,.4,this.m.wood,side*3,2,-4,g);box(6.4,.4,.4,this.m.wood,0,4,-4,g);}}
      if(cave.kind==='crypt'){for(let i=0;i<4;i++){const a=i/4*TAU;const sarc=new THREE.Group();sarc.position.set(Math.sin(a)*6,.1,Math.cos(a)*6);sarc.rotation.y=a;box(1.2,.9,2.6,this.m.stone,0,.45,0,sarc);box(1.4,.15,2.8,this.m.copper,0,.95,0,sarc);torus(.32,.025,this.m.gold,0,1.05,0,sarc);g.add(sarc);}}
      if(cave.kind==='hush'){for(let i=0;i<5;i++){const a=i/5*TAU;this.bell(g,Math.sin(a)*6,3+Math.cos(a),Math.cos(a)*6,.25);}}
      if(cave.kind==='cistern'&&room.id===2){const pool=new THREE.Mesh(new THREE.CircleGeometry(radius-1,40),this.waterMaterial);pool.rotation.x=-Math.PI/2;pool.position.y=-.05;g.add(pool);this.cavePools.push(pool);for(let i=0;i<5;i++){const a=i/5*TAU;cyl(.7,1,.35,this.m.stone,Math.sin(a)*5,.17,Math.cos(a)*5,g,10);}}
      const light=new THREE.PointLight(pal[1],45,22,2);light.position.set(room.x,4,room.z);this.caveGroup.add(light);
      // Water surfaces must remain separate from static batches for sluice movement.
      const pools=new Set(g.children.filter(o=>this.cavePools.includes(o)));for(const pool of pools)pool.removeFromParent();this.batchStatic(g);for(const pool of pools)if(!pool.parent)g.add(pool);
    }
    for(const [a,b]of cave.connections||[]){const ra=rooms.find(v=>v.id===a),rb=rooms.find(v=>v.id===b);if(!ra||!rb)continue;const length=Math.hypot(ra.x-rb.x,ra.z-rb.z),g=new THREE.Group();g.position.set((ra.x+rb.x)/2,0,(ra.z+rb.z)/2);g.rotation.y=Math.atan2(rb.x-ra.x,rb.z-ra.z);this.caveGroup.add(g);box(6,.45,length,this.m.stoneDark,0,-.22,0,g);for(let z=-length/2+5;z<length/2-4;z+=3){const a=torus(3.6,.8,this.m.stoneDark,0,.1,z,g,Math.PI);a.scale.y=1.3;}for(const x of [-3.5,3.5])box(1.2,4,length,this.m.stoneDark,x,2,0,g);box(8,.7,length,this.m.stoneDark,0,5,0,g);this.batchStatic(g);}
    for(const gate of cave.blockedGates||[]){const g=new THREE.Group();g.position.set(gate.x,0,gate.z);const a=rooms.find(v=>v.id===gate.from),b=rooms.find(v=>v.id===gate.to);if(a&&b)g.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);for(let i=-2;i<=2;i++)box(.25,4,.3,this.m.copper,i,2,0,g);this.caveGroup.add(g);this.caveGates.push({o:g,data:gate});}
    const exit=new THREE.Group();exit.position.set(0,0,7);this.arch(exit,4,5,.8);sphere(1.4,2,.15,this.m.glow,0,2,0,exit);this.caveGroup.add(exit);this.batchStatic(exit);
  }
  makeParticles(){
    const count=450,g=new THREE.BufferGeometry(),p=new Float32Array(count*3),r=rng(523);this.particleSeed=[];for(let i=0;i<count;i++){const a=[r()*140-70,r()*30,r()*140-70];p.set(a,i*3);this.particleSeed.push(a);}g.setAttribute('position',new THREE.BufferAttribute(p,3));this.motes=new THREE.Points(g,new THREE.PointsMaterial({color:'#e2ddab',size:.07,transparent:true,opacity:.65,depthWrite:false,blending:THREE.AdditiveBlending}));this.scene.add(this.motes);
    const ring=torus(1,.035,this.m.glow,0,.06,0);ring.rotation.x=Math.PI/2;this.targetRing=ring;this.scene.add(ring);
    this.pulseRing=torus(1,.055,this.m.glow,0,.2,0);this.pulseRing.rotation.x=Math.PI/2;this.pulseRing.visible=false;this.scene.add(this.pulseRing);
  }
  makeWeather(){
    const count=1800,g=new THREE.BufferGeometry(),p=new Float32Array(count*6),r=rng(543);this.rainSeeds=[];for(let i=0;i<count;i++){const x=r()*90-45,y=r()*45,z=r()*90-45;this.rainSeeds.push([x,y,z]);p.set([x,y,z,x-.2,y+1.5,z],i*6);}g.setAttribute('position',new THREE.BufferAttribute(p,3));this.rain=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:'#b9d0d5',transparent:true,opacity:.25,depthWrite:false}));this.rain.visible=false;this.scene.add(this.rain);this.lightning=new THREE.PointLight('#bcd9ff',0,450);this.scene.add(this.lightning);
  }
  makeWildlife(){
    this.birds=[];const r=rng(211);const mat=new THREE.MeshBasicMaterial({color:'#304849',side:THREE.DoubleSide});for(let i=0;i<22;i++){const g=new THREE.Group();const wings=[];for(const side of [-1,1]){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,side*1.4,0,-.3,side*.45,0,.2],3));const wing=new THREE.Mesh(geo,mat);g.add(wing);wings.push(wing);}this.world.add(g);this.birds.push({g,wings,seed:r()*TAU,rad:30+r()*120,alt:20+r()*35});}
  }
  makeEffects(){
    this.sparks=[];const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(1200*3),3));geometry.setAttribute('color',new THREE.BufferAttribute(new Float32Array(1200*3),3));geometry.setDrawRange(0,0);this.sparkPoints=new THREE.Points(geometry,new THREE.PointsMaterial({size:.12,vertexColors:true,transparent:true,opacity:.9,depthWrite:false,blending:THREE.AdditiveBlending}));this.sparkPoints.frustumCulled=false;this.scene.add(this.sparkPoints);this.shakeAmount=0;
    const boltGeo=new THREE.BufferGeometry();boltGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(15*3),3));this.bolt=new THREE.Line(boltGeo,new THREE.LineBasicMaterial({color:'#dbedff',transparent:true,opacity:.9}));this.bolt.visible=false;this.scene.add(this.bolt);
    this.memoryGroup=new THREE.Group();const ghost=this.mat('#a9e1d4',{emissive:'#5daea4',emissiveIntensity:.5,transparent:true,opacity:.2,depthWrite:false,side:THREE.DoubleSide});
    for(const l of landmarks.filter((l,i)=>/ruin|memory|bridge|shrine/.test(l.type)&&i%3===0)){const g=new THREE.Group();g.position.set(l.x,heightAt(l.x,l.z,1),l.z);for(let i=0;i<3;i++){const arch=torus(5,.13,ghost,0,6,-i*7,g,Math.PI);for(const side of [-1,1])cyl(.15,.15,6,ghost,side*5,3,-i*7,g);}this.memoryGroup.add(g);}this.world.add(this.memoryGroup);this.memoryGroup.visible=false;
  }
  setSettings(settings={}){this.settings={...this.settings,...settings};if(settings.shake===false)this.shakeAmount=0;}
  event(event){
    if(!event)return;const type=event.type||event.event;const p=this.state?.player||{x:-250,y:5,z:260};const x=Number.isFinite(event.x)?event.x:p.x,y=Number.isFinite(event.y)?event.y:(p.y||0)+1,z=Number.isFinite(event.z)?event.z:p.z;
    if(['damage','resonance','ability','boss'].includes(type)){
      const c=color(type==='damage'?'#f0b47b':event.tone==='ice'?'#b4e7ff':event.tone==='memory'?'#ccb8ff':event.tone==='wind'?'#c2e9bb':'#ffd290');const n=type==='damage'?28:80;const r=rng(Math.floor(this.clock*1000)+this.sparks.length+1);for(let i=0;i<n&&this.sparks.length<1200;i++){const a=r()*TAU,v=1+r()*5;this.sparks.push({x,y,z,vx:Math.cos(a)*v,vy:2+r()*5,vz:Math.sin(a)*v,life:.5+r()*.8,c});}
      if(this.settings?.shake!==false)this.shakeAmount=Math.max(this.shakeAmount,type==='damage'?.1:.035);
      if(type==='resonance')this.pulseEffect={x,y,z,t:0,color:c};
    }
    if(type==='cinematic'||type==='boss'){
      const title=String(event.title||'');const kind=type==='boss'?'boss':/remember|living world/i.test(title)?'memory':/restored/i.test(title)?'restored':/new way/i.test(title)?'ability':'arrival';
      this.director={kind,t:0,duration:kind==='boss'?2.1:3.2,yaw:this.cameraYaw};
    }
  }
  setQuality(preset='high'){
    if(!['low','medium','high','ultra'].includes(preset))preset='high';if(this.qualityApplied===preset)return;this.qualityApplied=preset;const prev=this.quality;this.quality=preset;const ratio={low:.8,medium:1,high:1.35,ultra:1.8}[preset];this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,ratio));this.renderer.shadowMap.enabled=preset!=='low';const shadow=preset==='ultra'?4096:preset==='high'?2048:1024;if(this.sun.shadow.mapSize.x!==shadow){this.sun.shadow.mapSize.set(shadow,shadow);this.sun.shadow.map?.dispose();this.sun.shadow.map=null;}this.usePost=preset==='high'||preset==='ultra';if(prev!==preset){for(const [k,g]of this.chunks){this.world.remove(g);g.traverse(o=>o.geometry?.dispose());}this.chunks.clear();this.streamKey=null;}this.resize();
  }
  resize(){const w=this.canvas.clientWidth||window.innerWidth,h=this.canvas.clientHeight||window.innerHeight;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.composer?.setSize(w,h);}
  update(state,dt=.016){
    if(!state?.player)return;this.state=state;dt=Math.min(dt,.08);this.clock+=dt;this.elapsed+=dt;this.frame++;const p=state.player,t=this.clock,dungeon=state.location==='dungeon'&&state.dungeon,cave=state.cave;const inside=dungeon||cave;this.world.visible=!inside;this.dungeonGroup.visible=!!dungeon;this.caveGroup.visible=!!cave;this.sky.visible=!inside;this.memoryGroup.visible=!!state.phase;const locationKey=cave?'cave:'+cave.id:dungeon?'dungeon:'+dungeon.id:'world';if(this.locationKey!==locationKey){this.cameraTeleport=true;this.locationKey=locationKey;this.sparks.length=0;}
    if(this.phase!==(state.phase||0)){const previousPhase=this.phase;this.phase=state.phase||0;this.distantTerrain.geometry.dispose();this.distantTerrain.geometry=this.terrainPatch(0,0,1120,140);for(const g of this.chunks.values()){this.world.remove(g);g.traverse(o=>o.geometry?.dispose());}this.chunks.clear();this.streamKey=null;for(const g of this.landmarkGroups)g.position.y=heightAt(g.position.x,g.position.z,this.phase);this.horizonEngine.position.y=heightAt(-220,145,this.phase)+14;this.paths?.traverse(o=>{const p=o.geometry?.attributes.position;if(!p)return;for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,p.getY(i)+heightAt(x,z,this.phase)-heightAt(x,z,previousPhase));}p.needsUpdate=true;o.geometry.computeVertexNormals();});}
    if(dungeon&&this.dungeonKey!==dungeon.id)this.buildDungeon(dungeon);if(cave&&this.caveKey!==cave.id)this.buildCave(cave);
    const y=Number.isFinite(p.y)?p.y:inside?0:heightAt(p.x,p.z,state.phase);this.hero.position.set(p.x,y,p.z);this.hero.rotation.y=p.yaw||0;this.hero.visible=p.hp>0||Math.sin(t*12)>.2;
    this.heroSpeed=Math.hypot(p.x-this.lastPlayer.x,p.z-this.lastPlayer.z)/Math.max(dt,.001);this.animateHumanoid(this.hero,{...p,speed:this.heroSpeed},dt,t,true);this.lastPlayer.set(p.x,y,p.z);
    if(p.mounted){this.hero.position.y+=.45;if(!this.mountModel){this.mountModel=this.makeAnimal('mount');this.scene.add(this.mountModel);}this.mountModel.visible=true;this.mountModel.position.set(p.x,y,p.z);this.mountModel.rotation.y=p.yaw||0;}else if(this.mountModel)this.mountModel.visible=false;
    const hour=Number.isFinite(state.time)?state.time:17.2,angle=(hour-6)/24*TAU,daylight=clamp(Math.sin(angle)*2,0,1),night=1-daylight,storm=state.weather==='storm'?1:state.weather==='rain'?.6:0;
    const skySun=new THREE.Vector3(-Math.cos(angle)*.7,Math.sin(angle)*.8,-.65).normalize();this.sky.position.copy(this.camera.position);this.skyMat.uniforms.time.value=t;this.skyMat.uniforms.night.value=night;this.skyMat.uniforms.storm.value=storm;this.skyMat.uniforms.sunDir.value.copy(skySun);this.sunDisc.position.copy(this.camera.position).addScaledVector(skySun,800);this.sunDisc.visible=!inside&&skySun.y>.02;this.waterMaterial.uniforms.time.value=t;this.waterMaterial.uniforms.night.value=night;this.waterMaterial.uniforms.sun.value.copy(skySun);
    const fogColor=inside?color('#15252b'):color('#a7c8c6').lerp(color('#162535'),night*.88).lerp(color('#647b80'),storm*.55);if(state.phase)fogColor.lerp(color('#8d91ad'),.3);this.scene.background=fogColor;this.scene.fog.color.copy(fogColor);this.scene.fog.density=inside?.025:state.weather==='fog'?.012:state.weather==='snow'?.006:.0021+storm*.002;
    this.sun.intensity=inside?.05:(.35+daylight*3.3)*(1-storm*.7);this.hemi.intensity=inside?.45:.45+daylight*1.5;this.rim.intensity=inside?.1:.3+daylight*.4;this.hemi.color.set(inside?'#63877f':night>.5?'#819ec2':'#dce8d9');this.heroLight.intensity=inside?2:night*1.5+.2;this.heroLight.position.set(p.x,y+2,p.z);
    const lightingSun=skySun.clone();if(lightingSun.y<.05)lightingSun.set(-lightingSun.x,Math.max(.35,-lightingSun.y),-lightingSun.z).normalize();this.sun.position.set(p.x,y,p.z).addScaledVector(lightingSun,200);this.sun.target.position.set(p.x,y,p.z);this.sun.target.updateMatrixWorld();
    this.sun.color.set(night>.5?'#aabedd':'#ffe3ad');
    for(const m of this.windMaterials)if(m.userData.shader)m.userData.shader.uniforms.windTime.value=t;
    if(!inside&&(this.frame%12===0||!this.streamKey))this.stream(p.x,p.z);
    for(const d of this.dynamic){if(d.kind==='banner')d.o.rotation.z=d.base+Math.sin(t*2+d.seed)*.08;if(d.kind==='ring')d.o.rotation.z=t*.025;}
    const live=new Set();for(const e of state.entities||[]){if(e.dead||e.destroyed||e.hidden||Number.isFinite(e.hp)&&e.hp<=0)continue;const eInside=!!e.dungeon||e.location==='dungeon';if(inside?e.dungeon&&e.dungeon!==dungeon?.id||e.location==='world':eInside)continue;if(!inside&&dist(e.x,e.z,p.x,p.z)>200)continue;live.add(e.id);const g=this.entityMeshes.get(e.id)||this.makeEntity(e);g.visible=true;g.position.set(e.x,Number.isFinite(e.y)?e.y:inside?0:heightAt(e.x,e.z,state.phase),e.z);g.rotation.y=e.yaw||0;
      if(e.type==='npc')this.animateHumanoid(g,{...e,speed:e.action==='walk'?2:0},dt,t+String(e.id).length);
      if(e.type==='enemy'||e.type==='boss'){const d=g.userData;if(d.legs)d.legs.forEach((leg,i)=>leg.rotation.x=Math.sin(t*8+i*Math.PI)*(/chase|patrol/.test(e.action)? .3:.04));if(d.head)d.head.rotation.x=e.telegraph>0?-.35:Math.sin(t*2)*.05;if(d.wings)d.wings.forEach((w,i)=>w.rotation.z=Math.sin(t*16)*(i?1:-1)*.65);if(d.core)d.core.material=e.frozen?this.m.ice:e.shocked?this.m.glow:this.m.fire;g.position.y+=Math.sin(t*3)*.025;if(e.size&&e.type!=='boss')g.scale.setScalar(e.size);}
      if(e.type==='mount'||e.type==='wildlife'){g.userData.legs?.forEach((leg,i)=>leg.rotation.x=Math.sin(t*(e.action==='flee'?12:7)+i*Math.PI)*(/graze|drink/.test(e.action)? .025:.22));if(g.userData.lantern)g.userData.lantern.rotation.z=Math.sin(t*3)*.07;}
      if(e.kind==='cart'&&g.userData.cargo){g.userData.cargo.visible=!e.broken;g.rotation.z=e.broken?.12:0;}
      if(e.kind==='sapling'){g.scale.setScalar(.45+clamp(e.growth||0,0,1)*.8);if(g.userData.fruit)g.userData.fruit.visible=!!e.fruitReady;}
      if(e.kind==='beacon'&&g.userData.flame){g.userData.flame.visible=!!e.lit;g.userData.flame.scale.setScalar(1+Math.sin(t*7)*.035);}
      if(e.type==='resonator'){g.userData.ring.rotation.z=t*.2;g.userData.ring.material=e.solved||dungeon?.solved?.includes(e.room)?this.m.glow:this.m.gold;}
      if(e.burning){g.position.y+=Math.sin(t*20)*.015;}
    }
    for(const [id,g]of this.entityMeshes)if(!live.has(id)){g.visible=false;if(g.userData.entityType==='projectile'||g.userData.entityType==='ice'){g.removeFromParent();g.traverse(o=>o.geometry?.dispose());this.entityMeshes.delete(id);}}
    if(dungeon){for(const gate of this.dungeonGates){const current=(dungeon.blockedGates||[]).find(x=>x.from===gate.data.from&&x.to===gate.data.to);gate.o.position.y=mix(gate.o.position.y,(current?.y||gate.data.y||0)+(current?.open?7:0),1-Math.exp(-dt*4));}for(const pool of this.dungeonPools||[])pool.position.y=mix(pool.position.y,(pool.userData.baseY||0)+[-.1,.5,2.5][dungeon.waterLevel||0],1-Math.exp(-dt*2));}if(cave){for(const gate of this.caveGates){const current=(cave.blockedGates||[]).find(x=>x.from===gate.data.from&&x.to===gate.data.to);gate.o.position.y=mix(gate.o.position.y,current?.open?5:0,1-Math.exp(-dt*4));}for(const pool of this.cavePools)pool.position.y=mix(pool.position.y,(cave.waterLevel||0)-.08,1-Math.exp(-dt*2));}
    const target=(state.entities||[]).find(e=>e.id===(state.target?.id||state.target));this.targetRing.visible=!!target;if(target){this.targetRing.position.set(target.x,(Number.isFinite(target.y)?target.y:inside?0:heightAt(target.x,target.z))+.12,target.z);this.targetRing.scale.setScalar(target.type==='boss'?4:1);this.targetRing.rotation.z=t;}
    const pulse=state.pulseTime||state.resonanceTime||0;this.pulseRing.visible=pulse>0;if(pulse>0){this.pulseRing.position.set(p.x,y+.15,p.z);this.pulseRing.scale.setScalar(1+(1-pulse)*15);}
    if(this.pulseEffect){const e=this.pulseEffect;e.t+=dt;this.pulseRing.visible=e.t<1.1;this.pulseRing.position.set(e.x,e.y+.12,e.z);this.pulseRing.scale.setScalar(1+e.t*14);if(e.t>1.1)this.pulseEffect=null;}
    const sp=this.sparkPoints.geometry.attributes.position,sc=this.sparkPoints.geometry.attributes.color;let count=0;for(let i=this.sparks.length-1;i>=0;i--){const s=this.sparks[i];s.life-=dt;if(s.life<=0){this.sparks.splice(i,1);continue;}s.vy-=dt*5;s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;sp.setXYZ(count,s.x,s.y,s.z);sc.setXYZ(count,s.c.r*s.life,s.c.g*s.life,s.c.b*s.life);count++;}sp.needsUpdate=true;sc.needsUpdate=true;this.sparkPoints.geometry.setDrawRange(0,count);
    this.motes.position.set(p.x,y,p.z);const mp=this.motes.geometry.attributes.position;for(let i=0;i<mp.count;i++){const a=this.particleSeed[i];mp.setXYZ(i,a[0]+Math.sin(t*.2+i)*2,(a[1]+t*.18)%30,a[2]+Math.cos(t*.2+i)*2);}mp.needsUpdate=true;this.motes.material.opacity=inside?.25:night>.4?.8:.45;
    const wet=['rain','storm','snow'].includes(state.weather)&&!inside;this.rain.visible=wet;if(wet){this.rain.position.set(p.x,y,p.z);const rp=this.rain.geometry.attributes.position;const snow=state.weather==='snow';for(let i=0;i<this.rainSeeds.length;i++){const a=this.rainSeeds[i],yy=(a[1]-t*(snow?2:25))%45;const ry=yy<0?yy+45:yy;rp.setXYZ(i*2,a[0]+Math.sin(t+i)*(snow?.5:.03),ry,a[2]);rp.setXYZ(i*2+1,a[0]-.2,ry+(snow?.08:1.4),a[2]);}rp.needsUpdate=true;}
    this.lightning.intensity=!inside&&state.weather==='storm'&&Math.sin(t*.71)>.995&&Math.sin(t*45)>.2?1200:0;this.lightning.position.set(p.x+15,y+45,p.z-30);this.bolt.visible=this.lightning.intensity>0;if(this.bolt.visible){const a=this.bolt.geometry.attributes.position;for(let i=0;i<a.count;i++)a.setXYZ(i,p.x+15+Math.sin(i*7+t*9)*2,y+70-i*5,p.z-30+Math.sin(i*13)*2);a.needsUpdate=true;}
    for(const b of this.birds){const a=t*.035+b.seed;b.g.position.set(p.x+Math.sin(a)*b.rad,y+b.alt,p.z+Math.cos(a)*b.rad);b.g.rotation.y=a;b.wings.forEach((w,i)=>w.rotation.z=Math.sin(t*4+b.seed)*(i?1:-1)*.3);b.g.visible=!inside&&state.weather!=='storm';}
    const distance=inside?7:this.distance,orbit=solveCameraOrbit({x:p.x,y,z:p.z},this.cameraYaw,this.cameraPitch,distance,inside?()=>y:(x,z)=>heightAt(x,z,state.phase));const desired=orbit.position,look=orbit.look;
    if(this.director){const d=this.director;d.t+=dt;const progress=clamp(d.t/d.duration,0,1),blend=Math.sin(progress*Math.PI),yaw=d.yaw+(d.kind==='ability'?Math.PI+progress*.3:progress*.8);const radius=d.kind==='ability'?4:d.kind==='restored'?12:10;const cinematic=new THREE.Vector3(p.x+Math.sin(yaw)*radius,y+(d.kind==='restored'?7:d.kind==='ability'?2.6:4),p.z+Math.cos(yaw)*radius);desired.lerp(cinematic,blend*.9);if(d.kind==='boss'){const boss=(state.entities||[]).find(e=>e.type==='boss'&&e.hp>0);if(boss)look.lerp(new THREE.Vector3(boss.x,(boss.y||0)+3,boss.z),blend*.55);}if(progress===1)this.director=null;}
    if(this.director&&!inside)desired.y=Math.max(desired.y,heightAt(desired.x,desired.z,state.phase)+.4);const toCam=desired.clone().sub(look);this.cameraRay.set(look,toCam.clone().normalize());this.cameraRay.far=toCam.length();const activeRoot=cave?this.caveGroup:dungeon?this.dungeonGroup:this.world;const blockers=(this.cameraSolids||[]).filter(o=>{if(!this.belongsTo(o,activeRoot))return false;o.updateWorldMatrix(true,false);const wp=new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);return Math.hypot(wp.x-p.x,wp.z-p.z)<42;});const hits=this.cameraRay.intersectObjects(blockers,false);if(hits.length&&hits[0].distance>.6)desired.copy(look).addScaledVector(toCam.normalize(),Math.max(.55,hits[0].distance-.35));const smooth=1-Math.exp(-dt*8);if(this.cameraTeleport){this.camera.position.copy(desired);this.cameraTeleport=false;}else this.camera.position.lerp(desired,smooth);this.shakeAmount*=Math.exp(-dt*9);if(this.settings?.shake!==false&&this.shakeAmount>.001)this.camera.position.add(new THREE.Vector3(Math.sin(t*93),Math.cos(t*113),0).multiplyScalar(this.shakeAmount));this.hero.visible=this.hero.visible&&this.camera.position.distanceTo(new THREE.Vector3(p.x,y+1.6,p.z))>1.75;this.camera.lookAt(look);
    this.renderer.info.reset();if(this.usePost)this.composer.render();else this.renderer.render(this.scene,this.camera);
    if(this.frame%30===0)this._stats={drawCalls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,geometries:this.renderer.info.memory.geometries,textures:this.renderer.info.memory.textures,chunks:this.chunks.size,quality:this.quality};
  }
  getStats(){return {...this._stats};}
  dispose(){this.scene.traverse(o=>{o.geometry?.dispose();});for(const m of this.materials)m.dispose();Object.values(this.tex).forEach(t=>t.dispose());this.composer?.dispose();this.renderer.dispose();}
}
