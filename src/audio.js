import {regions} from './content.js';

const midi = note => 440 * 2 ** ((note - 69) / 12);
const clamp = (value,min,max) => Math.max(min,Math.min(max,Number(value)||0));
const distance = (a,b) => Math.hypot((a?.x||0)-(b?.x||0),(a?.z||0)-(b?.z||0));
const minor=[0,2,3,7,10],bright=[0,2,4,7,9],open=[0,2,5,7,9];
const theme=(title,root,tempo,scale,melody,harmony,instrument,level=.58)=>({title,root,tempo,scale,melody,harmony,instrument,level});

// All motifs, arrangements, synth patches and the room impulse below are original.
// A motif is sixteen half-beats; null is an intentional rest, not a random note.
export const AUDIO_THEMES = {
  hearth:theme('Copper gutters',50,76,open,[0,null,2,3,4,null,3,1,2,null,1,null,0,2,null,null],[0,5,0,7],'flute'),
  kiln:theme('Breath in the furnace',48,84,minor,[0,1,null,3,2,null,1,null,0,3,4,null,2,1,null,null],[0,3,7,5],'copper'),
  fen:theme('The water answers',53,70,open,[0,null,3,null,2,1,null,null,4,3,null,1,2,null,0,null],[0,5,2,7],'reed'),
  coast:theme('A road beyond the sea',55,88,bright,[2,3,null,4,3,null,1,2,0,null,2,4,3,1,null,null],[0,7,5,0],'pluck'),
  rime:theme('A chair beneath the ice',57,64,minor,[4,null,null,2,3,null,1,null,0,null,2,null,1,null,null,0],[0,5,3,7],'glass',.5),
  orchard:theme('Names on the branches',52,72,bright,[0,2,null,1,3,null,2,null,4,null,3,1,2,0,null,null],[0,5,7,2],'flute'),
  sere:theme('Sand in the ledger',46,86,minor,[0,null,1,3,null,2,1,null,4,null,3,2,0,null,1,null],[0,7,3,5],'reed'),
  crown:theme('The missing avenue',48,66,open,[3,null,1,null,2,null,0,null,4,3,null,null,2,1,0,null],[0,2,5,7],'copper',.53),
  engine:theme('Room for tomorrow',50,62,open,[0,null,2,null,4,3,null,1,2,null,3,null,0,null,null,null],[0,5,7,0],'choir',.5),
  d0:theme('The glass workers',50,68,minor,[0,0,null,2,3,null,2,1,4,null,3,null,1,2,0,null],[0,3,5,7],'copper',.51),
  d1:theme('An unfinished sky',53,56,open,[4,null,null,2,null,3,null,null,1,null,2,null,0,null,1,null],[0,5,2,7],'glass',.48),
  d2:theme('Roots in the wind',55,78,bright,[0,2,3,null,2,4,null,3,1,null,2,3,0,null,1,null],[0,7,5,2],'pluck',.5),
  d3:theme('The witnesses',48,60,minor,[3,null,2,1,null,0,null,2,4,null,1,null,3,2,null,0],[0,3,7,5],'reed',.48),
  d4:theme('The tide has no border',46,66,open,[0,null,2,3,null,4,3,null,2,1,null,0,1,null,3,null],[0,5,7,2],'flute',.5),
  d5:theme('The quiet that listens',50,64,open,[0,2,null,4,3,null,1,null,2,null,3,4,2,null,0,null],[0,5,2,7],'choir',.52),
  cave:theme('Under the listening stone',45,49,minor,[0,null,null,null,3,null,null,null,1,null,null,2,null,null,null,null],[0,0,3,7],'glass',.35),
};
const characterMotifs={
  vesper:[0,2,null,3,1,null,0,null,2,4,3,null,1,2,0,null],
  toma:[0,3,2,null,4,3,null,2,1,null,3,2,0,null,1,null],
  'aunt-sell':[2,null,1,0,null,2,3,null,4,null,3,1,2,null,0,null],
  default:[0,2,4,3,1,null,0,null,2,3,null,4,2,1,0,null],
};
const instruments={
  flute:{wave:'sine',partial:2,amount:.1,attack:.075,cutoff:1800},
  reed:{wave:'triangle',partial:2,amount:.11,attack:.055,cutoff:1050},
  copper:{wave:'triangle',partial:2.005,amount:.16,attack:.012,cutoff:2100},
  pluck:{wave:'triangle',partial:3,amount:.075,attack:.006,cutoff:2400},
  glass:{wave:'sine',partial:2.003,amount:.12,attack:.009,cutoff:3700},
  choir:{wave:'sine',partial:2,amount:.065,attack:.14,cutoff:1000},
  bass:{wave:'sine',attack:.035,cutoff:550},
};

