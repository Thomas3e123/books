// Gate direct full-book text requests as well as PDF/ZIP downloads and normal browser clicks.
// The Reader catalog JSON remains public, but completed book text requires a verified session.
export const config={path:['/assets/downloads/*','/assets/free-resources/*','/assets/customer-resources/*','/assets/reader/*']};
export default async function libraryGate(request,context){
 const url=new URL(request.url);
 let path;
 try { path=decodeURIComponent(url.pathname); }
 catch (_) { return new Response('Invalid resource path.',{status:400,headers:{'Cache-Control':'no-store'}}); }
 // Netlify static serving accepts file paths with trailing slashes, encoded slashes
 // and trailing spaces. Do not use a file-extension-at-end test as the access gate:
 // it can be bypassed while Netlify still serves the underlying protected file.
 // Gate all Reader assets except the public catalog. In the other protected
 // folders, only explicitly public HTML manuals and two public PDF exceptions
 // may bypass this session check.
 if (/^\/assets\/reader\//i.test(path)) {
  if (path==='/assets/reader/catalog.json') return context.next();
 } else if (
  /\.html$/i.test(path) ||
  /^\/assets\/downloads\/gravity-field-sheet-[^/]+\.pdf$/i.test(path) ||
  path==='/assets/customer-resources/current/Gravity_System_Overview_v1.8_2026-10-10.pdf'
 ) return context.next();
 const cookie=context.cookies.get('__Host-gravity-library');
 if(cookie&&/^[a-f0-9]{64}$/.test(cookie)){
  const check=await fetch(new URL('/api/library/session',request.url),{headers:{cookie:'__Host-gravity-library='+cookie},redirect:'error'});
  if(check.ok&&(await check.json()).active){
   const file=await context.next(),headers=new Headers(file.headers);headers.set('Cache-Control','private, no-store');
   return new Response(file.body,{status:file.status,headers});
  }
  if(check.status!==401)return new Response('Access check unavailable. Try again shortly.',{status:503,headers:{'Cache-Control':'no-store'}});
 }
 return new Response(null,{status:302,headers:{Location:'/register?download=1&file='+encodeURIComponent(url.pathname),'Cache-Control':'private, no-store'}});
}
