import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchLeoLearnerProgress } from './learner-context-v1.mjs';
const token='a'.repeat(43), secret='data-proxy-secret';
test('loads only the active language progress summary from an authenticated child snapshot', async()=>{
 let captured;
 const result=await fetchLeoLearnerProgress({token,targetLanguage:'Polish',dataProxySecret:secret,fetchImpl:async(url,init)=>{
  captured={url:String(url),init}; return Response.json({valid:true,revision:7,childId:'private-child-id',data:{'psk-completed-lessons':'[1,2,3]','psk-english-completed':'[1,2]'}});
 }});
 assert.equal(captured.url,'http://127.0.0.1:8789/api/leo-session/context');
 assert.equal(captured.init.headers['X-Data-Proxy-Secret'],secret);
 assert.deepEqual(result,{verified:true,source:'local-data-api',evidenceQuality:'tentative-browser-origin',targetLanguage:'Polish',currentLessonId:null,completedLessonIds:[1,2,3],completedLessonCount:3,progressRevision:7});
});
test('English context never reads Polish completion data',async()=>{
 const result=await fetchLeoLearnerProgress({token,targetLanguage:'English',dataProxySecret:secret,fetchImpl:async()=>Response.json({valid:true,revision:2,data:{'psk-completed-lessons':'[1,2,3]','psk-english-completed':'[1]'}})});
 assert.equal(result.completedLessonCount,1); assert.deepEqual(result.completedLessonIds,[1]); assert.equal(result.targetLanguage,'English'); assert.equal(result.currentLessonId,null);
});
test('rejects invalid tokens, missing secrets and non-loopback origins without fetching',async()=>{
 let calls=0; const fetchImpl=async()=>{calls++;throw Error('must not fetch');};
 assert.equal(await fetchLeoLearnerProgress({token:'bad',dataProxySecret:secret,fetchImpl}),null);
 assert.equal(await fetchLeoLearnerProgress({token,dataProxySecret:'',fetchImpl}),null);
 assert.equal(await fetchLeoLearnerProgress({token,dataProxySecret:secret,dataApiUrl:'https://example.com',fetchImpl}),null);
 assert.equal(calls,0);
});
test('treats expired or malformed context responses as unavailable',async()=>{
 const result=await fetchLeoLearnerProgress({token,dataProxySecret:secret,fetchImpl:async()=>Response.json({valid:false})});
 assert.equal(result,null);
});

test('normalises stored lesson IDs without exposing unrelated values',async()=>{
 const result=await fetchLeoLearnerProgress({token,targetLanguage:'Polish',dataProxySecret:secret,fetchImpl:async()=>Response.json({valid:true,revision:9,data:{'psk-completed-lessons':'[1,"2",{"id":3},"bad",0,-1,2]','psk-english-completed':'[99]'}})});
 assert.deepEqual(result.completedLessonIds,[1,2,3]);
 assert.equal(result.completedLessonCount,7);
 assert.equal('childId' in result,false);
});
