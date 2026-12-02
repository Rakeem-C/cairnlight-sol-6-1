const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0));
const display = value => String(value ?? '').replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const tones = {fire:'Ember',ice:'Rime',wind:'Gale',memory:'Echo'};
const defaults = {quality:'high',volume:0.65,sensitivity:1,textScale:1,shake:true,difficulty:'normal',subtitles:true};
const mainQuestIds=['first-light','the-empty-chair','unpicked','two-truths','last-rescue','quiet-engine','returning-home'];
const firstMissingStage=completed=>{const ids=new Set(completed||[]);for(let i=0;i<6;i++)if(!ids.has(`d${i}`))return i;return 6;};
const caveLandmark=l=>/cave|mine|crypt|tunnel|grotto|vault/.test(l?.type||'')||/hushcave|flute-mouth|dry-room/.test(l?.id||'');
const abilityGuides={
  resonance:{id:'resonance',title:'The four-tone fork',keys:'1–4 · R',effect:'Choose any of the four known tones, then sound the fork. Resonance uses stamina and affects nearby enemies, objects and ancient mechanisms.'},
  glide:{id:'glide',title:'Amber sail',keys:'Hold Space while falling',effect:'Unfurl the sail to descend gently and travel forward through the air. Gliding drains stamina; find a place to land before it runs out.'},
  memory:{id:'memory',title:'Memory crossing',keys:'V · Shift worlds',effect:'Step between the living and remembered worlds without spending stamina. Lost paths and hidden rooms may exist on the other side.'},
  climb:{id:'climb',title:'Copper root grip',keys:'C · Climb steep slopes',effect:'Your strengthened grip climbs faster and spends less stamina. Rain no longer slows your climbing grip.'},
  bow:{id:'bow',title:'Witness bow',keys:'G · Shoot',effect:'Your copper darts fly farther and faster, strike twice as hard, and carry your selected elemental tone. Each shot uses a dart.'},
  storm:{id:'storm',title:'Stormglass',keys:'3 or 4 · R near copper',effect:'Sound Gale or Remembrance near a copper conductor. Its shock reaches farther and strikes harder. Wet enemies conduct stronger shocks.'},
  echoStep:{id:'echoStep',title:'Echo step',keys:'Q · Dodge',effect:'Blink farther along your dodge when the destination is clear, with a longer moment of protection. Blocked destinations cannot be crossed.'},
  crown:{id:'crown',title:'The open crown',keys:'3 · R outdoors',effect:'Select Gale and sound the fork in the open world to call the next kind of weather. The crown cannot change the sky from caves or temples.'},
};
export function inventoryAbilityGuides(abilities=[]){const known=new Set(abilities.map(a=>typeof a==='string'?a:a.id||a.name));if(known.has('phase'))known.add('memory');return Object.values(abilityGuides).filter(guide=>known.has(guide.id));}

/** Read-only journal projection. Unknown optional quest stories remain undisclosed. */
export function journalQuestProgress(quest,state={},content={}){
  const flags=state.questFlags||{},completed=state.completed||[],discoveries=state.discoveries||[],abilities=state.abilities||[];
  const giver=(content.npcs||[]).find(n=>n.id===quest.giver)?.name||display(quest.giver==='discovery'?'the hidden place':quest.giver||'your friend');
  const accepted=(state.activeQuests||[]).includes(quest.id)||flags[`accepted:${quest.id}`];
  const source=quest.requires||quest.requirement||quest.objectiveId;
  const requirements=[];
  const add=id=>{
    const landmark=(content.landmarks||[]).find(l=>l.id===id),dungeon=(content.dungeons||[]).find(d=>d.id===id);
    const satisfied=landmark&&caveLandmark(landmark)?!!flags[`cave:${id}`]:!!(flags[id]||flags[`claimed:${id}`]||completed.includes(id)||discoveries.includes(id)||abilities.includes(id));
    let text=dungeon?`Restore ${dungeon.name}`:landmark?`${caveLandmark(landmark)?'Uncover the inner chamber of':'Explore'} ${landmark.name}`:id.startsWith('talked:')?`Speak with ${(content.npcs||[]).find(n=>n.id===id.slice(7))?.name||display(id.slice(7))}`:`Discover ${display(id)}`;
    requirements.push({id,satisfied,text});
  };
  if(typeof source==='string')add(source);else if(Array.isArray(source))source.forEach(add);
  else if(source&&typeof source==='object')for(const [key,amount]of Object.entries(source)){
    const current=key in (state.inventory||{})?state.inventory[key]:key==='discoveries'?discoveries.length:key==='dungeons'?(content.dungeons||[]).filter(d=>completed.includes(d.id)).length:Number(!!flags[key]);
    requirements.push({id:key,satisfied:current>=amount,text:`${key==='discoveries'?'Remember':key==='dungeons'?'Restore':'Gather'} ${amount} ${display(key)} · ${current}/${amount}`});
  }
  const pending=requirements.find(r=>!r.satisfied),done=requirements.filter(r=>r.satisfied).length;
  const ready=requirements.length>0&&!pending;
  const next=!accepted&&quest.giver!=='discovery'?`Speak with ${giver}`:ready?`Return to ${giver}`:pending?.text||quest.objective||quest.hint||quest.steps?.[0]||'Listen for the next thread.';
  return {ready,done,total:requirements.length,next,requirements};
}

