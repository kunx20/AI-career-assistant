import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_TITLE,
  ROUTE_META,
  WORKSPACE_ROUTE_LIST,
  getDocumentTitle,
  getRouteMetaByPath,
  getRoutePath,
  normalizePathname,
} from './route-meta';

test('ROUTE_META maps every required semantic URL uniquely', () => {
  const expectedPaths: Record<string, string> = {
    landing: '/',
    dashboard: '/dashboard',
    profile: '/profile',
    'resume-builder': '/resumes/builder',
    'resume-upload': '/resumes/upload',
    'resume-analysis': '/resumes/analysis',
    'skill-gap': '/skill-gap',
    roadmap: '/roadmap',
    'career-guide': '/career-guide',
    companies: '/companies/matches',
    'company-directory': '/companies/directory',
  };

  const seenPaths = new Set<string>();
  for (const [id, expectedPath] of Object.entries(expectedPaths)) {
    const meta = ROUTE_META[id as keyof typeof ROUTE_META];
    assert.ok(meta, `Missing ROUTE_META entry for ${id}`);
    assert.equal(meta.path, expectedPath);
    assert.equal(getRoutePath(meta.id), expectedPath);
    assert.equal(seenPaths.has(meta.path), false, `Duplicate path ${meta.path}`);
    seenPaths.add(meta.path);
  }
});

test('sidebar label, breadcrumb label, and page title stay 1:1 with zero drift', () => {
  for (const meta of WORKSPACE_ROUTE_LIST) {
    assert.equal(meta.label, meta.breadcrumbLabel, `Breadcrumb drift for ${meta.id}`);
    assert.equal(meta.label, meta.pageTitle, `Page title drift for ${meta.id}`);
    assert.equal(getDocumentTitle(meta.path), `${meta.label} | ${APP_TITLE}`);
  }
});

test('getRouteMetaByPath normalizes trailing slashes and resolves unknown routes to null', () => {
  assert.equal(normalizePathname('/profile/'), '/profile');
  assert.equal(getRouteMetaByPath('/profile/')?.id, 'profile');
  assert.equal(getRouteMetaByPath('/roadmap')?.label, 'Roadmap');
  assert.equal(getRouteMetaByPath('/unknown/path'), null);
  assert.equal(getDocumentTitle('/unknown/path'), `Page Not Found | ${APP_TITLE}`);
});
