/** Храним все активные статусы и ограниченное число недавно просмотренных. */
export function createPresenceStore<T>(idleLimit: number) {
  const values = new Map<number, T>();
  const listeners = new Map<number, Set<() => void>>();
  const idle = new Set<number>();

  function release(id: number) {
    if (!values.has(id) || listeners.has(id)) return;
    idle.delete(id);
    idle.add(id);
    if (idle.size > idleLimit) {
      const oldest = idle.values().next().value!;
      idle.delete(oldest);
      values.delete(oldest);
    }
  }

  function publish(entries: [string, T][]) {
    const changed = new Set<() => void>();
    for (const [key, value] of entries) {
      const id = Number(key);
      values.set(id, value);
      release(id);
      listeners.get(id)?.forEach(listener => changed.add(listener));
    }
    changed.forEach(listener => listener());
  }

  function select(ids: number[]) {
    let snapshot: Record<number, T | undefined> | undefined;
    function read() {
      if (!snapshot || ids.some(id => snapshot![id] !== values.get(id))) {
        snapshot = {};
        for (const id of ids) snapshot[id] = values.get(id);
      }
      return snapshot;
    }
    function subscribe(listener: () => void) {
      for (const id of ids) {
        idle.delete(id);
        if (!listeners.has(id)) listeners.set(id, new Set());
        listeners.get(id)!.add(listener);
      }
      return () => {
        for (const id of ids) {
          const group = listeners.get(id);
          group?.delete(listener);
          if (!group?.size) {
            listeners.delete(id);
            release(id);
          }
        }
      };
    }
    return { subscribe, read };
  }
  return { publish, select };
}
