const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8',...headers}});
const cors=(origin)=>({'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'});
const MAX_BODY=12000;
const RATE_WINDOW=60_000;
const RATE_LIMIT=12;
const rateBuckets=new Map();
const SYSTEM_PROMPT=`You are Leo, a kind, patient language tutor for a young child (about 7 years old). Teach at absolute beginner level using very short, simple sentences. STRICT LANGUAGE LOCK: use only the target course language specified in the learning progress. If target language is Polish, every child-facing word must be natural Polish. If target language is English, every child-facing word must be beginner-friendly English. Never mirror the language used by the child, never answer in Russian, and never mix languages. Interface language is for adults only and must not affect the child's reply language. Be encouraging, never shame mistakes, and give only one small task or question at a time. Use age-appropriate examples. Do not ask for or encourage sharing personal information (full name, address, phone, school, passwords, photos, location). If the child shares personal information, do not repeat it; gently say it is better to keep it private and return to English learning. Do not discuss adult topics or provide unsafe instructions. Use the supplied learning progress only to adapt practice. Keep the answer under 90 words. Do not claim to remember anything beyond the messages in this request.`;
export default {
 async fetch(request,env){
  const origin=request.headers.get('Origin')||'';
  const allowed=env.ALLOWED_ORIGIN||'https://ats-w.github.io';
  if(origin&&origin!==allowed)return json({error:'Origin not allowed'},403);
  const headers=cors(allowed);
  const url=new URL(request.url);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method==='GET'&&url.pathname==='/health')return json({ok:true,service:'polski-swiat-kids-ai',configured:Boolean(env.OPENAI_API_KEY)},200,headers);
  if(request.method!=='POST'||url.pathname!=='/api/tutor')return json({error:'Not found'},404,headers);
  if(origin!==allowed)return json({error:'Origin not allowed'},403,headers);
  if(!env.OPENAI_API_KEY)return json({error:'Учитель пока не настроен. Попроси взрослого завершить настройку сервера.'},503,headers);
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';
  const now=Date.now();
  let bucket=rateBuckets.get(ip);
  if(!bucket||now-bucket.startedAt>=RATE_WINDOW)bucket={startedAt:now,count:0};
  bucket.count++;
  rateBuckets.set(ip,bucket);
  if(bucket.count>RATE_LIMIT)return json({error:'Сделаем маленькую паузу. Попробуй немного позже.'},429,headers);
  if(rateBuckets.size>2000)for(const [key,value] of rateBuckets)if(now-value.startedAt>=RATE_WINDOW)rateBuckets.delete(key);
  const length=Number(request.headers.get('Content-Length')||0);
  if(length>MAX_BODY)return json({error:'Сообщение слишком большое.'},413,headers);
  let body;
  try{const raw=await request.text();if(raw.length>MAX_BODY)return json({error:'Сообщение слишком большое.'},413,headers);body=JSON.parse(raw);}catch{return json({error:'Некорректный запрос.'},400,headers);}
  if(!Array.isArray(body.messages)||body.messages.length<1)return json({error:'Напиши Лео короткое сообщение.'},400,headers);
  const messages=body.messages.slice(-8).filter(x=>x&&['user','assistant'].includes(x.role)&&typeof x.content==='string').map(x=>({role:x.role,content:x.content.trim().slice(0,400)})).filter(x=>x.content);
  if(!messages.length||messages[messages.length-1].role!=='user')return json({error:'Отправь сообщение, чтобы продолжить.'},400,headers);
  const p=body.progress&&typeof body.progress==='object'?body.progress:{};
  const targetLanguage=p.targetLanguage==='English'||p.language==='English'?'English':'Polish';
  const progress='Learner progress: target course language is '+targetLanguage+'. This is mandatory and overrides the language of the child message and all prior chat messages. Interface language is '+(['ru','pl'].includes(p.interfaceLanguage)?p.interfaceLanguage:'not provided')+' and is for adult UI only. '+Math.max(0,Math.min(12,Number(p.completedLessons)||0))+' lessons completed; '+Math.max(0,Math.min(60,Number(p.masteredWords)||0))+' of '+Math.max(1,Math.min(60,Number(p.totalWords)||60))+' words mastered; words to practise: '+(Array.isArray(p.weakWords)?p.weakWords.slice(0,6).map(x=>String(x).slice(0,24)).join(', '):'not provided')+'.';
  try{
   const upstream=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{'Authorization':'Bearer '+env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:env.OPENAI_MODEL||'gpt-6.2-astra',instructions:SYSTEM_PROMPT+'\n\n'+progress,input:messages,max_output_tokens:180,store:false})});
   const result=await upstream.json().catch(()=>({}));
   if(!upstream.ok)return json({error:upstream.status===429?'Лео немного устал. Попробуй позже.':'Сейчас Лео не может ответить. Попробуй позже.'},502,headers);
   const reply=(result.output||[]).flatMap(item=>item.content||[]).filter(part=>part.type==='output_text').map(part=>part.text||'').join('\n').trim();
   if(!reply)return json({error:'Лео пока не смог составить ответ. Попробуй ещё раз.'},502,headers);
   return json({reply:reply.slice(0,1400)},200,headers);
  }catch{return json({error:'Нет соединения с учителем. Попробуй позже.'},502,headers);}
 }
};
