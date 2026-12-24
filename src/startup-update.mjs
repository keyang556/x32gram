// Startup-only check. No stored auth data, Telegram calls, or remote redirects.
// Versioned JS/CSS already ensure a document loads its own matching assets.
const semver=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
export function parseVersion(value){
 if(typeof value!=='string'||value.length>96)return null;
 const match=semver.exec(value);
 if(!match||match[0]!==value)return null;
 const version=match.slice(1,4).map(Number),pre=match[4]?.split('.')||[];
 if(version.some(n=>!Number.isSafeInteger(n)))return null;
 if(pre.some(s=>/^\d+$/.test(s)&&(s.length>1&&s.startsWith('0')||!Number.isSafeInteger(Number(s)))))return null;
 return {version,pre};
}
export function compareVersions(a,b){
 const left=parseVersion(a),right=parseVersion(b);
 if(!left||!right)return null;
 for(let i=0;i<3;i++)if(left.version[i]!==right.version[i])return left.version[i]>right.version[i]?1:-1;
 if(!left.pre.length||!right.pre.length)return left.pre.length===right.pre.length?0:left.pre.length?-1:1;
 for(let i=0;i<Math.max(left.pre.length,right.pre.length);i++){
  const a=left.pre[i],b=right.pre[i];
  if(a===b)continue;
  if(a===undefined)return -1;
  if(b===undefined)return 1;
  const an=/^\d+$/.test(a),bn=/^\d+$/.test(b);
  if(an&&bn)return Number(a)>Number(b)?1:-1;
  if(an!==bn)return an?-1:1;
  return a>b?1:-1;
 }
 return 0;
}
export function updateTarget(page,currentVersion,release){
 const version=release?.version;
 if(compareVersions(version,currentVersion)!==1)return null;
 try{
  const url=new URL(page);
  if(!['http:','https:'].includes(url.protocol))return null;
  // The target URL itself is a reload-loop guard. If a CDN still returns
  // an old bundle for the requested release, continue rather than loop.
  // A later startup can still update when the manifest advances.
  if(url.searchParams.get('v')===version)return null;
  url.searchParams.set('v',version);
  return url.href;
 }catch{return null}
}
export async function startupUpdateURL({page,currentVersion,fetchImpl=globalThis.fetch,timeoutMs=1500,now=Date.now,onStale}={}){
 if(!parseVersion(currentVersion)||typeof fetchImpl!=='function')return null;
 let timer,controller;
 try{
  const base=new URL(page);
  if(!['http:','https:'].includes(base.protocol))return null;
  const manifest=new URL('./version.json',base);
  if(manifest.origin!==base.origin)return null;
  // Query busts stale CDN entries; no cookies or application/auth keys sent.
  manifest.searchParams.set('check',String(now()));
  controller=new AbortController();
  const fetchRelease=async()=>{
   const result=await fetchImpl(manifest.href,{cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});
   if(!result.ok)return null;
   // Real browser Response.url is present; never follow cross-origin results.
   if(result.url&&new URL(result.url).origin!==base.origin)return null;
   const raw=await result.text();
   if(controller.signal.aborted)return null;
   if(typeof raw!=='string'||raw.length>1024)return null;
   const release=JSON.parse(raw);
   if(!release||typeof release!=='object'||Array.isArray(release)||!Object.hasOwn(release,'version'))return null;
   if(compareVersions(release.version,currentVersion)===1&&base.searchParams.get('v')===release.version){onStale?.();return null;}
   return updateTarget(base.href,currentVersion,release);
  };
  // Bound the startup delay even if fetch or body decoding does not stop
  // promptly on cancellation. An unavailable manifest never blocks login.
  const timeout=new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(null)},Math.min(2500,Math.max(1,Number.isFinite(timeoutMs)?timeoutMs:1500)))});
  return await Promise.race([fetchRelease(),timeout]);
 }catch{return null}
 finally{if(timer!==undefined)clearTimeout(timer)}
}