export function visibleJournalQuests(quests,state={},content={},completedTab=false){
  const completed=state.completed||[],flags=state.questFlags||{},stage=content.getStoryStage?content.getStoryStage(completed):firstMissingStage(completed);
  const mainId=mainQuestIds[typeof stage==='number'?stage:stage?.id??firstMissingStage(completed)];
  return quests.filter(q=>completedTab?completed.includes(q.id):!completed.includes(q.id)&&((state.activeQuests||[]).includes(q.id)||flags[`accepted:${q.id}`]||q.id===mainId));
}
const controls = `<div class="control-grid"><p><kbd>W A S D</kbd> Move <span>Left stick</span></p><p><kbd>Right drag</kbd> Look <span>Right stick</span></p><p><kbd>Space</kbd> Jump / hold to glide <span>A / Cross</span></p><p><kbd>Shift</kbd> Sprint <span>Left bumper</span></p><p><kbd>C</kbd> Climb <span>Hold A / Cross</span></p><p><kbd>Ctrl</kbd> Crouch</p><p><kbd>E</kbd> Speak / use <span>Y / Triangle</span></p><p><kbd>J / click</kbd> Strike <span>X / Square</span></p><p><kbd>K</kbd> Heavy strike <span>Right trigger</span></p><p><kbd>Q</kbd> Dodge <span>B / Circle</span></p><p><kbd>F</kbd> Guard <span>Left trigger</span></p><p><kbd>Tab</kbd> Lock target</p><p><kbd>R</kbd> Resonance <span>Right bumper</span></p><p><kbd>1 – 4</kbd> Choose tone <span>D-pad up cycles</span></p><p><kbd>H</kbd> Drink a remedy <span>D-pad left</span></p><p><kbd>B</kbd> Call / leave mount <span>Left stick click</span></p><p><kbd>V</kbd> Memory shift <span>After discovery</span></p><p><kbd>M / I / L</kbd> Map / satchel / journal</p><p><kbd>Esc</kbd> Pause <span>Start / Options</span></p></div>`;

