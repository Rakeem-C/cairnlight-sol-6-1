const PREFIX = 'cairnlight-sol61';
export const DEFAULT_SETTINGS = Object.freeze({quality:'high', volume:0.5, sensitivity:1, textScale:1, shake:true, difficulty:'normal', subtitles:true});
const checksum = text => { let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36); };
export function encodeSave(state) {const data=JSON.stringify(state);return JSON.stringify({version:1,data,checksum:checksum(data),date:new Date().toISOString()});}
export function decodeSave(raw) {if(!raw)return null;const file=JSON.parse(raw);if(file.version!==1||typeof file.data!=='string'||checksum(file.data)!==file.checksum)throw new Error('Save integrity check failed');const s=JSON.parse(file.data);if(!s.player||!Number.isFinite(s.player.x)||!Number.isFinite(s.player.z))throw new Error('Save position is invalid');return s;}
export class Saves {
  constructor(){this.available=new Set();this.dbPromise=this.open();}
  async ready(){for(const slot of [1,2,3])if(await this.read(slot))this.available.add(slot);}
  open(){return new Promise(resolve=>{if(!globalThis.indexedDB){resolve(null);return;}const req=indexedDB.open(PREFIX,1);req.onupgradeneeded=()=>{req.result.createObjectStore('saves');};req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null);});}
  async write(slot,state){const raw=encodeSave(state),key=`slot-${slot}`;const db=await this.dbPromise;let durable=false;if(db)try{await new Promise((resolve,reject)=>{const tx=db.transaction('saves','readwrite');tx.objectStore('saves').put(raw,key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});durable=true;}catch{}try{const old=localStorage.getItem(`${PREFIX}-${key}`);if(old)localStorage.setItem(`${PREFIX}-${key}-backup`,old);localStorage.setItem(`${PREFIX}-${key}`,raw);durable=true;}catch{}if(!durable)throw new Error('Browser storage is unavailable. Export a save from Settings.');this.available.add(Number(slot));return raw;}
  async read(slot){const key=`slot-${slot}`,db=await this.dbPromise;const candidates=[];if(db)try{candidates.push(await new Promise((resolve,reject)=>{const r=db.transaction('saves').objectStore('saves').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);}));}catch{}try{candidates.push(localStorage.getItem(`${PREFIX}-${key}`),localStorage.getItem(`${PREFIX}-${key}-backup`));}catch{}for(const raw of candidates)try{const value=decodeSave(raw);if(value)return value;}catch{}return null;}
  has(slot){try{return this.available.has(Number(slot))||!!localStorage.getItem(`${PREFIX}-slot-${slot}`);}catch{return this.available.has(Number(slot));}}
  settings(){try{return {...DEFAULT_SETTINGS,...JSON.parse(localStorage.getItem(`${PREFIX}-settings`)||'{}')};}catch{return {...DEFAULT_SETTINGS};}}
  setSettings(settings){try{localStorage.setItem(`${PREFIX}-settings`,JSON.stringify(settings));}catch{}}
}
