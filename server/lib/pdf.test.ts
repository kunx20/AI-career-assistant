import test from 'node:test';
import assert from 'node:assert/strict';
import { extractText } from 'unpdf';
import { renderAtsResumePdf } from './pdf.ts';
import { renderCareerReportPdf } from './report-pdf.ts';
import { DEMO_RESUME_CONTENT, createInitialDemoContext } from '../../src/lib/demo-data.ts';
import { RESUME_TEMPLATES } from '../../src/lib/resume-templates.ts';

test('all 10 resume layout templates render valid ATS PDFs with single-line full name and linear reading order', async () => {
  assert.equal(RESUME_TEMPLATES.length, 10, 'Must expose exactly 10 resume layouts');

  for (const template of RESUME_TEMPLATES) {
    const pdfBuffer = await renderAtsResumePdf({
      ...DEMO_RESUME_CONTENT,
      templateId: template.id,
    });
    assert.ok(pdfBuffer.length > 1000, `PDF buffer for ${template.id} should be non-trivial`);
    assert.equal(pdfBuffer.subarray(0, 4).toString('ascii'), '%PDF');

    const extracted = await extractText(new Uint8Array(pdfBuffer));
    const fullText = Array.isArray(extracted.text)
      ? extracted.text.join('\n')
      : String(extracted.text || '');

    // Verify full name stays on ONE single unbroken line (ATS requirement)
    assert.ok(
      fullText.includes('Asha Rao'),
      `Template ${template.id} must extract "Asha Rao" on one line`
    );
    assert.ok(fullText.includes('PROFESSIONAL SUMMARY'), `${template.id}: summary heading missing`);
    assert.ok(fullText.includes('SKILLS'), `${template.id}: skills heading missing`);
    assert.ok(fullText.includes('EXPERIENCE'), `${template.id}: experience heading missing`);
    assert.ok(fullText.includes('PROJECTS'), `${template.id}: projects heading missing`);
    assert.ok(fullText.includes('EDUCATION'), `${template.id}: education heading missing`);
    assert.ok(fullText.includes('ACHIEVEMENTS'), `${template.id}: achievements heading missing`);

    const idxName = fullText.indexOf('Asha Rao');
    const idxSummary = fullText.indexOf('PROFESSIONAL SUMMARY');
    const idxExperience = fullText.indexOf('EXPERIENCE');
    const idxEducation = fullText.indexOf('EDUCATION');
    assert.ok(
      idxName < idxSummary && idxSummary < idxExperience && idxExperience < idxEducation,
      `Template ${template.id} must keep linear ATS reading order`
    );
  }
});

test('renderCareerReportPdf outputs valid PDF containing ATS score, skill gap, and roadmap milestones', async () => {
  const demo = createInitialDemoContext([]);
  const pdfBuffer = await renderCareerReportPdf({
    candidateName: demo.profile?.fullName || 'Asha Rao',
    email: 'asha.rao@example.com',
    targetRole: demo.profile?.targetRole || 'Full-Stack Software Engineer',
    resumeTitle: demo.latestResume?.title || 'Resume',
    atsScore: demo.latestAnalysis?.atsScore ?? 92,
    analysisReport: demo.latestAnalysis?.report ?? null,
    skillGap: demo.latestSkillGap
      ? {
          targetRole: demo.latestSkillGap.targetRole,
          existingSkills: demo.latestSkillGap.existingSkills,
          missingSkills: demo.latestSkillGap.missingSkills,
          recommendedSkills: demo.latestSkillGap.recommendedSkills,
        }
      : null,
    roadmap: demo.activeRoadmap
      ? {
          targetRole: demo.activeRoadmap.targetRole,
          percentage: demo.activeRoadmap.progress.percentage,
          completedItems: demo.activeRoadmap.progress.completedItems,
          inProgressItems: demo.activeRoadmap.progress.inProgressItems,
          totalItems: demo.activeRoadmap.progress.totalItems,
          items: demo.activeRoadmap.items.map((item) => ({
            phaseTitle: item.phaseTitle,
            title: item.title,
            status: item.status,
          })),
        }
      : null,
    matchedCompanies: [],
    scoreHistory: [],
  });

  assert.ok(pdfBuffer.length > 1000, 'Career Report PDF should be non-trivial');
  assert.equal(pdfBuffer.subarray(0, 4).toString('ascii'), '%PDF');

  const extracted = await extractText(new Uint8Array(pdfBuffer));
  const fullText = Array.isArray(extracted.text)
    ? extracted.text.join('\n')
    : String(extracted.text || '');

  assert.ok(fullText.includes('CAREER & ATS ANALYSIS REPORT'));
  assert.ok(fullText.includes('Asha Rao'));
  assert.ok(fullText.includes('RESUME ATS BREAKDOWN'));
  assert.ok(fullText.includes('SKILL GAP ANALYSIS'));
  assert.ok(fullText.includes('CAREER ROADMAP'));
});
