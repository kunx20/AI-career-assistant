import PDFDocument from 'pdfkit';
import { z } from 'zod';
import { resumeAnalysisReportSchema } from '../../src/lib/schemas.ts';

export const careerReportPayloadSchema = z.object({
  candidateName: z.string().trim().min(1).max(120).default('Candidate'),
  email: z.string().trim().max(160).optional().default(''),
  targetRole: z.string().trim().max(140).optional().default('Not specified'),
  resumeTitle: z.string().trim().max(160).optional().default(''),
  atsScore: z.number().min(0).max(100).nullable().optional().default(null),
  analysisReport: resumeAnalysisReportSchema.nullable().optional().default(null),
  skillGap: z
    .object({
      targetRole: z.string(),
      existingSkills: z.array(z.string()).default([]),
      missingSkills: z.array(z.string()).default([]),
      recommendedSkills: z.array(z.string()).default([]),
    })
    .nullable()
    .optional()
    .default(null),
  roadmap: z
    .object({
      targetRole: z.string(),
      percentage: z.number().min(0).max(100),
      completedItems: z.number().int().min(0),
      inProgressItems: z.number().int().min(0),
      totalItems: z.number().int().min(0),
      items: z
        .array(
          z.object({
            phaseTitle: z.string(),
            title: z.string(),
            status: z.string(),
          })
        )
        .default([]),
    })
    .nullable()
    .optional()
    .default(null),
  matchedCompanies: z
    .array(
      z.object({
        name: z.string(),
        industry: z.string(),
        location: z.string(),
        reason: z.string(),
      })
    )
    .optional()
    .default([]),
  scoreHistory: z
    .array(
      z.object({
        date: z.string(),
        score: z.number(),
      })
    )
    .optional()
    .default([]),
});

export type CareerReportPayload = z.infer<typeof careerReportPayloadSchema>;

/**
 * Generates a clean, executive-grade Career & ATS Analysis Report PDF in pure Node.
 * Combines ATS diagnostics, deterministic section breakdown, skill gap summary,
 * active roadmap milestones, verified matched companies, and score history progression
 * into one downloadable file.
 */