/** Pure context selection, shared with terminal graph tests. */
export function selectSoundscape(state={}) {
  const player=state.player||{x:0,z:0};
  const nearest=regions.reduce((best,r)=>!best||distance(r,player)<distance(best,player)?r:best,null);
  const region=regions.find(r=>r.id===state.regionId||r.name===state.regionName)||nearest;
  const entities=state.entities||[];
  const threat=entities.some(e=>(e.type==='enemy'||e.type==='boss'||e.hostile)&&e.hp>0&&distance(e,player)<22);
  const town=entities.filter(e=>e.type==='npc'&&distance(e,player)<32).sort((a,b)=>distance(a,player)-distance(b,player))[0];
  let mode=state.cave?'cave':state.dungeon?'dungeon':town?'settlement':'exploration';
  if(threat||state.inCombat||state.combat)mode='combat';
  if(state.boss||(state.dungeon?.room===7&&state.dungeon.bossHp>0))mode='boss';
  const themeKey=state.dungeon&&AUDIO_THEMES[state.dungeon.id]?state.dungeon.id:state.cave?'cave':region?.id||'hearth';
  const hours=typeof state.time==='number'?state.time:state.time?.hours??8;
  return {mode,themeKey,region:region?.id||'hearth',night:hours<6||hours>=19,character:town?.id||'default',phase:clamp(state.dungeon?.bossPhase||state.boss?.phase||1,1,3),interior:!!(state.cave||state.dungeon)};
}

