import * as THREE from 'three';

function add(g,geometry,material,x=0,y=0,z=0){const o=new THREE.Mesh(geometry,material);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;g.add(o);return o;}
function box(g,m,w,h,d,x,y,z){return add(g,new THREE.BoxGeometry(w,h,d),m,x,y,z);}
function ball(g,m,r,x,y,z){return add(g,new THREE.SphereGeometry(r,12,8),m,x,y,z);}
function beam(g,m,a,b,r=.04){const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),delta=bv.clone().sub(av);const o=add(g,new THREE.CylinderGeometry(r,r,delta.length(),8),m);o.position.copy(av).add(bv).multiplyScalar(.5);o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return o;}

export function createEquipmentForms(m){
  const sabre=new THREE.Group(),spear=new THREE.Group(),hammer=new THREE.Group();
  // Three tools unfold from the same tuning-staff grip. Each head has a distinct
  // mass, reach and profile; Nera's crooked copper instrument remains recognizable.
  const crescent=new THREE.Shape();crescent.moveTo(-.025,-.12);crescent.bezierCurveTo(.64,.05,.81,.66,.04,1.08);crescent.bezierCurveTo(.39,.65,.3,.28,-.025,.12);crescent.closePath();
  const blade=add(sabre,new THREE.ExtrudeGeometry(crescent,{depth:.045,bevelEnabled:true,bevelSize:.018,bevelThickness:.012,bevelSegments:2,curveSegments:20}),m.gold,0,1.32,-.025);
  beam(sabre,m.copper,[-.12,1.22,0],[.25,1.22,0],.035);ball(sabre,m.glow,.055,.2,1.25,0);
  add(spear,new THREE.ConeGeometry(.12,.75,5),m.gold,0,1.97,0);add(spear,new THREE.CylinderGeometry(.06,.075,.3,10),m.copper,0,1.49,0);for(const side of [-1,1]){const barb=add(spear,new THREE.ConeGeometry(.065,.34,5),m.copper,side*.13,1.74,0);barb.rotation.z=-side*.45;}
  box(hammer,m.stone,.88,.43,.44,0,1.6,0);for(const side of [-1,1]){add(hammer,new THREE.CylinderGeometry(.29,.25,.17,10),m.copper,side*.48,1.6,0).rotation.z=Math.PI/2;box(hammer,m.gold,.035,.47,.48,side*.31,1.6,0);const ring=add(hammer,new THREE.TorusGeometry(.12,.02,6,16),m.glow,side*.58,1.6,0);ring.rotation.y=Math.PI/2;}
  for(const tool of [sabre,spear,hammer])tool.visible=false;
  sabre.visible=true;return {sabre,spear,hammer};
}

export function createCargoCart(m){
  const g=new THREE.Group();
  for(let i=0;i<6;i++)box(g,m.wood,.29,.15,2.4,(i-2.5)*.31,.86,0);
  for(const x of [-.98,.98]){box(g,m.copper,.09,.12,2.6,x,.83,0);for(const z of [-1.05,1.05])box(g,m.wood,.1,1.3,.1,x,1.45,z);for(const y of [1.1,1.65])box(g,m.wood,.08,.12,2.3,x,y,0);beam(g,m.wood,[x*.65,.8,1.1],[x*.65,.6,3.1],.055);}
  for(const z of [-.8,.8]){
    beam(g,m.copper,[-1.15,.47,z],[1.15,.47,z],.065);
    for(const side of [-1,1]){const x=side*1.1;const wheel=add(g,new THREE.TorusGeometry(.43,.07,7,20),m.wood,x,.47,z);wheel.rotation.y=Math.PI/2;const rim=add(g,new THREE.TorusGeometry(.46,.025,5,20),m.copper,x,.47,z);rim.rotation.y=Math.PI/2;for(let i=0;i<6;i++){const a=i/6*Math.PI*2;beam(g,m.copper,[x,.47,z],[x,.47+Math.cos(a)*.39,z+Math.sin(a)*.39],.018);}ball(g,m.gold,.08,x,.47,z);}
  }
  const cargo=new THREE.Group();g.add(cargo);for(let i=0;i<4;i++){const b=box(cargo,m.wood,.68,.65,.68,(i%2-.5)*.75,1.24,Math.floor(i/2)*.75-.4);for(const x of [-.24,.24])box(cargo,m.copper,.045,.7,.71,b.position.x+x,1.24,b.position.z);}
  const cloth=new THREE.PlaneGeometry(2.15,2.5,10,12);cloth.rotateX(-Math.PI/2);const p=cloth.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,2.05+Math.cos(x/1.08*Math.PI/2)*.45+Math.sin(z*4)*.025);}cloth.computeVertexNormals();add(cargo,cloth,m.teal);
  for(const z of [-1.15,0,1.15]){const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(-1.1,2.05,z),new THREE.Vector3(0,2.55,z),new THREE.Vector3(1.1,2.05,z)]);add(g,new THREE.TubeGeometry(curve,12,.025,5,false),m.copper);}
  const bell=add(g,new THREE.ConeGeometry(.14,.2,12,1,true),m.gold,-.72,1.65,1.3);bell.rotation.x=Math.PI;ball(g,m.glow,.06,-.72,1.59,1.3);g.userData.cargo=cargo;return g;
}