export async function renderCareerReportPdf(payload: CareerReportPayload): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 44, bottom: 44, left: 48, right: 48 },
      info: {
        Title: `${payload.candidateName} — Career & ATS Report`,
        Author: 'AI Career Assistant',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const ink = '#0F172A';
    const muted = '#475569';
    const accent = '#1D4ED8';
    const rule = '#CBD5E1';

    const ensureSpace = (needed: number) => {
      const remaining = doc.page.height - doc.page.margins.bottom - doc.y;
      if (remaining < needed) {
        doc.addPage();
      }
    };

    const drawSectionTitle = (title: string) => {
      ensureSpace(46);
      doc.moveDown(0.6);
      doc
        .font('Helvetica-Bold')
        .fontSize(11)
        .fillColor(accent)
        .text(title.toUpperCase(), doc.page.margins.left, doc.y, {
          width: contentWidth,
          lineBreak: false,
        });
      const y = doc.y + 3;
      doc
        .moveTo(doc.page.margins.left, y)
        .lineTo(doc.page.margins.left + contentWidth, y)
        .strokeColor(rule)
        .lineWidth(0.8)
        .stroke();
      doc.y = y + 7;
    };

    // Header Banner
    doc.rect(0, 0, doc.page.width, 96).fill('#0F172A');
    doc.y = 26;
    doc
      .font('Helvetica-Bold')
      .fontSize(18)
      .fillColor('#FFFFFF')
      .text('CAREER & ATS ANALYSIS REPORT', doc.page.margins.left, doc.y, {
        width: contentWidth,
        lineBreak: false,
      });

    doc.moveDown(0.2);
    const metaLine = [
      payload.candidateName,
      payload.targetRole ? `Target Role: ${payload.targetRole}` : '',
      payload.email || '',
    ]
      .filter(Boolean)
      .join('  |  ');

    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#CBD5E1')
      .text(metaLine, { width: contentWidth });

    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#94A3B8')
      .text(`Generated on ${new Date().toISOString().slice(0, 10)}`, { width: contentWidth });

    doc.y = 112;

    // 1. Executive Summary Metrics
    drawSectionTitle('1. Executive Summary');
    const summaryLines = [
      `Resume Reviewed: ${payload.resumeTitle || 'Latest Saved Resume'}`,
      `Overall ATS Readiness Score: ${payload.atsScore !== null ? `${payload.atsScore}/100` : 'Not analyzed yet'}`,
      `Active Roadmap Progress: ${
        payload.roadmap
          ? `${payload.roadmap.percentage}% (${payload.roadmap.completedItems} of ${payload.roadmap.totalItems} milestones completed)`
          : 'No active roadmap generated yet'
      }`,
      `Verified Company Matches: ${payload.matchedCompanies.length}`,
    ];

    for (const line of summaryLines) {
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor(ink)
        .text(`• ${line}`, doc.page.margins.left + 4, doc.y, {
          width: contentWidth - 4,
          lineGap: 2,
        });
    }
    doc.x = doc.page.margins.left;

    // 2. ATS Resume Analysis & Section Breakdown
    if (payload.analysisReport) {
      const report = payload.analysisReport;
      drawSectionTitle('2. Resume ATS Breakdown & Diagnostics');

      const analysisModeLabel = report.hasJobDescription
        ? `JD-Matched Analysis${report.jdTitleOrSummary ? ` (${report.jdTitleOrSummary})` : ''}`
        : 'Role-Based Analysis';
      doc
        .font('Helvetica')
        .fontSize(9.4)
        .fillColor(muted)
        .text(`Analysis Mode: ${analysisModeLabel}`, { width: contentWidth });
      doc.moveDown(0.2);

      if (report.deterministicBreakdown) {
        const b = report.deterministicBreakdown;
        doc
          .font('Helvetica-Bold')
          .fontSize(9.8)
          .fillColor(ink)
          .text(
            `Hybrid Score Composition: Deterministic Code Score ${b.deterministicTotal}/100 (65%) + AI Rubric ${b.aiRubricScore}/100 (35%)`,
            { width: contentWidth }
          );
        doc.moveDown(0.2);
        doc
          .font('Helvetica')
          .fontSize(9.5)
          .fillColor(muted)
          .text(
            `Contact & Links: ${b.contactScore}/15  ·  Summary: ${b.summaryScore}/10  ·  Skills: ${b.skillsScore}/20  ·  Experience & Metrics: ${b.experienceMetricsScore}/25  ·  Projects & Education: ${b.projectsEducationScore}/15  ·  Keyword Overlap: ${b.keywordScore}/15`,
            { width: contentWidth, lineGap: 2 }
          );
        doc.moveDown(0.4);
      }

      if (report.missingKeywords.length > 0) {
        doc
          .font('Helvetica-Bold')
          .fontSize(9.8)
          .fillColor(ink)
          .text('Missing ATS Keywords:', { width: contentWidth });
        doc
          .font('Helvetica')
          .fontSize(9.5)
          .fillColor(muted)
          .text(report.missingKeywords.join('  •  '), { width: contentWidth, lineGap: 2 });
        doc.moveDown(0.35);
      }

      if (report.weakSections.length > 0) {
        doc
          .font('Helvetica-Bold')
          .fontSize(9.8)
          .fillColor(ink)
          .text('Weak Sections to Fix:', { width: contentWidth });
        doc.moveDown(0.15);
        for (const w of report.weakSections) {
          ensureSpace(28);
          doc
            .font('Helvetica-Bold')
            .fontSize(9.4)
            .fillColor(ink)
            .text(`${w.section} [${w.priority.toUpperCase()} PRIORITY]: `, {
              continued: true,
              width: contentWidth,
            })
            .font('Helvetica')
            .fillColor(muted)
            .text(w.issue, { width: contentWidth, lineGap: 1.5 });
        }
        doc.moveDown(0.35);
      }

      if (report.suggestions.length > 0) {
        doc
          .font('Helvetica-Bold')
          .fontSize(9.8)
          .fillColor(ink)
          .text('Priority Action Checklist:', { width: contentWidth });
        doc.moveDown(0.15);
        for (const s of report.suggestions) {
          ensureSpace(22);
          doc
            .font('Helvetica')
            .fontSize(9.5)
            .fillColor(ink)
            .text(`• ${s}`, doc.page.margins.left + 6, doc.y, {
              width: contentWidth - 6,
              lineGap: 1.5,
            });
        }
        doc.x = doc.page.margins.left;
        doc.moveDown(0.3);
      }

      if (report.rewrittenExamples.length > 0) {
        ensureSpace(50);
        doc
          .font('Helvetica-Bold')
          .fontSize(9.8)
          .fillColor(ink)
          .text('Before & After Rewrite Examples:', { width: contentWidth });
        doc.moveDown(0.15);
        for (const ex of report.rewrittenExamples) {
          ensureSpace(44);
          doc
            .font('Helvetica-Bold')
            .fontSize(9.2)
            .fillColor(muted)
            .text(`${ex.section} — Before:`, { width: contentWidth });
          doc
            .font('Helvetica')
            .fontSize(9.2)
            .fillColor(muted)
            .text(ex.before, { width: contentWidth, lineGap: 1.4 });
          doc
            .font('Helvetica-Bold')
            .fontSize(9.2)
            .fillColor('#047857')
            .text('Improved Version:', { width: contentWidth });
          doc
            .font('Helvetica')
            .fontSize(9.4)
            .fillColor(ink)
            .text(ex.after, { width: contentWidth, lineGap: 1.4 });
          doc.moveDown(0.25);
        }
      }
    }

    // 3. Skill Gap Analysis
    if (payload.skillGap) {
      drawSectionTitle(`3. Skill Gap Analysis (${payload.skillGap.targetRole})`);
      const rows = [
        { label: 'Verified Existing Skills', items: payload.skillGap.existingSkills },
        { label: 'Missing Core Skills (Priority)', items: payload.skillGap.missingSkills },
        { label: 'Recommended Skills', items: payload.skillGap.recommendedSkills },
      ];
      for (const row of rows) {
        ensureSpace(28);
        doc
          .font('Helvetica-Bold')
          .fontSize(9.6)
          .fillColor(ink)
          .text(`${row.label}:`, { width: contentWidth });
        doc
          .font('Helvetica')
          .fontSize(9.5)
          .fillColor(muted)
          .text(row.items.length > 0 ? row.items.join('  •  ') : 'None listed', {
            width: contentWidth,
            lineGap: 1.5,
          });
        doc.moveDown(0.25);
      }
    }

    // 4. Career Roadmap Progress
    if (payload.roadmap) {
      drawSectionTitle(`4. Career Roadmap (${payload.roadmap.targetRole})`);
      doc
        .font('Helvetica-Bold')
        .fontSize(9.6)
        .fillColor(ink)
        .text(
          `Progress: ${payload.roadmap.percentage}% (${payload.roadmap.completedItems} completed, ${payload.roadmap.inProgressItems} in progress, ${payload.roadmap.totalItems} total)`,
          { width: contentWidth }
        );
      doc.moveDown(0.25);

      for (const step of payload.roadmap.items) {
        ensureSpace(22);
        const tag =
          step.status === 'COMPLETED'
            ? '[DONE]'
            : step.status === 'IN_PROGRESS'
              ? '[IN PROGRESS]'
              : '[UP NEXT]';
        doc
          .font('Helvetica-Bold')
          .fontSize(9.2)
          .fillColor(
            step.status === 'COMPLETED'
              ? '#047857'
              : step.status === 'IN_PROGRESS'
                ? '#B45309'
                : muted
          )
          .text(`${tag} `, { continued: true, width: contentWidth })
          .font('Helvetica')
          .fillColor(ink)
          .text(`${step.title} (${step.phaseTitle})`, { width: contentWidth, lineGap: 1.5 });
      }
    }

    // 5. ATS Score Progression History
    if (payload.scoreHistory.length > 0) {
      drawSectionTitle('5. ATS Score Progression Trend');
      for (const h of payload.scoreHistory) {
        ensureSpace(20);
        doc
          .font('Helvetica')
          .fontSize(9.5)
          .fillColor(ink)
          .text(`• ${h.date}: ${h.score}/100`, { width: contentWidth, lineGap: 1.5 });
      }
    }

    // 6. Verified Company Matches
    if (payload.matchedCompanies.length > 0) {
      drawSectionTitle('6. Verified Company Matches');
      for (const comp of payload.matchedCompanies.slice(0, 8)) {
        ensureSpace(30);
        doc
          .font('Helvetica-Bold')
          .fontSize(9.6)
          .fillColor(ink)
          .text(`${comp.name} — ${comp.industry} (${comp.location})`, { width: contentWidth });
        doc
          .font('Helvetica')
          .fontSize(9.2)
          .fillColor(muted)
          .text(comp.reason, { width: contentWidth, lineGap: 1.4 });
        doc.moveDown(0.22);
      }
    }

    doc.end();
  });
}
