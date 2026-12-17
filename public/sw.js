const CACHE='polski-swiat-kids-v3';
const BASE='/polski-swiat-kids/';
const SHELL=[BASE,BASE+'manifest.webmanifest',BASE+'icons/leo.svg'];

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(
      keys.filter(key=>key.startsWith('polski-swiat-kids-')&&key!==CACHE).map(key=>caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return;
  event.respondWith((async()=>{
    try{
      const response=await fetch(request);
      if(response.ok&&response.type!=='opaque'){
        try{
          const cache=await caches.open(CACHE);
          await cache.put(request,response.clone());
        }catch{
          // A cache write failure must not turn a successful network response into an error.
        }
      }
      return response;
    }catch{
      const cached=await caches.match(request);
      if(cached)return cached;
      if(request.mode==='navigate')return (await caches.match(BASE))||Response.error();
      return Response.error();
    }
  })());
});
