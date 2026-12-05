import { useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Card } from '@/components/ui/Card';
import { readVideoNotes, saveVideoNotes } from '@/services/videoNotes';

function youtubeVideoId(value: string): string | null {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(host)) return null;
    const id = host === 'youtu.be'
      ? url.pathname.split('/').filter(Boolean)[0]
      : url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1];
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function CourseVideoPlayer({
  resourceId,
  videoUrl,
  userId,
}: {
  resourceId: number;
  videoUrl: string;
  userId?: string;
}) {
  const videoId = youtubeVideoId(videoUrl);
  const [notes, setNotes] = useState(() => userId ? readVideoNotes(userId, resourceId) : '');
  const [notesSaved, setNotesSaved] = useState(true);

  if (!videoId) {
    return <Alert tone="error">This video link is invalid. Please contact the platform team.</Alert>;
  }

  function updateNotes(value: string) {
    setNotes(value);
    setNotesSaved(userId ? saveVideoNotes(userId, resourceId, value) : false);
  }

  return (
    <Card className="overflow-hidden border-ink-200 p-0 shadow-sm">
      <div className="aspect-video bg-ink-950">
        <iframe
          title="Course lesson video"
          src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0`}
          className="h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-ink-950">Your lesson notes</h2>
            <p className="mt-1 text-xs text-ink-600">
              {userId ? 'Saved automatically on this device.' : 'Sign in to take and save personal notes.'}
            </p>
          </div>
          {userId && (
            <span className={`text-xs font-semibold ${notesSaved ? 'text-teal-700' : 'text-amber-700'}`} role="status">
              {notesSaved ? 'Saved' : 'Could not save'}
            </span>
          )}
        </div>
        {userId ? (
          <textarea
            aria-label="Notes for this course video"
            value={notes}
            onChange={(event) => updateNotes(event.target.value)}
            maxLength={20000}
            rows={5}
            placeholder="Write key ideas, timestamps, or questions to revisit…"
            className="w-full resize-y rounded-xl border border-ink-200 bg-white p-3 text-sm leading-relaxed text-ink-900 placeholder:text-ink-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-100"
          />
        ) : (
          <p className="rounded-xl bg-ink-50 p-3 text-sm text-ink-600">
            Sign in to keep private notes for this lesson on this device.
          </p>
        )}
      </div>
    </Card>
  );
}
