import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { ApiError } from '@/services/api';
import { assessmentService, lockMessage, type Attempt, type AttemptResult, type PracticeConfig, type ReviewItem } from '@/services/assessments';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { StudyPlanLink } from '@/components/StudyPlanner';

type Draft = Record<string, string | null>;

const draftKey = (owner: string, attemptId: number) => `sazu-study-hub.answers.${owner}.${attemptId}`;

function readDraft(key: string, attempt: Attempt): Draft {
  try {
    const stored: Draft = JSON.parse(sessionStorage.getItem(key) ?? '{}');
    const draft: Draft = {};
    for (const question of attempt.questions) {
      const value = stored[String(question.id)];
      if (value === null || question.options.some((option) => option.key === value)) draft[question.id] = value;
    }
    return draft;
  } catch {
    return {};
  }
}

function storeDraft(key: string, draft: Draft) {
  try {
    if (Object.keys(draft).length) sessionStorage.setItem(key, JSON.stringify(draft));
    else sessionStorage.removeItem(key);
  } catch {
    // The in-memory queue still retries if browser storage is unavailable.
  }
}

function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function ReviewQuestion({ item }: { item: ReviewItem }) {
  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <p className="whitespace-pre-wrap font-semibold text-ink-950">{item.number}. {item.text}</p>
      <ul className="space-y-1.5 text-sm">
        {item.options.map((option, position) => (
          <li key={option.key} className={`rounded-lg border px-3 py-2 ${option.key === item.correct_key
            ? 'border-teal-300 bg-teal-50 text-teal-950' : option.key === item.chosen_key
              ? 'border-red-200 bg-red-50 text-red-900' : 'border-ink-100 text-ink-700'}`}>
            <span className="mr-2 font-semibold">{'ABCDE'[position]}.</span>{option.text}
            {option.key === item.correct_key && <span className="ml-2 text-xs font-semibold">Correct answer</span>}
            {option.key === item.chosen_key && <span className="ml-2 text-xs font-semibold">Your answer</span>}
          </li>
        ))}
      </ul>
      {item.chosen_key === null && <p className="text-xs text-ink-600">This question was unanswered.</p>}
      {item.explanation && <p className="whitespace-pre-wrap rounded-lg bg-ink-50 p-3 text-sm text-ink-800">{item.explanation}</p>}
      {item.resource_id && (
        <Link to={`/materials/${item.resource_id}`} className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700">
          <BookOpen className="h-4 w-4" /> Review source material
        </Link>
      )}
    </Card>
  );
}

