// Native-container-only. The public app and signed interface bundle are not changed.
(() => {
  'use strict';
  if (window !== window.top || location.origin !== 'https://appassets.androidplatform.net' || window.__axiomSurExportInstalled) return;
  window.__axiomSurExportInstalled = true;
  const MAX = 12 * 1024 * 1024; // Match existing native Axiom APK.
  let reading = false;
  const status = msg => document.getElementById('status')?.append(document.createTextNode(' · ' + msg));
  document.addEventListener('click', async event => {
    const link = event.target.closest?.('a[download]');
    if (!link || !link.href.startsWith('blob:')) return;
    let valid = false;
    try { valid = new URL(link.href).origin === location.origin; } catch (_) {}
    event.preventDefault();
    if (!valid) { status('Invalid export origin'); return; }
    if (reading) { status('An export is already being prepared'); return; }
    const name = link.download;
    const href = link.href;
    if (!window.AxiomSurSave || typeof window.AxiomSurSave.postMessage !== 'function') {
      status('Update Android System WebView to enable file export');
      return;
    }
    reading = true;
    try {
      const result = await fetch(href);
      if (!result.ok) throw Error('Could not read output');
      const blob = await result.blob();
      if (blob.size > MAX) throw Error('Android exports are limited to 12 MiB per file');
      const reader = new FileReader();
      const encoded = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(Error('Could not read output'));
        reader.readAsDataURL(blob);
      });
      window.AxiomSurSave.postMessage(JSON.stringify({name, base64: encoded.slice(encoded.indexOf(',') + 1)}));
    } catch (error) {
      status(error.message || 'Could not prepare output');
    } finally { reading = false; }
  }, true);
})();
