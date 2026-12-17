import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../public/sw.js',import.meta.url),'utf8');
const ORIGIN='https://example.test';

function createWorker({fetchImpl=async()=>new Response('network'),cachePutFails=false}={}){
  const listeners=new Map();
  const stores=new Map();
  const calls={skipWaiting:0,claim:0,deleted:[],added:[],puts:[]};
  const keyOf=value=>typeof value==='string'?new URL(value,ORIGIN).href:value.url;
  const makeCache=name=>{
    if(!stores.has(name))stores.set(name,new Map());
    const store=stores.get(name);
    return {
      async addAll(items){
        calls.added.push(...items);
        for(const item of items)store.set(keyOf(item),new Response('shell:'+item));
      },
      async put(request,response){
        calls.puts.push(keyOf(request));
        if(cachePutFails)throw new Error('cache unavailable');
        store.set(keyOf(request),response);
      },
      async match(request){return store.get(keyOf(request));}
    };
  };
  const caches={
    async open(name){return makeCache(name);},
    async keys(){return [...stores.keys()];},
    async delete(name){calls.deleted.push(name);return stores.delete(name);},
    async match(request){
      const key=keyOf(request);
      for(const store of stores.values())if(store.has(key))return store.get(key);
      return undefined;
    }
  };
  const self={
    location:{origin:ORIGIN},
    clients:{async claim(){calls.claim++;}},
    addEventListener(name,handler){listeners.set(name,handler);},
    async skipWaiting(){calls.skipWaiting++;}
  };
  vm.runInNewContext(source,{self,caches,fetch:fetchImpl,URL,Response,Promise});
  return {
    calls,stores,
    async dispatchLifecycle(name){
      let pending;
      listeners.get(name)({waitUntil(value){pending=value;}});
      await pending;
    },
    async request(request){
      let pending;
      listeners.get('fetch')({request,respondWith(value){pending=value;}});
      return pending?await pending:undefined;
    }
  };
}

test('install caches the app shell before activating the new worker',async()=>{
  const worker=createWorker();
  await worker.dispatchLifecycle('install');
  assert.deepEqual(worker.calls.added,[
    '/polski-swiat-kids/',
    '/polski-swiat-kids/manifest.webmanifest',
    '/polski-swiat-kids/icons/leo.svg'
  ]);
  assert.equal(worker.calls.skipWaiting,1);
});

test('activation removes only obsolete Polski Swiat caches and claims clients',async()=>{
  const worker=createWorker();
  worker.stores.set('polski-swiat-kids-v2',new Map());
  worker.stores.set('unrelated-cache',new Map());
  worker.stores.set('polski-swiat-kids-v3',new Map());
  await worker.dispatchLifecycle('activate');
  assert.deepEqual(worker.calls.deleted,['polski-swiat-kids-v2']);
  assert.equal(worker.calls.claim,1);
  assert.deepEqual([...worker.stores.keys()].sort(),['polski-swiat-kids-v3','unrelated-cache']);
});

test('successful network responses are cached before being returned',async()=>{
  const worker=createWorker({fetchImpl:async()=>new Response('fresh asset')});
  const response=await worker.request({method:'GET',url:ORIGIN+'/polski-swiat-kids/assets/app.js',mode:'cors'});
  assert.equal(await response.text(),'fresh asset');
  assert.deepEqual(worker.calls.puts,[ORIGIN+'/polski-swiat-kids/assets/app.js']);
});

test('offline requests use the cached response',async()=>{
  const worker=createWorker({fetchImpl:async()=>{throw new Error('offline');}});
  const cache=await worker.stores;
  const current=worker.stores.get('polski-swiat-kids-v3')||new Map();
  current.set(ORIGIN+'/polski-swiat-kids/assets/app.js',new Response('cached asset'));
  worker.stores.set('polski-swiat-kids-v3',current);
  const response=await worker.request({method:'GET',url:ORIGIN+'/polski-swiat-kids/assets/app.js',mode:'cors'});
  assert.equal(await response.text(),'cached asset');
});

test('offline navigation falls back to the cached app shell',async()=>{
  const worker=createWorker({fetchImpl:async()=>{throw new Error('offline');}});
  const current=new Map([[ORIGIN+'/polski-swiat-kids/',new Response('app shell')]]);
  worker.stores.set('polski-swiat-kids-v3',current);
  const response=await worker.request({method:'GET',url:ORIGIN+'/polski-swiat-kids/lessons',mode:'navigate'});
  assert.equal(await response.text(),'app shell');
});

test('cache write failure does not discard a successful network response',async()=>{
  const worker=createWorker({fetchImpl:async()=>new Response('still available'),cachePutFails:true});
  const response=await worker.request({method:'GET',url:ORIGIN+'/polski-swiat-kids/assets/app.js',mode:'cors'});
  assert.equal(await response.text(),'still available');
});

test('non-GET and cross-origin requests are left to the browser',async()=>{
  const worker=createWorker();
  const post=await worker.request({method:'POST',url:ORIGIN+'/polski-swiat-kids/api',mode:'cors'});
  const external=await worker.request({method:'GET',url:'https://api.example.test/data',mode:'cors'});
  assert.equal(post,undefined);
  assert.equal(external,undefined);
  assert.equal(worker.calls.puts.length,0);
});