export class GameUI {
  constructor(options = {}) {
    this.options = options;
    this.content = options.content || {};
    Object.assign(tones,this.content.toneNames||{});
    this.settings = {...defaults,...options.settings};
    this.started = false;
    this.panel = null;
    this.tab = 'main';
    this.slot = 1;
    this.state = null;
    this.stats = {};
    this.clock = 0;
    this.renderClock = 0;
    this.toastQueue = [];
    this.cinematicHistory=[];this.caption=null;
    this.markers = [];
    this.mapView = {x:0,y:0,zoom:1};
    this.root = document.getElementById('ui') || document.body.appendChild(Object.assign(document.createElement('div'),{id:'ui'}));
    this.root.innerHTML = `<div class="vignette" aria-hidden="true"></div><div class="hud" hidden><div class="hud-top"><div class="vitals"><div class="health-row"><span class="health-icon">✦</span><div class="health-track"><i></i></div><span class="hp-value"></span></div><div class="stamina-track"><i></i></div><div class="region-name"></div></div><div class="compass"><span>W</span><span>N</span><span>E</span><b class="compass-needle">◆</b></div><div class="world-time"></div></div><div class="objective"></div><div class="boss-bar" hidden></div><div class="target-info" hidden></div><div class="hud-bottom"><button class="tone-widget" data-do="tone-next" aria-label="Change resonance tone"><span class="tone-symbol">◈</span><span><small>RESONANCE</small><b></b></span><kbd>1–4</kbd></button><div class="context-action"></div><div class="quick-actions"><button data-do="panel" data-panel="journal"><kbd>L</kbd> Journal</button><button data-do="panel" data-panel="map"><kbd>M</kbd> Atlas</button><button data-do="panel" data-panel="inventory"><kbd>I</kbd> Satchel</button><button data-do="panel" data-panel="pause" aria-label="Pause">Ⅱ</button></div></div><div class="ability-status"></div></div><div class="overlay-host"></div><div class="dialogue-host"></div><div class="toast-stack" aria-live="polite"></div><div class="region-reveal" aria-live="polite"></div>`;
    this.host=this.root.querySelector('.overlay-host');
    this.captionNode=document.createElement('aside');this.captionNode.className='cinematic-caption';this.captionNode.hidden=true;this.captionNode.setAttribute('aria-live','polite');this.root.appendChild(this.captionNode);
    this.dialogueHost=this.root.querySelector('.dialogue-host');
    this.root.addEventListener('click', event => this.handleClick(event));
    this.root.addEventListener('change', event => this.handleSetting(event));
    this.root.addEventListener('input', event => {
      if(event.target.matches('input[type="range"]')) this.handleSetting(event);
    });
    this.root.addEventListener('wheel', event => {
      if(!event.target.closest('.atlas-map'))return;
      event.preventDefault(); this.mapView.zoom=clamp(this.mapView.zoom*(event.deltaY>0?0.9:1.1),0.65,4);this.applyMapTransform();
    },{passive:false});
    this.root.addEventListener('pointerdown',event => {
      const map=event.target.closest('.atlas-map');if(!map || event.button!==0)return;
      this.drag={x:event.clientX,y:event.clientY,baseX:this.mapView.x,baseY:this.mapView.y,moved:false};
      map.setPointerCapture?.(event.pointerId);
    });
    this.root.addEventListener('pointermove',event => {
      if(!this.drag)return;const dx=event.clientX-this.drag.x,dy=event.clientY-this.drag.y;
      if(Math.abs(dx)+Math.abs(dy)>5)this.drag.moved=true;
      this.mapView.x=this.drag.baseX+dx;this.mapView.y=this.drag.baseY+dy;this.applyMapTransform();
    });
    this.root.addEventListener('pointerup',event => {
      if(!this.drag)return;
      if(!this.drag.moved && event.shiftKey){
        const map=this.root.querySelector('.atlas-world');const rect=map.getBoundingClientRect();
        this.markers.push({x:(event.clientX-rect.left)/rect.width*100,y:(event.clientY-rect.top)/rect.height*100});
        this.renderPanel();
      }
      this.drag=null;
    });
    this.root.addEventListener('pointercancel',()=>this.drag=null);
    this.applySettings();this.renderPanel();
  }
  get overlayOpen(){return !this.started || !!this.panel || !!this.state?.dialogue || (!!this.state?.ending&&!this.postgame&&!this.state?.endingSeen) || Number(this.state?.player?.hp)<=0;}
  setContent(content){this.content=content||{};this.renderPanel();}
  setStarted(value){this.started=!!value;this.panel=null;this.postgame=false;this.renderPanel();this.root.querySelector('.hud').hidden=!this.started;}
  toggle(panelName){if(!this.started){if(panelName==='settings'||panelName==='controls'){this.panel=this.panel===panelName?null:panelName;this.renderPanel();}return;}this.panel=this.panel===panelName?null:panelName;this.renderPanel();}
  close(){this.panel=null;this.renderPanel();}
  hasSave(slot){const value=this.options.hasSave;if(typeof value==='function')return !!value(slot);if(Array.isArray(value))return !!value[slot-1];if(value&&typeof value==='object')return !!value[slot];return slot===1&&!!value;}
  action(action,payload){this.options.onAction?.(action,payload);}
  handleClick(event){
    const button=event.target.closest('[data-do]');if(!button)return;
    const action=button.dataset.do;
    if(action==='panel'){this.toggle(button.dataset.panel);return;}
    if(action==='close'){this.close();return;}
    if(action==='slot'){this.slot=Number(button.dataset.slot);this.renderPanel();return;}
    if(action==='start'){this.options.onStart?.(this.slot);return;}
    if(action==='continue'){this.options.onContinue?.(this.slot);return;}
    if(action==='save'){this.options.onSave?.(this.slot);return;}
    if(action==='load'){this.options.onLoad?.(this.slot);return;}
    if(action==='tab'){this.tab=button.dataset.tab;this.renderPanel();return;}
    if(action==='tone-next'){const all=Object.keys(tones);this.action('tone',{tone:all[(all.indexOf(this.state?.tone)+1)%all.length]});return;}
    if(action==='tone'){this.action('tone',{tone:button.dataset.tone});return;}
    if(action==='craft'){this.action('craft',{recipe:button.dataset.recipe||'potion'});return;}
    if(action==='equip'){this.action('equip',{weapon:button.dataset.weapon});return;}
    if(action==='upgrade'){this.action('upgrade',{weapon:button.dataset.weapon});return;}
    if(action==='dialogue'){const choice=this.state?.dialogue?.choices?.[Number(button.dataset.choice)];if(choice){this.action('dialogue',{index:Number(button.dataset.choice)});}else this.action('closeDialogue');return;}
    if(action==='map-center'){this.mapView={x:0,y:0,zoom:1};this.applyMapTransform();return;}
    if(action==='map-clear'){this.markers=[];this.renderPanel();return;}
    if(action==='map-zoom'){this.mapView.zoom=clamp(this.mapView.zoom+Number(button.dataset.delta),0.65,4);this.applyMapTransform();return;}
    if(action==='postgame'){this.postgame=true;this.action('postgame');this.renderPanel();return;}
    if(action==='respawn'){this.action('respawn');return;}
    if(action==='interact'){this.action('interact',{id:this.state?.interact?.id});return;}
    if(action==='heal'){this.action('heal');return;}
  }
  handleSetting(event){const key=event.target.dataset.setting;if(!key)return;this.settings[key]=event.target.type==='checkbox'?event.target.checked:event.target.type==='range'?Number(event.target.value):event.target.value;this.applySettings();this.options.onSettings?.({...this.settings});}
  applySettings(){document.documentElement.style.setProperty('--text-scale',clamp(this.settings.textScale,0.8,1.4));this.root.classList.toggle('reduce-motion',!this.settings.shake);this.renderCaption();}
  slots(){return `<div class="save-slots" aria-label="Save slots">${[1,2,3].map(slot=>`<button data-do="slot" data-slot="${slot}" class="${this.slot===slot?'selected':''}"><small>JOURNEY ${['I','II','III'][slot-1]}</small><span>${this.hasSave(slot)?'Saved journey':'Empty slot'}</span></button>`).join('')}</div>`;}
  frame(title,body,eyebrow='CAIRNLIGHT'){return `<section class="panel" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header class="panel-heading"><div><p class="eyebrow">${esc(eyebrow)}</p><h1>${title}</h1></div><button class="close-button" data-do="close" aria-label="Close panel">× <kbd>Esc</kbd></button></header>${body}</section>`;}
  renderPanel(){
    if(!this.host)return;
    let html='';
    if(this.state?.ending&&!this.postgame&&!this.state?.endingSeen&&!this.panel){const endingTitle=this.state.ending?.title||this.content.ending?.title||'A world made whole';const endingText=typeof this.state.ending==='string'?this.state.ending:this.state.ending.text||this.content.ending?.paragraphs?.join('\n\n')||'The engine falls quiet. Across the nine reaches, small lights answer one another.';html=this.frame('The world remembers.',`<div class="ending-story"><div class="ornament">✧</div><h2>${esc(endingTitle)}</h2>${endingText.split(/\n\s*\n/).map(p=>`<p>${esc(p)}</p>`).join('')}<button class="primary" data-do="postgame">Return to the waking world <span>→</span></button><p class="muted">Your discoveries and unfinished journeys remain.</p></div>`,'THE QUIET ENGINE');}
    else if(this.started&&this.state?.player&&this.state.player.hp<=0&&!this.panel)html=this.frame('A light remains.',`<div class="ending-story"><p>Even now, the cairns remember your way.</p><button class="primary" data-do="respawn">Return to the last cairn <span>→</span></button></div>`,'THE JOURNEY CONTINUES');
    else if(this.panel==='settings')html=this.settingsPanel();
    else if(this.panel==='controls')html=this.frame('Finding your footing',`<p class="panel-intro">The world rewards listening. Speak to its people, follow the copper, and return with new tones.</p>${controls}`,'CONTROLS');
    else if(!this.started)html=`<section class="title-screen"><div class="title-top"><span>AN ORIGINAL FANTASY ADVENTURE</span><span>✦</span></div><div class="title-lockup"><p class="title-prelude">Every silence has a song.</p><h1>CAIRNLIGHT</h1><div class="title-subtitle"><i></i> THE QUIET ENGINE <i></i></div></div><div class="title-bottom"><div class="title-menu">${this.hasSave(this.slot)?'<button class="primary" data-do="continue">Continue journey <span>→</span></button>':''}<button class="${this.hasSave(this.slot)?'secondary':'primary'}" data-do="start">Begin a new journey <span>→</span></button><div class="title-small"><button data-do="panel" data-panel="settings">Settings</button><button data-do="panel" data-panel="controls">How to play</button></div>${this.slots()}</div><p class="title-credit">NINE REACHES. FOUR TONES.<br>ONE WORLD WORTH HEARING.</p></div></section>`;
    else if(this.panel==='pause')html=this.frame('A moment by the fire',`<p class="panel-intro">${esc(this.state?.location||'Somewhere in the nine reaches')} · ${esc(this.state?.weather||'clear skies')}</p><div class="pause-actions"><button class="primary" data-do="close">Return to the road <span>→</span></button><button data-do="panel" data-panel="map">Atlas</button><button data-do="panel" data-panel="journal">Journal</button><button data-do="panel" data-panel="inventory">Satchel</button><button data-do="panel" data-panel="settings">Settings</button><button data-do="panel" data-panel="controls">Controls</button></div>${this.slots()}<div class="save-actions"><button class="secondary" data-do="save">Save journey ${this.slot}</button><button class="secondary" data-do="load" ${this.hasSave(this.slot)?'':'disabled'}>Load journey ${this.slot}</button></div><p class="muted">Saves stay in this browser. Save before leaving the world.</p>`,'REST');
    else if(this.panel==='inventory')html=this.inventoryPanel();
    else if(this.panel==='journal')html=this.journalPanel();
    else if(this.panel==='map')html=this.mapPanel();
    this.host.innerHTML=html;this.root.classList.toggle('has-overlay',!!html);this.host.hidden=!html;this.applyMapTransform();
    this.lastPanelSnapshot=this.panelSnapshot();const canvas=document.getElementById('game');if(canvas)canvas.style.cursor=this.overlayOpen?'default':'grab';
  }
  settingsPanel(){const s=this.settings;return this.frame('Make yourself at home',`<div class="settings-list"><label><span>World detail<small>Lower detail improves performance</small></span><select data-setting="quality">${['low','medium','high','ultra'].map(q=>`<option ${s.quality===q?'selected':''}>${q}</option>`).join('')}</select></label><label><span>Sound<small>Music, atmosphere and effects</small></span><input aria-label="Sound volume" data-setting="volume" type="range" min="0" max="1" step=".05" value="${s.volume}"></label><label><span>Camera sensitivity</span><input aria-label="Camera sensitivity" data-setting="sensitivity" type="range" min=".3" max="2" step=".1" value="${s.sensitivity}"></label><label><span>Text size</span><input aria-label="Text size" data-setting="textScale" type="range" min=".8" max="1.4" step=".1" value="${s.textScale}"></label><label><span>Challenge<small>Adjust danger without changing the story</small></span><select data-setting="difficulty">${['story','normal','hard'].map(q=>`<option ${s.difficulty===q?'selected':''}>${q}</option>`).join('')}</select></label><label><span>Camera shake</span><input data-setting="shake" type="checkbox" ${s.shake?'checked':''}></label><label><span>Scene captions<small>Full scene text remains in the journal</small></span><input data-setting="subtitles" type="checkbox" ${s.subtitles?'checked':''}></label></div><button class="secondary" data-do="close">Done</button>`,'SETTINGS');}
  inventoryPanel(){const s=this.state||{},inv=s.inventory||{},abilities=s.abilities||[];const weapons=[['sabre','Copper sabre','A quick, balanced edge.'],['spear','Tuning spear','Keep danger at a distance.'],['hammer','Bell hammer','Heavy blows break brittle defenses.']];return this.frame('What you carry',`<div class="resource-row">${[['coins','◉','Copper'],['herbs','❧','Herbs'],['ore','◇','Ore'],['potions','♜','Remedies']].map(([key,icon,name])=>`<div><span>${icon}</span><b>${inv[key]||0}</b><small>${name}</small></div>`).join('')}</div><div class="inventory-columns"><section><h2>Arms & craft</h2>${weapons.map(([id,name,desc])=>`<article class="item-card"><div><h3>${name} ${s.player?.weapon===id?'<small>Equipped</small>':''}</h3><p>${desc}</p></div><div class="item-actions"><button class="secondary compact" data-do="equip" data-weapon="${id}">Equip</button></div></article>`).join('')}<article class="item-card"><div><h3>Field remedy</h3><p>Steep gathered herbs into a restoring draught.</p></div><button class="secondary compact" data-do="craft" data-recipe="potion" ${(inv.herbs||0)<2?'disabled':''}>Craft · 2 herbs</button></article><article class="item-card"><div><h3>Heart ring</h3><p>A smith’s copper ring adds 10 maximum health.</p></div><button class="secondary compact" data-do="craft" data-recipe="heart">Forge · 25 copper + 3 ore</button></article><article class="item-card"><div><h3>Copper darts</h3><p>Make fifteen darts for ranged shots. Press G to throw.</p></div><button class="secondary compact" data-do="craft" data-recipe="arrows">Craft · 1 ore</button></article></section><section><h2>The four tones</h2><p class="inventory-teach">All four tones are known. Ancient places teach deeper ways to travel and use their power.</p><div class="tone-collection">${Object.entries(tones).map(([id,name],index)=>{return `<button class="tone-card ${s.tone===id?'selected':''}" data-do="tone" data-tone="${id}"><span>${['✦','❄','≋','◈'][index]}</span><h3>${name}</h3><p>${['Heat, light, and the courage to begin.','Still water, patient bridges, a held breath.','Motion, distant chimes, the lift beneath a fall.','The living shape of what came before.'][index]}</p><small>Tone ${index+1} · ready</small></button>`;}).join('')}</div><h2>The ways you carry</h2><div class="ability-guides">${inventoryAbilityGuides(abilities).map(guide=>`<article><h3>${esc(guide.title)}</h3><kbd>${esc(guide.keys)}</kbd><p>${esc(guide.effect)}</p></article>`).join('')||'<p>The road will teach you.</p>'}</div></section></div>`,'SATCHEL');}
  journalPanel(){if(this.tab==='memories')return this.memoriesPanel();const s=this.state||{},quests=Array.isArray(this.content.quests)?this.content.quests:[],done=s.completed||[],flags=s.questFlags||{};const completed=id=>done.includes(id)||flags[id]==='completed'||flags[id]===true||flags[id]?.completed;const visible=visibleJournalQuests(quests,s,this.content,this.tab==='completed');return this.frame('Threads of the world',`${this.journalTabs()}<div class="journal-layout"><div class="journal-quests">${visible.length?visible.map((q,i)=>`<article class="quest-entry"><span class="quest-index">${String(i+1).padStart(2,'0')}</span><div><p class="eyebrow">${esc(q.region||q.type||'THE NINE REACHES')}</p><h2>${esc(q.name||q.title)}</h2><p>${esc(q.description||q.summary||q.text||'Listen to the people of this reach and uncover what the old world left behind.')}</p><p class="quest-next">${completed(q.id)?'✓ Remembered':esc(journalQuestProgress(q,s,this.content).next)}</p></div></article>`).join(''):`<div class="empty-state"><span>✧</span><h2>${this.tab==='completed'?'The first page is still unwritten.':'Listen for the next thread.'}</h2><p>Talk to the people at the well. Follow the copper road out of home.</p></div>`}</div><aside class="journal-aside"><span class="ornament">◈</span><h2>A traveler’s record</h2><p>Some stories wait in the places you have already passed. Return when the world has taught you a new tone.</p><dl><dt>Discoveries</dt><dd>${s.discoveries?.length||0}</dd><dt>Paths completed</dt><dd>${done.length}</dd><dt>Current reach</dt><dd>${esc(this.lastLocation||'The home valley')}</dd></dl></aside></div>`,'JOURNAL');}
  mapPanel(){const s=this.state||{},discovered=new Set((s.discoveries||[]).map(d=>typeof d==='string'?d:d.id)),regions=this.content.regions||[],landmarks=this.content.landmarks||[];const size=this.content.WORLD_SIZE||520;const bounds=this.content.worldBounds||{minX:-size,maxX:size,minZ:-size,maxZ:size};const extent=(axis,v)=>{const min=bounds[`min${axis}`]??-600,max=bounds[`max${axis}`]??600;return clamp(((v??0)-min)/(max-min)*100,2,98);};const worldPlayer=(s.cave||s.dungeon)?s.returnPosition||s.player:s.player;const px=extent('X',worldPlayer?.x),py=extent('Z',worldPlayer?.z);return this.frame('The nine reaches',`<div class="atlas-toolbar"><p>Drag to pan · Scroll to zoom · Shift-click to mark</p><div><button class="secondary compact" data-do="map-zoom" data-delta="-.2" aria-label="Zoom out">−</button><button class="secondary compact" data-do="map-zoom" data-delta=".2" aria-label="Zoom in">+</button><button class="secondary compact" data-do="map-center">Recenter</button><button class="secondary compact" data-do="map-clear">Clear marks</button></div></div><div class="atlas-map"><div class="atlas-world"><div class="atlas-contours" aria-hidden="true"></div><span class="map-north">N<br>♧</span>${regions.map((r,i)=>{const x=r.x??r.center?.x??((i%3)-1)*350,z=r.z??r.center?.z??(Math.floor(i/3)-1)*350;return `<span class="map-region" style="left:${extent('X',x)}%;top:${extent('Z',z)}%">${esc(r.name||r.title)}</span>`;}).join('')}${landmarks.filter(l=>discovered.has(l.id)).map(l=>`<span class="map-landmark" style="left:${extent('X',l.x??l.position?.x)}%;top:${extent('Z',l.z??l.position?.z)}%" title="${esc(l.name)}"><i>◇</i><small>${esc(l.name)}</small></span>`).join('')}${this.markers.map(m=>`<span class="map-custom" style="left:${m.x}%;top:${m.y}%">⚑</span>`).join('')}<span class="map-player" style="left:${px}%;top:${py}%" title="Nera">◆<small>${s.cave?'Below this place':s.dungeon?'Temple entrance':'You are here'}</small></span></div></div><p class="map-caption"><span>◇ Discovered places</span><span>◆ Nera</span><span>⚑ Your marks</span><span>${discovered.size} places remembered</span></p>`,'ATLAS');}
  applyMapTransform(){const world=this.root.querySelector('.atlas-world');if(world)world.style.transform=`translate(${this.mapView.x}px,${this.mapView.y}px) scale(${this.mapView.zoom})`;}
  panelSnapshot(){const s=this.state||{};if(this.panel==='inventory')return JSON.stringify([s.inventory,s.abilities,s.player?.weapon]);if(this.panel==='journal')return JSON.stringify([s.activeQuests,s.completed,s.questFlags,s.discoveries]);return '';}
  controllerMenu(dt){
    const pad=globalThis.navigator?.getGamepads?.()?.find(p=>p?.connected);if(!pad){this.menuPad=[];return;}
    const previous=this.menuPad||[];this.menuPad=pad.buttons.map(b=>b.pressed);
    const wasOverlayOpen=this.menuWasOpen;this.menuWasOpen=this.overlayOpen;if(!this.overlayOpen)return;
    // Main opens pause during gameplay; consume a later Start press here to resume.
    if(pad.buttons[9]?.pressed&&!previous[9]&&wasOverlayOpen){if(this.panel)this.close();else if(this.started)this.toggle('pause');return;}
    const host=this.host.hidden?this.dialogueHost:this.host;
    const controls=[...host.querySelectorAll('button:not(:disabled),input,select')].filter(el=>el.offsetParent!==null);
    if(!controls.length)return;
    let index=controls.indexOf(document.activeElement);
    this.menuRepeat=Math.max(0,(this.menuRepeat||0)-dt);
    const right=pad.buttons[15]?.pressed||(pad.axes[0]||0)>.55,left=pad.buttons[14]?.pressed||(pad.axes[0]||0)<-.55;
    const focused=controls[index],adjusting=focused&&(focused.type==='range'||focused.tagName==='SELECT');
    if(adjusting&&(left||right)&&this.menuRepeat<=0){const direction=right?1:-1;if(focused.type==='range')focused.value=clamp(Number(focused.value)+direction*Number(focused.step||.1),Number(focused.min),Number(focused.max));else focused.selectedIndex=(focused.selectedIndex+direction+focused.options.length)%focused.options.length;focused.dispatchEvent(new Event('change',{bubbles:true}));this.menuRepeat=.18;}
    const next=pad.buttons[13]?.pressed||(pad.axes[1]||0)>.55||(!adjusting&&right);
    const prev=pad.buttons[12]?.pressed||(pad.axes[1]||0)<-.55||(!adjusting&&left);
    if((next||prev)&&this.menuRepeat<=0){index=(Math.max(index,0)+(next?1:-1)+controls.length)%controls.length;controls[index].focus();controls[index].scrollIntoView({block:'nearest'});this.menuRepeat=.2;}
    if(pad.buttons[0]?.pressed&&!previous[0]){if(index<0){index=0;controls[index].focus();}const element=controls[index];if(element.tagName==='BUTTON')element.click();else if(element.type==='checkbox'){element.checked=!element.checked;element.dispatchEvent(new Event('change',{bubbles:true}));}}
    if(pad.buttons[1]?.pressed&&!previous[1]){if(this.panel)this.close();else if(this.state?.dialogue)this.action('closeDialogue');}
  }
  update(state,stats={},dt=0.016){
    if(!state)return;this.state=state;this.stats=stats||{};this.clock+=dt;this.renderClock+=dt;
    const p=state.player||{};const health=this.root.querySelector('.health-track i'),stamina=this.root.querySelector('.stamina-track i');health.style.width=`${clamp(p.hp/(p.maxHp||100)*100,0,100)}%`;stamina.style.width=`${clamp(p.stamina/(p.maxStamina||100)*100,0,100)}%`;
    this.root.querySelector('.hp-value').textContent=`${Math.ceil(p.hp||0)} / ${p.maxHp||100}`;
    const nearestRegion=(this.content.regions||[]).reduce((best,r)=>!best||Math.hypot(r.x-p.x,r.z-p.z)<Math.hypot(best.x-p.x,best.z-p.z)?r:best,null);const regionName=state.cave?.name||state.regionName||(state.dungeon?this.content.dungeons?.find(d=>d.id===state.dungeon.id)?.name:nearestRegion?.name)||state.location||'The nine reaches';this.root.querySelector('.region-name').textContent=regionName;
    const hours=typeof state.time==='number'?state.time:state.time?.hours||8;this.root.querySelector('.world-time').innerHTML=`<span>${esc(display(state.weather||'clear'))}</span><b>${String(Math.floor(hours)%24).padStart(2,'0')}:${String(Math.floor((hours%1)*60)).padStart(2,'0')}</b>`;
    const tone=state.tone||'fire';this.root.querySelector('.tone-widget b').textContent=tones[tone]||display(tone);this.root.querySelector('.tone-widget').dataset.tone=tone;
    const objective=state.objective||state.currentQuest?.objective||state.currentQuest?.name||(state.cave?state.cave.rooms?.[state.cave.room]?.name:state.dungeon?state.dungeon.rooms?.[state.dungeon.room]?.name:this.content.getNextObjective?.(state.completed)||(this.content.STORY_ACTS||[])[firstMissingStage(state.completed)]?.objective);this.root.querySelector('.objective').innerHTML=objective?`<small>THE ROAD AHEAD</small><span>${esc(objective)}</span>`:'';
    const contextHtml=state.interact?`<button data-do="interact"><kbd>E</kbd><span>${esc(state.interact.label||'Interact')}</span></button>`:'';if(this.lastContextHtml!==contextHtml){this.lastContextHtml=contextHtml;this.root.querySelector('.context-action').innerHTML=contextHtml;}
    const boss=state.boss||stats?.boss||(state.dungeon?.bossHp>0&&state.dungeon.room===7?state.entities?.find(e=>e.type==='boss'&&e.hp>0):null);const bossNode=this.root.querySelector('.boss-bar');bossNode.hidden=!boss;if(boss)bossNode.innerHTML=`<span>${esc(boss.name||'The keeper')}${state.dungeon?.bossPhase?` · ${state.dungeon.bossPhase}`:''}</span><div><i style="width:${clamp((boss.hp??state.dungeon?.bossHp)/(boss.maxHp||1)*100,0,100)}%"></i></div>`;
    const target=state.target;const targetNode=this.root.querySelector('.target-info');targetNode.hidden=!target;if(target)targetNode.textContent=typeof target==='string'?display(target):`${target.name||'Target'} · ${Math.ceil(target.hp||0)}`;
    const abilities=this.root.querySelector('.ability-status');abilities.textContent=p.mounted?'B · Dismount':p.action==='glide'?'Release Space to fold the sail':p.action==='climb'?'C · Let go':state.phase===1?'V · Return to the waking world':'';
    const location=regionName;if(location&&location!==this.lastLocation){if(this.lastLocation&&this.started)this.reveal(location);this.lastLocation=location;}
    const dialogueKey=JSON.stringify(state.dialogue);if(dialogueKey!==this.lastDialogue){this.lastDialogue=dialogueKey;this.renderDialogue();}
    if(state.notification&&state.notification!==this.lastNotification){this.lastNotification=state.notification;this.toast(typeof state.notification==='string'?state.notification:state.notification.text);}
    const terminal=!!state.ending||Number(p.hp)<=0;if(terminal!==this.lastTerminal){this.lastTerminal=terminal;this.renderPanel();}
    if(this.panel&&this.renderClock>.5&&!this.drag&&['inventory','journal'].includes(this.panel)){this.renderClock=0;if(this.panelSnapshot()!==this.lastPanelSnapshot)this.renderPanel();}
    this.toastQueue=this.toastQueue.filter(t=>t.until>this.clock);this.renderToasts();this.renderCaption();this.controllerMenu(dt);
  }
  renderDialogue(){const d=this.state?.dialogue;this.dialogueHost.hidden=!d;if(!d){this.dialogueHost.innerHTML='';return;}this.dialogueHost.innerHTML=`<section class="dialogue" role="dialog" aria-label="Conversation with ${esc(d.name||'a traveler')}"><p class="eyebrow">${esc(d.name||'A familiar voice')}</p><p class="dialogue-text">${esc(d.text)}</p><div class="dialogue-choices">${d.choices?.length?d.choices.map((choice,i)=>`<button data-do="dialogue" data-choice="${i}"><span>${String(i+1).padStart(2,'0')}</span>${esc(choice.label)}<b>→</b></button>`).join(''):'<button data-do="dialogue" data-choice="0">Continue <b>→</b></button>'}</div></section>`;}
  journalTabs(){return '<nav class="panel-tabs">'+[['main','Unfinished paths'],['completed','Completed paths'],['memories','Scene memories']].map(([id,label])=>'<button data-do="tab" data-tab="'+id+'" class="'+(this.tab===id?'selected':'')+'">'+label+'</button>').join('')+'</nav>';}
  memoriesPanel(){return this.frame('The moments we keep',this.journalTabs()+'<div class="scene-memories">'+(this.cinematicHistory.length?[...this.cinematicHistory].reverse().map(scene=>'<article><p class="eyebrow">THE JOURNEY REMEMBERS</p><h2>'+esc(scene.title)+'</h2><p>'+esc(scene.text)+'</p></article>').join(''):'<div class="empty-state"><span>✧</span><h2>The road has just begun.</h2><p>Scenes and newly learned abilities will be recorded here, including when captions are hidden.</p></div>')+'</div>','JOURNAL');}
  cinematic(event){if(!event)return;const title=String(event.title||'A remembered moment'),text=String(event.text||'');if(!text)return;const key=title+'|'+text;if(!this.cinematicHistory.some(scene=>scene.key===key)){this.cinematicHistory.push({key,title,text});this.cinematicHistory=this.cinematicHistory.slice(-50);}this.caption={title,text,until:this.clock+7.5};this.renderCaption();if(this.panel==='journal'&&this.tab==='memories')this.renderPanel();}
  renderCaption(){if(!this.captionNode)return;const caption=this.caption;this.captionNode.hidden=!this.settings.subtitles||!caption||caption.until<=this.clock;if(!caption||this.captionNode.hidden||this.lastCaption===caption)return;this.lastCaption=caption;const html='<p class="eyebrow">'+esc(caption.title)+'</p><p class="cinematic-text">'+esc(caption.text)+'</p><small>Full account · Journal <kbd>L</kbd></small>';if(this.captionNode.innerHTML!==html)this.captionNode.innerHTML=html;}
  reveal(name){const node=this.root.querySelector('.region-reveal');node.innerHTML=`<span>THE NINE REACHES</span><h2>${esc(name)}</h2><i></i>`;node.classList.remove('visible');void node.offsetWidth;node.classList.add('visible');}
  toast(text){if(!text)return;this.toastQueue.push({text:String(text),until:this.clock+5});this.toastQueue=this.toastQueue.slice(-3);this.renderToasts();}
  renderToasts(){const html=this.toastQueue.map(t=>`<div class="toast"><span>✧</span>${esc(t.text)}</div>`).join('');const node=this.root.querySelector('.toast-stack');if(node.innerHTML!==html)node.innerHTML=html;}
  showError(text){this.toast(text);const node=document.createElement('div');node.className='error-banner';node.setAttribute('role','alert');node.textContent=text;this.root.appendChild(node);setTimeout(()=>node.remove(),12000);}
}