export function TestRunnerPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const configId = Number(id);
  const requestedAttempt = Number(params.get('attempt')) || null;
  const sourceId = Number(params.get('resource')) || null;
  const { profile, isLoading: authLoading } = useAuth();
  const owner = profile?.id === undefined ? null : String(profile.id);
  const [config, setConfig] = useState<PracticeConfig | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [previousScore, setPreviousScore] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState('Answers saved');
  const [unsaved, setUnsaved] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const currentDraft = useRef<{ attemptId: number; key: string; answers: Draft } | null>(null);
  const activeSave = useRef<{ attemptId: number; promise: Promise<boolean> } | null>(null);
  const submitting = useRef(false);
  const deadline = useRef(0);

  const restore = useCallback((started: Attempt) => {
    const key = draftKey(owner ?? '', started.id);
    const draft = readDraft(key, started);
    const current = { ...started.answers };
    for (const [question, value] of Object.entries(draft)) {
      if (value === null) delete current[question];
      else current[question] = value;
    }
    currentDraft.current = { attemptId: started.id, key, answers: draft };
    deadline.current = Date.now() + started.seconds_remaining * 1000;
    setAttempt(started);
    setIndex(0);
    setAnswers(current);
    setSecondsLeft(started.seconds_remaining);
    const pending = Object.keys(draft).length > 0;
    setUnsaved(pending);
    setSaveStatus(pending ? 'Waiting to sync saved changes' : 'Answers saved');
  }, [owner]);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    setLoading(true);
    setConfig(null);
    setError(null);
    setAttempt(null);
    setResult(null);
    setConfirmOpen(false);
    currentDraft.current = null;

    async function load() {
      if (requestedAttempt) {
        if (!owner) return;
        const saved = await assessmentService.getAttempt(requestedAttempt);
        if (saved.config_id !== configId) throw new Error('This attempt belongs to a different practice test.');
        if (saved.status === 'in_progress') {
          if (active) restore(saved);
        } else {
          const outcome = await assessmentService.results(saved.id);
          storeDraft(draftKey(owner, saved.id), {});
          if (active) setResult(outcome);
        }
        return;
      }
      const items = await assessmentService.list();
      if (!active) return;
      const found = items.find((item) => item.id === configId);
      if (!found) throw new Error('This practice test is unavailable.');
      setConfig(found);
    }

    void load().catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Unable to load this test.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authLoading, configId, owner, refresh, requestedAttempt, restore]);

  const sync = useCallback((attemptId: number) => {
    if (activeSave.current?.attemptId === attemptId) return activeSave.current.promise;
    const draft = currentDraft.current;
    if (!draft || draft.attemptId !== attemptId) return Promise.resolve(false);

    async function send(): Promise<boolean> {
      if (!draft) return false;
      const changes = draft.answers;
      if (Object.keys(changes).length) setSaveStatus('Saving answers…');
      try {
        while (currentDraft.current === draft && Object.keys(changes).length) {
          const [question, answer] = Object.entries(changes)[0];
          await assessmentService.saveAnswer(attemptId, Number(question), answer);
          if (changes[question] === answer) delete changes[question];
          storeDraft(draft.key, changes);
        }
        if (currentDraft.current !== draft) return false;
        setUnsaved(false);
        setSaveStatus('Answers saved');
        return true;
      } catch (cause) {
        if (currentDraft.current !== draft) return false;
        setUnsaved(true);
        setSaveStatus(cause instanceof ApiError && cause.status === 401
          ? 'Sign in to sync pending answers.'
          : 'Some answers are waiting to sync. Check your connection and retry.');
        return false;
      }
    }

    const promise = send().finally(() => {
      if (activeSave.current?.promise === promise) activeSave.current = null;
    });
    activeSave.current = { attemptId, promise };
    return promise;
  }, []);

  const finish = useCallback(async (attemptId: number, timedOut = false) => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const synced = await sync(attemptId);
      if (!synced && !timedOut) {
        setConfirmOpen(false);
        return;
      }
      const outcome = await assessmentService.submit(attemptId);
      if (currentDraft.current?.attemptId !== attemptId) return;
      storeDraft(currentDraft.current.key, {});
      currentDraft.current = null;
      setResult(outcome);
      setConfirmOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to submit this test. Reconnect and try again.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }, [sync]);

  const attemptId = attempt?.id;
  useEffect(() => {
    if (!attemptId || result) return;
    let timeoutHandled = false;
    function tick() {
      const left = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0 && !timeoutHandled && attemptId) {
        timeoutHandled = true;
        void finish(attemptId, true);
      }
    }
    function reconnect() {
      if (!attemptId) return;
      if (Date.now() >= deadline.current) void finish(attemptId, true);
      else void sync(attemptId);
    }
    const timer = window.setInterval(tick, 1000);
    window.addEventListener('online', reconnect);
    if (navigator.onLine) reconnect();
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', reconnect);
    };
  }, [attemptId, result, finish, sync]);

  useEffect(() => {
    if (!result) return;
    let active = true;
    setPreviousScore(null);
    assessmentService.history().then((items) => {
      if (!active) return;
      const previous = items.find((item) =>
        item.config_id === result.config_id && item.attempt_id < result.attempt_id && item.score_percent !== null);
      setPreviousScore(previous?.score_percent ?? null);
    }).catch(() => {});
    return () => { active = false; };
  }, [result]);

  async function begin() {
    setBusy(true);
    setError(null);
    try {
      restore(await assessmentService.start(configId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to start this test.');
    } finally {
      setBusy(false);
    }
  }

  function choose(questionId: number, key: string) {
    const draft = currentDraft.current;
    if (!attempt || !draft || draft.attemptId !== attempt.id || submitting.current) return;
    const next = answers[questionId] === key ? null : key;
    const updated = { ...answers };
    if (next === null) delete updated[questionId];
    else updated[questionId] = next;
    setAnswers(updated);
    draft.answers[questionId] = next;
    storeDraft(draft.key, draft.answers);
    setUnsaved(true);
    void sync(attempt.id);
  }

  const back = <Link to="/practice" className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700"><ArrowLeft className="h-4 w-4" /> Practice</Link>;
  const loginPath = `/login?redirect=${encodeURIComponent(`/practice/${id}${params.size ? `?${params}` : ''}`)}`;

  if (authLoading || loading) return <p role="status" className="container-page py-12 text-sm text-ink-600">Loading test…</p>;

  if (result) {
    const topics = new Map<string, ReviewItem[]>();
    for (const item of result.review) {
      if (item.is_correct) continue;
      const topic = item.topic ?? 'General';
      const questions = topics.get(topic) ?? [];
      questions.push(item);
      topics.set(topic, questions);
    }
    const correct = result.review.filter((item) => item.is_correct);
    const change = previousScore === null ? null : Math.round((result.score_percent - previousScore) * 10) / 10;
    return (
      <div className="container-page max-w-3xl space-y-5 py-8">
        {back}
        <Card className="space-y-3 p-5 sm:p-7">
          <h1 className="font-display text-2xl font-bold text-ink-950">{result.title}</h1>
          <p className="text-3xl font-bold text-teal-800">{result.score_percent}%</p>
          <p className="text-sm text-ink-700">{result.correct_count} of {result.total_questions} correct · {result.passed ? 'Passed' : 'Below pass mark'}</p>
          {change !== null && (
            <p className="text-sm text-ink-600">
              Previous score {previousScore}% · {change === 0 ? 'Same score' : `${change > 0 ? '+' : ''}${change} percentage points`}
            </p>
          )}
          {result.status === 'expired' && <p className="text-sm text-ink-600">Time ended. The server marked the answers it received.</p>}
          <Button variant="outline" onClick={() => {
            setParams({}, { replace: true });
            setRefresh((value) => value + 1);
          }}>Review retake options</Button>
        </Card>
        {!result.answers_revealed && <Alert tone="info">Answer review is disabled for this test.</Alert>}
        {[...topics].map(([topic, questions]) => (
          <section key={topic} className="space-y-3" aria-label={`Missed questions about ${topic}`}>
            <h2 className="font-display text-lg font-bold text-ink-950">{topic} · {questions.length} to review</h2>
            {questions.map((item) => <ReviewQuestion key={item.question_id} item={item} />)}
          </section>
        ))}
        {!!correct.length && (
          <details className="space-y-3">
            <summary className="cursor-pointer font-semibold text-teal-700">Review correct answers ({correct.length})</summary>
            {correct.map((item) => <ReviewQuestion key={item.question_id} item={item} />)}
          </details>
        )}
      </div>
    );
  }

  if (attempt) {
    const question = attempt.questions[index];
    return (
      <div className="container-page max-w-3xl space-y-4 py-6">
        {back}
        <div className="sticky top-[var(--header-h)] z-10 flex justify-between gap-3 rounded-xl border border-ink-200 bg-white p-3">
          <div>
            <h1 className="font-semibold text-ink-950">{attempt.title}</h1>
            <p className="text-xs text-ink-600">Question {index + 1} of {attempt.total_questions} · {Object.keys(answers).length} answered</p>
          </div>
          <span className={`flex items-center gap-1 self-start font-mono text-sm font-semibold ${secondsLeft <= 60 ? 'text-red-700' : 'text-ink-900'}`}>
            <Clock className="h-4 w-4" /> <span aria-label="Time remaining">{formatClock(secondsLeft)}</span>
          </span>
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-ink-700" aria-live="polite">{saveStatus}</p>
          {unsaved && <Button size="sm" variant="outline" disabled={busy} onClick={() => void sync(attempt.id)}>Retry sync</Button>}
        </div>
        {question && (
          <Card className="space-y-3 p-4 sm:p-6">
            <h2 className="whitespace-pre-wrap font-semibold text-ink-950">{question.text}</h2>
            {question.options.map((option, position) => {
              const selected = answers[question.id] === option.key;
              return (
                <button key={option.key} type="button" aria-pressed={selected} disabled={busy || secondsLeft === 0}
                  onClick={() => choose(question.id, option.key)}
                  className={`w-full rounded-xl border p-3 text-left text-sm ${selected
                    ? 'border-teal-600 bg-teal-50 text-teal-950' : 'border-ink-200 bg-white text-ink-900 hover:border-teal-400'}`}>
                  <strong className="mr-2">{'ABCDE'[position]}.</strong>{option.text}
                </button>
              );
            })}
          </Card>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" disabled={index === 0} leftIcon={<ChevronLeft className="h-4 w-4" />} onClick={() => setIndex(index - 1)}>Previous</Button>
          <Button variant="outline" disabled={index >= attempt.questions.length - 1} rightIcon={<ChevronRight className="h-4 w-4" />} onClick={() => setIndex(index + 1)}>Next</Button>
          <Button loading={busy} className="ml-auto" onClick={() => setConfirmOpen(true)}>Finish test</Button>
        </div>
        <nav aria-label="Jump to question" className="flex flex-wrap gap-1.5">
          {attempt.questions.map((item, position) => (
            <button key={item.id} type="button" aria-current={position === index ? 'step' : undefined}
              aria-label={`Question ${position + 1}${answers[item.id] ? ', answered' : ''}`} onClick={() => setIndex(position)}
              className={`min-h-9 min-w-9 rounded-lg border text-sm ${position === index ? 'border-teal-700 bg-teal-700 text-white' : answers[item.id] ? 'border-teal-300 bg-teal-50' : 'border-ink-200 bg-white'}`}>
              {position + 1}
            </button>
          ))}
        </nav>
        <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Finish this test?">
          <p className="text-sm text-ink-700">{Object.keys(answers).length} of {attempt.total_questions} questions answered.</p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setConfirmOpen(false)}>Keep working</Button>
            <Button loading={busy} onClick={() => void finish(attempt.id, secondsLeft === 0)}>Submit</Button>
          </div>
        </Dialog>
      </div>
    );
  }

  const exhausted = config?.max_attempts != null && config.attempts_used >= config.max_attempts && !config.in_progress_attempt_id;
  return (
    <div className="container-page max-w-2xl space-y-4 py-8">
      {back}
      {error && <Alert tone="error">{error}</Alert>}
      {requestedAttempt && !owner && <Link to={loginPath} className="font-semibold text-teal-700">Sign in to open this attempt</Link>}
      {!config && error && <Button variant="outline" onClick={() => setRefresh((value) => value + 1)}>Retry</Button>}
      {config && (
        <Card className="space-y-4 p-5 sm:p-7">
          <Badge tone="teal">{config.course.code}</Badge>
          <h1 className="font-display text-2xl font-bold text-ink-950">{config.title}</h1>
          {config.description && <p className="text-sm text-ink-700">{config.description}</p>}
          <p className="text-sm text-ink-600">{config.question_count} questions · {config.duration_minutes} minutes · Pass mark {config.pass_mark_percent}%</p>
          {config.locked ? (
            <div className="space-y-2">
              <p className="text-sm text-ink-700">{lockMessage(config.lock_reason)}</p>
              {config.lock_reason === 'sign_in_required' && <Link to={loginPath} className="font-semibold text-teal-700">Sign in</Link>}
              {config.lock_reason === 'verification_required' && <Link to="/onboarding" className="font-semibold text-teal-700">Complete student verification</Link>}
              {config.lock_reason === 'subscription_required' && <Link to={sourceId ? `/materials/${sourceId}` : '/materials'} className="font-semibold text-teal-700">View materials and passes</Link>}
            </div>
          ) : exhausted ? <p className="text-sm text-ink-600">You have used the available attempts.</p> : (
            <div className="flex flex-wrap items-center gap-2">
              <Button loading={busy} onClick={() => void begin()}>{config.in_progress_attempt_id ? 'Resume test' : 'Start test'}</Button>
              {profile && <StudyPlanLink task={{ title: config.title, assessment_id: config.id }}>Add to study plan</StudyPlanLink>}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
