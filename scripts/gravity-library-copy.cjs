const rule='Anyone can browse and download the sample pack without registering. Registration unlocks the full completed library. Returning users sign in with a magic link sent by email. No password is needed.';
module.exports=function libraryCopy(html,rel){
 if(rel.includes('/'))return html;
 if(/^gravity-report(?:-|\.)/.test(rel)){
  return html.replace(/<a\b[^>]*href=["']\/(?:pricing|register)["'][^>]*>[^<]*<\/a>/gi,'');
 }
 if(html.includes(rule)||!/<nav[^>]+id="site-nav"/.test(html))return html;
 return html.replace(/<\/footer>/i,'<div class="container" data-library-rule><p>'+rule+'</p><p><a data-no-registration-gate download href="/assets/samples/gravity-sample-pack.zip">Download the sample pack (ZIP)</a> · <a href="/register">Register or sign in</a></p></div></footer>');
};
