(async () => {
  if (window.__SNAPSTREAM_LOADER_INITIALIZED__) return;
  window.__SNAPSTREAM_LOADER_INITIALIZED__ = true;
  
  const src = chrome.runtime.getURL('assets/content.js');
  await import(src);
})();