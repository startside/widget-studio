// An --init script for try-widget.mjs: the standalone page has no widget.storage.files (it says "not here"), so a
// widget that keeps pictures (Instant Camera, Action Shots Camera) can't show more than one. This keeps them in memory
// for the run: the runtime freezes its files object, so the stand-in goes in as it is frozen.
(() => {
  const files = [];
  let n = 0;
  const store = {
    list: async () => files.map(({ id, at, meta, blob }) => ({ id, at, meta, type: blob.type, size: blob.size })),
    add: async (blob, meta) => {
      const id = 'f' + ++n;
      files.push({ id, at: Date.now(), meta, blob });
      return id;
    },
    get: async (id) => {
      const f = files.find((x) => x.id === id);
      if (!f) {
        throw new DOMException('No such file', 'NotFoundError');
      }
      return f.blob;
    },
    delete: async (id) => {
      const i = files.findIndex((x) => x.id === id);
      if (i >= 0) {
        files.splice(i, 1);
      }
    },
  };
  const freeze = Object.freeze;
  Object.freeze = (o) =>
    o && typeof o === 'object' && typeof o.add === 'function' && typeof o.list === 'function' && typeof o.get === 'function' && 'delete' in o
      ? freeze(Object.assign(o, store))
      : freeze(o);
})();
