import { apiRequest } from '@/services/api';
import type { CourseRef } from '@/services/assessments';

export interface StudyScore {
  attempt_id: number;
  assessment_id: number;
  course_code: string;
  title: string;
  submitted_at: string;
  score_percent: number;
}

export interface StudyTopic {
  course: CourseRef;
  topic: string;
  accuracy: number;
  answered: number;
}

export interface StudyRecommendation {
  course: CourseRef;
  reason: 'topic_review' | 'course_review' | 'strength' | 'recent_course' | 'your_level';
  topic: string | null;
  material: { id: number; title: string } | null;
  practice: { id: number; title: string } | null;
}

export interface StudyOverview {
  completed_attempts: number;
  average_score: number | null;
  recent_scores: StudyScore[];
  focus_topics: StudyTopic[];
  strengths: StudyTopic[];
  recommendations: StudyRecommendation[];
}

export interface StudyTaskDraft {
  title: string;
  resource_id?: number;
  assessment_id?: number;
}

export interface StudyTask {
  id: number;
  title: string;
  scheduled_for: string;
  resource_id: number | null;
  assessment_id: number | null;
  completed_at: string | null;
}

export const studyService = {
  overview: () => apiRequest<StudyOverview>('/study/overview'),
  tasks: () => apiRequest<StudyTask[]>('/study/tasks'),
  addTask: (task: StudyTaskDraft & { scheduled_for: string }) =>
    apiRequest<StudyTask>('/study/tasks', { method: 'POST', body: JSON.stringify(task) }),
  updateTask: (id: number, changes: { title?: string; scheduled_for?: string; completed?: boolean }) =>
    apiRequest<StudyTask>(`/study/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(changes) }),
  removeTask: (id: number) => apiRequest<void>(`/study/tasks/${id}`, { method: 'DELETE' }),
};
