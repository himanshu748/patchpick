import {repoPattern} from './core.mjs';
import {languages,username} from './match.mjs';
const n=x=>Number.isSafeInteger(x)&&x>=0;
const validDate=d=>typeof d==='string'&&Number.isFinite(Date.parse(d));
export function validPick(o){
  const h=o?.health;
  return !!h&&typeof o.repo==='string'&&repoPattern.test(o.repo)&&n(o.number)&&o.number>0&&
    o.key===o.repo+'#'+o.number&&typeof o.title==='string'&&validDate(o.updated)&&
    Array.isArray(o.reasons)&&o.reasons.every(r=>typeof r==='string')&&
    n(h.merged)&&n(h.closed)&&h.merged<=h.closed&&n(h.threads)&&n(h.teamThreads)&&h.teamThreads<=h.threads&&
    (h.replyHours===null||n(h.replyHours))&&n(o.prsChecked)&&n(o.discussion)&&
    (!o.reward||typeof o.reward.url==='string'&&typeof o.reward.label==='string')&&
    (o.via==null||typeof o.via==='string')&&(!o.lang||typeof o.lang==='string');
}
export function searchKey({login='',language='',mode='all'}){
  const args=new URLSearchParams();
  if(login.trim())args.set('user',username(login));
  if(language&&!languages.includes(language))throw Error('Select a supported language.');
  if(language)args.set('language',language);
  if(!args.size&&mode!=='firecrawl')throw Error('Enter a GitHub username or select a language.');
  if(!['all','starter','bounty','firecrawl'].includes(mode))throw Error('Choose a search type.');
  if(mode!=='all')args.set('mode',mode);
  return args.toString();
}
export function parseKey(hash){
  const q=new URLSearchParams(hash);
  const args={login:q.get('user')||'',language:q.get('language')||'',mode:q.get('mode')||'all'};
  return {...args,hash:searchKey(args)};
}
export function validBatch(b){
  return !!b?.person&&validDate(b.at)&&Array.isArray(b.picks)&&b.picks.length<=5&&b.picks.every(validPick)&&
    Array.isArray(b.notes)&&b.notes.every(v=>typeof v==='string')&&
    Array.isArray(b.person.langs)&&b.person.langs.every(x=>typeof x?.lang==='string'&&n(x.count))&&
    n(b.person.owned)&&n(b.person.prCount)&&
    ['screened','checked','overlap','interest','withdrawn','incomplete'].every(k=>n(b.counts?.[k]))&&
    ['changed','unsubstantiated'].every(k=>n(b.counts?.[k]??0))&&
    ['projects','community','rewards','firecrawl'].every(k=>n(b.scanned?.[k]));
}
export function historyEntries(value,now=Date.now()){
  const list=Array.isArray(value)?value:[value];
  return list.filter(r=>{
    if(!r||typeof r.hash!=='string'||!validBatch(r.data)||!r.data.picks.length)return false;
    const at=Date.parse(r.data.at);
    if(at>now+60000||now-at>7*86400000)return false;
    try{
      const {login,language,mode}=parseKey(r.hash);
      return login.toLowerCase()===String(r.data.person.login||'').toLowerCase()&&
        mode===r.data.mode&&(!language||language===r.data.person.langs[0]?.lang);
    }catch{return false}
  }).slice(0,3);
}
export const sameKey=(a,b)=>a.toLowerCase()===b.toLowerCase();
export function remember(history,hash,data){
  return [{hash,data},...history.filter(r=>!sameKey(r.hash,hash))].slice(0,3);
}
