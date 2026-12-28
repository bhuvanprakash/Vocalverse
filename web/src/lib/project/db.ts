import { migrateProject, newId, type Project } from "./schema";

export interface Snapshot {
  id: string;
  projectId: string;
  label: string;
  at: string;
  project: Project;
}
type Store = "projects" | "audio" | "snapshots" | "experiments";

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("vocalverse", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("projects", { keyPath: "id" });
      req.result.createObjectStore("audio");
      req.result.createObjectStore("snapshots", { keyPath: "id" }).createIndex("projectId", "projectId");
      req.result.createObjectStore("experiments", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      opening = null;
      reject(new Error("This browser is blocking local storage, so projects cannot be saved."));
    };
  });
  return opening;
}

async function run<T>(store: Store, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const say = (err?: { name: string } | null) =>
      reject(new Error(err?.name === "QuotaExceededError" ? "Browser storage is full. Delete a project or export and remove old ones." : "Could not reach local storage."));
    let req: IDBRequest<T>;
    try {
      req = work(tx.objectStore(store));
    } catch (err) {
      return say(err as DOMException);
    }
    const fail = () => say(tx.error ?? req.error);
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = fail;
    tx.onabort = fail;
  });
}

export const db = {
  put: <T>(store: Store, value: T, key?: string) => run(store, "readwrite", (s) => s.put(value, key)),
  get: <T>(store: Store, key: string) => run(store, "readonly", (s) => s.get(key) as IDBRequest<T | undefined>),
  all: <T>(store: Store) => run(store, "readonly", (s) => s.getAll() as IDBRequest<T[]>),
  remove: (store: Store, key: string) => run(store, "readwrite", (s) => s.delete(key)),
};

export interface Broken { id: string; name: string; why: string; raw: unknown }
/** Damaged projects are listed with their reason, never hidden: the person can still export or delete them. */
export async function readProjects(): Promise<{ projects: Project[]; broken: Broken[] }> {
  const projects: Project[] = [];
  const broken: Broken[] = [];
  for (const raw of await db.all<{ id: string; name?: unknown }>("projects")) {
    try {
      projects.push(migrateProject(raw));
    } catch (err) {
      broken.push({ id: raw.id, name: String(raw.name ?? "Unnamed project").slice(0, 80), why: err instanceof Error ? err.message : "It could not be read.", raw });
    }
  }
  return { projects: projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), broken };
}
export const listProjects = () => readProjects().then((r) => r.projects);

export async function loadProject(id: string): Promise<Project | null> {
  const raw = await db.get<unknown>("projects", id);
  return raw ? migrateProject(raw) : null;
}

/** How the stage looked when a project was last open. Kept with the audio, under a name no recording can have. */
export const glimpseKey = (projectId: string) => `stage:${projectId}`;

/** Copies share immutable audio, so duplicating a project costs almost nothing. */
export async function duplicateProject(p: Project): Promise<Project> {
  const now = new Date().toISOString();
  const copy = { ...p, id: newId("project"), name: `${p.name} copy`.slice(0, 80), createdAt: now, updatedAt: now };
  await db.put("projects", copy);
  const seen = await db.get<Blob>("audio", glimpseKey(p.id)).catch(() => undefined);
  if (seen) await db.put("audio", seen, glimpseKey(copy.id)).catch(() => {});
  // Without its own first version, "restore the original" would mean whatever was open last.
  const first = (await snapshotsOf(p.id)).find((s) => s.label === "Original");
  await takeSnapshot({ ...(first?.project ?? p), id: copy.id, name: copy.name }, "Original");
  return copy;
}

export const snapshotsOf = (projectId: string) =>
  db.all<Snapshot>("snapshots").then((all) => all.filter((s) => s.projectId === projectId).sort((a, b) => b.at.localeCompare(a.at)));

export async function takeSnapshot(project: Project, label: string): Promise<void> {
  await db.put("snapshots", { id: newId("snap"), projectId: project.id, label, at: new Date().toISOString(), project });
  const spare = (await snapshotsOf(project.id)).filter((s) => s.label !== "Original").slice(20);
  for (const old of spare) await db.remove("snapshots", old.id);
}

/** Deletes a project, then any audio no other project, snapshot or experiment still uses. */
export async function deleteProject(id: string): Promise<void> {
  const gone = await db.get<Project>("projects", id);
  await db.remove("projects", id);
  await db.remove("audio", glimpseKey(id));
  const snaps = await db.all<Snapshot>("snapshots");
  for (const s of snaps) if (s.projectId === id) await db.remove("snapshots", s.id);
  const used = new Set<string>();
  // Read loosely: a damaged project keeps its audio too.
  for (const p of await db.all<Project>("projects")) Object.keys(p.assets ?? {}).forEach((a) => used.add(a));
  for (const s of snaps) if (s.projectId !== id) Object.keys(s.project.assets ?? {}).forEach((a) => used.add(a));
  for (const e of await db.all<{ id: string }>("experiments")) used.add(e.id);
  const mine = new Set([gone, ...snaps.filter((s) => s.projectId === id).map((s) => s.project)].flatMap((p) => Object.keys(p?.assets ?? {})));
  for (const a of mine) if (!used.has(a)) await db.remove("audio", a);
}

export async function storageUse(): Promise<{ used: number; quota: number } | null> {
  const e = await navigator.storage?.estimate?.();
  return e?.quota ? { used: e.usage ?? 0, quota: e.quota } : null;
}
