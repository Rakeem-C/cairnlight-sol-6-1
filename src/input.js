const dead=value=>Math.abs(value||0)<.16?0:Number(value)||0;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const CAMERA_PITCH=Object.freeze({min:-1.1,max:1.15});
export function readGamepad(pad,previous=[],dt=.016,yaw=0,pitch=.35){
  if(!pad)return {buttons:[],actions:[],x:0,z:0,jump:false,yaw,pitch};
  const buttons=pad.buttons.map(button=>!!button.pressed),edge=index=>buttons[index]&&!previous[index];
  const bindings={1:'dodge',2:'attack',3:'interact',5:'resonate',7:'heavy',9:'pause',10:'mount',12:'toneNext',14:'heal'};
  return {buttons,actions:Object.entries(bindings).filter(([key])=>edge(Number(key))).map(([,action])=>action),
    x:dead(pad.axes[0]),z:-dead(pad.axes[1]),yaw:yaw-dead(pad.axes[2])*dt*2,
    pitch:clamp(pitch+dead(pad.axes[3])*dt*1.4,CAMERA_PITCH.min,CAMERA_PITCH.max),jump:edge(0),
    sprint:buttons[4],block:buttons[6],climb:buttons[0]};
}
export function movementVector(right,forward,yaw){const length=Math.hypot(right,forward);if(length>1){right/=length;forward/=length;}return {moveX:-Math.sin(yaw)*forward+Math.cos(yaw)*right,moveZ:-Math.cos(yaw)*forward-Math.sin(yaw)*right};}
