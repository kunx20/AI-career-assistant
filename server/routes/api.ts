import express from 'express';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import multer from 'multer';
import mammoth from 'mammoth';
import { extractText as extractPdfText } from 'unpdf';
import { and, asc, desc, eq, isNull, or } from 'drizzle-orm';
import { adminAuth } from '../../src/lib/firebase-admin.ts';
import { z } from 'zod';
import { db, createPool } from '../../src/db/index.ts';
import {
  users,
  profiles,
  resumes,
  resumeAnalyses,
  skillGapAnalyses,
  roadmaps,
  roadmapItems,
  chatMessages,
  companies,
  companySuggestions,
} from '../../src/db/schema.ts';
import { isMongoProviderActive } from '../../src/db/provider.ts';
import {
  mongoClearChatMessages,
  mongoCountResumesByUser,
  mongoCreateActiveRoadmap,
  mongoCreateResume,
  mongoCreateResumeAnalysis,
  mongoCreateSkillGapAndSyncRole,
  mongoDeleteResumeCascade,
  mongoDeleteUserAccountCascade,
  mongoFillEmptyProfileFields,
  mongoGetLatestResumeAnalysis,
  mongoGetLatestSkillGap,
  mongoGetProfileByUserId,
  mongoGetResumeById,
  mongoInsertChatMessage,
  mongoListChatMessages,
  mongoListCompanies,
  mongoListCompaniesById,
  mongoListResumeAnalysesHistory,
  mongoListResumesByUser,
  mongoReplaceCompanySuggestions,
  mongoUpdateResume,
  mongoUpdateRoadmapItemStatus,
  mongoUpsertProfile,
} from '../../src/db/mongo-repo.ts';
import { requireAuth, type AuthRequest } from '../../src/middleware/auth.ts';
import {
  resumeContentSchema,
  profileUpdateSchema,
  analyzeResumeRequestSchema,
  resumeAnalysisReportSchema,
  skillGapAiOutputSchema,
  roadmapAiOutputSchema,
  companySuggestionsAiOutputSchema,
  roadmapItemStatusSchema,
  type ResumeContent,
  normalizeWeakSections,
} from '../../src/lib/schemas.ts';
import {
  calculateRoadmapProgress,
  computeDeterministicAtsScore,
  combineAtsScore,
  summarizeJdTitle,
  validateCompanySuggestions,
  detectUploadFileType,
  isUploadMimeTypeValid,
  carryOverCompletedStatus,
  toSafeHttpUrl,
} from '../../src/lib/career-math.ts';
import {
  evaluateCareerChatScope,
  buildUserFieldVocabulary,
} from '../../src/lib/career-scope.ts';
import {
  isTransientDbError,
  withTransientDbRetry,
} from '../../src/lib/db-retry.ts';
import {
  generateStructuredJson,
  generateStructuredJsonWithMeta,
  generateText,
  getActiveModelName,
  getGeminiClient,
} from '../lib/ai.ts';
import { buildUserContext } from '../lib/user-context.ts';
import { renderAtsResumePdf } from '../lib/pdf.ts';
import {
  renderCareerReportPdf,
  careerReportPayloadSchema,
} from '../lib/report-pdf.ts';
import {
  measurePerformance,
  measureSyncPerformance,
} from '../lib/performance-diagnostics.ts';
import { logger } from '../lib/logger.ts';
import {
  buildImproveResumePrompt,
  buildParseResumePrompt,
  buildAnalyzeResumePrompt,
  buildSkillGapPrompt,
  buildRoadmapPrompt,
  buildCareerGuidePrompt,
  buildCompanySuggestionsPrompt,
} from '../prompts/workflows.ts';

export const apiRouter = express.Router();

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_RESUMES_PER_USER = 10;

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (process.env.NODE_ENV === 'production') return fallback;
  return error instanceof Error ? error.message : fallback;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

// Per-user rate limiter for AI-heavy POST routes only (always mounted AFTER requireAuth)
const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 20, // 20 AI requests per 15 minutes per authenticated user
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const authReq = req as AuthRequest;
    if (authReq.dbUser?.id) {
      return `user:${authReq.dbUser.id}`;
    }
    return ipKeyGenerator(req.ip || '127.0.0.1');
  },
  message: {
    error: 'Too many AI requests. Please wait a few minutes and try again.',
  },
});

function parseIdParam(raw: string | string[] | undefined): number | null {
  if (typeof raw !== 'string') return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

// Health check
apiRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', model: getActiveModelName() });
});

// Stateless ATS PDF download for Preview Sandbox (validates schema, touches no DB)
apiRouter.post('/preview/pdf', async (req, res) => {
  const parsed = resumeContentSchema.safeParse(req.body?.content);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid resume content for PDF generation.' });
    return;
  }
  try {
    const pdfBuffer = await renderAtsResumePdf(parsed.data);
    const safeName = parsed.data.personal.fullName
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 50) || 'Resume';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}_Resume.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    logger.error('Preview PDF generation failed', { error });
    res.status(500).json({ error: 'Could not generate PDF right now.' });
  }
});

// Stateless Career & ATS Report PDF download for Preview Sandbox or active view
apiRouter.post('/preview/report-pdf', async (req, res) => {
  const parsed = careerReportPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid career report payload.' });
    return;
  }
  try {
    const pdfBuffer = await renderCareerReportPdf(parsed.data);
    const safeName =
      parsed.data.candidateName.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48) || 'Career';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}_Career_Report.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    logger.error('Preview report PDF generation failed', { error });
    res.status(500).json({ error: 'Could not generate report PDF right now.' });
  }
});

