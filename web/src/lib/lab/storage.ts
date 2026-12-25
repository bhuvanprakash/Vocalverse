import type { LabTrial } from "../types.ts";

const DB_NAME = "vocalverse-lab";
const STORE_NAME = "votes";
const DB_VERSION = 1;
const FALLBACK_KEY = "vocalverse-lab-votes-v1";

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadLabVotes(): Promise<LabTrial[]> {
  const db = await openDb();
  if (!db) {
    try {
      const raw = localStorage.getItem(FALLBACK_KEY);
      return raw ? (JSON.parse(raw) as LabTrial[]) : [];
    } catch {
      return [];
    }
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as LabTrial[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveLabVote(trial: LabTrial): Promise<void> {
  const db = await openDb();
  if (!db) {
    try {
      const cur = await loadLabVotes();
      const next = [...cur.filter((t) => t.id !== trial.id), trial];
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors in private mode.
    }
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(trial);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearLabVotes(): Promise<void> {
  const db = await openDb();
  if (!db) {
    try {
      localStorage.removeItem(FALLBACK_KEY);
    } catch {
      // Ignore.
    }
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
