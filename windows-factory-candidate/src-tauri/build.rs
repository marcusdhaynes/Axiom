use std::{fs,path::PathBuf};
fn main(){
 let root=PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..").canonicalize().unwrap();
 let out=PathBuf::from(std::env::var_os("OUT_DIR").unwrap());
 let mut code=String::from("fn asset(p:&str)->Option<&'static [u8]>{match p{");
 let dir=out.join("axiom-embedded");fs::create_dir_all(&dir).unwrap();
 // Explicit published asset list: no repository files, signing backups or native bridges.
 for name in ["index.html","app.js","codec.mjs","jpeg-engine.mjs","manifest.webmanifest","icon.svg","LICENSE-purejsimage.txt"]{
  let p=if name=="LICENSE-purejsimage.txt"{root.join("node_modules/purejsimage/LICENSE")}else{root.join(name)};
  assert!(p.is_file()&&!fs::symlink_metadata(&p).unwrap().file_type().is_symlink(),"missing/nonregular asset {name}");
  let dest=dir.join(name);
  if name=="app.js"{
    let source=fs::read_to_string(&p).unwrap();
    let hook="if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});";
    assert_eq!(source.matches(hook).count(),1,"service worker registration changed");
    fs::write(&dest,source.replace(hook,"// Native immutable factory has no service worker.")).unwrap();
  }else{fs::copy(&p,&dest).unwrap();}
  println!("cargo:rerun-if-changed={}",p.display());
  code+=&format!("{name:?}=>Some(include_bytes!({:?})),",dest.to_str().unwrap());
 }
 code+="_=>None,}}";fs::write(out.join("embedded.rs"),code).unwrap();tauri_build::build();
}