export function addLanternHindDetails(g,m){
  for(const side of [-1,1]){
    beam(g,m.copper,[side*.12,1.9,.65],[side*.38,2.38,.43],.025);
    beam(g,m.copper,[side*.38,2.38,.43],[side*.68,2.61,.4],.018);
    beam(g,m.copper,[side*.32,2.27,.47],[side*.38,2.63,.6],.018);
    ball(g,m.gold,.035,side*.68,2.61,.4);
    const tag=box(g,m.copper,.1,.19,.025,side*.19,1.91,.52);tag.rotation.z=side*.2;
  }
  const lantern=new THREE.Group();lantern.position.set(0,1.36,.82);beam(lantern,m.gold,[0,.3,0],[0,.12,0],.012);const shell=add(lantern,new THREE.SphereGeometry(.13,10,8),m.copper);shell.scale.set(1,1.5,1);const light=add(lantern,new THREE.SphereGeometry(.1,10,8),m.fire,0,-.02,.035);light.scale.y=1.2;for(const x of [-.09,.09])box(lantern,m.gold,.018,.25,.025,x,0,.08);g.add(lantern);g.userData.lantern=lantern;return g;
}

export function createConsequenceProp(kind,m){
  const g=new THREE.Group();
  if(kind==='sapling'){
    beam(g,m.wood,[0,0,0],[0,1.65,0],.055);const fruit=new THREE.Group();g.add(fruit);
    for(let i=0;i<5;i++){const a=i*2.399963,x=Math.sin(a)*.65,z=Math.cos(a)*.65,y=.7+i*.2;beam(g,m.copper,[0,y-.25,0],[x,y+.35,z],.023);for(let j=0;j<3;j++){const leaf=add(g,new THREE.SphereGeometry(1,8,5),m.cloth,x+(j-1)*.12,y+.3+j*.08,z);leaf.scale.set(.12,.045,.26);leaf.rotation.set(.2,a+j*.4,.3);}ball(fruit,m.fire,.08,x,y+.14,z);}
    const plate=box(g,m.copper,.19,.26,.025,.14,1.15,.08);plate.rotation.z=.15;for(let i=0;i<3;i++)box(g,m.gold,.11,.009,.03,.14,1.21-i*.045,.1);g.userData.fruit=fruit;
  }else if(kind==='beacon'){
    add(g,new THREE.CylinderGeometry(.62,.9,.45,12),m.stone,0,.22,0);add(g,new THREE.CylinderGeometry(.4,.6,1.6,12),m.stone,0,1.1,0);for(const y of [.7,1.5]){const ring=add(g,new THREE.TorusGeometry(.45,.06,6,24),m.copper,0,y,0);ring.rotation.x=Math.PI/2;}
    const flame=new THREE.Group();flame.position.y=2.4;const light=ball(flame,m.fire,.36,0,0,0);light.scale.y=1.6;g.add(flame);for(let i=0;i<6;i++){const a=i/6*Math.PI*2;beam(g,m.copper,[Math.sin(a)*.5,1.9,Math.cos(a)*.5],[Math.sin(a)*.5,2.95,Math.cos(a)*.5],.035);}
    add(g,new THREE.ConeGeometry(.72,.55,12),m.copper,0,3.15,0);ball(g,m.gold,.1,0,3.5,0);g.userData.flame=flame;
  }
  return g;
}
