import test from 'node:test';
import assert from 'node:assert/strict';
import {GameAudio,AUDIO_THEMES,selectSoundscape} from '../src/audio.js';
import {regions} from '../src/content.js';

// This models WebAudio scheduling and graph lifetime, not audible fidelity.
class Param {
  constructor(value=0){this.value=value;this.events=[];}
  record(method,value,time=0){assert.ok(Number.isFinite(value));assert.ok(Number.isFinite(time));this.value=value;this.events.push({method,value,time});}
  setValueAtTime(value,time){this.record('set',value,time);}
  setTargetAtTime(value,time,constant){assert.ok(constant>0);this.record('target',value,time);}
  exponentialRampToValueAtTime(value,time){assert.ok(value>0);this.record('exponential',value,time);}
}
class Node {
  constructor(ctx,kind){this.ctx=ctx;this.kind=kind;this.connections=[];this.disconnected=false;ctx.nodes.push(this);}
  connect(other){assert.ok(other);this.connections.push(other);return other;}
  disconnect(){this.disconnected=true;this.connections=[];}
}
class Source extends Node {
  constructor(ctx,kind){super(ctx,kind);this.frequency=new Param();this.started=null;this.stopped=null;this.ended=false;}
  start(time=this.ctx.currentTime){assert.ok(time>=this.ctx.currentTime);this.started=time;}
  stop(time=this.ctx.currentTime){this.stopped=time;}
}
class FakeContext {
  constructor(){this.currentTime=0;this.sampleRate=8000;this.state='suspended';this.nodes=[];this.destination=new Node(this,'destination');}
  createGain(){return Object.assign(new Node(this,'gain'),{gain:new Param(1)});}
  createBiquadFilter(){return Object.assign(new Node(this,'filter'),{frequency:new Param(350),Q:new Param(1)});}
  createDynamicsCompressor(){return Object.assign(new Node(this,'compressor'),Object.fromEntries(['threshold','knee','ratio','attack','release'].map(k=>[k,new Param()])));}
  createConvolver(){return new Node(this,'convolver');}
  createDelay(){return Object.assign(new Node(this,'delay'),{delayTime:new Param()});}
  createStereoPanner(){return Object.assign(new Node(this,'panner'),{pan:new Param()});}
  createOscillator(){return new Source(this,'oscillator');}
  createBufferSource(){return new Source(this,'buffer-source');}
  createBuffer(channels,length,sampleRate){assert.ok(length>0);const values=Array.from({length:channels},()=>new Float32Array(length));return{numberOfChannels:channels,length,sampleRate,getChannelData:channel=>values[channel]};}
  async resume(){this.state='running';}
  async close(){this.state='closed';}
  advance(time){this.currentTime=time;for(const node of this.nodes)if(node instanceof Source&&!node.ended&&node.stopped!==null&&node.stopped<=time){node.ended=true;node.onended?.();}}
}
async function setup(){const ctx=new FakeContext(),audio=new GameAudio({contextFactory:()=>ctx,autoSchedule:false});await audio.start();return{audio,ctx};}
const state=(extra={})=>({player:{x:-250,z:260,grounded:true,action:'idle'},time:12,weather:'clear',entities:[],...extra});

test('each authored region and all six temples select distinct original motifs',()=>{
  for(const region of regions)assert.equal(selectSoundscape(state({player:region})).themeKey,region.id);
  const motifs=new Set();for(let id=0;id<6;id++){const key=`d${id}`,choice=selectSoundscape(state({dungeon:{id:key,room:0,bossHp:220}}));assert.equal(choice.mode,'dungeon');assert.equal(choice.themeKey,key);motifs.add(JSON.stringify(AUDIO_THEMES[key].melody));}
  assert.equal(motifs.size,6);
  for(const score of Object.values(AUDIO_THEMES)){assert.equal(score.melody.length,16);for(const degree of score.melody)assert.ok(degree===null||degree>=0&&degree<score.scale.length);}
});

test('settlements, caves, threats, boss phases and night have concrete context selection',()=>{
  assert.equal(selectSoundscape(state({entities:[{id:'vesper',type:'npc',x:-250,z:260}]})).character,'vesper');
  assert.equal(selectSoundscape(state({cave:{id:'hushcave'}})).mode,'cave');
  assert.equal(selectSoundscape(state({entities:[{type:'enemy',hp:1,x:-245,z:260}]})).mode,'combat');
  assert.equal(selectSoundscape(state({entities:[{type:'enemy',hp:0,x:-245,z:260}]})).mode,'exploration');
  const boss=selectSoundscape(state({dungeon:{id:'d4',room:7,bossHp:80,bossPhase:3}}));assert.equal(boss.mode,'boss');assert.equal(boss.phase,3);
  assert.equal(selectSoundscape(state({time:21})).night,true);assert.equal(selectSoundscape(state({time:9})).night,false);
});

