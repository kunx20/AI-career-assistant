import type { AnyBulkWriteOperation } from 'mongodb';
import { ensureMongoIndexes, getMongoCollections } from './mongo.ts';
import type { CompanyDoc, CounterDoc } from './mongo-types.ts';
import { withTransientDbRetry } from '../lib/db-retry.ts';

/**
 * Approved 24-company curated hiring directory preserved from PostgreSQL.
 * Numeric IDs (1..24) are kept verbatim for 100% API and AI prompt parity.
 */
export const APPROVED_COMPANIES_SEED: ReadonlyArray<CompanyDoc> = [
  {
    id: 1,
    name: 'Razorpay',
    industry: 'FinTech',
    location: 'Bengaluru, India',
    careerPageUrl: 'https://razorpay.com/jobs/',
    roles: ['Full-Stack Engineer', 'Backend Engineer', 'Frontend Engineer', 'Product Manager', 'Data Analyst'],
  },
  {
    id: 2,
    name: 'Zerodha',
    industry: 'FinTech',
    location: 'Bengaluru, India',
    careerPageUrl: 'https://zerodha.com/careers/',
    roles: ['Full-Stack Engineer', 'Backend Engineer', 'DevOps Engineer', 'Systems Engineer'],
  },
  {
    id: 3,
    name: 'Zoho',
    industry: 'SaaS & Enterprise Software',
    location: 'Chennai, India',
    careerPageUrl: 'https://www.zoho.com/careers/',
    roles: ['Software Engineer', 'Frontend Engineer', 'QA Engineer', 'Technical Writer', 'UI/UX Designer'],
  },
  {
    id: 4,
    name: 'Freshworks',
    industry: 'SaaS & Enterprise Software',
    location: 'Chennai / Bengaluru, India',
    careerPageUrl: 'https://www.freshworks.com/company/careers/',
    roles: ['Full-Stack Engineer', 'Backend Engineer', 'Product Manager', 'Data Engineer'],
  },
  {
    id: 5,
    name: 'Atlassian',
    industry: 'Developer Tools & SaaS',
    location: 'Bengaluru, India / Remote',
    careerPageUrl: 'https://www.atlassian.com/company/careers',
    roles: ['Software Engineer', 'Full-Stack Engineer', 'Frontend Engineer', 'Data Scientist', 'Product Manager'],
  },
  {
    id: 6,
    name: 'Stripe',
    industry: 'FinTech & Payments',
    location: 'Bengaluru / Remote',
    careerPageUrl: 'https://stripe.com/jobs',
    roles: ['Backend Engineer', 'Full-Stack Engineer', 'Security Engineer', 'Data Engineer'],
  },
  {
    id: 7,
    name: 'Swiggy',
    industry: 'Consumer Tech & Logistics',
    location: 'Bengaluru, India',
    careerPageUrl: 'https://careers.swiggy.com/',
    roles: ['Backend Engineer', 'Android Engineer', 'Data Scientist', 'Product Analyst', 'Operations Manager'],
  },
  {
    id: 8,
    name: 'Flipkart',
    industry: 'E-Commerce',
    location: 'Bengaluru, India',
    careerPageUrl: 'https://www.flipkartcareers.com/',
    roles: ['Software Engineer', 'Data Engineer', 'Supply Chain Analyst', 'Product Manager', 'UI/UX Designer'],
  },
  {
    id: 9,
    name: 'BrowserStack',
    industry: 'Developer Tools',
    location: 'Mumbai / Remote',
    careerPageUrl: 'https://www.browserstack.com/careers',
    roles: ['Full-Stack Engineer', 'Frontend Engineer', 'DevOps Engineer', 'QA Automation Engineer'],
  },
  {
    id: 10,
    name: 'Postman',
    industry: 'Developer Tools',
    location: 'Bengaluru / Remote',
    careerPageUrl: 'https://www.postman.com/company/careers/',
    roles: ['Full-Stack Engineer', 'Backend Engineer', 'Developer Advocate', 'Product Designer'],
  },
  {
    id: 11,
    name: 'CRED',
    industry: 'FinTech',
    location: 'Bengaluru, India',
    careerPageUrl: 'https://careers.cred.club/',
    roles: ['Backend Engineer', 'Frontend Engineer', 'Mobile Engineer', 'Product Designer', 'Data Analyst'],
  },
  {
    id: 12,
    name: 'PhonePe',
    industry: 'FinTech & Payments',
    location: 'Bengaluru / Pune, India',
    careerPageUrl: 'https://www.phonepe.com/careers/',
    roles: ['Software Engineer', 'Backend Engineer', 'Site Reliability Engineer', 'Business Analyst'],
  },
  {
    id: 13,
    name: 'Vercel',
    industry: 'Cloud & Web Infrastructure',
    location: 'Remote (Global)',
    careerPageUrl: 'https://vercel.com/careers',
    roles: ['Frontend Engineer', 'Full-Stack Engineer', 'Developer Experience Engineer', 'Solutions Architect'],
  },
  {
    id: 14,
    name: 'Cloudflare',
    industry: 'Cloud & Security',
    location: 'Bengaluru / Remote',
    careerPageUrl: 'https://www.cloudflare.com/careers/',
    roles: ['Systems Engineer', 'Backend Engineer', 'Security Engineer', 'Technical Support Engineer'],
  },
  {
    id: 15,
    name: 'Google',
    industry: 'Cloud & Consumer Tech',
    location: 'Bengaluru / Hyderabad, India',
    careerPageUrl: 'https://www.google.com/about/careers/applications/',
    roles: ['Software Engineer', 'Machine Learning Engineer', 'Data Scientist', 'Product Manager', 'UX Designer'],
  },
  {
    id: 16,
    name: 'Microsoft',
    industry: 'Enterprise & Cloud',
    location: 'Hyderabad / Bengaluru, India',
    careerPageUrl: 'https://careers.microsoft.com/',
    roles: ['Software Engineer', 'Full-Stack Engineer', 'Cloud Solutions Architect', 'Data Engineer', 'Program Manager'],
  },
  {
    id: 17,
    name: 'Figma',
    industry: 'Design & Collaboration',
    location: 'Remote / Global',
    careerPageUrl: 'https://www.figma.com/careers/',
    roles: ['Frontend Engineer', 'Product Designer', 'Full-Stack Engineer', 'Data Scientist'],
  },
  {
    id: 18,
    name: 'Notion',
    industry: 'Productivity SaaS',
    location: 'Remote / Global',
    careerPageUrl: 'https://www.notion.so/careers',
    roles: ['Full-Stack Engineer', 'Product Manager', 'Data Analyst', 'Customer Success Manager'],
  },
  {
    id: 19,
    name: 'Zomato',
    industry: 'Consumer Tech',
    location: 'Gurugram, India',
    careerPageUrl: 'https://www.zomato.com/careers',
    roles: ['Backend Engineer', 'Data Analyst', 'Product Manager', 'Marketing Associate', 'Operations Lead'],
  },
  {
    id: 20,
    name: 'Nykaa',
    industry: 'E-Commerce & Retail',
    location: 'Mumbai / Gurugram, India',
    careerPageUrl: 'https://www.nykaa.com/careers',
    roles: ['Frontend Engineer', 'Digital Marketing Manager', 'Business Analyst', 'Brand Strategist'],
  },
  {
    id: 21,
    name: 'Deloitte',
    industry: 'Consulting & Advisory',
    location: 'Hyderabad / Mumbai / Bengaluru, India',
    careerPageUrl: 'https://www2.deloitte.com/ui/en/careers/careers.html',
    roles: ['Business Analyst', 'Data Analyst', 'Financial Analyst', 'Cloud Consultant', 'Cybersecurity Analyst'],
  },
  {
    id: 22,
    name: 'McKinsey & Company',
    industry: 'Management Consulting',
    location: 'Mumbai / Gurugram / Bengaluru, India',
    careerPageUrl: 'https://www.mckinsey.com/careers',
    roles: ['Business Analyst', 'Data Scientist', 'Digital Consultant', 'Product Manager'],
  },
  {
    id: 23,
    name: 'Apollo Hospitals',
    industry: 'Healthcare & HealthTech',
    location: 'Chennai / Hyderabad, India',
    careerPageUrl: 'https://www.apollohospitals.com/careers/',
    roles: ['Healthcare Operations Analyst', 'Data Analyst', 'Clinical Systems Specialist', 'Product Manager'],
  },
  {
    id: 24,
    name: 'Tata Digital',
    industry: 'Consumer & Enterprise Tech',
    location: 'Mumbai / Bengaluru, India',
    careerPageUrl: 'https://www.tata.com/careers',
    roles: ['Full-Stack Engineer', 'Data Engineer', 'Product Manager', 'Finance Analyst', 'HR Operations'],
  },
];

