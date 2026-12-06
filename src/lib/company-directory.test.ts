import assert from 'node:assert/strict';
import test from 'node:test';
import type { CompanyRecord } from '../types/career.ts';
import { filterCompanyDirectory, shouldLoadCompanyDirectory } from './company-directory.ts';

const companies: CompanyRecord[] = Array.from({ length: 24 }, (_, index) => ({
  id: index + 1,
  name: index === 0 ? 'Acme Pay' : `Company ${index + 1}`,
  industry: index === 0 ? 'Fintech' : 'Technology',
  location: index === 0 ? 'Bengaluru, India' : 'Remote',
  careerPageUrl: `https://company-${index + 1}.example/jobs`,
  roles: index === 0 ? ['Backend Engineer'] : ['Software Engineer'],
}));

test('loads the company list only for the directory route', () => {
  assert.equal(shouldLoadCompanyDirectory('/companies/directory'), true);
  assert.equal(shouldLoadCompanyDirectory('/companies/directory/'), true);
  assert.equal(shouldLoadCompanyDirectory('/'), false);
  assert.equal(shouldLoadCompanyDirectory('/dashboard'), false);
  assert.equal(shouldLoadCompanyDirectory('/companies/matches'), false);
});

test('returns all 24 company records unchanged when no filters are selected', () => {
  const result = filterCompanyDirectory(companies, {
    query: '',
    industry: 'all',
    location: '',
  });

  assert.equal(result.length, 24);
  assert.deepEqual(result.map((company) => company.id), companies.map((company) => company.id));
});

test('preserves case-insensitive role search and location filters with industry selection', () => {
  const result = filterCompanyDirectory(companies, {
    query: 'BACKEND',
    industry: 'Fintech',
    location: 'bengaluru',
  });

  assert.deepEqual(result.map((company) => company.id), [1]);
});
