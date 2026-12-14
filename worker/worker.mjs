import { healthHistory, recordHealth } from "./health.mjs";
import { overview } from "./overview.mjs";
import { normalizeNickname } from './nicknames.mjs';
import {leaderboard} from './rank.mjs';
import home from './site.mjs';
import {stats,day} from './stats.mjs';
import readonly from './readonly.mjs';
const pathPrefix='/community';
const categories=new Set('sponsor selfpromo exclusive_access interaction poi_highlight intro outro preview padding filler jumpscare music_offtopic'.split(' '));
const byAction={
 skip:new Set('sponsor selfpromo interaction intro outro preview padding filler music_offtopic'.split(' ')),
 mute:new Set('sponsor selfpromo interaction intro outro preview mute filler jumpscare'.split(' ')),
 poi:new Set(['poi_highlight']),
 full:new Set(['sponsor','selfpromo','exclusive_access'])
};
const validVideo=(bv,cid)=>typeof bv==='string'&&typeof cid==='string'&&/^BV[A-Za-z0-9]{10}$/.test(bv)&&/^[1-9][0-9]{0,19}$/.test(cid);
const num=x=>typeof x==='number'&&isFinite(x)&&x>=0&&x<=86400;
const validMark=(s,e,c,a)=>num(s)&&num(e)&&typeof c==='string'&&categories.has(c)&&typeof a==='string'&&Object.hasOwn(byAction,a)&&byAction[a].has(c)&&
 (a==='full'?s===0&&e===0:a==='poi'?s===e:e>s);
const idFor=(bv,cid,s,e,c,a)=>btoa(JSON.stringify([bv,cid,s,e,c,a])).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
function parseTarget(id){
 if(typeof id!=='string'||!/^[A-Za-z0-9_-]{12,220}$/.test(id))return null;
 try{
  const t=JSON.parse(atob(id.replaceAll('-','+').replaceAll('_','/')));
  return Array.isArray(t)&&t.length===6&&validVideo(...t.slice(0,2))&&validMark(...t.slice(2))&&idFor(...t)===id?t:null;
 }catch{return null;}
}
const out=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8',
 'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'content-type',
 'cache-control':'no-store',link:'<https://creativecommons.org/licenses/by-nc-sa/4.0/>; rel="license"'}});
const edgeCache=()=>typeof caches!=="undefined"&&caches.default?caches.default:null;
const rankSorts = ["submissions", "ms", "votes", "skips", "ports"];
async function purgeLeaderboardCache(origin) {
 const cache = edgeCache();
 if (!cache) return;
 const urls = [origin + pathPrefix + "/api/communityStats", ...rankSorts.map(sort => origin + "/stats?sort=" + sort)];
 // A failed eviction must not turn a committed submission into a failed request.
 await Promise.allSettled(urls.map(url => cache.delete(new Request(url))));
}
const failure=(s,error)=>out({error},s);
async function readJSON(request){
 if (!(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))throw Error('invalid content type');
 const reader=request.body?.getReader(); if(!reader)throw Error('empty body');
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let text='',size=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();throw Error('too big');}text+=decoder.decode(value,{stream:true});}
 return JSON.parse(text+decoder.decode());}finally{reader.releaseLock();}
}
async function digest(x){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x)))].map(c=>c.toString(16).padStart(2,'0')).join('');}
async function count(db,bucket,limit){
 return db.prepare('INSERT INTO community_budget(bucket,n) VALUES (?,1) ON CONFLICT(bucket) DO UPDATE SET n=n+1 WHERE n < ? RETURNING n').bind(bucket,limit).first();
}
async function takeBudget(db,actor){
 const day=new Date().toISOString().slice(0,10);
 if(!await count(db,'global:'+day,600))return false;
 return Boolean(await count(db,'actor:'+day+':'+actor,24));
}
async function exists(db,t){
 const [bv,cid,s,e,c,a]=t;
 const has=await db.prepare('SELECT 1 AS yes FROM community_marks WHERE videoID=? AND cid=? AND startTime=? AND endTime=? AND category=? AND action=?').bind(bv,cid,s,e,c,a).first();
 if(has||a!=='skip')return Boolean(has);
 return Boolean(await db.prepare('SELECT 1 AS yes FROM public_segments WHERE videoID=? AND cid=? AND startTime=? AND endTime=? AND category=?').bind(bv,cid,s,e,c).first());
}
async function getSegments(db,bv,cid){
 const [rows,votes]=await db.batch([
   db.prepare("SELECT startTime,endTime,category,'skip' AS action FROM public_segments WHERE videoID=? AND cid=? UNION SELECT startTime,endTime,category,action FROM community_marks WHERE videoID=? AND cid=?").bind(bv,cid,bv,cid),
   db.prepare("SELECT target,kind,choice,COUNT(*) AS n FROM community_votes WHERE videoID=? AND cid=? GROUP BY target,kind,choice").bind(bv,cid)
 ]);
 const grouped=new Map();
 for(const v of votes.results){const stats=grouped.get(v.target)||{score:0,choices:[]};if(v.kind==='quality')stats.score+=(v.choice==='up'?1:-1)*v.n;else stats.choices.push(v);grouped.set(v.target,stats);}
 return rows.results.flatMap(r=>{
   const UUID=idFor(bv,cid,r.startTime,r.endTime,r.category,r.action);
   const stats=grouped.get(UUID);
   if(stats?.score<=-2)return [];
   const sorted=(stats?.choices||[]).filter(v=>v.n>=2&&byAction[r.action]?.has(v.choice)).sort((a,b)=>b.n-a.n||a.choice.localeCompare(b.choice));
   const category=sorted.length&&sorted[0].n!==(sorted[1]?.n||0)?sorted[0].choice:r.category;
   return [{videoID:bv,startTime:r.startTime,endTime:r.endTime,category,actionType:r.action,UUID}];
 });
}
const service = {
 async scheduled(event, env) {
  // Exercise the same read handlers without making a recursive request to this Worker.
  await recordHealth(env.SEGMENTS, event.scheduledTime, path =>
   handleRequest(new Request("https://service-check.invalid/community/api/" + path), env, true));
 },
 fetch(request, env) { return handleRequest(request, env); },
};

