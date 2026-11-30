import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, ListChecks, Target, TrendingUp } from 'lucide-react';
import { studyService, type StudyOverview, type StudyRecommendation, type StudyScore, type StudyTopic } from '@/services/study';
import { StudyPlanner, StudyPlanLink } from '@/components/StudyPlanner';
import { Alert } from '@/components/ui/Alert';
import { formatDate } from '@/utils/format';

function recommendationTitle(item: StudyRecommendation) {
  switch (item.reason) {
    case 'topic_review': return `Revisit ${item.topic}`;
    case 'course_review': return 'Review this course';
    case 'strength': return `Build on ${item.topic}`;
    case 'recent_course': return 'Continue this course';
    case 'your_level': return 'Suggested for your level';
  }
}

function TopicList({ title, items, strength }: { title: string; items: StudyTopic[]; strength?: boolean }) {
  const Icon = strength ? CheckCircle2 : Target;
  return (
    <div className="rounded-2xl border border-ink-100 bg-white p-4 sm:p-5">
      <h3 className="flex items-center gap-2 font-display font-bold text-ink-950">
        <Icon className={`h-4 w-4 ${strength ? 'text-teal-700' : 'text-amber-800'}`} aria-hidden="true" /> {title}
      </h3>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-ink-500">{strength ? 'No strengths identified yet.' : 'No focus topics identified yet.'}</p>
      ) : (
        <ul className="mt-2 divide-y divide-ink-100">
          {items.map((item) => (
            <li key={`${item.course.id}-${item.topic}`} className="flex items-baseline justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-ink-950">{item.topic}</p>
                <p className="text-xs text-ink-600">{item.course.code} · {item.answered} answers</p>
              </div>
              <span className={`shrink-0 text-sm font-bold tabular-nums ${strength ? 'text-teal-800' : 'text-amber-900'}`}>{item.accuracy}%</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ScoreChart({ scores }: { scores: StudyScore[] }) {
  return (
    <div className="rounded-2xl border border-ink-100 bg-white p-4 sm:p-5">
      <h3 className="flex items-center gap-2 font-display font-bold text-ink-950">
        <TrendingUp className="h-4 w-4 text-teal-700" aria-hidden="true" /> Recent test scores
      </h3>
      <div aria-label="Recent scores, oldest to newest" className="mt-4 grid auto-cols-fr grid-flow-col gap-2">
        {[...scores].reverse().map((score) => (
          <Link key={score.attempt_id} to={`/practice/${score.assessment_id}?attempt=${score.attempt_id}`}
            title={`${score.title} · ${formatDate(score.submitted_at)} · ${score.score_percent}%`}
            aria-label={`Review ${score.title}, ${score.score_percent}%, ${formatDate(score.submitted_at)}`}
            className="group min-w-0 rounded-md text-center focus-visible:outline-teal-600">
            <span className="flex h-20 items-end justify-center rounded-md bg-ink-50">
              <span className="block w-full rounded-t border border-teal-700/15 bg-teal-500/70 group-hover:bg-teal-600"
                style={{ height: `${Math.max(3, Math.min(100, score.score_percent))}%` }} />
            </span>
            <span className="mt-1 block text-[0.6875rem] font-semibold tabular-nums text-ink-800">{Math.round(score.score_percent)}%</span>
            <span className="block truncate text-[0.625rem] text-ink-500">{score.course_code}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function StudyWorkspace() {
  const [overview, setOverview] = useState<StudyOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setError(null);
    studyService.overview().then((result) => {
      if (active) setOverview(result);
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Unable to load study recommendations.');
    });
    return () => { active = false; };
  }, [retry]);

  return (
    <div className="space-y-5">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,0.55fr)]">
        <section aria-labelledby="recommendations-title" className="rounded-2xl border border-ink-200 bg-white p-4 sm:p-6">
          <h2 id="recommendations-title" className="font-display text-xl font-bold text-ink-950">Recommended for you</h2>
          {overview && overview.completed_attempts > 0 && (
            <p className="mt-1 text-sm text-ink-600">
              Based on {overview.completed_attempts} scored {overview.completed_attempts === 1 ? 'attempt' : 'attempts'} within the last 90 days · {overview.average_score}% average
            </p>
          )}
          {error && (
            <Alert tone="error" className="mt-4">{error} <button type="button" className="font-semibold underline" onClick={() => setRetry((value) => value + 1)}>Retry</button></Alert>
          )}
          {!overview && !error && <p role="status" className="mt-4 text-sm text-ink-600">Finding study suggestions…</p>}
          {overview?.recommendations.length === 0 && (
            <div className="mt-4 space-y-2 rounded-xl border border-dashed border-ink-200 p-4">
              <p className="text-sm text-ink-600">
                {overview.completed_attempts > 0
                  ? 'No materials or tests you can access matched your recent practice.'
                  : 'Complete a practice test to get suggestions based on your results.'}
              </p>
              <Link to="/practice" className="inline-flex items-center gap-1 text-sm font-semibold text-teal-800">
                Browse practice tests <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
          {overview && overview.recommendations.length > 0 && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {overview.recommendations.map((item, index) => (
                <article key={`${item.course.id}-${item.reason}`} className={`min-w-0 rounded-xl border p-4 ${index === 0 ? 'border-teal-200 bg-teal-50/60' : 'border-ink-100 bg-ink-50/35'}`}>
                  <p className="text-xs font-semibold text-teal-800">{item.course.code} · {item.course.title}</p>
                  <h3 className="mt-1 font-display font-bold text-ink-950">{recommendationTitle(item)}</h3>
                  {item.material && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-2">
                      <Link to={`/materials/${item.material.id}`} className="inline-flex min-w-0 items-start gap-1.5 py-1 text-sm font-medium text-ink-800 hover:text-teal-800 hover:underline">
                        <BookOpen className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {item.material.title}
                      </Link>
                      <StudyPlanLink task={{ title: item.material.title, resource_id: item.material.id }} />
                    </div>
                  )}
                  {item.practice && (
                    <div className="mt-1 flex flex-wrap items-center gap-x-2">
                      <Link to={`/practice/${item.practice.id}`} className="inline-flex min-w-0 items-start gap-1.5 py-1 text-sm font-medium text-ink-800 hover:text-teal-800 hover:underline">
                        <ListChecks className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {item.practice.title}
                      </Link>
                      <StudyPlanLink task={{ title: item.practice.title, assessment_id: item.practice.id }} />
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
        <StudyPlanner />
      </div>
      {overview && overview.completed_attempts > 0 && (
        <section aria-label="Practice insights" className="space-y-2">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <TopicList title="Topics to revise" items={overview.focus_topics} />
            <TopicList title="Strengths" items={overview.strengths} strength />
            <ScoreChart scores={overview.recent_scores} />
          </div>
          <p className="px-1 text-xs text-ink-500">Topic insights use your latest answers to at least three different questions in tests with answer review enabled.</p>
        </section>
      )}
    </div>
  );
}