export interface CompanySeedResult {
  seededCount: number;
  alreadyPresentCount: number;
  totalCompaniesInMongo: number;
  companiesCounterSeq: number;
}

/**
 * Idempotently seeds the 24 approved company records into MongoDB without
 * dropping existing collections or duplicating records, and initializes the
 * `companies` sequence counter monotonically to at least 24.
 */
export async function seedMongoCompanies(dbName?: string): Promise<CompanySeedResult> {
  await ensureMongoIndexes({ dbName });
  const { companies, counters } = await getMongoCollections(dbName);

  const ops: AnyBulkWriteOperation<CompanyDoc>[] = APPROVED_COMPANIES_SEED.map((company) => ({
    updateOne: {
      filter: { id: company.id },
      update: { $setOnInsert: company },
      upsert: true,
    },
  }));

  const bulkRes = await withTransientDbRetry(() =>
    companies.bulkWrite(ops, { ordered: true })
  );

  const maxCompanyId = APPROVED_COMPANIES_SEED.reduce((m, c) => (c.id > m ? c.id : m), 0);
  const counterOp: AnyBulkWriteOperation<CounterDoc> = {
    updateOne: {
      filter: { _id: 'companies' },
      update: { $max: { seq: maxCompanyId } },
      upsert: true,
    },
  };
  await withTransientDbRetry(() => counters.bulkWrite([counterOp], { ordered: true }));

  const [totalCompaniesInMongo, counterDoc] = await Promise.all([
    companies.countDocuments(),
    counters.findOne({ _id: 'companies' }),
  ]);

  return {
    seededCount: bulkRes.upsertedCount,
    alreadyPresentCount: APPROVED_COMPANIES_SEED.length - bulkRes.upsertedCount,
    totalCompaniesInMongo,
    companiesCounterSeq: counterDoc?.seq ?? maxCompanyId,
  };
}
