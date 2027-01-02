// 相冊。存檔只記拍過哪幾張，影像另外放在這台電腦的瀏覽器裡，不會上傳。
// 換了電腦、清過瀏覽器資料，或瀏覽器不准存的時候，影像就沒有了，可以找原來的人重拍。
const DB = 'floor043-album',
  STORE = 'prints';

function open() {
  return new Promise((done, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => done(r.result);
    r.onerror = () => fail(r.error);
    r.onblocked = () => fail(Error('blocked'));
  });
}
const wait = (r) => new Promise((done, fail) => ((r.onsuccess = () => done(r.result)), (r.onerror = () => fail(r.error))));

export function createAlbum() {
  // 每一張畫在自己的小畫布上，牆上和拍立得都用它。
  const prints = new Map();
  let db = null,
    version = 0;
  const onto = (source) => {
    const c = document.createElement('canvas');
    c.width = c.height = 480;
    c.getContext('2d').drawImage(source, 0, 0, 480, 480);
    return c;
  };
  // 先讀完上次存的。讀不到就當成沒有，拍照照常，只是關掉頁面就不留了。
  const ready = (async () => {
    db = await open();
    const store = db.transaction(STORE).objectStore(STORE),
      [ids, blobs] = await Promise.all([wait(store.getAllKeys()), wait(store.getAll())]);
    for (const [k, id] of ids.entries()) {
      if (prints.has(id)) continue;
      const bitmap = await createImageBitmap(blobs[k]).catch(() => null);
      if (bitmap) (prints.set(id, onto(bitmap)), bitmap.close());
    }
    version++;
  })().catch((e) => console.warn('[floor-043] album', e));
  return {
    ready,
    get version() {
      return version;
    },
    has: (id) => prints.has(id),
    get: (id) => prints.get(id) ?? null,
    // 傳回有沒有真的存下來。
    async keep(id, sheet) {
      prints.set(id, onto(sheet));
      version++;
      await ready;
      if (!db) return false;
      try {
        const blob = await new Promise((done) => prints.get(id).toBlob(done, 'image/jpeg', 0.86));
        await wait(db.transaction(STORE, 'readwrite').objectStore(STORE).put(blob, id));
        return true;
      } catch (e) {
        console.warn('[floor-043] album', e);
        return false;
      }
    },
  };
}
