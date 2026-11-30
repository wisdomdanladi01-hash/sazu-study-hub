import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ChevronDown } from 'lucide-react';
import type { Course } from '@/types';
import type { CatalogResource } from '@/services/catalog';

interface CourseResourceCardProps {
  course: Pick<Course, 'id' | 'code' | 'title'>;
  resources: CatalogResource[];
  defaultExpanded?: boolean;
  catalogPath?: string;
}

export function CourseResourceCard({ course, resources, defaultExpanded = false, catalogPath }: CourseResourceCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <article className="min-w-0 rounded-2xl border border-ink-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0">
          {course.id !== '0' && <p className="text-xs font-semibold text-teal-800">{course.code}</p>}
          <h3 className="font-display text-base font-bold text-ink-950">{course.title}</h3>
        </div>
        <button type="button" aria-expanded={expanded} aria-controls={`course-materials-${course.id}`}
          className="inline-flex items-center gap-1 rounded-lg border border-ink-200 px-3 py-2 text-xs font-semibold text-ink-800 hover:border-teal-400"
          onClick={() => setExpanded((value) => !value)}>
          {expanded ? 'Hide materials' : `Show materials (${resources.length})`}
          <ChevronDown className={`h-4 w-4 transition-transform motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </div>
      <div id={`course-materials-${course.id}`} hidden={!expanded} className="border-t border-ink-100 bg-ink-50/70 p-3 sm:p-4">
        <ul className="space-y-2">
          {resources.map((item) => (
            <li key={item.id}>
              <Link to={`/materials/${item.id}`} state={{ catalogPath }}
                className="flex items-start gap-2.5 rounded-xl border border-ink-100 bg-white p-3 hover:border-teal-300">
                <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-teal-800" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug text-ink-950">{item.title}</p>
                  <p className="mt-1 text-xs text-ink-600">{item.type}{item.session && ` · ${item.session}`}{item.semester && ` · ${item.semester} semester`}</p>
                </div>
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-teal-800" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
        {course.id !== '0' && <Link to={`/practice?course=${encodeURIComponent(course.code)}`}
          className="mt-3 inline-flex text-sm font-semibold text-teal-800 hover:underline">Practice this course</Link>}
      </div>
    </article>
  );
}
