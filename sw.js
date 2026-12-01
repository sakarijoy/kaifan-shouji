// The Pages build inserts the release and its versioned local resources.
const {release, resources} = {"release":"18be5e334bd99f00","resources":["assets/brand.svg?v=fdec2fd58df40146","assets/dish-1.svg?v=da7664907194b53c","assets/dish-2.svg?v=e72c19f52a8953f7","assets/dish-3.svg?v=06d97c68b43d3121","assets/dish-4.svg?v=ca213ebebdfc59ec","assets/recipe-1.jpg?v=261444824a23da8d","assets/recipe-2.jpg?v=d7eab4a5a327240b","assets/recipe-3.jpg?v=fd3ca0fa5c819588","assets/recipe-4.jpg?v=a624092c4b2bdd16","assets/soup-table.jpg?v=409b0c37f63bd7ba","style.css?v=a2f8bd50454d9734","seed.js?v=c8a5628b7907a4e7","food-data.js?v=84702e0fd0f52982","nutrition.js?v=50e67892dfec26f2","planning.js?v=148ec22052632273","app.js?v=64452b652023e47f","pages-update.js?v=71a4053880eb52e6"]};
const scope = self.registration.scope;
const prefix = 'kaifan-offline:' + scope + ':';
const cacheName = prefix + release;
const index = new URL('index.html', scope).href;
const assets = new Set(resources.map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const shell = await fetch(index + '?v=' + release, {cache:'reload'});
    if (!shell.ok || !(await shell.clone().text()).includes('name="app-release" content="'+release+'"')) {
      throw new Error('Release not available');
    }
    await cache.addAll([...assets].map(url=>new Request(url,{cache:'reload'})));
    await cache.put(index, shell);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(name=>name.startsWith(prefix) && name!==cacheName);
    // Retain the previous release for tabs still completing a form.
    await Promise.all(old.slice(0,-1).map(name=>caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode==='navigate' && [scope,index].includes(url.origin+url.pathname)) {
    event.respondWith((async () => {
      const cached = await caches.match(index,{cacheName});
      if (cached && (!url.searchParams.has('v') || url.searchParams.get('v')===release)) return cached;
      try {
        const response = await fetch(request);
        return response.ok || !cached ? response : cached;
      } catch (error) {
        if (cached) return cached;
        throw error;
      }
    })());
  } else if (url.href.startsWith(scope) && url.searchParams.has('v') && !url.pathname.endsWith('/sw.js')) {
    event.respondWith((async () => {
      const names = assets.has(url.href) ? [cacheName] : (await caches.keys()).filter(name=>name.startsWith(prefix));
      for (const name of names) {
        const hit = await caches.match(request,{cacheName:name});
        if (hit) return hit;
      }
      return fetch(request);
    })());
  }
});
