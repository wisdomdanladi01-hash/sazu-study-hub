import type {
  AcademicCatalogue,
  Course,
  Department,
  Faculty,
  Level,
  Resource,
  ResourcePreview,
  ResourceType,
  Semester,
} from '@/types';
import { apiRequest } from '@/services/api';
import { resourceTypeLabel } from '@/utils/format';

interface ApiResource {
  id: number;
  title: string;
  description: string | null;
  source_note?: string | null;
  video_url?: string | null;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  category: { id: number; name: string } | null;
  resource_type: { id: number; name: string } | null;
  course: {
    id: number;
    code: string;
    title: string;
    department: { id: number; name: string } | null;
    programme: { id: number; name: string } | null;
  } | null;
  academic_level: { id: number; code: string; name: string } | null;
  academic_session?: { id: number; name: string } | null;
  semester: { id: number; number: number } | null;
  access_policy: string;
  is_published?: boolean;
  preview_allowed: boolean;
  preview_policy?: 'none' | 'public_sample' | 'authenticated_only';
  preview_content?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ResourceFilter {
  q?: string;
  facultyId?: string | null;
  departmentId?: string | null;
  sessionId?: string | null;
  courseId?: string | null;
  level?: Level | null;
  semester?: Semester | null;
  type?: ResourceType | null;
}

export interface ResourceSortOptions {
  sort?: 'relevance' | 'newest' | 'title-asc' | 'title-desc';
}

export interface ResourceQuery extends ResourceFilter, ResourceSortOptions {
  page?: number;
  pageSize?: number;
}

export interface CatalogResource extends Resource {
  course: Course;
  department: Department;
  faculty: Faculty;
}

export interface ResourcePage {
  items: CatalogResource[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ResourceOffer {
  package_id: number;
  name: string;
  package_type: 'subscription' | 'semester' | 'session' | 'level' | 'course' | 'resource' | 'resource_package';
  coverage: string;
  amount_minor: number;
  currency: string;
  starts_at: string;
  expires_at: string;
}

export interface ResourceAccess {
  allowed: boolean;
  reason: 'sign_in_required' | 'verification_required' | 'subscription_required' | 'unavailable' | null;
  expires_at: string | null;
  offers: ResourceOffer[];
}

const academicCatalogue: AcademicCatalogue = {
  institutions: [],
  faculties: [],
  programmes: [],
  departments: [],
  levels: [],
  sessions: [],
  courses: [],
  semesters: [],
  resource_types: [],
};

function mapResource(item: ApiResource): CatalogResource {
  const departmentId = item.course?.department?.id ?? 0;
  const departmentName = item.course?.department?.name ?? 'Department not specified';
  const course: Course = {
    id: String(item.course?.id ?? 0),
    departmentId: String(departmentId),
    code: item.course?.code ?? 'Course not specified',
    title: item.course?.title ?? 'Course not specified',
    level: item.academic_level?.code ?? '',
    semester: item.semester?.number === 2 ? 'Second' : 'First',
    creditUnits: 0,
    description: '',
  };
  const department: Department = {
    id: String(departmentId),
    facultyId: '',
    name: departmentName,
  };
  const faculty: Faculty = {
    id: '',
    institutionId: 'sazu',
    name: item.course?.programme?.name ?? 'SAZU',
  };
  const resource: Resource = {
    id: String(item.id),
    courseId: course.id,
    title: item.title,
    type: item.video_url ? 'Video lesson' : resourceTypeLabel(item.resource_type?.name ?? item.category?.name ?? 'Learning material'),
    level: item.academic_level?.code ?? '',
    semester: item.semester?.number === 2 ? 'Second' : item.semester?.number === 1 ? 'First' : undefined,
    session: item.academic_session?.name,
    sourceNote: item.source_note ?? undefined,
    videoUrl: item.video_url ?? undefined,
    description: item.description ?? '',
    previewAvailable: Boolean(item.preview_allowed),
    previewContent: item.preview_content ?? '',
    previewPolicy: item.preview_policy ?? 'none',
    accessPolicy: item.access_policy,
    is_published: item.is_published,
    fileSizeBytes: item.file_size_bytes,
    uploadedAt: item.created_at,
    tags: [],
  };
  return { ...resource, course, department, faculty };
}

export const catalogService = {
  async getAcademicCatalogue(): Promise<AcademicCatalogue> {
    Object.assign(academicCatalogue, await apiRequest<AcademicCatalogue>('/academic/catalogue'));
    return academicCatalogue;
  },

  async queryResources(query: ResourceQuery): Promise<ResourcePage> {
    const page = query.page ?? 1;
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 9));
    const params = new URLSearchParams({ limit: String(pageSize), offset: String((page - 1) * pageSize) });
    if (query.q?.trim()) params.set('search', query.q.trim());
    if (query.type) params.set('resource_type', query.type);
    if (query.departmentId) params.set('department_id', query.departmentId);
    if (query.courseId) params.set('course_id', query.courseId);
    if (query.level) params.set('level_code', query.level);
    if (query.sessionId) params.set('academic_session_id', query.sessionId);
    if (query.semester) params.set('semester_number', query.semester === 'Second' ? '2' : '1');
    if (query.sort) params.set('sort', query.sort);
    const { items, total } = await apiRequest<{ items: ApiResource[]; total: number }>(`/resources?${params}`);
    return { items: items.map(mapResource), total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  },

  async getResource(id: string): Promise<CatalogResource | undefined> {
    try {
      return mapResource(await apiRequest<ApiResource>(`/resources/catalogue/${encodeURIComponent(id)}`));
    } catch (error) {
      if (error instanceof Error && 'status' in error && error.status === 404) return undefined;
      throw error;
    }
  },

  async getResourcePreview(id: string): Promise<ResourcePreview> {
    return apiRequest<ResourcePreview>(`/resources/${encodeURIComponent(id)}/preview`);
  },

  async getResourceAccess(id: string, staffPreview = false): Promise<ResourceAccess> {
    return apiRequest<ResourceAccess>(`/resources/${encodeURIComponent(id)}/access${staffPreview ? '?preview=true' : ''}`);
  },

  async getRelatedResources(resource: CatalogResource, limit = 3): Promise<CatalogResource[]> {
    if (resource.courseId === '0') return [];
    const page = await this.queryResources({ courseId: resource.courseId, pageSize: limit + 1 });
    return page.items.filter((item) => item.id !== resource.id).slice(0, limit);
  },

  async featuredResources(limit = 6): Promise<CatalogResource[]> {
    const page = await this.queryResources({ pageSize: limit });
    return page.items;
  },
};
