import type { ResumeTemplateId } from './schemas';

export interface ResumeTemplateSpec {
  id: ResumeTemplateId;
  name: string;
  tagline: string;
  bestFor: string;
  headerStyle: 'left' | 'centered' | 'dark-band' | 'accent-bar' | 'tinted-band' | 'split';
  fontTone: 'sans' | 'serif' | 'mono';
  density: 'balanced' | 'airy' | 'compact';
  accentHex: string;
  headerBgHex: string;
  ruleHex: string;
  pdfBodyFont: 'Helvetica' | 'Times-Roman' | 'Courier';
  pdfBoldFont: 'Helvetica-Bold' | 'Times-Bold' | 'Courier-Bold';
  pdfMutedHex: string;
  pdfInkHex: string;
}

export const RESUME_TEMPLATES: ResumeTemplateSpec[] = [
  {
    id: 'classic-executive',
    name: 'Classic Executive',
    tagline: 'Clean left-aligned editorial',
    bestFor: 'General & Leadership',
    headerStyle: 'left',
    fontTone: 'sans',
    density: 'balanced',
    accentHex: '#0F172A',
    headerBgHex: '#FFFFFF',
    ruleHex: '#CBD5E1',
    pdfBodyFont: 'Helvetica',
    pdfBoldFont: 'Helvetica-Bold',
    pdfMutedHex: '#475569',
    pdfInkHex: '#0F172A',
  },
  {
    id: 'centered-editorial',
    name: 'Centered Editorial',
    tagline: 'Serif masthead & double rules',
    bestFor: 'Consulting & Academia',
    headerStyle: 'centered',
    fontTone: 'serif',
    density: 'balanced',
    accentHex: '#1E293B',
    headerBgHex: '#FFFFFF',
    ruleHex: '#94A3B8',
    pdfBodyFont: 'Times-Roman',
    pdfBoldFont: 'Times-Bold',
    pdfMutedHex: '#475569',
    pdfInkHex: '#0F172A',
  },
  {
    id: 'modern-cobalt',
    name: 'Modern Cobalt',
    tagline: 'Top blue bar & crisp hierarchy',
    bestFor: 'Software & Tech',
    headerStyle: 'accent-bar',
    fontTone: 'sans',
    density: 'balanced',
    accentHex: '#1D4ED8',
    headerBgHex: '#FFFFFF',
    ruleHex: '#BFDBFE',
    pdfBodyFont: 'Helvetica',
    pdfBoldFont: 'Helvetica-Bold',
    pdfMutedHex: '#475569',
    pdfInkHex: '#0F172A',
  },
  {
    id: 'minimal-swiss',
    name: 'Minimal Swiss',
    tagline: 'Airy grid & tracked headings',
    bestFor: 'Design & Strategy',
    headerStyle: 'left',
    fontTone: 'sans',
    density: 'airy',
    accentHex: '#334155',
    headerBgHex: '#FFFFFF',
    ruleHex: '#E2E8F0',
    pdfBodyFont: 'Helvetica',
    pdfBoldFont: 'Helvetica-Bold',
    pdfMutedHex: '#64748B',
    pdfInkHex: '#1E293B',
  },
  {
    id: 'technical-mono',
    name: 'Technical Mono',
    tagline: 'Engineering monospace headers',
    bestFor: 'Backend & DevOps',
    headerStyle: 'left',
    fontTone: 'mono',
    density: 'balanced',
    accentHex: '#0F766E',
    headerBgHex: '#FFFFFF',
    ruleHex: '#99F6E4',
    pdfBodyFont: 'Helvetica',
    pdfBoldFont: 'Courier-Bold',
    pdfMutedHex: '#475569',
    pdfInkHex: '#0F172A',
  },
  {
    id: 'dark-header-pro',
    name: 'Dark Header Pro',
    tagline: 'High-contrast slate masthead',
    bestFor: 'Senior & Staff Roles',
    headerStyle: 'dark-band',
    fontTone: 'sans',
    density: 'balanced',
    accentHex: '#0F172A',
    headerBgHex: '#0F172A',
    ruleHex: '#CBD5E1',
    pdfBodyFont: 'Helvetica',
    pdfBoldFont: 'Helvetica-Bold',
    pdfMutedHex: '#475569',
    pdfInkHex: '#0F172A',
  },
  {
    id: 'emerald-product',
    name: 'Emerald Product',
    tagline: 'Forest green impact accents',
    bestFor: 'Product & Growth',
    headerStyle: 'accent-bar',
    fontTone: 'sans',
    density: 'balanced',
    accentHex: '#047857',
    headerBgHex: '#FFFFFF',
    ruleHex: '#A7F3D0',
    pdfBodyFont: 'Helvetica',
    pdfBoldFont: 'Helvetica-Bold',
    pdfMutedHex: '#475569',
    pdfInkHex: '#0F172A',
  },
  {
    id: 'compact-ats',
    name: 'Compact ATS',
    tagline: 'One-page high-density format',
    bestFor: 'Experienced Profiles',
    headerStyle: 'left',
    fontTone: 'sans',
    density: 'compact',
    accentHex: '#1E293B',
    headerBgHex: '#FFFFFF',
    ruleHex: '#CBD5E1',
    pdfBodyFont: 'Helvetica',
    pdfBoldFont: 'Helvetica-Bold',
    pdfMutedHex: '#475569',
    pdfInkHex: '#0F172A',
  },
  {
    id: 'warm-editorial',
    name: 'Warm Editorial',
    tagline: 'Soft sand header & serif ink',
    bestFor: 'Marketing & Creative',
    headerStyle: 'tinted-band',
    fontTone: 'serif',
    density: 'airy',
    accentHex: '#9A3412',
    headerBgHex: '#FAF5F0',
    ruleHex: '#E7D8C9',
    pdfBodyFont: 'Times-Roman',
    pdfBoldFont: 'Times-Bold',
    pdfMutedHex: '#57534E',
    pdfInkHex: '#1C1917',
  },
  {
    id: 'split-header-bold',
    name: 'Split Header Bold',
    tagline: 'Two-zone header & strong rule',
    bestFor: 'Full-Stack & Startups',
    headerStyle: 'split',
    fontTone: 'sans',
    density: 'balanced',
    accentHex: '#1E40AF',
    headerBgHex: '#FFFFFF',
    ruleHex: '#1E293B',
    pdfBodyFont: 'Helvetica',
    pdfBoldFont: 'Helvetica-Bold',
    pdfMutedHex: '#475569',
    pdfInkHex: '#0F172A',
  },
];

export function getResumeTemplate(templateId?: string | null): ResumeTemplateSpec {
  return (
    RESUME_TEMPLATES.find((t) => t.id === templateId) ?? RESUME_TEMPLATES[0]
  );
}
