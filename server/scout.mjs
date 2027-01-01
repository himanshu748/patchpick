const languages = ['all','python','typescript','javascript','go','rust'];
const modes = ['weekly','first'];
export function valid(mode,language) {
  return languages.includes(language) && modes.includes(mode);
}

// One immutable reservation per UTC day and filter, shared across all visitors.
// Failed runs keep their reservation. Never retry a possibly billable timeout.
export async function scout({mode,language,key,cache,request=fetch,day=new Date().toISOString().slice(0,10)}) {
  if (!valid(mode,language) || !key || day<'2027-01-01' || day>'2027-01-26') return null;
  const path = 'scout/'+day+'/'+mode+'-'+language;
  const saved = await cache.read(path+'.json');
  if (saved) return saved;
  await cache.create(path+'.lock',{day});
  const weekly = mode==='weekly';
  const params = {
    maxResults:8,
    ...(language==='all' ? {} : {language}),
    ...(weekly ? {period:'weekly'} : {query:'archived:false good-first-issues:>0 stars:>50',sort:'updated',order:'desc'})
  };
  const endpoint = weekly ? 'repositories-trending' : 'repositories';
  const response = await request('https://api.mindcase.co/v1/data/github/'+endpoint+'/run?wait=true',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(29000),
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},
    body:JSON.stringify({params})
  });
  if (!response.ok) return null;
  const {status,data} = await response.json();
  if (status!=='completed' || !Array.isArray(data)) return null;
  const rows = data.slice(0,8).map(row=>({
    repo:String(row.repository||row.fullName||'').replace(/\s*\/\s*/,'/'),
    description:String(row.description||'').slice(0,350),
    language:String(row.language||'').slice(0,50),
    stars:Number(row.stars)||0,
    gained:weekly && Number.isFinite(row.starsGained) ? row.starsGained : null
  })).filter(row=>/^[\w-]+\/[\w.-]+$/.test(row.repo));
  if (!rows.length) return null;
  const result = {day,rows,source:'Mindcase'};
  await cache.create(path+'.json',result);
  return result;
}
