import type { WorkspaceRoute } from '../types/career';

export type NavGroupId = 'Overview' | 'Resumes' | 'Growth Plan' | 'Opportunities';

export interface RouteMeta {
  id: WorkspaceRoute;
  path: string;
  label: string;
  breadcrumbLabel: string;
  pageTitle: string;
  navGroup?: NavGroupId;
}

export const APP_TITLE = 'AI Career Assistant';

export const ROUTE_META: Record<WorkspaceRoute, RouteMeta> = {
  landing: {
    id: 'landing',
    path: '/',
    label: 'Home',
    breadcrumbLabel: 'Home',
    pageTitle: 'Home',
  },
  dashboard: {
    id: 'dashboard',
    path: '/dashboard',
    label: 'Dashboard',
    breadcrumbLabel: 'Dashboard',
    pageTitle: 'Dashboard',
    navGroup: 'Overview',
  },
  profile: {
    id: 'profile',
    path: '/profile',
    label: 'Profile',
    breadcrumbLabel: 'Profile',
    pageTitle: 'Profile',
    navGroup: 'Overview',
  },
  'resume-builder': {
    id: 'resume-builder',
    path: '/resumes/builder',
    label: 'Resume Builder',
    breadcrumbLabel: 'Resume Builder',
    pageTitle: 'Resume Builder',
    navGroup: 'Resumes',
  },
  'resume-upload': {
    id: 'resume-upload',
    path: '/resumes/upload',
    label: 'Resume Upload',
    breadcrumbLabel: 'Resume Upload',
    pageTitle: 'Resume Upload',
    navGroup: 'Resumes',
  },
  'resume-analysis': {
    id: 'resume-analysis',
    path: '/resumes/analysis',
    label: 'Resume Analysis',
    breadcrumbLabel: 'Resume Analysis',
    pageTitle: 'Resume Analysis',
    navGroup: 'Resumes',
  },
  'skill-gap': {
    id: 'skill-gap',
    path: '/skill-gap',
    label: 'Skill Gap',
    breadcrumbLabel: 'Skill Gap',
    pageTitle: 'Skill Gap',
    navGroup: 'Growth Plan',
  },
  roadmap: {
    id: 'roadmap',
    path: '/roadmap',
    label: 'Roadmap',
    breadcrumbLabel: 'Roadmap',
    pageTitle: 'Roadmap',
    navGroup: 'Growth Plan',
  },
  'career-guide': {
    id: 'career-guide',
    path: '/career-guide',
    label: 'AI Career Guide',
    breadcrumbLabel: 'AI Career Guide',
    pageTitle: 'AI Career Guide',
    navGroup: 'Growth Plan',
  },
  companies: {
    id: 'companies',
    path: '/companies/matches',
    label: 'Company Suggestions',
    breadcrumbLabel: 'Company Suggestions',
    pageTitle: 'Company Suggestions',
    navGroup: 'Opportunities',
  },
  'company-directory': {
    id: 'company-directory',
    path: '/companies/directory',
    label: 'Company Directory',
    breadcrumbLabel: 'Company Directory',
    pageTitle: 'Company Directory',
    navGroup: 'Opportunities',
  },
};

export const WORKSPACE_ROUTE_LIST: RouteMeta[] = [
  ROUTE_META.dashboard,
  ROUTE_META.profile,
  ROUTE_META['resume-builder'],
  ROUTE_META['resume-upload'],
  ROUTE_META['resume-analysis'],
  ROUTE_META['skill-gap'],
  ROUTE_META.roadmap,
  ROUTE_META['career-guide'],
  ROUTE_META.companies,
  ROUTE_META['company-directory'],
];

const ROUTE_BY_PATH = new Map<string, RouteMeta>(
  Object.values(ROUTE_META).map((meta) => [meta.path, meta])
);

export function normalizePathname(pathname: string): string {
  const trimmed = pathname.trim();
  if (!trimmed || trimmed === '/') return '/';
  return trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed;
}

export function getRoutePath(route: WorkspaceRoute): string {
  return ROUTE_META[route].path;
}

export function getRouteMetaByPath(pathname: string): RouteMeta | null {
  return ROUTE_BY_PATH.get(normalizePathname(pathname)) ?? null;
}

export function getDocumentTitle(pathname: string): string {
  const meta = getRouteMetaByPath(pathname);
  if (!meta) {
    return `Page Not Found | ${APP_TITLE}`;
  }
  return `${meta.pageTitle} | ${APP_TITLE}`;
}
