interface ReadingPosition {
  resourceId: number;
  title: string;
  version: string;
  page: number;
}

const key = (userId: number) => `sazu-study-hub.reader.${userId}`;

export function readingProgress(userId: number, resourceId?: number): ReadingPosition[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key(userId)) ?? '[]');
    if (!Array.isArray(stored)) return [];
    return stored.filter((item): item is ReadingPosition =>
      item != null && Number.isInteger(item.resourceId) && Number.isInteger(item.page)
      && item.page > 0 && typeof item.title === 'string' && typeof item.version === 'string'
      && (resourceId === undefined || item.resourceId === resourceId),
    );
  } catch {
    return [];
  }
}

export function saveReadingProgress(userId: number, position: ReadingPosition) {
  try {
    const recent = readingProgress(userId).filter((item) => item.resourceId !== position.resourceId);
    localStorage.setItem(key(userId), JSON.stringify([position, ...recent].slice(0, 20)));
  } catch {
    // Reading still works when the browser disables local storage.
  }
}
