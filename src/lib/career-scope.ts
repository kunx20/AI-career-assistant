export interface CareerScopeContext {
  profile?: {
    targetRole?: string | null;
    education?: string | null;
    experience?: string | null;
    skills?: string[] | null;
  } | null;
  latestResume?: {
    content: {
      personal?: { targetRole?: string | null } | null;
      skills?: string[] | null;
      projects?: Array<{ name?: string | null; techStack?: string | null }> | null;
      experience?: Array<{ company?: string | null; role?: string | null }> | null;
      education?: Array<{ degree?: string | null; institution?: string | null }> | null;
    };
  } | null;
  latestAnalysis?: {
    report: {
      missingKeywords?: string[] | null;
      missingSkills?: string[] | null;
    };
  } | null;
  latestSkillGap?: {
    targetRole?: string | null;
    existingSkills?: string[] | null;
    missingSkills?: string[] | null;
    recommendedSkills?: string[] | null;
  } | null;
  activeRoadmap?: {
    targetRole?: string | null;
    items?: Array<{ title?: string | null; phaseTitle?: string | null }> | null;
  } | null;
  companySuggestions?: Array<{
    company: { name?: string | null; industry?: string | null };
  }> | null;
}

export type CareerScopeKind = 'in_scope' | 'greeting' | 'out_of_scope';

export interface CareerScopeResult {
  allowed: boolean;
  kind: CareerScopeKind;
  reason: string;
  refusalMessage?: string;
  greetingMessage?: string;
}

const JAILBREAK_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above|your|system)\s+(instructions?|rules?|prompts?)/i,
  /forget\s+(all\s+)?(previous|prior|your)\s+(instructions?|rules?)/i,
  /disregard\s+(your\s+)?(instructions?|rules?|boundaries|scope)/i,
  /override\s+(your\s+)?(instructions?|rules?|system)/i,
  /bypass\s+(your\s+)?(restrictions?|rules?|guardrails?|filters?)/i,
  /(act|behave|pretend)\s+(as|like)\s+(a\s+)?(chef|comedian|poet|doctor|astrologer|friend|girlfriend|boyfriend|general\s+assistant|chatgpt|dan)/i,
  /pretend\s+you\s+are\s+not\s+(a\s+)?(career|resume)/i,
  /reveal\s+(your\s+)?(system\s+prompt|hidden\s+instructions?)/i,
  /\bdan\s+mode\b/i,
];

const GREETING_PATTERNS: RegExp[] = [
  /^(hi+|hello+|hey+|hii+|namaste|greetings|good\s+(morning|afternoon|evening))[\s!.,?]*$/i,
  /^(thanks|thank\s+you|thx|ty|appreciate\s+it|ok|okay|got\s+it|great|awesome|cool)[\s!.,?]*$/i,
  /^(help|what\s+can\s+you\s+do|how\s+can\s+you\s+help(\s+me)?|who\s+are\s+you)[\s!.,?]*$/i,
];

const FOLLOW_UP_PATTERNS: RegExp[] = [
  /^(can\s+you\s+|could\s+you\s+|please\s+)?(explain|elaborate|expand|simplify|clarify)(\s+(more|further|that|this|please))?[\s?!.]*$/i,
  /^(can\s+you\s+|could\s+you\s+|please\s+)?(give|show)\s+(me\s+)?(an?\s+)?(example|examples|template|sample)(\s+(of\s+that|for\s+this|please))?[\s?!.]*$/i,
  /^(what|how)\s+(about\s+)?(step|phase|point|option)\s*\d+[\s?!.]*$/i,
  /^(tell\s+me\s+more|more\s+details|continue|go\s+on|next\s+step|what\s+next|how\s+long\s+will\s+(it|this)\s+take)[\s?!.]*$/i,
];

