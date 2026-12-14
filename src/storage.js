import {
  VERSION,
  createMatch,
  applyAction,
  ensureIntegrity,
} from "./engine.js";
const database = new Promise((resolve, reject) => {
  const req = indexedDB.open("mahjong6-archive", 1);
  req.onupgradeneeded = () => {
    for (const name of ["games", "meta"]) req.result.createObjectStore(name);
  };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
database.catch(() => {});
async function read(store, key) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export const getMeta = (k) => read("meta", k);
export async function setMeta(k, v) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("meta", "readwrite");
    tx.objectStore("meta").put(v, k);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}
export const getGame = (id) => read("games", id);
// Practice and branches should never replace the ordinary resume shortcut.
export function resumeSlot(game) {
  return game.branch || game.config.mode === "practice" ? "training" : "active";
}
export async function loadSessions() {
  const sessions = {};
  const activeId = await getMeta("active");
  const trainingId = await getMeta("training");
  let active = activeId && await getGame(activeId);
  let training = trainingId && await getGame(trainingId);
  if (active && resumeSlot(active) === "training") {
    // Before the split, playing a drill overwrote the single active pointer.
    training ??= active;
    active = (await listGames()).find((g) => resumeSlot(g) === "active");
  }
  if (active && active.state.phase !== "finished") sessions.active = active;
  if (training && training.state.phase !== "finished") sessions.training = training;
  return sessions;
}
export async function saveGame(game, active = true) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["games", "meta"], "readwrite"),
      games = tx.objectStore("games"),
      meta = tx.objectStore("meta");
    const req = games.get(game.config.id);
    req.onsuccess = () => {
      const old = req.result;
      if (
        old &&
        (old.actions.length > game.actions.length ||
          old.actions.some(
            (x, i) => JSON.stringify(x) !== JSON.stringify(game.actions[i]),
          ))
      ) {
        tx.abort();
        return;
      }
      games.put(game, game.config.id);
      if (active) meta.put(game.config.id, resumeSlot(game));
    };
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || Error("別のタブで対局が進みました"));
    tx.onerror = () => reject(tx.error);
  });
}
export async function listGames() {
  const db = await database;
  return new Promise((resolve, reject) => {
    const req = db.transaction("games").objectStore("games").getAll();
    req.onsuccess = () =>
      resolve(req.result.sort((a, b) => b.updated - a.updated));
    req.onerror = () => reject(req.error);
  });
}
export function replay(record, limit = record.actions.length) {
  if (record.version !== VERSION) throw Error("牌譜の版が異なります");
  const s = createMatch(record.config);
  for (const [seat, action] of record.actions.slice(0, limit)) {
    if (!applyAction(s, seat, action)) throw Error("牌譜を復元できません");
  }
  ensureIntegrity(s);
  return s;
}
export function restore(record) {
  if (record.version !== VERSION) throw Error("保存版が異なります");
  if (
    record.state?.version === VERSION &&
    record.state.seq === record.actions.length
  ) {
    try {
      ensureIntegrity(record.state);
      return structuredClone(record.state);
    } catch {}
  }
  return replay(record);
}