// GET /api/companies — Curated real company directory
apiRouter.get('/companies', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const industry =
      typeof req.query.industry === 'string' ? req.query.industry.trim().toLowerCase() : '';
    const location =
      typeof req.query.location === 'string' ? req.query.location.trim().toLowerCase() : '';

    if (isMongoProviderActive()) {
      const result = await withTransientDbRetry(() =>
        mongoListCompanies({ q, industry, location })
      );
      res.json(result);
      return;
    }

    const allCompanies = await withTransientDbRetry(() =>
      db.select().from(companies).orderBy(asc(companies.name))
    );

    const filtered = allCompanies.filter((c) => {
      if (industry && industry !== 'all' && c.industry.toLowerCase() !== industry) {
        return false;
      }
      if (location && location !== 'all' && !c.location.toLowerCase().includes(location)) {
        return false;
      }
      if (q) {
        const hay = `${c.name} ${c.industry} ${c.location} ${c.roles.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const industries = Array.from(new Set(allCompanies.map((c) => c.industry))).sort();
    res.json({ companies: filtered, industries, total: allCompanies.length });
  } catch (error) {
    logger.error('Failed to load companies directory', { error });
    const status = isTransientDbError(error) ? 503 : 500;
    res.status(status).json({ error: 'Unable to load company directory right now.' });
  }
});

// POST /api/companies/custom — Add custom target company
apiRouter.post('/companies/custom', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      industry: z.string().trim().min(2).max(80),
      location: z.string().trim().min(2).max(100),
      careerPageUrl: z.string().trim().min(4).max(500),
      roles: z.array(z.string().trim().min(1)).min(1).max(10),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid company details.', details: parsed.error.issues });
      return;
    }
    const safeUrl = toSafeHttpUrl(parsed.data.careerPageUrl);
    if (!safeUrl) {
      res.status(400).json({ error: 'Invalid career page URL. Please provide a valid http/https URL.' });
      return;
    }

    const dbUser = req.dbUser!;
    const newCompany = {
      id: Date.now(),
      userId: dbUser.id,
      name: parsed.data.name,
      industry: parsed.data.industry,
      location: parsed.data.location,
      careerPageUrl: safeUrl,
      roles: parsed.data.roles,
    };

    res.status(201).json({ company: newCompany });
  } catch (error) {
    logger.error('POST /api/companies/custom failed', { error });
    res.status(500).json({ error: 'Unable to add custom company.' });
  }
});

// DELETE /api/companies/custom/:id — Delete custom company
apiRouter.delete('/companies/custom/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const companyId = parseIdParam(req.params.id);
    if (!companyId) {
      res.status(400).json({ error: 'Invalid company ID.' });
      return;
    }

    res.json({ success: true, deletedId: companyId });
  } catch (error) {
    logger.error('DELETE /api/companies/custom/:id failed', { error });
    res.status(500).json({ error: 'Unable to delete custom company.' });
  }
});


// --- All routes below require verified Firebase Auth ---

// POST /api/me/init — First-login sync (creates User + empty Profile if new)
apiRouter.post('/me/init', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = req.dbUser!;
    const profile = await measurePerformance('workspace.init.profile_read', async () =>
      isMongoProviderActive()
        ? mongoGetProfileByUserId(dbUser.id)
        : (
            await withTransientDbRetry(() =>
              db
                .select()
                .from(profiles)
                .where(eq(profiles.userId, dbUser.id))
                .limit(1)
            )
          )[0] ?? null
    );

    res.json({
      user: dbUser,
      profile,
      isNew: Boolean(req.isNewUser),
    });
  } catch (error) {
    logger.error('POST /api/me/init failed', { error });
    const status = isTransientDbError(error) ? 503 : 500;
    res.status(status).json({ error: 'Unable to initialize your workspace.' });
  }
});

// GET /api/me/context — Full interconnected career workspace state
apiRouter.get('/me/context', requireAuth, async (req: AuthRequest, res) => {
  try {
    const context = await measurePerformance('workspace.context.build', () =>
      buildUserContext(req.dbUser!.id)
    );
    res.json(context);
  } catch (error) {
    logger.error('GET /api/me/context failed', { error });
    const status = isTransientDbError(error) ? 503 : 500;
    res.status(status).json({ error: 'Unable to load your workspace context.' });
  }
});

// DELETE /api/me — Phase 12 account and personal data deletion
apiRouter.delete('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (isMongoProviderActive()) {
      await mongoDeleteUserAccountCascade(req.dbUser!.id);
    } else {
      await db.delete(users).where(eq(users.id, req.dbUser!.id));
    }
    res.json({ deleted: true });
  } catch (error) {
    logger.error('DELETE /api/me failed', { error });
    res.status(500).json({ error: 'Unable to delete account data right now.' });
  }
});

// GET /api/profile
apiRouter.get('/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = isMongoProviderActive()
      ? await mongoGetProfileByUserId(req.dbUser!.id)
      : (
          await db
            .select()
            .from(profiles)
            .where(eq(profiles.userId, req.dbUser!.id))
            .limit(1)
        )[0] ?? null;
    res.json({ profile, email: req.dbUser!.email });
  } catch (error) {
    logger.error('GET /api/profile failed', { error });
    res.status(500).json({ error: 'Unable to fetch profile.' });
  }
});

// PUT /api/profile
apiRouter.put('/profile', requireAuth, async (req: AuthRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please check your profile fields.',
      details: parsed.error.issues,
    });
    return;
  }

  try {
    if (isMongoProviderActive()) {
      const updated = await mongoUpsertProfile(req.dbUser!.id, parsed.data);
      res.json({ profile: updated });
      return;
    }

    const [updated] = await db
      .insert(profiles)
      .values({
        userId: req.dbUser!.id,
        ...parsed.data,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: profiles.userId,
        set: {
          ...parsed.data,
          updatedAt: new Date(),
        },
      })
      .returning();

    res.json({ profile: updated });
  } catch (error) {
    logger.error('PUT /api/profile failed', { error });
    res.status(500).json({ error: 'Unable to save profile right now.' });
  }
});

// Helper: sync empty profile fields from a newly created or uploaded resume
async function fillEmptyProfileFields(userId: number, content: ResumeContent) {
  if (isMongoProviderActive()) {
    await mongoFillEmptyProfileFields(userId, content);
    return;
  }

  const [existing] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  if (!existing) return;

  const mergedSkills = Array.from(
    new Set([...(existing.skills || []), ...(content.skills || [])])
  ).slice(0, 50);

  const experienceSummary =
    existing.experience ||
    content.experience
      .map((e) => `${e.role} at ${e.company}${e.duration ? ` (${e.duration})` : ''}`)
      .join('; ');

  const educationSummary =
    existing.education ||
    content.education
      .map((ed) => `${ed.degree}, ${ed.institution}${ed.year ? ` (${ed.year})` : ''}`)
      .join('; ');

  await db
    .update(profiles)
    .set({
      fullName: existing.fullName || content.personal.fullName,
      phone: existing.phone || content.personal.phone,
      linkedin: existing.linkedin || content.personal.linkedin,
      github: existing.github || content.personal.github,
      targetRole: existing.targetRole || content.personal.targetRole,
      education: educationSummary,
      experience: experienceSummary,
      skills: mergedSkills,
      updatedAt: new Date(),
    })
    .where(eq(profiles.userId, userId));
}

// POST /api/resumes/build — W1 Improve resume text & save BUILT resume
apiRouter.post('/resumes/build', requireAuth, aiRateLimiter, async (req: AuthRequest, res) => {
  const bodySchema = z.object({
    title: z.string().trim().min(1).max(120).optional(),
    improveWithAi: z.boolean().default(true),
    content: resumeContentSchema,
  });

  const parsed = measureSyncPerformance('resume.build.input_validation', () =>
    bodySchema.safeParse(req.body)
  );
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please fill in your full name and valid resume sections.',
      details: parsed.error.issues,
    });
    return;
  }

  try {
    const existingCount = await measurePerformance('resume.build.resume_count_read', async () =>
      isMongoProviderActive()
        ? mongoCountResumesByUser(req.dbUser!.id)
        : (
            await db
              .select({ id: resumes.id })
              .from(resumes)
              .where(eq(resumes.userId, req.dbUser!.id))
          ).length
    );

    if (existingCount >= MAX_RESUMES_PER_USER) {
      res.status(400).json({
        error: `Resume limit reached (${MAX_RESUMES_PER_USER} resumes). Please delete an older resume before creating a new one.`,
      });
      return;
    }

    let finalContent = parsed.data.content;
    let aiImproved = false;

    if (parsed.data.improveWithAi) {
      const prompt = buildImproveResumePrompt(parsed.data.content);
      const improved = await measurePerformance('resume.build.ai_generation', () =>
        generateStructuredJson({
          systemInstruction: prompt.systemInstruction,
          userPrompt: prompt.userPrompt,
          schema: resumeContentSchema,
        })
      );
      finalContent = {
        ...improved,
        templateId: parsed.data.content.templateId ?? 'classic-executive',
      };
      aiImproved = true;
    }

    const title =
      parsed.data.title ||
      (finalContent.personal.targetRole
        ? `${finalContent.personal.fullName} — ${finalContent.personal.targetRole}`
        : `${finalContent.personal.fullName} Resume`);

    const created = await measurePerformance('resume.build.resume_write', async () =>
      isMongoProviderActive()
        ? mongoCreateResume({
            userId: req.dbUser!.id,
            title: title.slice(0, 120),
            source: 'BUILT',
            content: finalContent,
          })
        : (
            await db
              .insert(resumes)
              .values({
                userId: req.dbUser!.id,
                title: title.slice(0, 120),
                source: 'BUILT',
                content: finalContent,
              })
              .returning()
          )[0]
    );

    await measurePerformance('resume.build.profile_fill_write', () =>
      fillEmptyProfileFields(req.dbUser!.id, finalContent)
    );

    res.status(201).json({ resume: created, aiImproved });
  } catch (error) {
    logger.error('POST /api/resumes/build failed', { error });
    const message = getApiErrorMessage(error, 'Unable to build resume right now.');
    res.status(500).json({ error: message });
  }
});

// POST /api/resumes/upload — Validate magic bytes, extract text, W2 parse
apiRouter.post(
  '/resumes/upload',
  requireAuth,
  aiRateLimiter,
  upload.single('file'),
  async (req: AuthRequest, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please choose a PDF or DOCX resume file.' });
      return;
    }

    const detectedType = measureSyncPerformance('resume.upload.file_validation', () =>
      detectUploadFileType(file.buffer)
    );
    if (!detectedType) {
      res
        .status(415)
        .json({ error: 'Unsupported file content. Only real PDF or DOCX files are accepted.' });
      return;
    }
    if (!isUploadMimeTypeValid(detectedType, file.mimetype)) {
      res.status(415).json({ error: 'File MIME type does not match its content.' });
      return;
    }

    try {
      const existingCount = await measurePerformance('resume.upload.resume_count_read', async () =>
        isMongoProviderActive()
          ? mongoCountResumesByUser(req.dbUser!.id)
          : (
              await db
                .select({ id: resumes.id })
                .from(resumes)
                .where(eq(resumes.userId, req.dbUser!.id))
            ).length
      );

      if (existingCount >= MAX_RESUMES_PER_USER) {
        res.status(400).json({
          error: `Resume limit reached (${MAX_RESUMES_PER_USER} resumes). Please delete an older resume first.`,
        });
        return;
      }

      let rawText = '';
      if (detectedType === 'pdf') {
        const pdfResult = await measurePerformance('resume.upload.pdf_text_extract', () =>
          extractPdfText(new Uint8Array(file.buffer))
        );
        rawText = Array.isArray(pdfResult.text)
          ? pdfResult.text.join('\n').trim()
          : String(pdfResult.text || '').trim();

        if (rawText.length < 100) {
          try {
            const ai = getGeminiClient();
            const base64Pdf = file.buffer.toString('base64');
            const ocrResponse = await measurePerformance('resume.upload.ocr_generation', () =>
              ai.models.generateContent({
                model: getActiveModelName(),
                contents: [
                  {
                    inlineData: {
                      mimeType: 'application/pdf',
                      data: base64Pdf,
                    },
                  },
                  {
                    text: 'Extract all readable plain resume text from this PDF document verbatim. Return only the extracted text.',
                  },
                ],
                config: {
                  systemInstruction: 'You are an OCR and document text extraction engine. Extract all readable text from the provided PDF document verbatim without adding commentary.',
                },
              })
            );
            const ocrText = (ocrResponse.text || '').trim();
            if (ocrText.length >= 50) {
              rawText = ocrText;
            }
          } catch (ocrErr) {
            logger.warn('Gemini multimodal PDF OCR fallback failed', { error: ocrErr });
          }
        }
      } else {
        const docxResult = await measurePerformance('resume.upload.docx_text_extract', () =>
          mammoth.extractRawText({ buffer: file.buffer })
        );
        rawText = (docxResult.value || '').trim();
      }

      if (rawText.length < 50) {
        res.status(422).json({
          error:
            'This PDF appears to be image-only and could not be read. Please upload a text-based PDF or DOCX.',
        });
        return;
      }

      const fileUrl = null;

      const prompt = buildParseResumePrompt(rawText);
      const parsedContent = await measurePerformance('resume.upload.ai_parse_generation', () =>
        generateStructuredJson({
          systemInstruction: prompt.systemInstruction,
          userPrompt: prompt.userPrompt,
          schema: resumeContentSchema,
        })
      );

      const title =
        (file.originalname || 'Uploaded Resume').replace(/\.(pdf|docx)$/i, '').slice(0, 120);

      const created = await measurePerformance('resume.upload.resume_write', async () =>
        isMongoProviderActive()
          ? mongoCreateResume({
              userId: req.dbUser!.id,
              title,
              source: 'UPLOADED',
              content: parsedContent,
              fileUrl,
              extractedText: rawText.slice(0, 40000),
            })
          : (
              await db
                .insert(resumes)
                .values({
                  userId: req.dbUser!.id,
                  title,
                  source: 'UPLOADED',
                  content: parsedContent,
                  fileUrl,
                  extractedText: rawText.slice(0, 40000),
                })
                .returning()
            )[0]
      );

      await measurePerformance('resume.upload.profile_fill_write', () =>
        fillEmptyProfileFields(req.dbUser!.id, parsedContent)
      );

      res.status(201).json({ resume: created });
    } catch (error) {
      logger.error('POST /api/resumes/upload failed', { error });
      const message = getApiErrorMessage(error, 'Unable to parse uploaded resume.');
      res.status(500).json({ error: message });
    }
  }
);

// GET /api/resumes — List current user's resumes
apiRouter.get('/resumes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const list = isMongoProviderActive()
      ? await mongoListResumesByUser(req.dbUser!.id)
      : await db
          .select()
          .from(resumes)
          .where(eq(resumes.userId, req.dbUser!.id))
          .orderBy(desc(resumes.createdAt));
    res.json({ resumes: list });
  } catch (error) {
    logger.error('GET /api/resumes failed', { error });
    res.status(500).json({ error: 'Unable to load resumes.' });
  }
});

// GET /api/resumes/:id — Read one resume (ownership enforced)
apiRouter.get('/resumes/:id', requireAuth, async (req: AuthRequest, res) => {
  const resumeId = parseIdParam(req.params.id);
  if (!resumeId) {
    res.status(400).json({ error: 'Invalid resume ID.' });
    return;
  }

  try {
    const resume = isMongoProviderActive()
      ? await mongoGetResumeById(resumeId, req.dbUser!.id)
      : (
          await db
            .select()
            .from(resumes)
            .where(and(eq(resumes.id, resumeId), eq(resumes.userId, req.dbUser!.id)))
            .limit(1)
        )[0] ?? null;

    if (!resume) {
      res.status(404).json({ error: 'Resume not found.' });
      return;
    }

    const latestAnalysis = isMongoProviderActive()
      ? await mongoGetLatestResumeAnalysis(resume.id, req.dbUser!.id)
      : (
          await db
            .select()
            .from(resumeAnalyses)
            .where(
              and(
                eq(resumeAnalyses.resumeId, resume.id),
                eq(resumeAnalyses.userId, req.dbUser!.id)
              )
            )
            .orderBy(desc(resumeAnalyses.createdAt))
            .limit(1)
        )[0] ?? null;

    res.json({ resume, analysis: latestAnalysis });
  } catch (error) {
    logger.error('GET /api/resumes/:id failed', { error });
    res.status(500).json({ error: 'Unable to fetch resume.' });
  }
});

// PUT /api/resumes/:id — Update resume content manually
apiRouter.put('/resumes/:id', requireAuth, async (req: AuthRequest, res) => {
  const resumeId = parseIdParam(req.params.id);
  if (!resumeId) {
    res.status(400).json({ error: 'Invalid resume ID.' });
    return;
  }

  const bodySchema = z.object({
    title: z.string().trim().min(1).max(120).optional(),
    content: resumeContentSchema,
  });
  const parsed = measureSyncPerformance('resume.update.input_validation', () =>
    bodySchema.safeParse(req.body)
  );
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid resume fields.', details: parsed.error.issues });
    return;
  }

  try {
    const updated = isMongoProviderActive()
      ? await mongoUpdateResume(resumeId, req.dbUser!.id, {
          title: parsed.data.title,
          content: parsed.data.content,
        })
      : (
          await db
            .update(resumes)
            .set({
              ...(parsed.data.title ? { title: parsed.data.title } : {}),
              content: parsed.data.content,
              updatedAt: new Date(),
            })
            .where(and(eq(resumes.id, resumeId), eq(resumes.userId, req.dbUser!.id)))
            .returning()
        )[0] ?? null;

    if (!updated) {
      res.status(404).json({ error: 'Resume not found.' });
      return;
    }
    res.json({ resume: updated });
  } catch (error) {
    logger.error('PUT /api/resumes/:id failed', { error });
    res.status(500).json({ error: 'Unable to update resume.' });
  }
});

// DELETE /api/resumes/:id
apiRouter.delete('/resumes/:id', requireAuth, async (req: AuthRequest, res) => {
  const resumeId = parseIdParam(req.params.id);
  if (!resumeId) {
    res.status(400).json({ error: 'Invalid resume ID.' });
    return;
  }
  try {
    if (isMongoProviderActive()) {
      const deleted = await mongoDeleteResumeCascade(resumeId, req.dbUser!.id);
      if (!deleted) {
        res.status(404).json({ error: 'Resume not found.' });
        return;
      }
      res.json({ deleted: true });
      return;
    }

    const deleted = await db
      .delete(resumes)
      .where(and(eq(resumes.id, resumeId), eq(resumes.userId, req.dbUser!.id)))
      .returning({ id: resumes.id });

    if (deleted.length === 0) {
      res.status(404).json({ error: 'Resume not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    logger.error('DELETE /api/resumes/:id failed', { error });
    res.status(500).json({ error: 'Unable to delete resume.' });
  }
});

// GET /api/resumes/:id/pdf — Download ATS-friendly single-column PDF
apiRouter.get('/resumes/:id/pdf', requireAuth, async (req: AuthRequest, res) => {
  const resumeId = parseIdParam(req.params.id);
  if (!resumeId) {
    res.status(400).json({ error: 'Invalid resume ID.' });
    return;
  }

  try {
    const resume = isMongoProviderActive()
      ? await mongoGetResumeById(resumeId, req.dbUser!.id)
      : (
          await db
            .select()
            .from(resumes)
            .where(and(eq(resumes.id, resumeId), eq(resumes.userId, req.dbUser!.id)))
            .limit(1)
        )[0] ?? null;

    if (!resume) {
      res.status(404).json({ error: 'Resume not found.' });
      return;
    }

    const pdfBuffer = await renderAtsResumePdf(resume.content);
    const safeName = resume.content.personal.fullName
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 50) || 'Resume';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}_Resume.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    logger.error('GET /api/resumes/:id/pdf failed', { error });
    res.status(500).json({ error: 'Unable to generate PDF resume.' });
  }
});

// POST /api/resumes/:id/analyze — W3 Resume Analysis + deterministic ATS scoring (optional JD matching)
apiRouter.post('/resumes/:id/analyze', requireAuth, aiRateLimiter, async (req: AuthRequest, res) => {
  const resumeId = parseIdParam(req.params.id);
  if (!resumeId) {
    res.status(400).json({ error: 'Invalid resume ID.' });
    return;
  }

  const bodyParsed = measureSyncPerformance('resume.analysis.input_validation', () =>
    analyzeResumeRequestSchema.safeParse(req.body ?? {})
  );
  if (!bodyParsed.success) {
    res.status(400).json({
      error:
        bodyParsed.error.issues[0]?.message ||
        'Invalid analysis parameters. Job description must be 8,000 characters or fewer.',
      details: bodyParsed.error.issues,
    });
    return;
  }

  const jobDescription = bodyParsed.data.jobDescription;

  try {
    const resume = await measurePerformance('resume.analysis.resume_read', async () =>
      isMongoProviderActive()
        ? mongoGetResumeById(resumeId, req.dbUser!.id)
        : (
            await db
              .select()
              .from(resumes)
              .where(and(eq(resumes.id, resumeId), eq(resumes.userId, req.dbUser!.id)))
              .limit(1)
          )[0] ?? null
    );

    if (!resume) {
      res.status(404).json({ error: 'Resume not found.' });
      return;
    }

    const profile = await measurePerformance('resume.analysis.profile_read', async () =>
      isMongoProviderActive()
        ? mongoGetProfileByUserId(req.dbUser!.id)
        : (
            await db
              .select()
              .from(profiles)
              .where(eq(profiles.userId, req.dbUser!.id))
              .limit(1)
          )[0] ?? null
    );

    const targetRole =
      bodyParsed.data.targetRole ||
      resume.content.personal.targetRole ||
      profile?.targetRole ||
      'Software Engineer';

    const deterministic = measureSyncPerformance('resume.analysis.deterministic_scoring', () =>
      computeDeterministicAtsScore(resume.content, targetRole, jobDescription)
    );

    const aiSchema = resumeAnalysisReportSchema.extend({
      aiRubricScore: z.number().min(0).max(100),
    });

    const prompt = buildAnalyzeResumePrompt(resume.content, targetRole, jobDescription);
    const aiOutcome = await measurePerformance('resume.analysis.ai_generation', () =>
      generateStructuredJsonWithMeta({
        systemInstruction: prompt.systemInstruction,
        userPrompt: prompt.userPrompt,
        schema: aiSchema,
      })
    );
    const aiResult = aiOutcome.data;

    const atsScore = combineAtsScore(deterministic.deterministicTotal, aiResult.aiRubricScore);
    const report = {
      structure: aiResult.structure,
      missingKeywords: aiResult.missingKeywords,
      weakSections: normalizeWeakSections(aiResult.weakSections),
      suggestions: aiResult.suggestions,
      rewrittenExamples: aiResult.rewrittenExamples,
      missingSkills: aiResult.missingSkills,
      deterministicBreakdown: {
        ...deterministic,
        aiRubricScore: Math.round(aiResult.aiRubricScore),
      },
      hasJobDescription: Boolean(jobDescription),
      ...(jobDescription ? { jdTitleOrSummary: summarizeJdTitle(jobDescription) } : {}),
    };

    const saved = await measurePerformance('resume.analysis.analysis_write', async () =>
      isMongoProviderActive()
        ? mongoCreateResumeAnalysis({
            resumeId: resume.id,
            userId: req.dbUser!.id,
            atsScore,
            report,
            modelName: aiOutcome.modelName,
          })
        : (
            await db
              .insert(resumeAnalyses)
              .values({
                resumeId: resume.id,
                userId: req.dbUser!.id,
                atsScore,
                report,
                modelName: aiOutcome.modelName,
              })
              .returning()
          )[0]
    );

    res.status(201).json({ analysis: saved });
  } catch (error) {
    logger.error('POST /api/resumes/:id/analyze failed', { error });
    const message = getApiErrorMessage(error, 'Unable to analyze resume right now.');
    res.status(500).json({ error: message });
  }
});

// GET /api/resumes/:id/analyses — Chronological score history (latest 15 runs, ownership enforced)
apiRouter.get('/resumes/:id/analyses', requireAuth, async (req: AuthRequest, res) => {
  const resumeId = parseIdParam(req.params.id);
  if (!resumeId) {
    res.status(400).json({ error: 'Invalid resume ID.' });
    return;
  }

  try {
    if (isMongoProviderActive()) {
      const resume = await mongoGetResumeById(resumeId, req.dbUser!.id);
      if (!resume) {
        res.status(404).json({ error: 'Resume not found.' });
        return;
      }
      const analyses = await mongoListResumeAnalysesHistory(resume.id, req.dbUser!.id, 15);
      res.json({ analyses });
      return;
    }

    const [resume] = await db
      .select({ id: resumes.id })
      .from(resumes)
      .where(and(eq(resumes.id, resumeId), eq(resumes.userId, req.dbUser!.id)))
      .limit(1);

    if (!resume) {
      res.status(404).json({ error: 'Resume not found.' });
      return;
    }

    const recentRows = await db
      .select({
        id: resumeAnalyses.id,
        atsScore: resumeAnalyses.atsScore,
        createdAt: resumeAnalyses.createdAt,
        report: resumeAnalyses.report,
        modelName: resumeAnalyses.modelName,
      })
      .from(resumeAnalyses)
      .where(
        and(
          eq(resumeAnalyses.resumeId, resume.id),
          eq(resumeAnalyses.userId, req.dbUser!.id)
        )
      )
      .orderBy(desc(resumeAnalyses.createdAt), desc(resumeAnalyses.id))
      .limit(15);

    const analyses = recentRows.reverse().map((row) => ({
      id: row.id,
      atsScore: row.atsScore,
      createdAt:
        row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
      hasJobDescription: Boolean(row.report?.hasJobDescription),
      modelName: row.modelName,
    }));

    res.json({ analyses });
  } catch (error) {
    logger.error('GET /api/resumes/:id/analyses failed', { error });
    res.status(500).json({ error: 'Unable to load resume score history.' });
  }
});

// GET /api/resumes/:id/analysis — Latest analysis for resume
apiRouter.get('/resumes/:id/analysis', requireAuth, async (req: AuthRequest, res) => {
  const resumeId = parseIdParam(req.params.id);
  if (!resumeId) {
    res.status(400).json({ error: 'Invalid resume ID.' });
    return;
  }

  try {
    const analysis = isMongoProviderActive()
      ? await mongoGetLatestResumeAnalysis(resumeId, req.dbUser!.id)
      : (
          await db
            .select()
            .from(resumeAnalyses)
            .where(
              and(
                eq(resumeAnalyses.resumeId, resumeId),
                eq(resumeAnalyses.userId, req.dbUser!.id)
              )
            )
            .orderBy(desc(resumeAnalyses.createdAt))
            .limit(1)
        )[0] ?? null;

    res.json({ analysis });
  } catch (error) {
    logger.error('GET /api/resumes/:id/analysis failed', { error });
    res.status(500).json({ error: 'Unable to load resume analysis.' });
  }
});

// POST /api/skill-gap — W4 Skill Gap Analysis
apiRouter.post('/skill-gap', requireAuth, aiRateLimiter, async (req: AuthRequest, res) => {
  const bodySchema = z.object({
    targetRole: z.string().trim().min(2).max(140),
    resumeId: z.number().int().positive().optional(),
  });
  const parsed = measureSyncPerformance('skill_gap.input_validation', () =>
    bodySchema.safeParse(req.body)
  );
  if (!parsed.success) {
    res.status(400).json({ error: 'Please specify a target role (at least 2 characters).' });
    return;
  }

  try {
    const context = await measurePerformance('skill_gap.context_read', () =>
      buildUserContext(req.dbUser!.id)
    );
    const chosenResume = parsed.data.resumeId
      ? context.resumes.find((r) => r.id === parsed.data.resumeId) ?? context.latestResume
      : context.latestResume;

    const prompt = buildSkillGapPrompt({
      targetRole: parsed.data.targetRole,
      profileSkills: context.profile?.skills ?? [],
      resumeContent: chosenResume?.content ?? null,
    });

    const result = await measurePerformance('skill_gap.ai_generation', () =>
      generateStructuredJson({
        systemInstruction: prompt.systemInstruction,
        userPrompt: prompt.userPrompt,
        schema: skillGapAiOutputSchema,
      })
    );

    if (isMongoProviderActive()) {
      const saved = await measurePerformance('skill_gap.persistence_write', () =>
        mongoCreateSkillGapAndSyncRole({
          userId: req.dbUser!.id,
          resumeId: chosenResume?.id ?? null,
          targetRole: parsed.data.targetRole,
          existingSkills: result.existingSkills,
          missingSkills: result.missingSkills,
          recommendedSkills: result.recommendedSkills,
        })
      );
      res.status(201).json({ skillGap: saved });
      return;
    }

    // Save target role onto profile too
    const [saved] = await measurePerformance('skill_gap.persistence_write', async () => {
      await db
        .update(profiles)
        .set({ targetRole: parsed.data.targetRole, updatedAt: new Date() })
        .where(eq(profiles.userId, req.dbUser!.id));

      return db
        .insert(skillGapAnalyses)
        .values({
          userId: req.dbUser!.id,
          resumeId: chosenResume?.id ?? null,
          targetRole: parsed.data.targetRole,
          existingSkills: result.existingSkills,
          missingSkills: result.missingSkills,
          recommendedSkills: result.recommendedSkills,
        })
        .returning();
    });

    res.status(201).json({ skillGap: saved });
  } catch (error) {
    logger.error('POST /api/skill-gap failed', { error });
    const message = getApiErrorMessage(error, 'Unable to generate skill gap analysis.');
    res.status(500).json({ error: message });
  }
});

// GET /api/skill-gap/latest
apiRouter.get('/skill-gap/latest', requireAuth, async (req: AuthRequest, res) => {
  try {
    const latest = isMongoProviderActive()
      ? await mongoGetLatestSkillGap(req.dbUser!.id)
      : (
          await db
            .select()
            .from(skillGapAnalyses)
            .where(eq(skillGapAnalyses.userId, req.dbUser!.id))
            .orderBy(desc(skillGapAnalyses.createdAt))
            .limit(1)
        )[0] ?? null;
    res.json({ skillGap: latest });
  } catch (error) {
    logger.error('GET /api/skill-gap/latest failed', { error });
    res.status(500).json({ error: 'Unable to fetch skill gap analysis.' });
  }
});

// POST /api/roadmap — W5 Generate phase-wise roadmap (archives old active roadmap, preserves completed steps)
apiRouter.post('/roadmap', requireAuth, aiRateLimiter, async (req: AuthRequest, res) => {
  try {
    const context = await measurePerformance('roadmap.context_read', () =>
      buildUserContext(req.dbUser!.id)
    );
    const targetRole =
      (typeof req.body?.targetRole === 'string' && req.body.targetRole.trim()) ||
      context.latestSkillGap?.targetRole ||
      context.profile?.targetRole ||
      'Full-Stack Software Engineer';

    const existingSkills =
      context.latestSkillGap?.existingSkills ?? context.profile?.skills ?? [];
    const missingSkills =
      context.latestSkillGap?.missingSkills ??
      context.latestAnalysis?.report.missingSkills ??
      ['System Design', 'Testing', 'Cloud Deployment'];
    const recommendedSkills = context.latestSkillGap?.recommendedSkills ?? [];

    const prompt = buildRoadmapPrompt({
      targetRole,
      existingSkills,
      missingSkills,
      recommendedSkills,
    });

    const aiPlan = await measurePerformance('roadmap.ai_generation', () =>
      generateStructuredJson({
        systemInstruction: prompt.systemInstruction,
        userPrompt: prompt.userPrompt,
        schema: roadmapAiOutputSchema,
      })
    );

    // Collect previously completed titles so regeneration preserves progress
    const previousCompletedTitles = new Set<string>(
      (context.activeRoadmap?.items ?? [])
        .filter((i) => i.status === 'COMPLETED')
        .map((i) => i.title.trim().toLowerCase())
    );

    if (isMongoProviderActive()) {
      const preparedSteps: Array<{
        phaseNumber: number;
        phaseTitle: string;
        itemOrder: number;
        title: string;
        description: string;
        status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
        completedAt: Date | null;
      }> = [];
      for (const phase of aiPlan.phases) {
        phase.items.forEach((step, idx) => {
          const carriedStatus = carryOverCompletedStatus(step.title, previousCompletedTitles);
          preparedSteps.push({
            phaseNumber: phase.phaseNumber,
            phaseTitle: phase.phaseTitle,
            itemOrder: idx + 1,
            title: step.title,
            description: step.description,
            status: carriedStatus,
            completedAt: carriedStatus === 'COMPLETED' ? new Date() : null,
          });
        });
      }

      const roadmap = await measurePerformance('roadmap.persistence_write', () =>
        mongoCreateActiveRoadmap({
          userId: req.dbUser!.id,
          skillGapId: context.latestSkillGap?.id ?? null,
          targetRole,
          items: preparedSteps,
        })
      );
      res.status(201).json({ roadmap });
      return;
    }

    const { createdRoadmap, insertedItems } = await measurePerformance(
      'roadmap.persistence_write',
      async () => {
        await db
          .update(roadmaps)
          .set({ status: 'ARCHIVED' })
          .where(and(eq(roadmaps.userId, req.dbUser!.id), eq(roadmaps.status, 'ACTIVE')));

        const [createdRoadmap] = await db
          .insert(roadmaps)
          .values({
            userId: req.dbUser!.id,
            skillGapId: context.latestSkillGap?.id ?? null,
            status: 'ACTIVE',
            targetRole,
          })
          .returning();

        const itemRows: Array<{
          roadmapId: number;
          phaseNumber: number;
          phaseTitle: string;
          itemOrder: number;
          title: string;
          description: string;
          status: string;
          completedAt: Date | null;
        }> = [];

        for (const phase of aiPlan.phases) {
          phase.items.forEach((step, idx) => {
            const carriedStatus = carryOverCompletedStatus(step.title, previousCompletedTitles);
            itemRows.push({
              roadmapId: createdRoadmap.id,
              phaseNumber: phase.phaseNumber,
              phaseTitle: phase.phaseTitle,
              itemOrder: idx + 1,
              title: step.title,
              description: step.description,
              status: carriedStatus,
              completedAt: carriedStatus === 'COMPLETED' ? new Date() : null,
            });
          });
        }

        const insertedItems = await db.insert(roadmapItems).values(itemRows).returning();
        return { createdRoadmap, insertedItems };
      }
    );
    const progress = calculateRoadmapProgress(insertedItems);

    res.status(201).json({
      roadmap: {
        ...createdRoadmap,
        items: insertedItems,
        progress,
      },
    });
  } catch (error) {
    logger.error('POST /api/roadmap failed', { error });
    const message = getApiErrorMessage(error, 'Unable to generate roadmap right now.');
    res.status(500).json({ error: message });
  }
});

// GET /api/roadmap — Read active roadmap with code-computed progress %
apiRouter.get('/roadmap', requireAuth, async (req: AuthRequest, res) => {
  try {
    const context = await buildUserContext(req.dbUser!.id);
    res.json({ roadmap: context.activeRoadmap });
  } catch (error) {
    logger.error('GET /api/roadmap failed', { error });
    res.status(500).json({ error: 'Unable to fetch roadmap.' });
  }
});

// PATCH /api/roadmap/items/:id — Update single step status and recalculate progress in code
apiRouter.patch('/roadmap/items/:id', requireAuth, async (req: AuthRequest, res) => {
  const itemId = parseIdParam(req.params.id);
  if (!itemId) {
    res.status(400).json({ error: 'Invalid roadmap step ID.' });
    return;
  }

  const parsed = z.object({ status: roadmapItemStatusSchema }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid step status.' });
    return;
  }

  try {
    if (isMongoProviderActive()) {
      const updated = await mongoUpdateRoadmapItemStatus(
        req.dbUser!.id,
        itemId,
        parsed.data.status
      );
      if (!updated) {
        res.status(404).json({ error: 'Roadmap step not found.' });
        return;
      }
      res.json(updated);
      return;
    }

    const [row] = await db
      .select({
        itemId: roadmapItems.id,
        roadmapId: roadmapItems.roadmapId,
        ownerId: roadmaps.userId,
      })
      .from(roadmapItems)
      .innerJoin(roadmaps, eq(roadmapItems.roadmapId, roadmaps.id))
      .where(and(eq(roadmapItems.id, itemId), eq(roadmaps.userId, req.dbUser!.id)))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: 'Roadmap step not found.' });
      return;
    }

    const [updatedItem] = await db
      .update(roadmapItems)
      .set({
        status: parsed.data.status,
        completedAt: parsed.data.status === 'COMPLETED' ? new Date() : null,
      })
      .where(eq(roadmapItems.id, itemId))
      .returning();

    const allItems = await db
      .select()
      .from(roadmapItems)
      .where(eq(roadmapItems.roadmapId, row.roadmapId))
      .orderBy(asc(roadmapItems.phaseNumber), asc(roadmapItems.itemOrder));

    const progress = calculateRoadmapProgress(allItems);
    res.json({ item: updatedItem, progress });
  } catch (error) {
    logger.error('PATCH /api/roadmap/items/:id failed', { error });
    res.status(500).json({ error: 'Unable to update roadmap step.' });
  }
});

// GET /api/chat — Read AI Career Guide chat history
apiRouter.get('/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const messages = isMongoProviderActive()
      ? await mongoListChatMessages(req.dbUser!.id)
      : await withTransientDbRetry(() =>
          db
            .select()
            .from(chatMessages)
            .where(eq(chatMessages.userId, req.dbUser!.id))
            .orderBy(asc(chatMessages.createdAt))
        );
    res.json({ messages });
  } catch (error) {
    logger.error('GET /api/chat failed', { error });
    const status = isTransientDbError(error) ? 503 : 500;
    res.status(status).json({ error: 'Unable to load chat history.' });
  }
});

// POST /api/chat — W6 AI Career Guide using buildUserContext(userId)
apiRouter.post('/chat', requireAuth, aiRateLimiter, async (req: AuthRequest, res) => {
  const parsed = measureSyncPerformance('chat.input_validation', () =>
    z.object({ message: z.string().trim().min(1).max(2000) }).safeParse(req.body)
  );
  if (!parsed.success) {
    res.status(400).json({ error: 'Please type a message before sending.' });
    return;
  }

  try {
    const useMongo = isMongoProviderActive();
    const context = await measurePerformance('chat.context_read', () =>
      buildUserContext(req.dbUser!.id)
    );
    const history = await measurePerformance('chat.history_read', async () =>
      useMongo
        ? mongoListChatMessages(req.dbUser!.id)
        : db
            .select()
            .from(chatMessages)
            .where(eq(chatMessages.userId, req.dbUser!.id))
            .orderBy(asc(chatMessages.createdAt))
    );

    const insertChatMsg = async (role: 'USER' | 'ASSISTANT', content: string) => {
      return measurePerformance(`chat.${role.toLowerCase()}_message_write`, async () => {
        if (useMongo) {
          return mongoInsertChatMessage(req.dbUser!.id, role, content);
        }
        const [inserted] = await db
          .insert(chatMessages)
          .values({
            userId: req.dbUser!.id,
            role,
            content,
          })
          .returning();
        return inserted;
      });
    };

    const userMsg = await insertChatMsg('USER', parsed.data.message);

    // Deterministic scope guardrail: block off-topic or jailbreak prompts before calling Gemini
    const scopeCheck = evaluateCareerChatScope(parsed.data.message, context, history);
    if (!scopeCheck.allowed && scopeCheck.refusalMessage) {
      const assistantMsg = await insertChatMsg('ASSISTANT', scopeCheck.refusalMessage);
      res.status(201).json({ userMessage: userMsg, assistantMessage: assistantMsg });
      return;
    }

    if (scopeCheck.kind === 'greeting' && scopeCheck.greetingMessage) {
      const assistantMsg = await insertChatMsg('ASSISTANT', scopeCheck.greetingMessage);
      res.status(201).json({ userMessage: userMsg, assistantMessage: assistantMsg });
      return;
    }

    const { targetRole } = buildUserFieldVocabulary(context);

    const contextSummary = JSON.stringify(
      {
        profile: context.profile
          ? {
              fullName: context.profile.fullName,
              targetRole: context.profile.targetRole,
              skills: context.profile.skills,
              education: context.profile.education,
              experience: context.profile.experience,
            }
          : null,
        latestResume: context.latestResume
          ? {
              title: context.latestResume.title,
              source: context.latestResume.source,
              skills: context.latestResume.content.skills,
              projectsCount: context.latestResume.content.projects.length,
              experienceCount: context.latestResume.content.experience.length,
            }
          : null,
        latestAnalysis: context.latestAnalysis
          ? {
              atsScore: context.latestAnalysis.atsScore,
              weakSections: context.latestAnalysis.report.weakSections,
              missingKeywords: context.latestAnalysis.report.missingKeywords,
              missingSkills: context.latestAnalysis.report.missingSkills,
            }
          : null,
        latestSkillGap: context.latestSkillGap
          ? {
              targetRole: context.latestSkillGap.targetRole,
              existingSkills: context.latestSkillGap.existingSkills,
              missingSkills: context.latestSkillGap.missingSkills,
              recommendedSkills: context.latestSkillGap.recommendedSkills,
            }
          : null,
        roadmap: context.activeRoadmap
          ? {
              targetRole: context.activeRoadmap.targetRole,
              progress: context.activeRoadmap.progress,
              nextSteps: context.activeRoadmap.items
                .filter((i) => i.status !== 'COMPLETED')
                .slice(0, 5)
                .map((i) => `${i.phaseTitle}: ${i.title} (${i.status})`),
            }
          : null,
      },
      null,
      2
    );

    const prompt = buildCareerGuidePrompt({
      userMessage: parsed.data.message,
      history,
      contextSummary,
      targetRole,
    });

    const assistantReply = await measurePerformance('chat.ai_generation', () =>
      generateText({
        systemInstruction: prompt.systemInstruction,
        userPrompt: prompt.userPrompt,
        expectJson: false,
      })
    );

    const assistantMsg = await insertChatMsg(
      'ASSISTANT',
      assistantReply ||
        'I could not generate a response right now. Please try asking again.'
    );

    res.status(201).json({ userMessage: userMsg, assistantMessage: assistantMsg });
  } catch (error) {
    logger.error('POST /api/chat failed', { error });
    const message = getApiErrorMessage(error, 'Unable to send message right now.');
    res.status(500).json({ error: message });
  }
});

// DELETE /api/chat — Clear chat thread
apiRouter.delete('/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (isMongoProviderActive()) {
      await mongoClearChatMessages(req.dbUser!.id);
    } else {
      await db.delete(chatMessages).where(eq(chatMessages.userId, req.dbUser!.id));
    }
    res.json({ cleared: true });
  } catch (error) {
    logger.error('DELETE /api/chat failed', { error });
    res.status(500).json({ error: 'Unable to clear chat.' });
  }
});

// GET /api/company-suggestions
apiRouter.get('/company-suggestions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const context = await measurePerformance('company_suggestions.context_read', () =>
      buildUserContext(req.dbUser!.id)
    );
    res.json({ suggestions: context.companySuggestions });
  } catch (error) {
    logger.error('GET /api/company-suggestions failed', { error });
    res.status(500).json({ error: 'Unable to load company suggestions.' });
  }
});

// POST /api/company-suggestions — W7 Strictly grounded to real DB Company IDs
apiRouter.post('/company-suggestions', requireAuth, aiRateLimiter, async (req: AuthRequest, res) => {
  try {
    const useMongo = isMongoProviderActive();
    const context = await measurePerformance('company_suggestions.context_read', () =>
      buildUserContext(req.dbUser!.id)
    );
    const allCompanies = await measurePerformance('company_suggestions.directory_read', async () =>
      useMongo
        ? mongoListCompaniesById()
        : db
            .select()
            .from(companies)
            .orderBy(asc(companies.id))
    );

    if (allCompanies.length === 0) {
      res.status(400).json({ error: 'Company directory is currently empty.' });
      return;
    }

    const targetRole =
      context.latestSkillGap?.targetRole ||
      context.profile?.targetRole ||
      context.latestResume?.content.personal.targetRole ||
      'Software Engineer';

    const skills = Array.from(
      new Set([
        ...(context.profile?.skills ?? []),
        ...(context.latestResume?.content.skills ?? []),
        ...(context.latestSkillGap?.existingSkills ?? []),
      ])
    );

    const prompt = buildCompanySuggestionsPrompt({
      targetRole,
      skills,
      roadmapPercentage: context.activeRoadmap?.progress.percentage ?? 0,
      directoryCompanies: allCompanies.map((c) => ({
        id: c.id,
        name: c.name,
        industry: c.industry,
        location: c.location,
        roles: c.roles,
      })),
    });

    const aiOutput = await measurePerformance('company_suggestions.ai_generation', () =>
      generateStructuredJson({
        systemInstruction: prompt.systemInstruction,
        userPrompt: prompt.userPrompt,
        schema: companySuggestionsAiOutputSchema,
      })
    );

    // Rule 5: Strictly verify every suggested companyId exists in the active DB
    const validIds = new Set(allCompanies.map((c) => c.id));
    const verified = validateCompanySuggestions(aiOutput.suggestions, validIds);

    if (useMongo) {
      await measurePerformance('company_suggestions.persistence_write', () =>
        mongoReplaceCompanySuggestions(req.dbUser!.id, verified)
      );
    } else {
      await measurePerformance('company_suggestions.persistence_write', async () => {
        await db
          .delete(companySuggestions)
          .where(eq(companySuggestions.userId, req.dbUser!.id));

        if (verified.length > 0) {
          await db.insert(companySuggestions).values(
            verified.map((s) => ({
              userId: req.dbUser!.id,
              companyId: s.companyId,
              reason: s.reason,
            }))
          );
        }
      });
    }

    const updatedContext = await measurePerformance('company_suggestions.context_refresh', () =>
      buildUserContext(req.dbUser!.id)
    );
    res.status(201).json({ suggestions: updatedContext.companySuggestions });
  } catch (error) {
    logger.error('POST /api/company-suggestions failed', { error });
    const message = getApiErrorMessage(error, 'Unable to generate company suggestions.');
    res.status(500).json({ error: message });
  }
});

// GET /api/report/pdf — Download authenticated user's complete Career & ATS Report PDF
apiRouter.get('/report/pdf', requireAuth, async (req: AuthRequest, res) => {
  try {
    const context = await buildUserContext(req.dbUser!.id);
    const candidateName =
      context.profile?.fullName ||
      context.latestResume?.content.personal.fullName ||
      req.dbUser!.email.split('@')[0] ||
      'Candidate';

    const pdfBuffer = await renderCareerReportPdf({
      candidateName,
      email: req.dbUser!.email,
      targetRole:
        context.latestSkillGap?.targetRole ||
        context.activeRoadmap?.targetRole ||
        context.profile?.targetRole ||
        'Not specified',
      resumeTitle: context.latestResume?.title || 'No resume uploaded yet',
      atsScore: context.latestAnalysis?.atsScore ?? null,
      analysisReport: context.latestAnalysis?.report ?? null,
      skillGap: context.latestSkillGap
        ? {
            targetRole: context.latestSkillGap.targetRole,
            existingSkills: context.latestSkillGap.existingSkills,
            missingSkills: context.latestSkillGap.missingSkills,
            recommendedSkills: context.latestSkillGap.recommendedSkills,
          }
        : null,
      roadmap: context.activeRoadmap
        ? {
            targetRole: context.activeRoadmap.targetRole,
            percentage: context.activeRoadmap.progress.percentage,
            completedItems: context.activeRoadmap.progress.completedItems,
            inProgressItems: context.activeRoadmap.progress.inProgressItems,
            totalItems: context.activeRoadmap.progress.totalItems,
            items: context.activeRoadmap.items.map((item) => ({
              phaseTitle: item.phaseTitle,
              title: item.title,
              status: item.status,
            })),
          }
        : null,
      matchedCompanies: context.companySuggestions.map((s) => ({
        name: s.company.name,
        industry: s.company.industry,
        location: s.company.location,
        reason: s.reason,
      })),
      scoreHistory: [],
    });

    const safeName = candidateName.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48) || 'Career';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}_Career_Report.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    logger.error('GET /api/report/pdf failed', { error });
    res.status(500).json({ error: 'Unable to generate career report PDF right now.' });
  }
});
