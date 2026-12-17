export interface SavedPlace {
  id: string;
  name: string;
  savedAt: string;
}

const DB_NAME = "access-saved-places";
const STORE = "places";

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("indexedDB unavailable"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("indexedDB"));
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("indexedDB"));
  });
}

export async function listSavedPlaces(): Promise<SavedPlace[]> {
  const db = await database();
  try {
    const rows = await requestToPromise(db.transaction(STORE, "readonly").objectStore(STORE).getAll());
    return (Array.isArray(rows) ? rows : []).filter((row): row is SavedPlace => Boolean(row && typeof row.id === "string" && typeof row.name === "string"));
  } finally {
    db.close();
  }
}

export async function savePlace(place: SavedPlace): Promise<void> {
  const db = await database();
  try {
    await requestToPromise(db.transaction(STORE, "readwrite").objectStore(STORE).put(place));
  } finally {
    db.close();
  }
}
