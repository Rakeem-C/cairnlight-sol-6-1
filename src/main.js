import './style.css';
import * as content from './content.js';
import {Simulation} from './simulation.js';
import {GameRenderer} from './renderer.js';
import {GameUI} from './ui.js';
import {GameAudio} from './audio.js';
import {Saves} from './save.js';
import {readGamepad,movementVector,CAMERA_PITCH} from './input.js';
import {frameTiming} from './timing.js';

const saves=new Saves();
let settings=saves.settings(), sim=new Simulation(), started=false, slot=1, autosave=0, last=performance.now(), frames=0, fps=60, frameTime=0, mouseDown=false, lastDiagnostic=0;
const keys=new Set(), pressed=new Set();
let renderer, ui, audio;
const canvas=document.querySelector('#game');
function act(action,payload){try{sim.act(action,payload);}catch(error){console.error('Action failed',action,error);ui?.toast('That action could not be completed. Your save is safe.');}}
async function save(show=true){if(!started)return;try{await saves.write(slot,sim.snapshot());if(show)ui.toast('Journey saved.');}catch(error){ui.toast(error.message);}}
async function begin(nextSlot,load){slot=Number(nextSlot)||1;const saved=load?await saves.read(slot):null;if(load&&!saved){ui.toast('No valid save in this slot. Choose a new journey.');return;}sim=new Simulation(saved);sim.state.difficulty=settings.difficulty;started=true;autosave=0;ui.setStarted(true);await audio.start();audio.setVolume(settings.volume);ui.toast(load?'The cairn remembers. Welcome back.':'The bell has fallen silent. Find Vesper by the hearth.');canvas.focus();}
function applySettings(next){settings={...settings,...next};saves.setSettings(settings);if(renderer&&renderer.quality!==settings.quality)renderer.setQuality(settings.quality);renderer?.setSettings?.(settings);audio?.setVolume(settings.volume);document.documentElement.style.setProperty('--text-scale',String(settings.textScale||1));if(sim?.state)sim.state.difficulty=settings.difficulty;}
try{
 renderer=new GameRenderer(canvas,{quality:settings.quality,settings});audio=new GameAudio();
 ui=new GameUI({content,onAction:act,onStart:s=>begin(s,false),onContinue:s=>begin(s,true),onSave:s=>{slot=Number(s)||slot;save();},onLoad:s=>begin(s,true),onSettings:applySettings,hasSave:s=>saves.has(s),settings});
 applySettings(settings);
 saves.ready().then(()=>{if(!started)ui.renderPanel();});
}catch(error){console.error(error);document.body.innerHTML=`<div style="padding:3rem;color:#f4e5c9;background:#0c191e;font:20px Georgia;height:100vh"><h1>Cairnlight could not open</h1><p>This game requires WebGL2 in a modern desktop browser. Enable hardware acceleration and reload.</p><pre>${String(error.message).replace(/[<>]/g,'')}</pre></div>`;throw error;}

