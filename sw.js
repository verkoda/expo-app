const RELEASE='0.29',CACHE='swings-demo-v029-night-notes';
const ASSETS=['./','./index.html','./manifest.json','./icon.svg?v=7','./expo-icon-180.png?v=7','./expo-icon-192.png?v=7','./expo-icon-512.png?v=7'];
async function verifyCache(cache){
 for(const path of ASSETS){
  const response=await cache.match(path);
  if(!response||!response.ok)return false;
  if(path==='./'||path==='./index.html'){
   if(!(await response.text()).includes('V0.29 · FOR REFERENCE USE ONLY'))return false;
  }else if(path==='./manifest.json'){
   try{const manifest=await response.json();if(manifest.start_url!=='./'||manifest.scope!=='./'||manifest.name!=='EXPO')return false}catch{return false}
  }else if(!(await response.arrayBuffer()).byteLength)return false;
 }
 return true;
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 try{const cache=await caches.open(CACHE);await cache.addAll(ASSETS.map(url=>new Request(url,{cache:'reload'})));if(!await verifyCache(cache))throw Error('Incomplete or inconsistent release');await self.skipWaiting()}catch(error){await caches.delete(CACHE);throw error}
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await self.clients.claim();const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith('swings-demo-')&&k!==CACHE).map(k=>caches.delete(k)))
})()));
let repairInProgress=null;
async function repairCache(cache){
 if(repairInProgress)return repairInProgress;
 repairInProgress=(async()=>{
  const staged=new Map();
  for(const path of ASSETS){const response=await fetch(new Request(path,{cache:'reload'}));if(!response.ok)return false;staged.set(path,response)}
  if(!await verifyCache({match:async path=>staged.get(path)?.clone()}))return false;
  for(const [path,response] of staged)await cache.put(path,response);
  return await verifyCache(cache);
 })();
 try{return await repairInProgress}finally{repairInProgress=null}
}
self.addEventListener('message',e=>{
 if(e.data?.type!=='EXPO_CACHE_STATUS'||!e.ports[0])return;
 e.waitUntil((async()=>{let ready=false;try{const cache=await caches.open(CACHE);ready=await verifyCache(cache);if(!ready&&e.data.repair===true)ready=await repairCache(cache)}catch{}e.ports[0].postMessage({release:RELEASE,ready})})());
});
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url),scope=new URL(self.registration.scope);
 if(r.method!=='GET'||u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
 if(r.mode==='navigate'){e.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match('./index.html')||await cache.match('./')||await fetch(r)})());return}
 if(!ASSETS.some(p=>new URL(p,scope).href===u.href))return;
 e.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match(r)||await fetch(r)})());
});
