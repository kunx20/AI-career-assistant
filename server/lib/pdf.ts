import PDFDocument from 'pdfkit';
import type { ResumeContent } from '../../src/lib/schemas.ts';
import { getResumeTemplate } from '../../src/lib/resume-templates.ts';

/**
 * Generates a crisp, single-column, ATS-friendly PDF resume in pure Node,
 * styled to match any of the 10 selectable layouts in RESUME_TEMPLATES.
 * - Full name is guaranteed to render on a single unbroken line.
 * - Linear top-to-bottom text order for clean ATS extraction across all 10 layouts.
 * - Keeps individual experience/project blocks from splitting awkwardly across pages.
 */
export async function renderAtsResumePdf(content: ResumeContent): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const template = getResumeTemplate(content.templateId);
    const marginV = template.density === 'compact' ? 34 : template.density === 'airy' ? 50 : 42;
    const marginH = template.density === 'compact' ? 40 : 48;

    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: marginV, bottom: marginV, left: marginH, right: marginH },
      info: {
        Title: `${content.personal.fullName} — Resume`,
        Author: content.personal.fullName,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const ink = template.pdfInkHex;
    const muted = template.pdfMutedHex;
    const accent = template.accentHex;
    const rule = template.ruleHex;
    const bodyFont = template.pdfBodyFont;
    const boldFont = template.pdfBoldFont;
    const bodySize = template.density === 'compact' ? 9.2 : 9.8;
    const sectionGap = template.density === 'compact' ? 0.35 : template.density === 'airy' ? 0.72 : 0.55;
    const lineGap = template.density === 'compact' ? 1 : template.density === 'airy' ? 2.4 : 1.7;

    const ensureSpace = (neededHeight: number) => {
      const remaining = doc.page.height - doc.page.margins.bottom - doc.y;
      if (remaining < neededHeight) {
        doc.addPage();
      }
    };

    const drawSectionHeader = (title: string) => {
      ensureSpace(46);
      doc.moveDown(sectionGap);
      const isCentered = template.headerStyle === 'centered';
      const label = template.id === 'minimal-swiss' ? title.toUpperCase() : title.toUpperCase();
      doc
        .font(boldFont)
        .fontSize(template.density === 'compact' ? 9.8 : 10.5)
        .fillColor(accent)
        .text(label, doc.page.margins.left, doc.y, {
          width: contentWidth,
          align: isCentered ? 'center' : 'left',
          lineBreak: false,
        });
      const y = doc.y + 3;
      doc
        .moveTo(doc.page.margins.left, y)
        .lineTo(doc.page.margins.left + contentWidth, y)
        .strokeColor(rule)
        .lineWidth(template.id === 'split-header-bold' ? 1.25 : 0.75)
        .stroke();

      if (template.headerStyle === 'centered') {
        doc
          .moveTo(doc.page.margins.left, y + 2.5)
          .lineTo(doc.page.margins.left + contentWidth, y + 2.5)
          .strokeColor(rule)
          .lineWidth(0.4)
          .stroke();
        doc.y = y + 8;
      } else {
        doc.y = y + 6;
      }
    };

    const fullName = content.personal.fullName.replace(/\s+/g, ' ').trim();
    const targetRole = content.personal.targetRole.trim();
    const contactParts = [
      content.personal.email,
      content.personal.phone,
      content.personal.location,
      content.personal.linkedin,
      content.personal.github,
    ]
      .map((s) => s.trim())
      .filter(Boolean);

    const nameFontSize = fullName.length > 28 ? 17 : template.density === 'compact' ? 19 : 21;

    // 1. Template-Specific Header — Full Name ALWAYS on ONE guaranteed line
    if (template.headerStyle === 'accent-bar') {
      doc.rect(0, 0, doc.page.width, 8).fill(accent);
    }

    if (template.headerStyle === 'dark-band' || template.headerStyle === 'tinted-band') {
      const isDark = template.headerStyle === 'dark-band';
      const bandHeight = targetRole && contactParts.length > 0 ? 84 : 68;
      doc.rect(0, 0, doc.page.width, bandHeight + marginV - 14).fill(template.headerBgHex);
      doc.y = marginV - 6;

      doc
        .font(boldFont)
        .fontSize(nameFontSize)
        .fillColor(isDark ? '#FFFFFF' : ink)
        .text(fullName, doc.page.margins.left, doc.y, {
          width: contentWidth,
          lineBreak: false,
        });
      doc.moveDown(0.15);

      if (targetRole) {
        doc
          .font(bodyFont)
          .fontSize(11)
          .fillColor(isDark ? '#CBD5E1' : accent)
          .text(targetRole, { width: contentWidth });
        doc.moveDown(0.15);
      }

      if (contactParts.length > 0) {
        doc
          .font(bodyFont)
          .fontSize(9)
          .fillColor(isDark ? '#E2E8F0' : muted)
          .text(contactParts.join('  |  '), { width: contentWidth });
      }
      doc.y = Math.max(doc.y + 12, bandHeight + marginV - 4);
    } else if (template.headerStyle === 'split') {
      const startY = doc.y;
      doc
        .font(boldFont)
        .fontSize(nameFontSize)
        .fillColor(ink)
        .text(fullName, doc.page.margins.left, startY, {
          width: contentWidth,
          lineBreak: false,
        });
      if (targetRole) {
        doc
          .font(boldFont)
          .fontSize(10.5)
          .fillColor(accent)
          .text(targetRole, doc.page.margins.left, doc.y + 2, { width: contentWidth });
      }
      if (contactParts.length > 0) {
        doc
          .font(bodyFont)
          .fontSize(9)
          .fillColor(muted)
          .text(contactParts.join('  ·  '), doc.page.margins.left, doc.y + 4, {
            width: contentWidth,
          });
      }
      const lineY = doc.y + 6;
      doc
        .moveTo(doc.page.margins.left, lineY)
        .lineTo(doc.page.margins.left + contentWidth, lineY)
        .strokeColor(accent)
        .lineWidth(1.5)
        .stroke();
      doc.y = lineY + 4;
    } else {
      const align = template.headerStyle === 'centered' ? 'center' : 'left';
      doc
        .font(boldFont)
        .fontSize(nameFontSize)
        .fillColor(template.headerStyle === 'accent-bar' ? accent : ink)
        .text(fullName, doc.page.margins.left, doc.y, {
          width: contentWidth,
          align,
          lineBreak: false,
        });
      doc.moveDown(0.15);

      if (targetRole) {
        doc
          .font(bodyFont)
          .fontSize(11)
          .fillColor(muted)
          .text(targetRole, { width: contentWidth, align });
        doc.moveDown(0.15);
      }

      if (contactParts.length > 0) {
        doc
          .font(bodyFont)
          .fontSize(9.2)
          .fillColor(muted)
          .text(contactParts.join('  |  '), { width: contentWidth, align });
      }
    }

    // 2. Professional Summary
    if (content.summary.trim()) {
      drawSectionHeader('Professional Summary');
      doc
        .font(bodyFont)
        .fontSize(bodySize)
        .fillColor(ink)
        .text(content.summary.trim(), { width: contentWidth, lineGap });
    }

    // 3. Skills
    if (content.skills.length > 0) {
      drawSectionHeader('Skills');
      const sep = template.id === 'technical-mono' ? '  /  ' : '  •  ';
      doc
        .font(template.id === 'technical-mono' ? 'Courier' : bodyFont)
        .fontSize(template.id === 'technical-mono' ? 9.2 : bodySize)
        .fillColor(ink)
        .text(content.skills.join(sep), { width: contentWidth, lineGap });
    }

    // 4. Experience
    if (content.experience.length > 0) {
      drawSectionHeader('Experience');
      for (const exp of content.experience) {
        const estimatedHeight = 34 + exp.bullets.length * 16;
        ensureSpace(Math.min(estimatedHeight, 130));

        const headerLine = `${exp.role} — ${exp.company}`;
        doc
          .font(boldFont)
          .fontSize(bodySize + 0.6)
          .fillColor(ink)
          .text(headerLine, { width: contentWidth });

        if (exp.duration.trim()) {
          doc
            .font(bodyFont)
            .fontSize(8.8)
            .fillColor(muted)
            .text(exp.duration.trim(), { width: contentWidth });
        }

        doc.moveDown(0.12);
        for (const bullet of exp.bullets) {
          ensureSpace(20);
          doc
            .font(bodyFont)
            .fontSize(bodySize)
            .fillColor(ink)
            .text(`• ${bullet}`, doc.page.margins.left + 8, doc.y, {
              width: contentWidth - 8,
              lineGap,
            });
        }
        doc.x = doc.page.margins.left;
        doc.moveDown(template.density === 'compact' ? 0.25 : 0.4);
      }
    }

    // 5. Projects
    if (content.projects.length > 0) {
      drawSectionHeader('Projects');
      for (const proj of content.projects) {
        ensureSpace(56);
        const titleLine = proj.techStack.trim()
          ? `${proj.name} (${proj.techStack.trim()})`
          : proj.name;
        doc
          .font(boldFont)
          .fontSize(bodySize + 0.4)
          .fillColor(ink)
          .text(titleLine, { width: contentWidth });

        if (proj.description.trim()) {
          doc
            .font(bodyFont)
            .fontSize(bodySize)
            .fillColor(ink)
            .text(proj.description.trim(), { width: contentWidth, lineGap });
        }
        if (proj.link.trim()) {
          doc
            .font(bodyFont)
            .fontSize(8.8)
            .fillColor(muted)
            .text(proj.link.trim(), { width: contentWidth });
        }
        doc.moveDown(template.density === 'compact' ? 0.22 : 0.35);
      }
    }

    // 6. Education
    if (content.education.length > 0) {
      drawSectionHeader('Education');
      for (const edu of content.education) {
        ensureSpace(34);
        const rightMeta = [edu.year.trim(), edu.score.trim()].filter(Boolean).join(' · ');
        doc
          .font(boldFont)
          .fontSize(bodySize + 0.4)
          .fillColor(ink)
          .text(`${edu.degree} — ${edu.institution}`, { width: contentWidth });
        if (rightMeta) {
          doc
            .font(bodyFont)
            .fontSize(9)
            .fillColor(muted)
            .text(rightMeta, { width: contentWidth });
        }
        doc.moveDown(0.22);
      }
    }

    // 7. Achievements & Certifications
    if (content.achievements.length > 0) {
      drawSectionHeader('Achievements & Certifications');
      for (const ach of content.achievements) {
        ensureSpace(18);
        doc
          .font(bodyFont)
          .fontSize(bodySize)
          .fillColor(ink)
          .text(`• ${ach}`, doc.page.margins.left + 8, doc.y, {
            width: contentWidth - 8,
            lineGap,
          });
      }
      doc.x = doc.page.margins.left;
    }

    doc.end();
  });
}