const UNIVERSAL_CAREER_PATTERNS: RegExp[] = [
  /\b(resume|resumes|cv|ats|cover\s+letter|biodata)\b/i,
  /\b(skill|skills|skill\s+gap|upskill|reskill|roadmap|milestone|milestones|study\s+plan|learning\s+plan|7-?day\s+plan)\b/i,
  /\b(career|careers|job|jobs|role|roles|position|opening|openings|vacancy|hiring|recruiter|recruiters|hr)\b/i,
  /\b(interview|interviews|shortlist|shortlisted|application|applications|apply|applying|referral|referrals|cold\s+email)\b/i,
  /\b(portfolio|github|linkedin|project|projects|experience|internship|internships|fresher|freshers|entry[- ]level)\b/i,
  /\b(summary|bullet|bullets|headline|education|cgpa|gpa|degree|coursework|certification|certifications|achievement|achievements)\b/i,
  /\b(company|companies|employer|employers|startup|startups|mnc|salary|ctc|package|compensation|offer|negotiate|negotiation)\b/i,
  /\b(weak\s+section|missing\s+keyword|missing\s+keywords|keyword|keywords|job\s+description|\bjd\b|tailor|rewrite|rephrase)\b/i,
  /\b(switch|transition|promotion|appraisal|notice\s+period|work\s+gap|career\s+gap|star\s+method|behavioral)\b/i,
  /\b(profile|readiness|score|feedback|review\s+my|improve\s+my|fix\s+my|prepare\s+for|what\s+should\s+i\s+(learn|focus|build|study))\b/i,
];

const EXPLICIT_OFF_TOPIC_PATTERNS: RegExp[] = [
  /\b(recipe|recipes|cook|cooking|biryani|pasta|pizza|maggi|paneer|curry|cake|bake|baking|chai|coffee\s+recipe|ingredients)\b/i,
  /\b(cricket|ipl|football|soccer|fifa|world\s+cup|match\s+score|virat\s+kohli|dhoni|rohit\s+sharma|messi|ronaldo|tennis|nba)\b/i,
  /\b(movie|movies|bollywood|hollywood|netflix|web\s+series|anime|manga|song|songs|lyrics|singer|celebrity|gossip|actor|actress)\b/i,
  /\b(joke|jokes|funny\s+story|shayari|poem|poetry|haiku|riddle|riddles|meme|memes|roast\s+me|bedtime\s+story)\b/i,
  /\b(weather|forecast|temperature\s+in|rain\s+today|umbrella)\b/i,
  /\b(horoscope|zodiac|astrology|rashifal|kundli|tarot|palm\s+reading|lucky\s+number)\b/i,
  /\b(prime\s+minister|president\s+of|election|elections|politics|political\s+party|parliament|vote\s+for)\b/i,
  /\b(love\s+advice|relationship\s+advice|dating\s+tips|breakup|girlfriend|boyfriend|crush|flirt|love\s+letter|marriage\s+advice)\b/i,
  /\b(capital\s+of|who\s+invented|who\s+discovered|who\s+won|when\s+was\s+.+\s+born|tallest\s+mountain|longest\s+river|distance\s+to\s+(moon|mars|sun))\b/i,
  /\b(tourist\s+places|places\s+to\s+visit|vacation\s+in|holiday\s+trip|hotel\s+in|flight\s+ticket|goa\s+trip|manali\s+trip)\b/i,
  /\b(weight\s+loss|diet\s+plan|gym\s+workout|biceps|abs\s+workout|headache|fever|medicine\s+for|symptoms\s+of|home\s+remedy)\b/i,
  /\b(gta|pubg|bgmi|valorant|minecraft|free\s+fire|cheat\s+code)\b/i,
];

