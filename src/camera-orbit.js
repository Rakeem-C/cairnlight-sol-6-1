import * as THREE from 'three';
import {CAMERA_PITCH} from './input.js';

export const CAMERA_PITCH_MIN=CAMERA_PITCH.min;
export const CAMERA_PITCH_MAX=CAMERA_PITCH.max;

// Preserve the orbit ray when terrain approaches the camera. Lifting the endpoint
// above terrain loses the requested angle and makes tall landmarks hard to inspect.
export function solveCameraOrbit(player,yaw,pitch,distance,groundAt){
  pitch=THREE.MathUtils.clamp(pitch,CAMERA_PITCH_MIN,CAMERA_PITCH_MAX);
  const origin=new THREE.Vector3(player.x,player.y+2.1,player.z);
  const direction=new THREE.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
  const clearAt=r=>{const x=origin.x+direction.x*r,z=origin.z+direction.z*r;return origin.y+direction.y*r>=groundAt(x,z)+.32;};
  let radius=Math.max(.5,distance),previous=0;
  for(let step=.4;step<=distance+.399;step+=.4){const at=Math.min(step,distance);if(!clearAt(at)){let low=previous,high=at;for(let i=0;i<7;i++){const mid=(low+high)*.5;if(clearAt(mid))low=mid;else high=mid;}radius=Math.max(.18,low-.04);break;}previous=at;}
  return {position:origin.addScaledVector(direction,radius),look:new THREE.Vector3(player.x,player.y+1.6,player.z),radius,pitch};
}
