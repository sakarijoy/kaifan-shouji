(() => {
  const current = document.querySelector('meta[name="app-release"]').content;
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
