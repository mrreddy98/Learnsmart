import type { StudyDocument } from './types';

/** The full text of a reader's own notes, kept in IndexedDB, which has far more room than localStorage. */
const NAME = 'learnsmart';
const STORE = 'documents';
// Used when the browser blocks storage, so the page still works until it is closed.
const memory = new Map<string, StudyDocument>();

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function change(action: (store: IDBObjectStore) => void): Promise<boolean> {
  try {
    const database = await open();
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction(STORE, 'readwrite');
        action(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve();
        transaction.onabort = transaction.onerror = () => reject(transaction.error);
      });
    } finally {
      database.close();
    }
    return true;
  } catch {
    return false;
  }
}

export async function storeDocument(document: StudyDocument): Promise<boolean> {
  memory.set(document.id, document);
  const stored = await change((store) => store.put(document));
  if (stored) memory.delete(document.id);
  return stored;
}

export async function deleteStored(ids: string[]) {
  ids.forEach((id) => memory.delete(id));
  await change((store) => ids.forEach((id) => store.delete(id)));
}

export async function clearStored() {
  memory.clear();
  await change((store) => store.clear());
}

export async function readStored(id: string): Promise<StudyDocument | null> {
  const held = memory.get(id);
  if (held) return held;
  try {
    const database = await open();
    try {
      return await new Promise((resolve, reject) => {
        const request = database.transaction(STORE).objectStore(STORE).get(id);
        request.onsuccess = () => resolve(request.result ?? null);
        request.onerror = () => reject(request.error);
      });
    } finally {
      database.close();
    }
  } catch {
    return null;
  }
}