const bindings={KeyE:'interact',KeyJ:'attack',KeyK:'heavy',KeyQ:'dodge',KeyR:'resonate',Tab:'target',KeyH:'heal',KeyV:'phase',KeyB:'mount',KeyT:'rest',KeyG:'ranged'};
addEventListener('keydown',event=>{
 if(['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName))return;
 if(['Space','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code))event.preventDefault();
 if(event.repeat){keys.add(event.code);return;}keys.add(event.code);pressed.add(event.code);
 if(event.code==='Escape'){if(sim.state.dialogue)act('closeDialogue');else if(started){if(ui.panel)ui.close();else ui.toggle('pause');}return;}
 if(!started)return;
 const panels={KeyM:'map',KeyI:'inventory',KeyL:'journal'};if(panels[event.code]){ui.toggle(panels[event.code]);return;}
 if(ui.overlayOpen){if(sim.state.dialogue&&/^Digit[1-9]$/.test(event.code))act('dialogue',{index:Number(event.code.slice(-1))-1});return;}
 if(event.code==='Space')act('jump');
 if(/^Digit[1-4]$/.test(event.code))act('tone',{tone:['fire','ice','wind','memory'][Number(event.code.slice(-1))-1]});
 else if(bindings[event.code])act(bindings[event.code]);
 if(event.code==='F5'){event.preventDefault();save();}
});
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>{keys.clear();pressed.clear();mouseDown=false;});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{canvas.focus();if(!started||ui.overlayOpen)return;if(e.button===0)act('attack');if(e.button===2){mouseDown=true;canvas.setPointerCapture?.(e.pointerId);}});
canvas.addEventListener('pointerup',()=>mouseDown=false);
canvas.addEventListener('pointermove',e=>{if(mouseDown&&started&&!ui.overlayOpen){renderer.cameraYaw-=e.movementX*.004*(settings.sensitivity||1);renderer.cameraPitch=Math.max(CAMERA_PITCH.min,Math.min(CAMERA_PITCH.max,(renderer.cameraPitch??.35)+e.movementY*.003*(settings.sensitivity||1)));}});
canvas.addEventListener('wheel',e=>{e.preventDefault();if(renderer.distance!==undefined)renderer.distance=Math.max(4,Math.min(22,renderer.distance+e.deltaY*.01));},{passive:false});
addEventListener('resize',()=>renderer.resize());
let padButtons=[];
function controller(dt){
 const pad=navigator.getGamepads?.()?.find(p=>p?.connected);
 if(ui.overlayOpen){padButtons=pad?.buttons.map(b=>b.pressed)||[];return {x:0,z:0};}
 const result=readGamepad(pad,padButtons,dt,renderer.cameraYaw||0,renderer.cameraPitch??.35);
 padButtons=result.buttons;renderer.cameraYaw=result.yaw;renderer.cameraPitch=result.pitch;
 for(const action of result.actions){if(action==='pause')ui.toggle('pause');else if(started){if(action==='toneNext'){const tones=['fire','ice','wind','memory'];act('tone',{tone:tones[(tones.indexOf(sim.state.tone)+1)%4]});}else act(action);}}
 return result;
}

function frame(now){const {dt,elapsed}=frameTiming(now,last);last=now;frames++;frameTime+=elapsed;if(frameTime>.5){fps=Math.round(frames/frameTime);frames=0;frameTime=0;}
 try{
 const pad=controller(dt);
 if(started&&!ui.overlayOpen){let x=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+pad.x;let f=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)+pad.z;const len=Math.hypot(x,f);if(len>1){x/=len;f/=len;}const yaw=renderer.cameraYaw||0;
 sim.step(dt,{...movementVector(x,f,yaw),lookYaw:yaw,sprint:keys.has('ShiftLeft')||keys.has('ShiftRight')||pad.sprint,jump:pressed.has('Space')||pad.jump,climb:keys.has('KeyC')||pad.climb,glide:keys.has('Space')||pad.climb,block:keys.has('KeyF')||pad.block,crouch:keys.has('ControlLeft')});autosave+=dt;if(autosave>30){autosave=0;save(false);}
 }
 for(const event of sim.drainEvents()){audio.event(event);renderer.event?.(event);if(event.type==='cinematic')ui.cinematic?.(event);if(event.type==='toast'||event.type==='discovery'||event.type==='quest')ui.toast(event.text||event.message||event.name||'A new memory awakens.');if(event.type==='boss'&&event.defeated)save(false);}
 renderer.update(sim.state,dt);if(now-lastDiagnostic>250){lastDiagnostic=now;const s=sim.state;canvas.dataset.telemetry=JSON.stringify({version:'0.1.0-sol-6-1',started,frameMs:+(elapsed*1000).toFixed(1),player:{x:+s.player.x.toFixed(2),y:+s.player.y.toFixed(2),z:+s.player.z.toFixed(2),hp:s.player.hp,stamina:+s.player.stamina.toFixed(1),action:s.player.action},location:s.cave?'cave':s.location,cave:s.cave?.id,dungeon:s.dungeon?.id,room:s.cave?.room??s.dungeon?.room,phase:s.phase,weather:s.weather,time:s.time,tone:s.tone,abilities:s.abilities,discoveries:s.discoveries,completed:s.completed,interact:s.interact,fps,audio:audio.context?.state||'not-started',render:renderer.getStats?.(),input:{keys:[...keys],cameraYaw:renderer.cameraYaw,cameraPitch:renderer.cameraPitch,gamepad:(navigator.getGamepads?.()||[]).filter(p=>p?.connected).map(p=>({axes:[...p.axes],pressed:p.buttons.map((b,i)=>b.pressed?i:-1).filter(i=>i>=0)}))},error:window.__lastGameError||null});}audio.update(sim.state,dt);ui.update(sim.state,{...renderer.getStats?.(),fps},dt);pressed.clear();
 }catch(error){console.error('Frame error',error);if(!window.__lastGameError){window.__lastGameError=String(error.stack);ui.showError?.('An unexpected error occurred. Reload to recover your last autosave.');}}
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
addEventListener('pagehide',()=>{if(started){try{saves.write(slot,sim.snapshot());}catch{}}});
// Read-only instrumentation is intentionally exposed for reproducible performance and state checks.
window.__CAIRNLIGHT__={get state(){return structuredClone(sim.state);},get stats(){return {...renderer.getStats?.(),fps,audio:audio.context?.state||'not-started'};},get started(){return started;},get version(){return '0.1.0-sol-6-1';},save:()=>save(),exportSave:()=>{const blob=new Blob([JSON.stringify(sim.snapshot())],{type:'application/json'});const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='cairnlight-journey.json';link.click();URL.revokeObjectURL(link.href);}};
