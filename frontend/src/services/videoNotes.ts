const notesKey = (userId: string, resourceId: number) => `sazu-study-hub.video-notes.${userId}.${resourceId}`;

export function readVideoNotes(userId: string, resourceId: number): string {
  try {
    return localStorage.getItem(notesKey(userId, resourceId)) ?? '';
  } catch {
    return '';
  }
}

export function saveVideoNotes(userId: string, resourceId: number, notes: string): boolean {
  try {
    localStorage.setItem(notesKey(userId, resourceId), notes);
    return true;
  } catch {
    return false;
  }
}
