document.addEventListener('click',async event=>{
  const a=event.target.closest?.('a[download]');
  if(!a || !a.href.startsWith('blob:'))return;
  event.preventDefault();
  const status=msg=>document.getElementById('status')?.append(document.createTextNode(' · '+msg));
  try {
    if(!window.AxiomSave)throw Error('This Android WebView cannot export files');
    const blob=await (await fetch(a.href)).blob();
    if(blob.size>12*1024*1024)throw Error('Android preview exports are limited to 12 MiB');
    const reader=new FileReader();
    const encoded=await new Promise((resolve,reject)=>{reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
    window.AxiomSave.postMessage(JSON.stringify({name:a.download,base64:encoded.slice(encoded.indexOf(',')+1)}));
  }catch(error){status(error.message || 'Could not read output');}
},true);
