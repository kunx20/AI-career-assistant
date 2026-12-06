import type { CompanyRecord } from '../types/career.ts';

export function shouldLoadCompanyDirectory(pathname: string): boolean {
  return pathname.replace(/\/+$/, '') === '/companies/directory';
}

export function filterCompanyDirectory(
  companies: CompanyRecord[],
  filters: { query: string; industry: string; location: string }
): CompanyRecord[] {
  const query = filters.query.trim().toLowerCase();
  const location = filters.location.trim().toLowerCase();

  return companies.filter((company) => {
    if (filters.industry !== 'all' && company.industry !== filters.industry) return false;
    if (location && !company.location.toLowerCase().includes(location)) return false;
    if (query) {
      const searchableText =
        `${company.name} ${company.industry} ${company.location} ${company.roles.join(' ')}`.toLowerCase();
      if (!searchableText.includes(query)) return false;
    }
    return true;
  });
}
