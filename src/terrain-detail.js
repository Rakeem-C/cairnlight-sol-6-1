import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Original geometry and shaders. This helper has no DOM, assets, network or state.
// The coarse mesh must never overlap a loaded fine patch: on curved slopes its
// planar triangles can rise through the finer terrain even after a small y bias.
const coarseIndices=new WeakMap();
export function sampleGridHeight(x,z,originX,originZ,step,height){
  const ix=Math.floor((x-originX)/step),iz=Math.floor((z-originZ)/step),x0=originX+ix*step,z0=originZ+iz*step,u=(x-x0)/step,v=(z-z0)/step;
  const a=height(x0,z0),b=height(x0+step,z0),c=height(x0,z0+step),d=height(x0+step,z0+step);
  return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
}
export function maskDistantTerrain(geometry,loadedCells,cellSize=64){
  let source=coarseIndices.get(geometry);
  if(!source){source=geometry.index.array.slice();coarseIndices.set(geometry,source);}
  const p=geometry.attributes.position,kept=[];
  for(let i=0;i<source.length;i+=3){const a=source[i],b=source[i+1],c=source[i+2];const x=(p.getX(a)+p.getX(b)+p.getX(c))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;const key=`${Math.floor(x/cellSize)},${Math.floor(z/cellSize)}`;if(!loadedCells.has(key))kept.push(a,b,c);}
  geometry.setIndex(new THREE.BufferAttribute(new source.constructor(kept),1));
  return {originalTriangles:source.length/3,visibleTriangles:kept.length/3};
}

export function createTuftGeometry(blades=4){
  const positions=[],uv=[],indices=[];
  for(let blade=0;blade<blades;blade++){
    const angle=blade*2.399963,height=.45+(Math.sin(blade*7.17)*.5+.5)*.28,width=.065+(blade%3)*.016;
    const bend=.18+(blade%2)*.08,dx=Math.cos(angle),dz=Math.sin(angle),rx=-dz,rz=dx,base=positions.length/3;
    for(let s=0;s<=3;s++){
      const t=s/3,w=width*Math.pow(1-t,.75),cx=dx*bend*t*t,cz=dz*bend*t*t;
      for(const side of [-1,1]){positions.push(cx+rx*w*side,height*t,cz+rz*w*side);uv.push(side>0?1:0,t);}
      if(s<3){const n=base+s*2;indices.push(n,n+2,n+1,n+1,n+2,n+3);}
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();return g;
}

export function createCanopyGeometry(alpine=false){
  const pieces=[];
  if(alpine){
    for(let i=0;i<4;i++){const cone=new THREE.ConeGeometry(.95-i*.16,1.5-i*.1,11,3);const p=cone.attributes.position;for(let j=0;j<p.count;j++){const x=p.getX(j),z=p.getZ(j),a=Math.atan2(z,x);p.setX(j,x*(1+Math.sin(a*7+i)*.13));p.setZ(j,z*(1+Math.cos(a*5)*.09));}cone.translate(0,i*.38,0);cone.computeVertexNormals();pieces.push(cone);}
  }else{
    for(let i=0;i<7;i++){
      const g=new THREE.SphereGeometry(1,9,6),p=g.attributes.position;
      for(let j=0;j<p.count;j++){const x=p.getX(j),y=p.getY(j),z=p.getZ(j),n=1+Math.sin(x*8+z*3+i)*.095+Math.cos(y*9-z*4)*.06;p.setXYZ(j,x*n,y*n,z*n);}
      const a=i*2.399963,rad=i?.66:0;g.scale(i?.54:.69,.43+(i%3)*.06,.48+(i%2)*.1);g.translate(Math.sin(a)*rad,.12+(i%3)*.23,Math.cos(a)*rad);g.computeVertexNormals();pieces.push(g);
    }
  }
  const result=mergeGeometries(pieces,false);pieces.forEach(g=>g.dispose());return result;
}

export function createTerrainMaterial(texture){
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.98,map:texture});
  m.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 terrainPos;');
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nterrainPos=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 terrainPos;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 soil=texture2D(map,terrainPos.xz*.14).rgb;
      float broad=sin(terrainPos.x*.19+sin(terrainPos.z*.12))*sin(terrainPos.z*.17)*.035;
      diffuseColor.rgb*=.86+soil.g*.7+broad;
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      float soilHeight=texture2D(map,terrainPos.xz*.14).g;
      vec3 terrainDx=dFdx(-vViewPosition),terrainDy=dFdy(-vViewPosition);
      vec3 terrainR1=cross(terrainDy,normal),terrainR2=cross(normal,terrainDx);
      float terrainDet=dot(terrainDx,terrainR1);
      vec2 terrainGrad=vec2(dFdx(soilHeight),dFdy(soilHeight))*.19;
      normal=normalize(max(abs(terrainDet),.00000001)*normal-sign(terrainDet)*(terrainGrad.x*terrainR1+terrainGrad.y*terrainR2));
    `);
  };
  m.customProgramCacheKey=()=> 'cairnlight-world-soil-v2';return m;
}

export function createAtmosphereMaterial(){
  return new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{time:{value:0},sunDir:{value:new THREE.Vector3(-.5,.22,-.7)},night:{value:0},storm:{value:0}},vertexShader:`varying vec3 vWorld;void main(){vWorld=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`
    precision highp float;
    varying vec3 vWorld;
    uniform float time,night,storm;
    uniform vec3 sunDir;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
    float fbm(vec2 p){float a=.5,v=0.;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+9.4;a*=.5;}return v;}
    void main(){
      vec3 d=normalize(vWorld);float h=max(d.y,0.);float sun=max(dot(d,normalize(sunDir)),0.);
      vec3 horizon=mix(vec3(.38,.60,.67),vec3(.55,.63,.66),storm);
      vec3 zenith=mix(vec3(.035,.145,.29),vec3(.13,.19,.25),storm);
      vec3 c=mix(horizon,zenith,pow(h,.52));
      c+=vec3(1.,.53,.19)*pow(sun,24.)*.28;
      c+=vec3(1.,.91,.65)*pow(sun,2600.)*2.5;
      vec2 uv=d.xz/max(d.y+.15,.08)*1.8+vec2(time*.0035,time*.0007);
      float cloudNoise=fbm(uv)+fbm(uv*.32+19.)*.12;
      float cloud=smoothstep(mix(.59,.39,storm),mix(.76,.64,storm),cloudNoise)*smoothstep(.015,.23,d.y);
      vec3 cloudColor=mix(vec3(.79,.84,.82)+vec3(.11,.045,.0)*pow(sun,3.),vec3(.28,.35,.39),storm);
      c=mix(c,cloudColor,cloud*mix(.72,.95,storm));
      c=mix(c,vec3(.008,.018,.044)+c*.055,night);
      float stars=step(.9978,hash(floor(d.xz/(d.y+.4)*850.)))*night*smoothstep(.08,.35,d.y);
      c+=stars*.75;
      gl_FragColor=vec4(c,1.);
    }`});
}