test('audio graph builds one bounded stereo impulse and routes through a limiter',async()=>{
  const {audio,ctx}=await setup();
  assert.equal(audio.convolver.buffer.numberOfChannels,2);assert.equal(audio.convolver.buffer.length,ctx.sampleRate*1.7);
  const left=audio.convolver.buffer.getChannelData(0),right=audio.convolver.buffer.getChannelData(1);
  assert.ok(left.some(v=>v!==0));assert.notDeepEqual(left,right);assert.ok(left.every(Number.isFinite));
  for(const channel of [left,right]){const energy=channel.reduce((sum,v)=>sum+v*v,0);assert.ok(energy>.9&&energy<1.4,'Room impulse energy must not amplify with sample rate');}
  assert.ok(audio.master.connections.includes(audio.limiter));assert.ok(audio.limiter.connections.includes(ctx.destination));
  assert.ok(audio.music.connections.includes(audio.roomSend));assert.ok(audio.roomWet.connections.includes(audio.master));
  const count=ctx.nodes.length;await audio.start();assert.equal(ctx.nodes.length,count);
  await audio.dispose();assert.equal(ctx.state,'closed');
});

test('mute suppresses new voices and unmute resumes without a missed-note burst',async()=>{
  const {audio,ctx}=await setup();audio.setVolume(0);ctx.advance(10);const count=ctx.nodes.length,step=audio.step;
  audio.event({type:'sound',name:'resonance',tone:'ice'});audio.schedule();assert.equal(ctx.nodes.length,count);assert.ok(audio.step>step);assert.equal(audio.master.gain.value,0);
  ctx.advance(240);audio.setVolume(.5);audio.schedule();
  const sources=ctx.nodes.slice(count).filter(n=>n instanceof Source);assert.ok(sources.length>0);assert.ok(sources.length<=18);
  for(const source of sources)assert.ok(source.started>=240&&source.started<240.5);
  assert.ok(audio.activeSources.size<=audio.voiceLimit);await audio.dispose();
});

test('night arrangement is slower and quieter, and late boss phases add orchestration',async()=>{
  const {audio,ctx}=await setup();audio.update(state(),.1);const day=audio.arrangement();audio.update(state({time:22}),.1);const night=audio.arrangement();assert.ok(night.tempo<day.tempo);assert.ok(night.level<day.level);
  async function measure(phase){audio.update(state({dungeon:{id:'d0',room:7,bossHp:220,bossPhase:phase}}),.1);audio.step=0;audio.nextNote=ctx.currentTime;const drums=audio.metrics.drums,notes=audio.metrics.notes;for(let i=0;i<17;i++){audio.schedule();ctx.advance(audio.nextNote-.1);}return{drums:audio.metrics.drums-drums,notes:audio.metrics.notes-notes};}
  const first=await measure(1),third=await measure(3);assert.ok(third.drums>first.drums);assert.ok(third.notes>first.notes);await audio.dispose();
});

test('caves increase room reflections and shelter outdoor rain; ambience mixing does not automate every frame',async()=>{
  const {audio}=await setup();audio.update(state({weather:'rain'}),.1);const outsideRain=audio.rain.gain.gain.value,outsideWet=audio.roomWet.gain.value;
  audio.update(state({weather:'rain',cave:{id:'hushcave'}}),.1);assert.ok(audio.rain.gain.gain.value<outsideRain);assert.ok(audio.roomWet.gain.value>outsideWet);assert.ok(audio.cavern.gain.gain.value>.1);
  const events=audio.roomWet.gain.events.length;for(let i=0;i<20;i++)audio.update(state({weather:'rain',cave:{id:'hushcave'}}),.016);assert.equal(audio.roomWet.gain.events.length,events);await audio.dispose();
});

test('provider-style sound envelopes are rate limited even at audio time zero; distant hits attenuate',async()=>{
  const {audio,ctx}=await setup();let calls=[];audio.note=(...args)=>calls.push(args);audio.noiseBurst=()=>{};
  audio.event({type:'sound',name:'hit',x:70,z:0});audio.event({type:'sound',name:'hit',x:70,z:0});assert.equal(calls.length,1);const far=calls[0][3];
  ctx.advance(.1);audio.event({type:'sound',name:'hit',x:0,z:0});assert.equal(calls.length,2);assert.ok(calls[1][3]>far);await audio.dispose();
});

test('sustained event storms cannot exceed the active voice budget; disposal disconnects sources',async()=>{
  const {audio,ctx}=await setup();for(let i=0;i<200;i++)audio.note(60+i%12,ctx.currentTime,4,.05,'glass');assert.ok(audio.activeSources.size<=56);assert.ok(audio.metrics.skipped>0);
  const sources=[...audio.activeSources,...audio.nodes.filter(n=>n instanceof Source)];await audio.dispose();for(const source of sources){assert.ok(source.disconnected);assert.notEqual(source.stopped,null);}assert.equal(audio.activeSources.size,0);assert.equal(audio.context,null);
});
