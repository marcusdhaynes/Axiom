use tauri::{Manager,webview::DownloadEvent};
include!(concat!(env!("OUT_DIR"),"/embedded.rs"));
fn origin(uri:&tauri::http::Uri)->bool{
 let s=uri.scheme_str().unwrap_or("");let h=uri.authority().map(|a|a.as_str()).unwrap_or("");
 s=="sur"&&h=="localhost"
}
fn local_blob(url:&str)->bool{
 let Some(id)=url.strip_prefix("blob:sur://localhost/") else{return false};
 let bytes=id.as_bytes();bytes.len()==36&&bytes.iter().enumerate().all(|(i,b)|if [8,13,18,23].contains(&i){*b==b'-'}else{b.is_ascii_hexdigit()})
}
fn path(raw:&str)->Option<String>{
 let p=raw.strip_prefix('/')?;if p.is_empty(){return Some("index.html".into())}
 let mut out=Vec::new();let b=p.as_bytes();let mut i=0;
 while i<b.len(){if b[i]==b'%'{
  if i+2>=b.len(){return None}
  let h=(b[i+1] as char).to_digit(16)?;let l=(b[i+2] as char).to_digit(16)?;
  out.push(((h<<4)|l) as u8);i+=3;
 }else{out.push(b[i]);i+=1}}
 let p=String::from_utf8(out).ok()?;
 if p.contains(['\\',':','\0','%'])||p.len()>512||p.split('/').any(|s|s.is_empty()||s=="."||s==".."){return None}
 Some(p)
}
fn mime(p:&str)->&'static str{match p.rsplit('.').next().unwrap_or(""){
 "html"=>"text/html; charset=utf-8","css"=>"text/css; charset=utf-8","mjs"|"js"=>"text/javascript; charset=utf-8","json"|"webmanifest"=>"application/json","svg"=>"image/svg+xml","png"=>"image/png","jpg"|"jpeg"=>"image/jpeg","webp"=>"image/webp","gif"=>"image/gif","woff2"=>"font/woff2","woff"=>"font/woff","wasm"=>"application/wasm","mp3"=>"audio/mpeg","ogg"=>"audio/ogg","wav"=>"audio/wav",_=>"application/octet-stream"
}}
fn response(status:u16,kind:&str,body:Vec<u8>)->tauri::http::Response<Vec<u8>>{
 tauri::http::Response::builder().status(status).header("Content-Type",kind)
 .header("X-Content-Type-Options","nosniff")
 .header("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'")
 .header("Permissions-Policy","microphone=(), camera=(), geolocation=()").body(body).unwrap()
}
fn main(){
 tauri::Builder::default()
 .register_uri_scheme_protocol("sur",|_ctx,r|{
  if r.method()!=tauri::http::Method::GET||!origin(r.uri()){return response(403,"text/plain",vec![])}
  let Some(p)=path(r.uri().path()) else{return response(403,"text/plain",vec![])};
  match asset(&p){Some(b)=>response(200,mime(&p),b.to_vec()),None=>response(404,"text/plain",vec![])}
 })
 .setup(|app|{
  tauri::WebviewWindowBuilder::new(app,"main",tauri::WebviewUrl::App("index.html".into()))
   .title("Axiom").inner_size(1000.,760.).disable_drag_drop_handler()
   .on_navigation(|url|{
      // WebKitGTK invokes navigation permission for the output's same-origin Blob download.
      local_blob(url.as_str())||(url.host_str()==Some("localhost")&&matches!(url.scheme(),"tauri"|"sur")&&url.port().is_none()&&url.username().is_empty()&&url.password().is_none())
   }).on_download(|view,event| match event{
     DownloadEvent::Requested{url,destination}=>{
       // Only the immutable Axiom page's own Blob outputs, never a download of a remote executable.
       let Ok(current)=view.url() else{eprintln!("Axiom download denied: no current page");return false};
       if current.as_str()!="sur://localhost/index.html"||!local_blob(url.as_str()){eprintln!("Axiom download denied: page_ok={} blob_origin_ok={} url_scheme={}",current.as_str()=="sur://localhost/index.html",local_blob(url.as_str()),url.scheme());return false}
       let Some(root)=view.app_handle().path().download_dir().ok().and_then(|p|p.canonicalize().ok()) else{eprintln!("Axiom download denied: download directory not found");return false};
       let Some(parent)=destination.parent().and_then(|p|p.canonicalize().ok()) else{eprintln!("Axiom download denied: invalid destination parent");return false};
       let allowed=parent==root&&destination.is_absolute()&&!destination.exists();eprintln!("Axiom local Blob download policy: allowed={allowed} parent_matches={} absolute={} already_exists={}",parent==root,destination.is_absolute(),destination.exists());allowed
     },
     _=>true
   }).build()?;
  Ok(())
 })
 .run(tauri::generate_context!()).expect("Axiom offline factory");
}
#[cfg(test)]
mod factory_tests{
 use super::*;
 #[test]fn path_policy(){assert_eq!(path("/").as_deref(),Some("index.html"));assert_eq!(path("/a%20b.css").as_deref(),Some("a b.css"));for bad in ["/../x","/%2e%2e/x","/a%5cb","/C:%5cx","//x","/%00x","/a%252ex","/a//b"]{assert!(path(bad).is_none(),"{bad}");}}
 #[test]fn origin_policy(){assert!(origin(&"sur://localhost/index.html".parse().unwrap()));for bad in ["tauri://localhost/","http://sur.localhost/","http://sur.localhost.evil.invalid/","sur://evil.invalid/","sur://localhost:88/","http://a@sur.localhost/","https://sur.localhost/"]{assert!(!origin(&bad.parse().unwrap()),"{bad}")}}
 #[test]fn local_blob_policy(){
  assert!(local_blob("blob:sur://localhost/01234567-abcd-1234-abcd-0123456789ab"));
  for bad in ["blob:https://evil.invalid/01234567-abcd-1234-abcd-0123456789ab","blob:sur://localhost.evil.invalid/01234567-abcd-1234-abcd-0123456789ab","blob:sur://localhost/../01234567-abcd-1234-abcd-0123456789ab","blob:sur://localhost/01234567-abcd-1234-abcd-0123456789ab?x","blob:null/01234567-abcd-1234-abcd-0123456789ab"]{assert!(!local_blob(bad),"{bad}");}
 }
 #[test]fn embedded_policy(){for good in ["index.html","app.js","codec.mjs","jpeg-engine.mjs","icon.svg"]{assert!(asset(good).is_some())}for bad in ["../README.md","sw.js","C:/Windows/system.ini","state.json","sur/slots/current/index.html","android-preview/native-save.js"]{assert!(asset(bad).is_none(),"{bad}")}}
}
