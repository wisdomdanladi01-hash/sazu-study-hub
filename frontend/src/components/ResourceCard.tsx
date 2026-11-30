import { Link } from 'react-router-dom';
import { ArrowUpRight, BookOpen, FileQuestion, FileText, Lock } from 'lucide-react';
import type { Course, Resource } from '@/types';

const typeIcons: Record<string, typeof FileText> = {
  Handout: BookOpen,
  'Past Test': FileQuestion,
  'Past Exam': FileQuestion,
};

export function ResourceCard({ resource, course, catalogPath }: { resource: Resource; course: Course; catalogPath?: string }) {
  const Icon = typeIcons[resource.type] ?? FileText;
  const metadata = [resource.session, resource.level && `Level ${resource.level}`, resource.semester && `${resource.semester} semester`].filter(Boolean);
  const hasCourse = course.id !== '0';
  const isPaid = resource.accessPolicy !== 'public';

  return (
    <Link to={`/materials/${resource.id}`} state={{ catalogPath }}
      className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-ink-200 bg-white p-4 transition-[border-color,box-shadow] hover:border-teal-300 hover:shadow-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 sm:p-5">
      <div className="flex items-center gap-2.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800"><Icon className="h-5 w-5" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1 text-xs font-semibold text-teal-800">{resource.type}</span>
        <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-500 transition-colors group-hover:text-teal-800" aria-hidden="true" />
      </div>
      <h3 className="mt-3 line-clamp-3 font-display text-base font-bold leading-snug text-ink-950 group-hover:text-teal-800">{resource.title}</h3>
      {hasCourse && <p className="mt-1.5 line-clamp-2 text-xs text-ink-600"><strong>{course.code}</strong> · {course.title}</p>}
      {resource.description && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-600">{resource.description}</p>}
      <div className="mt-auto pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-3 text-xs text-ink-600">
          <span>{metadata.join(' · ')}</span>
          {isPaid ? (
            <span className="inline-flex shrink-0 items-center gap-1 font-semibold"><Lock className="h-3 w-3" aria-hidden="true" /> Pass required</span>
          ) : <span className="shrink-0 font-semibold text-teal-800">Free material</span>}
        </div>
      </div>
    </Link>
  );
}
