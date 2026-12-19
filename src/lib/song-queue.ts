type QueueItem = { createdAt: string | null; queuePosition?: number };

export function compareQueue(a: QueueItem, b: QueueItem) {
  return (
    (a.queuePosition ?? Infinity) - (b.queuePosition ?? Infinity) ||
    Date.parse(a.createdAt ?? "1970-01-01") - Date.parse(b.createdAt ?? "1970-01-01")
  );
}

export function moveSong<T>(items: T[], from: number, to: number) {
  const result = [...items];
  const [item] = result.splice(from, 1);
  result.splice(to, 0, item);
  return result;
}
