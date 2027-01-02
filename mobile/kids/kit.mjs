// Portable lesson lifecycle. The embedding app owns storage and navigation.
// A lesson only gets a detached copy of its own checkpoint.
export const languages = ["ru", "en", "zh"];

export function progressStore(storage, prefix = "ekza.kids.local.v1") {
  const memory = new Map();
  return {
    read(key) {
      try {
        const name = prefix + "/" + key;
        return JSON.parse(memory.get(name) ?? storage?.getItem(name) ?? "null");
      } catch {
        return null;
      }
    },
    write(key, data) {
      const name = prefix + "/" + key;
      const encoded = JSON.stringify(data);
      if (!encoded || encoded.length > 256 * 1024) return false;
      memory.set(name, encoded);
      try {
        if (!storage) return false;
        storage.setItem(name, encoded);
        return true;
      } catch {
        // Keep playing in memory. Let the host explain that persistence failed.
        return false;
      }
    },
  };
}

export function stars(value) {
  const n = value?.stars;
  return Number.isInteger(n) && n >= 0 && n <= 3 ? n : 0;
}

export function createKit(catalog, store) {
  const byId = new Map(catalog.map(item => [item.id, item]));
  if (byId.size !== catalog.length) throw new Error("Duplicate lesson ID");
  let active;
  const close = () => {
    const last = active;
    active = undefined;
    if (last) {
      try { last.cleanup?.(); } finally { last.root.replaceChildren(); }
    }
  };
  return {
    close,
    open(root, id, { lang, exit, update }) {
      const course = byId.get(id);
      if (!course || !languages.includes(lang)) throw new Error("Unknown lesson or language");
      close();
      const session = { root };
      active = session;
      try {
        session.cleanup = course.mount(root, {
          id, lang, progress: store.read(id),
          save: next => {
            if (session !== active) return false;
            const persisted = store.write(id, next);
            update?.(stars(next), persisted);
            return persisted;
          },
          exit: () => { if (session === active) exit(); },
        });
        if (active !== session) session.cleanup?.();
      } catch (error) {
        close();
        throw error;
      }
    },
  };
}
