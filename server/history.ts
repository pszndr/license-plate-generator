// Ring buffer of recent items, newest first, capped at `limit`. In-memory only.
export function createPlateHistory<T>(limit: number) {
  const items: T[] = [];
  return {
    add(item: T): void {
      items.unshift(item);
      if (items.length > limit) items.pop();
    },
    all(): T[] {
      return [...items];
    }
  };
}