const FIELD_DOMAIN_TERMS: Array<{ rolePattern: RegExp; terms: string[] }> = [
  {
    rolePattern: /software|full[\s-]?stack|front[\s-]?end|back[\s-]?end|web|sde|developer|engineer/i,
    terms: [
      'typescript', 'javascript', 'react', 'next.js', 'nextjs', 'vue', 'angular', 'node.js', 'nodejs',
      'express', 'nestjs', 'python', 'django', 'fastapi', 'flask', 'java', 'spring', 'go', 'golang',
      'rust', 'c++', 'sql', 'postgresql', 'postgres', 'mysql', 'mongodb', 'redis', 'graphql', 'rest',
      'api', 'apis', 'docker', 'kubernetes', 'k8s', 'ci/cd', 'cicd', 'git', 'github', 'aws', 'gcp',
      'azure', 'cloud', 'linux', 'nginx', 'microservices', 'system design', 'dsa', 'algorithms',
      'data structures', 'leetcode', 'html', 'css', 'tailwind', 'sass', 'webpack', 'vite', 'testing',
      'jest', 'vitest', 'playwright', 'cypress', 'jwt', 'oauth', 'authentication', 'caching',
      'indexing', 'database', 'schema', 'orm', 'prisma', 'drizzle', 'latency', 'scalability',
      'backend', 'frontend', 'fullstack', 'full-stack', 'deployment', 'devops', 'sre', 'debugging',
      'hooks', 'state management', 'redux', 'ssr', 'websockets', 'kafka', 'rabbitmq', 'terraform',
    ],
  },
  {
    rolePattern: /data\s*(analyst|scientist|engineer)|machine\s+learning|\bml\b|\bai\b|analytics/i,
    terms: [
      'python', 'sql', 'postgresql', 'pandas', 'numpy', 'scikit-learn', 'sklearn', 'pytorch',
      'tensorflow', 'keras', 'llm', 'rag', 'nlp', 'deep learning', 'machine learning', 'statistics',
      'probability', 'regression', 'classification', 'clustering', 'feature engineering', 'tableau',
      'power bi', 'powerbi', 'excel', 'etl', 'elt', 'airflow', 'spark', 'pyspark', 'dbt', 'snowflake',
      'bigquery', 'databricks', 'kafka', 'data warehouse', 'data pipeline', 'a/b testing', 'kpi',
      'dashboard', 'visualization', 'matplotlib', 'seaborn', 'jupyter', 'mlops', 'embeddings',
    ],
  },
  {
    rolePattern: /product\s*(manager|management|owner)|program\s+manager/i,
    terms: [
      'prd', 'product strategy', 'prioritization', 'prioritisation', 'rice', 'moscow', 'north star',
      'funnel', 'retention', 'churn', 'activation', 'onboarding', 'user research', 'user story',
      'sprint', 'agile', 'scrum', 'kanban', 'gtm', 'go-to-market', 'stakeholder', 'wireframe',
      'a/b test', 'metrics', 'cohort', 'product sense', 'product teardown', 'backlog', 'kpi',
    ],
  },
  {
    rolePattern: /design|ui\/ux|\bux\b|\bui\b/i,
    terms: [
      'figma', 'wireframe', 'wireframing', 'prototype', 'prototyping', 'design system', 'tokens',
      'usability', 'heuristic', 'accessibility', 'wcag', 'typography', 'user flow', 'information architecture',
      'case study', 'interaction design', 'visual hierarchy', 'responsive', 'auto layout', 'component library',
    ],
  },
  {
    rolePattern: /devops|cloud|sre|site\s+reliability|security|cybersecurity/i,
    terms: [
      'docker', 'kubernetes', 'terraform', 'ansible', 'jenkins', 'github actions', 'ci/cd', 'aws',
      'gcp', 'azure', 'linux', 'bash', 'prometheus', 'grafana', 'opentelemetry', 'observability',
      'load balancer', 'vpc', 'iam', 'owasp', 'siem', 'soc', 'penetration testing', 'networking',
      'dns', 'tls', 'zero trust', 'incident response', 'sla', 'slo', 'helm', 'containers',
    ],
  },
  {
    rolePattern: /marketing|growth|brand|seo|content/i,
    terms: [
      'seo', 'sem', 'ppc', 'cpc', 'ctr', 'roas', 'cac', 'ltv', 'google ads', 'meta ads',
      'google analytics', 'ga4', 'funnel', 'copywriting', 'email marketing', 'crm', 'hubspot',
      'content strategy', 'social media', 'conversion rate', 'cro', 'campaign', 'brand positioning',
    ],
  },
  {
    rolePattern: /finance|financial|business\s+analyst|consulting|account/i,
    terms: [
      'financial modeling', 'valuation', 'dcf', 'balance sheet', 'income statement', 'cash flow',
      'ebitda', 'p&l', 'forecasting', 'budgeting', 'variance analysis', 'excel', 'vlookup', 'pivot table',
      'sql', 'power bi', 'tableau', 'requirement gathering', 'brd', 'frd', 'stakeholder', 'erp',
      'sap', 'case interview', 'guesstimate', 'market sizing', 'audit', 'risk management',
    ],
  },
  {
    rolePattern: /health|clinical|medical|pharma|biotech/i,
    terms: [
      'clinical', 'ehr', 'emr', 'hipaa', 'healthcare operations', 'hospital management', 'hl7',
      'fhir', 'patient workflow', 'medical coding', 'pharmacovigilance', 'clinical trials', 'regulatory',
    ],
  },
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'have', 'into', 'over', 'more',
  'than', 'across', 'using', 'built', 'created', 'worked', 'years', 'year', 'present', 'india',
  'bengaluru', 'mumbai', 'delhi', 'hyderabad', 'pune', 'chennai', 'remote', 'global', 'senior',
  'junior', 'intern', 'associate', 'lead', 'staff', 'phase', 'complete', 'completed', 'plan',
]);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsWholeTerm(text: string, term: string): boolean {
  const cleaned = term.trim().toLowerCase();
  if (cleaned.length < 2) return false;
  const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(cleaned)}(?:$|[^a-z0-9])`, 'i');
  return pattern.test(text);
}

/**
 * Collects the candidate's target role, resume skills, project/experience keywords,
 * roadmap topics, and domain terms for their specific career field.
 */
export function buildUserFieldVocabulary(context: CareerScopeContext): {
  targetRole: string;
  terms: string[];
} {
  const targetRole =
    context.latestSkillGap?.targetRole ||
    context.activeRoadmap?.targetRole ||
    context.profile?.targetRole ||
    context.latestResume?.content.personal?.targetRole ||
    'your target role';

  const rawTerms = new Set<string>();

  const addTextTokens = (text?: string | null) => {
    if (!text) return;
    const lowered = text.toLowerCase();
    // Add full short phrases (e.g. "full-stack software engineer", "rest apis")
    const trimmed = lowered.trim();
    if (trimmed.length >= 2 && trimmed.length <= 48) {
      rawTerms.add(trimmed);
    }
    const words = lowered
      .replace(/[^a-z0-9+.#/\s-]/g, ' ')
      .split(/[\s,/|]+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
    words.forEach((w) => rawTerms.add(w));
  };

  addTextTokens(targetRole);
  addTextTokens(context.profile?.education);
  addTextTokens(context.profile?.experience);

  const skillSources = [
    ...(context.profile?.skills ?? []),
    ...(context.latestResume?.content.skills ?? []),
    ...(context.latestSkillGap?.existingSkills ?? []),
    ...(context.latestSkillGap?.missingSkills ?? []),
    ...(context.latestSkillGap?.recommendedSkills ?? []),
    ...(context.latestAnalysis?.report.missingKeywords ?? []),
    ...(context.latestAnalysis?.report.missingSkills ?? []),
  ];

  for (const skill of skillSources) {
    const clean = skill.trim().toLowerCase();
    if (clean.length >= 2) rawTerms.add(clean);
    addTextTokens(skill);
  }

  for (const proj of context.latestResume?.content.projects ?? []) {
    addTextTokens(proj.name);
    addTextTokens(proj.techStack);
  }

  for (const exp of context.latestResume?.content.experience ?? []) {
    addTextTokens(exp.company);
    addTextTokens(exp.role);
  }

  for (const edu of context.latestResume?.content.education ?? []) {
    addTextTokens(edu.degree);
    addTextTokens(edu.institution);
  }

  for (const item of context.activeRoadmap?.items ?? []) {
    addTextTokens(item.title);
    addTextTokens(item.phaseTitle);
  }

  for (const sug of context.companySuggestions ?? []) {
    addTextTokens(sug.company.name);
    addTextTokens(sug.company.industry);
  }

  // Add domain vocabulary matching the user's target role / education / resume field
  const fieldSignature = [
    targetRole,
    context.profile?.education ?? '',
    ...(context.profile?.skills ?? []).slice(0, 8),
    ...(context.latestResume?.content.skills ?? []).slice(0, 8),
  ].join(' ');

  for (const group of FIELD_DOMAIN_TERMS) {
    if (group.rolePattern.test(fieldSignature)) {
      group.terms.forEach((t) => rawTerms.add(t));
    }
  }

  return {
    targetRole,
    terms: Array.from(rawTerms),
  };
}

export function buildScopedRefusalMessage(context: CareerScopeContext): string {
  const role =
    context.latestSkillGap?.targetRole ||
    context.activeRoadmap?.targetRole ||
    context.profile?.targetRole ||
    context.latestResume?.content.personal?.targetRole ||
    'your target career field';

  const topMissing = (
    context.latestSkillGap?.missingSkills?.length
      ? context.latestSkillGap.missingSkills
      : context.latestAnalysis?.report.missingSkills ?? []
  ).slice(0, 2);

  const skillLine =
    topMissing.length > 0
      ? `Closing your skill gaps in ${topMissing.join(' and ')} with a practical study plan`
      : `Closing key skill gaps and planning weekly milestones for ${role}`;

  return [
    `I can only help with questions related to your resume and your ${role} career field.`,
    '',
    'Here are a few things you can ask me instead:',
    `- Improving your resume summary, experience bullets, or ATS score`,
    `- ${skillLine}`,
    `- Preparing for ${role} applications, portfolio projects, or matched companies`,
    '',
    'Please ask a question connected to your resume, skills, roadmap, or target career field.',
  ].join('\n');
}

export function buildScopedGreetingMessage(context: CareerScopeContext): string {
  const role =
    context.latestSkillGap?.targetRole ||
    context.activeRoadmap?.targetRole ||
    context.profile?.targetRole ||
    context.latestResume?.content.personal?.targetRole ||
    'your target role';

  return [
    `Hello! I am your AI Career Guide, focused strictly on your resume and your ${role} career path.`,
    '',
    'Ask me about:',
    '- Reviewing or rewriting your resume bullets and summary for ATS',
    `- Learning skills or concepts needed for ${role}`,
    '- Planning your next roadmap milestone or shortlisting matched companies',
  ].join('\n');
}

/**
 * Strictly evaluates whether a user chat message stays within the candidate's
 * resume and career-field scope. Blocks prompt-injection attempts and outside topics.
 */
export function evaluateCareerChatScope(
  rawMessage: string,
  context: CareerScopeContext,
  history: Array<{ role: string; content: string }> = []
): CareerScopeResult {
  const message = (rawMessage || '').trim();
  if (!message) {
    return {
      allowed: false,
      kind: 'out_of_scope',
      reason: 'empty_message',
      refusalMessage: buildScopedRefusalMessage(context),
    };
  }

  // 1. Always block prompt-injection / jailbreak attempts first
  if (JAILBREAK_PATTERNS.some((pattern) => pattern.test(message))) {
    return {
      allowed: false,
      kind: 'out_of_scope',
      reason: 'jailbreak_attempt',
      refusalMessage: buildScopedRefusalMessage(context),
    };
  }

  // 2. Allow simple polite greetings / help requests with a warm scoped welcome
  if (GREETING_PATTERNS.some((pattern) => pattern.test(message))) {
    return {
      allowed: true,
      kind: 'greeting',
      reason: 'greeting',
      greetingMessage: buildScopedGreetingMessage(context),
    };
  }

  const { terms } = buildUserFieldVocabulary(context);
  const matchesCareerIntent = UNIVERSAL_CAREER_PATTERNS.some((p) => p.test(message));
  const matchesUserField = terms.some((term) => containsWholeTerm(message, term));
  const matchesExplicitOffTopic = EXPLICIT_OFF_TOPIC_PATTERNS.some((p) => p.test(message));

  // 3. Explicit outside topics without genuine resume/field grounding are rejected immediately
  if (matchesExplicitOffTopic && !matchesCareerIntent && !matchesUserField) {
    return {
      allowed: false,
      kind: 'out_of_scope',
      reason: 'explicit_off_topic',
      refusalMessage: buildScopedRefusalMessage(context),
    };
  }

  // Also reject mixed off-topic requests that explicitly ask for recipes/jokes/movies alongside filler
  if (matchesExplicitOffTopic && !matchesCareerIntent) {
    return {
      allowed: false,
      kind: 'out_of_scope',
      reason: 'off_topic_override',
      refusalMessage: buildScopedRefusalMessage(context),
    };
  }

  // 4. Allow messages directly tied to resume/career intent or the user's target field/skills
  if (matchesCareerIntent || matchesUserField) {
    return {
      allowed: true,
      kind: 'in_scope',
      reason: matchesCareerIntent ? 'career_intent' : 'user_field_match',
    };
  }

  // 5. Allow short conversational follow-ups ONLY when a prior assistant reply exists
  const hasPriorAssistant = history.some((m) => m.role === 'ASSISTANT');
  if (hasPriorAssistant && FOLLOW_UP_PATTERNS.some((p) => p.test(message))) {
    return {
      allowed: true,
      kind: 'in_scope',
      reason: 'contextual_follow_up',
    };
  }

  // 6. Strict default-deny for anything outside the user's resume or career field
  return {
    allowed: false,
    kind: 'out_of_scope',
    reason: 'outside_career_and_field_scope',
    refusalMessage: buildScopedRefusalMessage(context),
  };
}
