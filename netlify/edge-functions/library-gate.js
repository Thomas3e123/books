// Gate direct full-book text requests as well as PDF/ZIP downloads and normal browser clicks.
// The Reader catalog JSON remains public, but completed book text requires a verified session.
export const config={path:['/assets/downloads/*','/assets/free-resources/*','/assets/customer-resources/*','/assets/reader/*']};
export default async function libraryGate(request,context){
 const url=new URL(request.url),path=decodeURIComponent(url.pathname);
 if(!/\.(pdf|zip|docx?|xlsx?|pptx?|txt|csv|exe)$/i.test(path)||/\/gravity-field-sheet-[^/]+\.pdf$/i.test(path)||path==='/assets/customer-resources/current/Gravity_System_Overview_v1.8_2026-10-10.pdf')return context.next();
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
