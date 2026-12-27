// The floor storage: everything lives in this browser's IndexedDB (no server). Two stores:
//   kv     "setup" (players, categories) and "game" (the game in progress)
//   media  image and sound files, by id
const NAME = "saha", VER = 1;
let opening: Promise<IDBDatabase> | null = null;

function open() {
  return opening || (opening = new Promise((ok, no) => {
    const r = indexedDB.open(NAME, VER);
    r.onupgradeneeded = () => { r.result.createObjectStore("kv"); r.result.createObjectStore("media"); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { opening = null; no(r.error); };
  }));
}
async function run<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((ok, no) => {
    const tx = db.transaction(store, mode), req = f(tx.objectStore(store));
    tx.oncomplete = () => ok(req.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
export const getKV = (k: string) => run<any>("kv", "readonly", s => s.get(k));
export const setKV = (k: string, v: unknown) => run("kv", "readwrite", s => s.put(v, k));
export const getMedia = (id: string) => run<Blob | undefined>("media", "readonly", s => s.get(id));
export const putMedia = (id: string, b: Blob) => run("media", "readwrite", s => s.put(b, id));
export const delMedia = (id: string) => run("media", "readwrite", s => s.delete(id));
export const mediaIds = async () => (await run<IDBValidKey[]>("media", "readonly", s => s.getAllKeys())).map(String);
