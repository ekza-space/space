import { initial, type Grove } from "./forest";
import { readTree } from "./kepos/document.mjs";

// A transaction replaces the whole local snapshot, including the selected path.
function transaction(owner: string, next?: Grove): Promise<Grove> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("ekza.kepos", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("groves");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("groves", next ? "readwrite" : "readonly");
      const store = tx.objectStore("groves");
      const op = next ? store.put(next, owner) : store.get(owner);
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => resolve(next ?? op.result ?? initial);
      db.close();
    };
  });
}
export async function restore(owner: string) {
  const grove = await transaction(owner);
  for (const p of grove.plants) {
    readTree(p.doc);
    if (!p.doc.branches.some((b) => b.id === p.branch)) p.branch = "root";
  }
  return grove;
}
export const persist = (owner: string, grove: Grove) => transaction(owner, grove);
