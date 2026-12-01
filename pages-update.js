(() => {
  const current = document.querySelector('meta[name="app-release"]').content;
  if ('serviceWorker' in navigator) {
    const badge = document.querySelector('.save-indicator');
    let ready = false;
    function showAvailability() {
      if (ready && badge) badge.textContent = navigator.onLine ? '可离线打开' : '离线使用中';
    }
    async function prepareOffline() {
      try {
        if ((await navigator.serviceWorker.getRegistration())?.active) {
          ready = true;
          showAvailability();
        }
        await navigator.serviceWorker.register('sw.js?v='+current, {updateViaCache:'none'});
        await navigator.serviceWorker.ready;
        ready = true;
        showAvailability();
      } catch { /* The online app still works if offline storage is unavailable. */ }
    }
    prepareOffline();
    window.addEventListener('online', () => { if (!ready) prepareOffline(); else showAvailability(); });
    window.addEventListener('offline', showAvailability);
  }
  let pending = '', checking = false, navigating = false;

  function applyUpdate() {
    if (!pending || navigating || document.hidden || document.querySelector('dialog[open]')) return;
    if (document.activeElement?.matches('input,textarea,select,[contenteditable="true"]')) return;
    if (document.querySelector('#home-search input')?.value) return;
    const url = new URL(location.href);
    if (url.searchParams.get('v') === pending) return;
    url.searchParams.set('v', pending);
    history.replaceState(history.state, '', url);
    navigating = true;
    location.reload();
  }

  async function checkRelease() {
    if (document.hidden || checking || navigating) return;
    checking = true;
    try {
      const url = new URL('index.html', location.href);
      url.searchParams.set('check', Date.now());
      const response = await fetch(url, {cache:'no-store'});
      if (!response.ok) return;
      const html = await response.text();
      const release = html.match(/<meta name="app-release" content="([a-f0-9]{16})">/);
      if (release) pending = release[1] === current ? '' : release[1];
      applyUpdate();
    } catch {
      // Keep the current view usable when the network is unavailable.
    } finally {
      checking = false;
    }
  }
  window.addEventListener('pageshow', checkRelease);
  window.addEventListener('online', checkRelease);
  document.addEventListener('visibilitychange', checkRelease);
  document.addEventListener('close', () => setTimeout(applyUpdate, 0), true);
  document.addEventListener('focusout', () => setTimeout(applyUpdate, 0));
  setInterval(checkRelease, 30000);
})();
