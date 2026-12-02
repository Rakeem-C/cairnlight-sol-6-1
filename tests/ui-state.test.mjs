import test from 'node:test';
import assert from 'node:assert/strict';
import {Simulation} from '../src/simulation.js';
import * as content from '../src/content.js';
import {GameUI,visibleJournalQuests,journalQuestProgress,inventoryAbilityGuides} from '../src/ui.js';

test('fresh journal shows the current main starter without exposing optional mysteries',()=>{
  const {state}=new Simulation();
  assert.ok(content.quests.length>=18);
  assert.deepEqual(visibleJournalQuests(content.quests,state,content).map(q=>q.id),['first-light']);
  assert.deepEqual(visibleJournalQuests(content.quests,state,content,true),[]);
});

test('accepted quests become visible and completed tab contains only finished quests',()=>{
  const {state}=new Simulation();
  state.activeQuests.push('weather-brothers');state.questFlags['accepted:weather-brothers']=true;
  assert.ok(visibleJournalQuests(content.quests,state,content).some(q=>q.id==='weather-brothers'));
  state.completed.push('weather-brothers','d0');
  assert.deepEqual(visibleJournalQuests(content.quests,state,content,true).map(q=>q.id),['weather-brothers']);
  assert.ok(!visibleJournalQuests(content.quests,state,content).some(q=>q.id==='weather-brothers'));
});

test('journal advances to the actual unmet requirement and then names the return giver',()=>{
  const {state}=new Simulation(),quest=content.quests.find(q=>q.id==='weather-brothers');
  state.activeQuests.push(quest.id);
  let progress=journalQuestProgress(quest,state,content);assert.equal(progress.requirements.find(r=>!r.satisfied).id,'gulltower');
  state.discoveries.push('gulltower');progress=journalQuestProgress(quest,state,content);assert.equal(progress.requirements.find(r=>!r.satisfied).id,'seacave');
  state.questFlags['cave:seacave']=true;progress=journalQuestProgress(quest,state,content);assert.equal(progress.requirements.find(r=>!r.satisfied).id,'talked:petrel');assert.match(progress.next,/Speak with/);
  state.questFlags['talked:petrel']=true;progress=journalQuestProgress(quest,state,content);assert.equal(progress.ready,true);assert.equal(progress.done,3);assert.match(progress.next,new RegExp(content.npcs.find(n=>n.id===quest.giver).name));
});

test('entering a cave does not falsely complete a cave investigation',()=>{
  const {state}=new Simulation(),quest=content.quests.find(q=>q.id==='hollow-footsteps');state.activeQuests.push(quest.id);state.discoveries.push('hushcave');
  assert.equal(journalQuestProgress(quest,state,content).ready,false);
  state.questFlags['cave:hushcave']=true;assert.equal(journalQuestProgress(quest,state,content).ready,true);
});

test('nonlinear dungeon completion retains the first missing canonical story stage',()=>{
  const {state}=new Simulation();state.completed=['d4'];
  assert.deepEqual(visibleJournalQuests(content.quests,state,content).map(q=>q.id),['first-light']);
  state.completed=['d0','d2'];assert.deepEqual(visibleJournalQuests(content.quests,state,content).map(q=>q.id),['the-empty-chair']);
  state.completed=['d0','d1','d2','d3','d4','d5'];assert.deepEqual(visibleJournalQuests(content.quests,state,content).map(q=>q.id),['returning-home']);
});

test('inventory truthfully marks every starter tone ready and teaches earned abilities with real bindings',()=>{
  const {state}=new Simulation();
  const html=GameUI.prototype.inventoryPanel.call({state,frame:(_title,body)=>body});
  assert.doesNotMatch(html,/Seek its ancient chamber/);for(let tone=1;tone<=4;tone++)assert.ok(html.includes(`Tone ${tone} · ready`));
  assert.deepEqual(inventoryAbilityGuides(state.abilities).map(g=>g.id),['resonance']);
  const earned=inventoryAbilityGuides(['resonance','glide','memory','phase','climb','bow','storm','echoStep','crown']);
  assert.equal(earned.filter(g=>g.id==='memory').length,1);
  for(const [id,key]of [['glide','Space'],['memory','V'],['climb','C'],['bow','G'],['storm','R'],['echoStep','Q'],['crown','R']]){
    const guide=earned.find(g=>g.id===id);assert.ok(guide);assert.ok(guide.keys.includes(key));assert.ok(guide.effect.length>40);
  }
  assert.match(earned.find(g=>g.id==='storm').effect,/conductor/);assert.match(earned.find(g=>g.id==='climb').effect,/Rain/);assert.match(earned.find(g=>g.id==='crown').effect,/weather/);
});