async function handleRequest(request, env, selfCheck = false) {
  const url=new URL(request.url);
  if(request.method==='GET' && url.pathname==='/stats'){
   const sort = url.searchParams.get("sort") || "submissions";
   // Cache only unfiltered first pages. Filters and pagination change the rendered rows.
   const cacheable = rankSorts.includes(sort) && !url.searchParams.get("category")
    && (url.searchParams.get("page") ?? "1") === "1";
   const c = cacheable ? edgeCache() : null;
   const key = c ? new Request(url.origin + "/stats?sort=" + sort) : null;
   if(key){const hit=await c.match(key);if(hit)return hit;}
   const response=await leaderboard(url,env.SEGMENTS);
   if(key && response.ok){
    const cached=new Response(response.clone().body,response);
    cached.headers.set('cache-control','public, max-age=60');
    await c.put(key,cached.clone());
    return cached;
   }
   return response;
  }
  if(request.method==='GET' && url.pathname==='/')return new Response(home,{headers:{'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",'x-content-type-options':'nosniff'}});
  if(!url.pathname.startsWith(pathPrefix+'/'))return readonly.fetch(request,env);
  if(request.method==='OPTIONS') return new Response(null,{status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'content-type'}});
  const path=url.pathname.slice(pathPrefix.length);
  if(!env.SEGMENTS || env.COMMUNITY_ENABLED!=='true')return failure(503,'community_disabled');
  const db=env.SEGMENTS;
  if(request.method==='GET'&&path==='/api/healthHistory')return out(await healthHistory(db));
  if(request.method==='GET'&&path==='/api/ready')return out({ready:true,readOnly:false});
  if(request.method==='GET'&&path==='/license')return readonly.fetch(new Request(new URL('/license',request.url)),env);
  if(request.method==='GET'&&path==='/api/segments'){
   const bv=url.searchParams.get('bv'),cid=url.searchParams.get('cid');
   if(!validVideo(bv,cid))return failure(400,'invalid_video');
   const list=await getSegments(db,bv,cid),yt=url.searchParams.get('source'),dur=Number(url.searchParams.get('duration'));
   if(yt&&/^[A-Za-z0-9_-]{11}$/.test(yt)&&num(dur)&&dur>0){
     const row=await db.prepare('SELECT spans FROM page_ports WHERE bv=? AND cid=? AND yt=?').bind(bv,cid,yt).first();
     if(row)for(const [s,e,original] of JSON.parse(row.spans)){if(Math.abs(original-dur)>=2||e>dur)continue;
      if(!list.some(x=>x.category==='sponsor' && Math.abs(x.startTime-s)<1 && Math.abs(x.endTime-e)<1))list.push({videoID:bv,startTime:s,endTime:e,category:'sponsor',actionType:'skip',UUID:idFor(bv,cid,s,e,'sponsor','skip')});}
   }return out(list);
  }
  if(request.method==='GET'&&path==='/api/overview'){
    const c=selfCheck === true ? null : edgeCache(), key=c?new Request(url.origin+pathPrefix+'/api/overview'):null;
    if(key){const cached=await c.match(key);if(cached)return cached;}
    const response=out(await overview(db));
    if(key){
     response.headers.set('cache-control','public, max-age=300');
     await c.put(key,response.clone());
    }
    return response;
  }
  if(request.method==='GET'&&path==='/api/communityStats'){
    const c=edgeCache(), key=c?new Request(url.origin+pathPrefix+'/api/communityStats'):null;
    if(key){const cached=await c.match(key);if(cached)return cached;}
    const response=out(await stats(db,null,0,false,false));
    if(key){
     response.headers.set('cache-control','public, max-age=60');
     await c.put(key,response.clone());
    }
    return response;
  }
  if(request.method==='GET'&&/^\/api\/portVideo\/[a-f0-9]{4}$/.test(path)){
    const rows=await db.prepare('SELECT bvID,cid,ytbID,UUID,0 AS votes,0 AS locked FROM port_links WHERE prefix=? UNION ALL SELECT bv,cid,yt,uuid,0,0 FROM page_ports WHERE prefix=? LIMIT 256').bind(path.slice(-4),path.slice(-4)).all();return out(rows.results);
  }
  if(request.method!=='POST'||!['/api/publicNickname','/api/updatePortedSegments','/api/portVideo','/api/skipSegments','/api/voteOnSponsorTime','/api/contributionStats','/api/viewedVideoSponsorTime'].includes(path))return failure(405,'unsupported_operation');
  let p;
  try{p=await readJSON(request);}catch{return failure(400,'invalid_body');}
  if(path==='/api/viewedVideoSponsorTime'){
   const t=parseTarget(p?.UUID);
   if(!t||t[5]!=='skip'||!await exists(db,t))return failure(400,'invalid_target');
   if(!await count(db,"hits:"+day(),600))return failure(429,'daily_capacity');
   await db.prepare('INSERT INTO hits VALUES(?,?,1,?) ON CONFLICT(day,id) DO UPDATE SET n=n+1,ms=ms+excluded.ms').bind(day(),p.UUID,Math.round((t[3]-t[2])*1000)).run();
   await purgeLeaderboardCache(url.origin);
   return out({ok:true});
  }
  if(!p||typeof p!=='object'||typeof p.token!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(p.token))return failure(400,'invalid_install_token');
  const actor=await digest('community-pilot-v1:'+p.token);
  if(path==='/api/publicNickname'){
   if(p.operation==='get'){
    const row=await db.prepare('SELECT nickname FROM public_nicknames WHERE actor=?').bind(actor).first();
    return out({nickname:row?.nickname??null});
   }
   if(p.operation!=='publish'&&p.operation!=='remove')return failure(400,'invalid_operation');
   const nickname=p.operation==='publish'?normalizeNickname(p.nickname):null;
   if(p.operation==='publish'&&!nickname)return failure(400,'invalid_nickname');
   // Withdrawal remains available when the community write limiter is full.
   if(nickname&&!await takeBudget(db,actor))return failure(429,'daily_capacity');
   if(nickname)await db.prepare('INSERT INTO public_nicknames VALUES (?,?) ON CONFLICT(actor) DO UPDATE SET nickname=excluded.nickname').bind(actor,nickname).run();
   else await db.prepare('DELETE FROM public_nicknames WHERE actor=?').bind(actor).run();
   await purgeLeaderboardCache(url.origin);
   return out({nickname});
  }
  const refresh=path==='/api/updatePortedSegments';
  if(refresh||path==='/api/portVideo'){
   const {bvID,cid,biliDuration}=p;
   if(!validVideo(bvID,cid))return failure(400,'invalid_video');
   const binding=refresh && typeof p.UUID==='string' ? await db.prepare('SELECT yt,duration,spans FROM page_ports WHERE bv=? AND cid=? AND uuid=?').bind(bvID,cid,p.UUID).first() : null;
   if(refresh&&!binding)return failure(404,'binding_not_found');
   const ytbID=refresh?binding.yt:p.ytbID;
   if(!validVideo(bvID,cid)||typeof ytbID!=='string'||!/^[-a-zA-Z0-9_]{11}$/.test(ytbID)||!num(biliDuration)||!biliDuration)return failure(400,'invalid_binding');
   if(p.pageSource!==ytbID || (refresh && Math.abs(binding.duration-biliDuration)>=2))return failure(422,'source_or_duration_mismatch');
   if(!await takeBudget(db,actor))return failure(429,'daily_capacity');
   try{
    const json=async u=>{const r=await fetch(u,{redirect:'manual',signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error(new URL(u).hostname+':'+r.status);return r.json()};
    const segments=await json('https://sponsor.ajay.app/api/skipSegments?videoID='+ytbID);
    const dur=biliDuration;
    const usable=Array.isArray(segments)?segments.filter(x=>x.category==='sponsor'&&x.actionType==='skip'&&validMark(x.segment?.[0],x.segment?.[1],'sponsor','skip')&&x.segment[1]<=dur&&Math.max(x.videoDuration,biliDuration,dur)-Math.min(x.videoDuration,biliDuration,dur)<2):[];
    if(!Array.isArray(segments)||!usable.length||usable.length>20)return failure(422,'no_matching_segments');
    if(refresh){
      const spans=JSON.stringify(usable.map(x=>[x.segment[0],x.segment[1],x.videoDuration]));
      const result=await db.prepare('UPDATE page_ports SET spans=? WHERE bv=? AND cid=? AND uuid=? AND spans=?').bind(spans,bvID,cid,p.UUID,binding.spans).run();
      return result.meta.changes?out({ok:true}):failure(409,'binding_changed');
    }
    const UUID=crypto.randomUUID(),prefix=(await digest(bvID)).slice(0,4);
    const result=await db.prepare("INSERT INTO page_ports(bv,cid,yt,uuid,actor,prefix,duration,spans) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(bv,cid,yt) DO NOTHING RETURNING uuid").bind(bvID,cid,ytbID,UUID,actor,prefix,dur,JSON.stringify(usable.map(x=>[x.segment[0],x.segment[1],x.videoDuration]))).first();
    if(!result)return failure(409,'已绑定相同来源，不重复计数');
    await purgeLeaderboardCache(url.origin);
    return out({bvID,cid,ytbID,UUID,votes:0,locked:false});
   }catch(e){console.warn('binding validation',e.name,e.message);return failure(503,'暂时无法核实视频来源或保存绑定，未添加片段，请稍后再试。');}
  }
  if(path==='/api/contributionStats'){
   if(!Number.isInteger(p.year)||p.year<2024||p.year>Number(day().slice(0,4)))return failure(400,'invalid_year');
   return out(await stats(db,actor,p.year,p.fields==='calendar',true));
  }
  if(path==='/api/skipSegments'){
   if(!validVideo(p.videoID,p.cid)||!num(p.videoDuration)||p.videoDuration<=0||!Array.isArray(p.segments)||p.segments.length<1||p.segments.length>5)return failure(400,'invalid_submission');
   const marks=[];
   for(const s of p.segments){
    if(!s||!Array.isArray(s.segment)||s.segment.length<1||s.segment.length>2)return failure(400,'invalid_segment');
    const action=s.actionType,category=s.category;
    if(!num(s.segment[0])||(s.segment.length===2&&!num(s.segment[1])))return failure(400,'invalid_segment');
    const start=action==='full'?0:Math.round(s.segment[0]*1000)/1000;
    const end=action==='full'?0:action==='poi'?start:Math.round(s.segment[1]*1000)/1000;
    if(!validMark(start,end,category,action)||end>p.videoDuration+.05)return failure(400,'invalid_segment');
    marks.push({start,end,category,action,UUID:idFor(p.videoID,p.cid,start,end,category,action)});
   }
   if(new Set(marks.map(x=>x.UUID)).size!==marks.length)return failure(400,'duplicate_in_request');
   if(!await takeBudget(db,actor))return failure(429,'daily_capacity');
   const now=Date.now();
   await db.batch(marks.flatMap(m=>[
    db.prepare('INSERT OR IGNORE INTO community_marks VALUES (?,?,?,?,?,?,?)').bind(p.videoID,p.cid,m.start,m.end,m.category,m.action,now),
    db.prepare("INSERT OR IGNORE INTO credits SELECT ?,?,?,? WHERE changes()=1 AND NOT EXISTS(SELECT 1 FROM public_segments WHERE videoID=? AND cid=? AND startTime=? AND endTime=? AND category=? AND ?='skip')").bind(m.UUID,actor,p.videoID,day(),p.videoID,p.cid,m.start,m.end,m.category,m.action),
    db.prepare('INSERT OR IGNORE INTO mark_meta SELECT ?,?,? WHERE changes()=1').bind(m.UUID,m.action,now)
   ]));
   await purgeLeaderboardCache(url.origin);
   return out(marks.map(m=>({UUID:m.UUID,category:m.category,segment:[m.start,m.end],actionType:m.action})));
  }
  const target=parseTarget(p.UUID);
  if(!target)return failure(400,'invalid_target');
  const category=(typeof p.category==='string'&&byAction[target[5]].has(p.category))?p.category:null;
  const quality=p.type===0?'down':p.type===1?'up':null;
  if(Boolean(category)===Boolean(quality)||!await exists(db,target))return failure(400,'invalid_vote');
  const kind=quality?'quality':'category',choice=quality||category;
  if(!await takeBudget(db,actor))return failure(429,'daily_capacity');
  const saved=await db.prepare('INSERT INTO community_votes VALUES (?,?,?,?,?,?) ON CONFLICT DO UPDATE SET choice=excluded.choice WHERE choice<>excluded.choice RETURNING choice').bind(target[0],target[1],p.UUID,actor,kind,choice).first();
  if(saved)await purgeLeaderboardCache(url.origin);
  return saved?out({ok:true}):failure(405,'duplicate_vote');
 }

export default service;
