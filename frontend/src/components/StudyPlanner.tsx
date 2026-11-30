import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CalendarDays, CalendarPlus, CircleCheck, Pencil, Trash2 } from 'lucide-react';
import { studyService, type StudyTask, type StudyTaskDraft } from '@/services/study';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export function StudyPlanLink({ task, children = 'Add to plan' }: { task: StudyTaskDraft; children?: string }) {
  return (
    <Link to="/dashboard#study-plan" state={{ studyTask: task }}
      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline-teal-600">
      <CalendarPlus className="h-4 w-4" aria-hidden="true" /> {children}
    </Link>
  );
}

function todayInLagos() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Africa/Lagos',
  }).formatToParts();
  return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)?.value).join('-');
}

function dateLabel(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-NG', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Africa/Lagos',
  });
}

export function StudyPlanner() {
  const { state, hash, key } = useLocation();
  const seed = state?.studyTask as StudyTaskDraft | undefined;
  const panelRef = useRef<HTMLElement>(null);
  const today = todayInLagos();
  const [tasks, setTasks] = useState<StudyTask[] | null>(null);
  const [draft, setDraft] = useState<StudyTaskDraft>({ title: '' });
  const [date, setDate] = useState(today);
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    studyService.tasks().then((items) => {
      if (active) setTasks(items);
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Unable to load your study plan.');
    });
    return () => { active = false; };
  }, [retry]);

  useEffect(() => {
    if (seed?.title) {
      setDraft({ ...seed, title: seed.title.slice(0, 200) });
      setEditing(null);
      setDate(today);
    }
    if (hash === '#study-plan') panelRef.current?.scrollIntoView({ block: 'start' });
  }, [key, hash, seed, today]);

  function clearForm() {
    setDraft({ title: '' });
    setEditing(null);
    setDate(today);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft.title.trim() || !date || busy) return;
    setBusy(true);
    setError(null);
    setMessage('');
    try {
      const data = { title: draft.title.trim(), scheduled_for: date };
      if (editing !== null) {
        const task = await studyService.updateTask(editing, data);
        setTasks((items) => (items ?? []).map((entry) => entry.id === task.id ? task : entry));
        setMessage('Study task updated.');
      } else {
        const task = await studyService.addTask({ ...draft, ...data });
        setTasks((items) => [...(items ?? []), task]);
        setMessage('Added to your study plan.');
      }
      clearForm();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save the task.');
    } finally {
      setBusy(false);
    }
  }

  async function changeTask(task: StudyTask, remove = false) {
    setBusy(true);
    setError(null);
    setMessage('');
    try {
      if (remove) {
        await studyService.removeTask(task.id);
        setTasks((items) => (items ?? []).filter((entry) => entry.id !== task.id));
        if (editing === task.id) clearForm();
        setMessage('Study task removed.');
      } else {
        const updated = await studyService.updateTask(task.id, { completed: !task.completed_at });
        setTasks((items) => (items ?? []).map((entry) => entry.id === task.id ? updated : entry));
        setMessage(updated.completed_at ? 'Study task completed.' : 'Study task reopened.');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to change the task.');
    } finally {
      setBusy(false);
    }
  }

  const upcoming = (tasks ?? []).filter((task) => !task.completed_at)
    .sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for) || a.id - b.id);
  const completed = (tasks ?? []).filter((task) => task.completed_at)
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''));

  function taskRow(task: StudyTask) {
    const link = task.resource_id ? `/materials/${task.resource_id}` : task.assessment_id ? `/practice/${task.assessment_id}` : null;
    return (
      <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-100 bg-white px-3 py-2.5">
        <div className="min-w-0 flex-1">
          {link ? <Link to={link} className="block break-words text-sm font-semibold text-ink-950 hover:text-teal-800">{task.title}</Link>
            : <p className="break-words text-sm font-semibold text-ink-950">{task.title}</p>}
          <p className={`mt-0.5 text-xs ${!task.completed_at && task.scheduled_for < today ? 'text-amber-800' : 'text-ink-500'}`}>
            {task.completed_at ? 'Completed' : task.scheduled_for === today ? 'Today' : dateLabel(task.scheduled_for)}
            {!task.completed_at && task.scheduled_for < today && ' · Overdue'}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" className="px-2"
            aria-label={`${task.completed_at ? 'Reopen' : 'Complete'} ${task.title}`} disabled={busy}
            onClick={() => void changeTask(task)}>
            <CircleCheck className={`h-4 w-4 ${task.completed_at ? 'text-teal-700' : ''}`} />
          </Button>
          <Button type="button" variant="ghost" size="sm" className="px-2" aria-label={`Edit ${task.title}`} disabled={busy}
            onClick={() => {
              setEditing(task.id);
              setDraft({ title: task.title });
              setDate(task.scheduled_for);
              panelRef.current?.scrollIntoView({ block: 'start' });
            }}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button type="button" variant="ghost" size="sm" className="px-2" aria-label={`Remove ${task.title}`} disabled={busy}
            onClick={() => void changeTask(task, true)}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </li>
    );
  }

  return (
    <section ref={panelRef} id="study-plan" aria-labelledby="study-plan-title"
      className="scroll-mt-24 rounded-2xl border border-ink-200 bg-ink-50/80 p-4 sm:p-5">
      <h2 id="study-plan-title" className="flex items-center gap-2 font-display text-lg font-bold text-ink-950">
        <CalendarDays className="h-5 w-5 text-teal-700" aria-hidden="true" /> Study plan
      </h2>
      <form onSubmit={(event) => void save(event)} className="mt-4 space-y-3">
        <Input label="Study task" value={draft.title} disabled={busy} required maxLength={200}
          placeholder="Revise a topic or prepare for a test" onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
        <Input label="Study date" type="date" value={date} disabled={busy} required onChange={(event) => setDate(event.target.value)} />
        {(draft.resource_id || draft.assessment_id) && <p className="text-xs text-ink-600">Linked to {draft.resource_id ? 'a material' : 'a practice test'}.</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" loading={busy} disabled={tasks === null}>
            {editing !== null ? 'Save changes' : 'Schedule task'}
          </Button>
          {(editing !== null || draft.resource_id || draft.assessment_id) && (
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={clearForm}>Cancel</Button>
          )}
        </div>
      </form>
      {error && <Alert tone="error" className="mt-3">{error}{tasks === null && (
        <button type="button" className="ml-2 font-semibold underline" onClick={() => {
          setError(null);
          setRetry((value) => value + 1);
        }}>Retry</button>
      )}</Alert>}
      {message && <p role="status" className="mt-3 text-sm font-medium text-teal-800">{message}</p>}
      <div className="mt-5 space-y-3">
        {tasks === null && !error && <p role="status" className="text-sm text-ink-600">Loading your plan…</p>}
        {tasks !== null && upcoming.length === 0 && <p className="text-sm text-ink-600">No upcoming tasks.</p>}
        {!!upcoming.length && (
          <ul aria-label="Upcoming study tasks" className="space-y-2">{upcoming.map(taskRow)}</ul>
        )}
        {!!completed.length && (
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold text-ink-700">Completed tasks ({completed.length})</summary>
            <ul className="mt-2 space-y-2">{completed.map(taskRow)}</ul>
          </details>
        )}
      </div>
    </section>
  );
}