/** Small original ensemble. Never requires audio files, a network request or a model. */
export class GameAudio {
  constructor(options={}) {
    this.options=options;this.context=null;this.volume=.65;this.mode='exploration';this.themeKey='hearth';
    this.soundscape=selectSoundscape();this.step=0;this.nextNote=0;this.walkClock=0;this.time=0;this.combatHold=0;
    this.eventTimes=new Map();this.player={x:0,z:0};this.nodes=[];this.activeSources=new Set();this.disposed=false;
    this.metrics={notes:0,drums:0,skipped:0};this.voiceLimit=56;this.lastMix='';this.dripAt=0;
  }
  async start() {
    if(this.disposed)return;
    if(this.context){if(this.context.state==='suspended')await this.context.resume();return;}
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!this.options.contextFactory&&!Audio)return;
    const ctx=this.context=this.options.contextFactory?this.options.contextFactory():new Audio();
    this.master=ctx.createGain();this.master.gain.value=this.volume*.67;
    this.limiter=ctx.createDynamicsCompressor();this.limiter.threshold.value=-17;this.limiter.knee.value=18;this.limiter.ratio.value=4;this.limiter.attack.value=.01;this.limiter.release.value=.2;
    this.master.connect(this.limiter);this.limiter.connect(ctx.destination);
    this.music=ctx.createGain();this.music.gain.value=.48;this.music.connect(this.master);
    this.effects=ctx.createGain();this.effects.gain.value=.7;this.effects.connect(this.master);
    this.ambience=ctx.createGain();this.ambience.gain.value=.14;this.ambience.connect(this.master);
    this.convolver=ctx.createConvolver();this.convolver.normalize=false;this.convolver.buffer=this.makeImpulse(1.7);
    this.roomSend=ctx.createGain();this.roomSend.gain.value=.7;this.music.connect(this.roomSend);this.roomSend.connect(this.convolver);
    this.effectsSend=ctx.createGain();this.effectsSend.gain.value=.22;this.effects.connect(this.effectsSend);this.effectsSend.connect(this.convolver);
    this.roomWet=ctx.createGain();this.roomWet.gain.value=.08;this.convolver.connect(this.roomWet);this.roomWet.connect(this.master);
    this.delay=ctx.createDelay(.8);this.delay.delayTime.value=.31;this.delayGain=ctx.createGain();this.delayGain.gain.value=.1;this.delay.connect(this.delayGain);this.delayGain.connect(this.music);
    this.noise=this.makeNoise(3);
    this.wind=this.noiseSource(230,.12,this.ambience);this.rain=this.noiseSource(3400,.001,this.ambience);this.cavern=this.noiseSource(115,.001,this.ambience);
    this.nextNote=ctx.currentTime+.1;this.step=0;this.dripAt=ctx.currentTime+3;
    if(this.options.autoSchedule!==false)this.timer=setInterval(()=>this.schedule(),80);
    await ctx.resume();this.schedule();
  }
  makeNoise(seconds) {
    const ctx=this.context,buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*seconds),ctx.sampleRate),values=buffer.getChannelData(0);
    let seed=329713,last=0;for(let i=0;i<values.length;i++){seed=(seed*1664525+1013904223)>>>0;last=(last+(seed/4294967296*2-1)*.05)/1.025;values[i]=last*2.6;}return buffer;
  }
  makeImpulse(seconds) {
    const ctx=this.context,length=Math.ceil(ctx.sampleRate*seconds),buffer=ctx.createBuffer(2,length,ctx.sampleRate);
    for(let channel=0;channel<2;channel++){
      const data=buffer.getChannelData(channel);let seed=7319+channel*811,last=0,energy=0;
      for(let i=0;i<length;i++){seed=(seed*1664525+1013904223)>>>0;last=last*.22+(seed/4294967296*2-1)*.78;data[i]=last*(1-i/length)**2.9*.11;energy+=data[i]*data[i];}
      // Unit-energy tail keeps perceived room gain stable at 44.1/48/96 kHz.
      const normalization=1/Math.sqrt(Math.max(energy,.0001));for(let i=0;i<length;i++)data[i]*=normalization;
      for(const [seconds,amplitude] of [[.024,.23],[.053,.15],[.087,.09]])data[Math.floor((seconds+channel*.004)*ctx.sampleRate)]+=amplitude;
    }return buffer;
  }
  noiseSource(cutoff,level,destination) {
    const ctx=this.context,source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();source.buffer=this.noise;source.loop=true;
    filter.type='lowpass';filter.frequency.value=cutoff;gain.gain.value=level;source.connect(filter);filter.connect(gain);gain.connect(destination);source.start();this.nodes.push(source,filter,gain);return{source,filter,gain};
  }
  track(source,nodes) {
    this.activeSources.add(source);source.onended=()=>{this.activeSources.delete(source);for(const node of nodes){try{node.disconnect();}catch{}}};
  }
  note(note,time,duration=.8,volume=.08,instrument='flute',pan=0,destination=null) {
    const ctx=this.context;if(!ctx||!this.volume||!Number.isFinite(note))return;
    const patch=instruments[instrument]||{wave:instrument,attack:.018,cutoff:1900},partials=patch.partial?2:1;
    if(this.activeSources.size+partials>this.voiceLimit){this.metrics.skipped++;return;}
    const gain=ctx.createGain(),filter=ctx.createBiquadFilter(),oscillators=[];time=Math.max(time,ctx.currentTime);duration=clamp(duration,.06,4.5);
    filter.type='lowpass';filter.frequency.setValueAtTime(patch.cutoff,time);if(instrument==='pluck')filter.frequency.exponentialRampToValueAtTime(550,time+duration);
    gain.gain.setValueAtTime(.0001,time);gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),time+Math.min(patch.attack,duration*.3));gain.gain.exponentialRampToValueAtTime(.0001,time+duration);
    filter.connect(gain);const target=destination||this.music;let panner;
    if(ctx.createStereoPanner){panner=ctx.createStereoPanner();panner.pan.value=clamp(pan,-.85,.85);gain.connect(panner);panner.connect(target);}else gain.connect(target);
    if(!destination&&instrument!=='bass')gain.connect(this.delay);
    for(let index=0;index<partials;index++){
      const osc=ctx.createOscillator(),partialGain=ctx.createGain();osc.type=index?'sine':patch.wave;osc.frequency.value=midi(note)*(index?patch.partial:1);partialGain.gain.value=index?patch.amount:1;
      osc.connect(partialGain);partialGain.connect(filter);oscillators.push(osc);
      this.activeSources.add(osc);osc.onended=()=>{this.activeSources.delete(osc);osc.disconnect();partialGain.disconnect();if(oscillators.every(o=>!this.activeSources.has(o))){filter.disconnect();gain.disconnect();panner?.disconnect();}};
      osc.start(time);osc.stop(time+duration+.03);
    }
    this.metrics.notes++;
  }
  noiseBurst(time,duration,level,frequency,pan=0,destination=null) {
    const ctx=this.context;if(!ctx||!this.volume||this.activeSources.size>=this.voiceLimit)return;
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();time=Math.max(ctx.currentTime,time);source.buffer=this.noise;
    filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=.8;gain.gain.setValueAtTime(Math.max(.0001,level),time);gain.gain.exponentialRampToValueAtTime(.0001,time+duration);source.connect(filter);filter.connect(gain);
    const nodes=[source,filter,gain],target=destination||this.effects;
    if(ctx.createStereoPanner){const p=ctx.createStereoPanner();p.pan.value=clamp(pan,-.9,.9);gain.connect(p);p.connect(target);nodes.push(p);}else gain.connect(target);
    this.track(source,nodes);source.start(time);source.stop(time+duration+.01);
  }
  drum(time,volume=.1,bass=true) {
    const ctx=this.context;if(!ctx||!this.volume||this.activeSources.size>=this.voiceLimit)return;this.metrics.drums++;
    if(!bass){this.noiseBurst(time,.09,volume*.3,1550,0,this.music);return;}
    const osc=ctx.createOscillator(),gain=ctx.createGain();osc.frequency.setValueAtTime(92,time);osc.frequency.exponentialRampToValueAtTime(34,time+.21);gain.gain.setValueAtTime(volume,time);gain.gain.exponentialRampToValueAtTime(.0001,time+.29);osc.connect(gain);gain.connect(this.music);this.track(osc,[osc,gain]);osc.start(time);osc.stop(time+.32);
  }
  arrangement() {
    const s=this.soundscape,base=AUDIO_THEMES[this.themeKey]||AUDIO_THEMES.hearth,score={...base,night:s.night};
    if(s.mode==='settlement'){score.melody=characterMotifs[s.character]||characterMotifs.default;score.tempo=74;score.instrument='flute';}
    if(s.mode==='combat'||s.mode==='boss'){score.tempo=s.mode==='boss'?99+s.phase*8:108;score.root-=5;score.level*=.88;score.night=false;}
    else if(s.night){score.tempo*=.84;score.level*=.73;score.instrument=score.instrument==='copper'?'glass':score.instrument;}
    return score;
  }
  schedule() {
    const ctx=this.context;if(!ctx||ctx.state!=='running'||this.disposed)return;
    // A throttled/background tab never replays minutes of missed music at once.
    if(this.nextNote<ctx.currentTime-.3)this.nextNote=ctx.currentTime+.04;
    const score=this.arrangement(),s=this.soundscape;let scheduled=0;
    while(this.nextNote<ctx.currentTime+.23&&scheduled++<5){
      const time=this.nextNote,index=this.step%16,bar=Math.floor(this.step/16),degree=score.melody[index],root=score.root+score.harmony[bar%score.harmony.length],level=score.level;
      if(degree!==null&&(!score.night||index%2===0))this.note(root+12+score.scale[degree],time,score.instrument==='pluck'?.65:1.2,.062*level,score.instrument,Math.sin(this.step*.7)*.36);
      if(index%4===0){this.note(root-12,time,2.1,.12*level,'bass',-.12);if(!score.night)this.note(root+7,time+.025,1.9,.025*level,'choir',.42);}
      if(index%8===0){this.note(root+12,time+.07,3,.027*level,'choir',-.55);if(!score.night)this.note(root+19,time+.09,2.7,.02*level,'flute',.6);}
      if(s.mode==='combat'||s.mode==='boss'){
        if(index%4===0)this.drum(time,.1*level);if(index%4===2)this.drum(time,.075*level,false);
        if(s.mode==='boss'&&s.phase>=2&&index%2===1)this.note(root+7+score.scale[(index+bar)%5],time,.35,.035*level,'pluck',index%4===1?-.4:.4);
        if(s.mode==='boss'&&s.phase>=3&&index%2===1)this.drum(time,.045*level,false);
      }
      this.step++;this.nextNote+=60/score.tempo/2;
    }
  }
  setVolume(volume) {this.volume=clamp(volume,0,1);if(this.context&&this.master)this.master.gain.setTargetAtTime(this.volume*.67,this.context.currentTime,.06);}
  update(state,dt=.016) {
    if(!state)return;dt=clamp(dt,0,.2);this.time+=dt;this.player=state.player||this.player;
    const next=selectSoundscape(state);if(next.mode==='combat')this.combatHold=2.5;else this.combatHold=Math.max(0,this.combatHold-dt);
    if(this.combatHold>0&&next.mode!=='boss')next.mode='combat';
    if(next.themeKey!==this.themeKey||next.mode!==this.mode)this.step=Math.floor(this.step/16)*16;
    this.soundscape=next;this.themeKey=next.themeKey;this.mode=next.mode;
    const ctx=this.context;if(!ctx)return;
    const mixKey=[next.mode,next.interior,state.weather,next.night].join(':');
    if(mixKey!==this.lastMix){
      this.lastMix=mixKey;const rain=/rain|storm/.test(String(state.weather)),wind=/storm|wind/.test(String(state.weather));
      this.wind.gain.gain.setTargetAtTime(next.interior?.025:wind?.28:.1,ctx.currentTime,1.7);
      this.rain.gain.gain.setTargetAtTime(rain?(next.interior?.025:.3):.001,ctx.currentTime,1.7);
      this.cavern.gain.gain.setTargetAtTime(state.cave?.3:state.dungeon?.12:.001,ctx.currentTime,1.8);
      this.roomWet.gain.setTargetAtTime(state.cave?.4:state.dungeon?.27:.06,ctx.currentTime,1.5);
    }
    if(state.cave&&ctx.currentTime>this.dripAt){this.dripAt=ctx.currentTime+4.8+(this.step%3);this.note(81+(this.step%4)*2,ctx.currentTime,.35,.012,'glass',Math.sin(this.step)*.6,this.effects);}
    const p=state.player||{},moving=/run|sprint|crouch/.test(p.action||'')||p.moving||Math.hypot(p.vx||0,p.vz||0)>1;
    if(moving&&p.grounded!==false&&!p.gliding&&!p.airborne){this.walkClock+=dt;if(this.walkClock>(p.action==='sprint'?.31:.48)){this.walkClock=0;this.event({type:'footstep',surface:state.cave?'stone':state.dungeon?'copper':'earth'});}}else this.walkClock=.25;
  }
  event(event) {
    const ctx=this.context;if(!ctx||ctx.state!=='running'||!this.volume)return;if(typeof event==='string')event={type:event};if(!event)return;
    const type=(event.type==='sound'?event.name:event.type)||event.name||'interact',now=ctx.currentTime,last=this.eventTimes.get(type)??-99;
    if(now-last<(type==='footstep'?.18:.07))return;this.eventTimes.set(type,now);
    const range=Number.isFinite(event.x)?distance(event,this.player):0,level=1/(1+range*.055),pan=Number.isFinite(event.x)?clamp((event.x-(this.player.x||0))/35,-.8,.8):0;
    if(type==='footstep'){this.noiseBurst(now,.065,.1*level,event.surface==='copper'?600:event.surface==='stone'?330:190,pan);return;}
    if(/attack|swing|heavy|dodge/.test(type)){this.noiseBurst(now,.18,.27*level,type==='heavy'?430:930,pan);return;}
    if(/hit|hurt|damage|block|parry/.test(type)){this.noiseBurst(now,.15,.35*level,450,pan);this.note(/block|parry/.test(type)?79:39,now,.22,.12*level,'copper',pan,this.effects);return;}
    if(/death|defeat/.test(type)){[50,48,45].forEach((n,i)=>this.note(n,now+i*.18,.7,.07,'reed',0,this.effects));return;}
    if(/resonan|tone|magic|fire|ice|wind|memory/.test(type)){const root={fire:62,ice:69,wind:67,memory:65}[event.tone||type]||62;[0,7,12,14].forEach((n,i)=>this.note(root+n,now+i*.08,1.2,.06*level,'glass',(i-1.5)*.2,this.effects));return;}
    if(/quest|discover|complete|unlock|reward|save|victory/.test(type)){[62,67,69,74].forEach((n,i)=>this.note(n,now+i*.16,1.1,.06*level,'copper',pan,this.effects));return;}
    if(/heal|craft|potion/.test(type)){[65,69,74].forEach((n,i)=>this.note(n,now+i*.1,.65,.055,'flute',0,this.effects));return;}
    if(/jump|land|mount/.test(type)){this.noiseBurst(now,.11,.16*level,180,pan);return;}
    if(type==='thunder'||type==='explosion'){this.noiseBurst(now,.8,.3*level,100,pan);return;}
    if(type==='cinematic'||type==='boss')return;
    this.note(74,now,.2,.025*level,'glass',pan,this.effects);
  }
  getStats(){return{mode:this.mode,theme:this.themeKey,title:AUDIO_THEMES[this.themeKey]?.title,phase:this.soundscape.phase,night:this.soundscape.night,activeVoices:this.activeSources.size,...this.metrics};}
  dispose() {
    this.disposed=true;clearInterval(this.timer);
    for(const source of [...this.activeSources,...this.nodes]){try{source.stop?.();source.disconnect();}catch{}}
    this.activeSources.clear();this.nodes=[];
    for(const node of [this.music,this.effects,this.ambience,this.roomSend,this.effectsSend,this.convolver,this.roomWet,this.delay,this.delayGain,this.master,this.limiter])try{node?.disconnect();}catch{}
    const closed=this.context?.close();this.context=null;return closed;
  }
}
