import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { JobInboxPanel } from "./job-inbox-panel";
import {
  APPLICATION_PACK_ANSWERS_HINT,
  APPLICATION_PACK_ANSWERS_LABEL,
  APPLICATION_PACK_CURRENT_ANALYSIS_LABEL,
  APPLICATION_PACK_HINT,
  APPLICATION_PACK_OPEN_LABEL,
  APPLICATION_PACK_PREPARE_LABEL,
  APPLICATION_PACK_ROUTER_HINT,
  APPLICATION_PACK_SELECT_LABEL,
  APPLICATION_PACK_SNAPSHOT_LABEL,
  APPLICATION_PACK_SNAPSHOT_V1_LABEL,
  APPLICATION_PACK_VARIANT_MISMATCH_HINT,
  applicationPackSnapshotLabel,
  formatApplicationPackMatchLine,
  CURRICULUM_ROUTER_COMPARE_LABEL,
  CURRICULUM_ROUTER_SKIP_HINT,
  CURRICULUM_ROUTER_TITLE,
  JOB_DECISION_V2_LINK,
  JOB_DISCOVERY_SOURCE_REMOTEOK,
  JOB_INBOX_OPEN_MANUAL_PREP_LABEL,
  JOB_INBOX_INCOMPLETE_HINT,
  JOB_INBOX_MANUAL_PREP_ATTENTION_HINT,
  JOB_INBOX_MANUAL_PREP_BADGE,
  JOB_INBOX_NEEDS_RESUME,
  JOB_INBOX_STALE_LABEL,
  JOB_INBOX_SUBMIT_LABEL,
  JOB_INBOX_TITLE,
  JOB_MATCH_DECISION_LABELS,
  jobNeedsManualPrepAttention,
  JOB_QUEUE_EMPTY_ACTIVE,
  JOB_QUEUE_FIT_LABEL,
  JOB_QUEUE_IGNORE_LABEL,
  JOB_QUEUE_NEXT_ACTION_LABEL,
  JOB_QUEUE_RESTORE_LABEL,
  JOB_QUEUE_SORT_MATCH,
  JOB_QUEUE_STAGE_LABEL,
  JOB_QUEUE_VIEW_ACTIVE,
  JOB_QUEUE_VIEW_ALL,
  JOB_QUEUE_VIEW_IGNORED,
  MANUAL_APPLICATION_CTA_LISTING_LABEL,
  MANUAL_APPLICATION_DISCLOSURE,
  MANUAL_APPLICATION_PACK_RECORD_HINT,
  jobMatchDecisionTone,
} from "./job-inbox-content";
import {
  addResumeVariant,
  createResumeLibraryFromProfile,
  getDefaultResumeVariant,
  gustavoProfile,
  parseResumeLibrary,
  presentInboxJobAnalysis,
  type ApplyFlowJob,
  type CurriculumRecommendation,
  type ResumeLibrary,
} from "@devflow/applyflow-core";

const WAGMO_FIXTURE_LIB = path.resolve(
  "C:/Users/Xakep/devflow-applyflow-backups/f1-qa-matching-v2-correctness-20261112/profile-library-for-local.json",
);
const WAGMO_FIXTURE_JOBS = path.resolve(
  "C:/Users/Xakep/devflow-applyflow-backups/f1-qa-matching-v2-correctness-20261112/jobs-for-local-match.json",
);
const hasWagmoLocalFixture = fs.existsSync(WAGMO_FIXTURE_LIB) && fs.existsSync(WAGMO_FIXTURE_JOBS);

const stretchJob: ApplyFlowJob = {
  id: "job_stretch",
  title: "Backend Engineer",
  company: "Acme",
  source: "paste",
  status: "reviewing",
  jobContext: { skills: ["React", "Kubernetes"] },
  jobMatch: {
    score: 67,
    decision: "stretch",
    matchedSkills: ["React"],
    missingSkills: ["Kubernetes"],
    evaluatedAt: "2026-08-13T12:00:00.000Z",
    scoringVersion: "v1",
  },
  createdAt: "2026-08-13T12:00:00.000Z",
  updatedAt: "2026-08-13T12:00:00.000Z",
};

const recommendation: CurriculumRecommendation = {
  recommendedVariantId: "rv_product",
  recommendedVariantName: "Product Engineer",
  evaluatedAt: "2026-08-17T15:00:00.000Z",
  scoringVersion: "v1",
  routerVersion: "curriculum-router-v1",
  confidence: "clear",
  scoreDelta: 17,
  runnerUpVariantId: "rv_frontend",
  runnerUpVariantName: "Frontend React/Next.js",
  candidates: [
    {
      variantId: "rv_product",
      variantName: "Product Engineer",
      score: 92,
      decision: "apply",
      matchedSkills: ["Node.js", "PostgreSQL"],
      missingSkills: ["AWS"],
    },
    {
      variantId: "rv_frontend",
      variantName: "Frontend React/Next.js",
      score: 75,
      decision: "stretch",
      matchedSkills: ["React"],
      missingSkills: ["Node.js"],
    },
  ],
};

const routedJob: ApplyFlowJob = {
  ...stretchJob,
  id: "job_routed",
  evaluatedWith: { variantId: "rv_frontend", variantName: "Frontend React/Next.js" },
  curriculumRecommendation: recommendation,
};

const skipRoutedJob: ApplyFlowJob = {
  ...stretchJob,
  id: "job_skip_routed",
  status: "reviewing",
  jobMatch: {
    ...stretchJob.jobMatch,
    score: 33,
    decision: "skip",
    matchedSkills: ["Java"],
    missingSkills: ["Elixir", "Ruby"],
  },
  evaluatedWith: { variantId: "rv_product", variantName: "Product Engineer" },
  curriculumRecommendation: {
    ...recommendation,
    scoreDelta: 33,
    candidates: [
      { ...recommendation.candidates[0]!, score: 33, decision: "skip" },
      { ...recommendation.candidates[1]!, score: 0, decision: "skip" },
    ],
  },
};

const ignoredJob: ApplyFlowJob = {
  ...stretchJob,
  id: "job_ignored",
  status: "ignored",
  title: "Ignored Role",
  jobMatch: {
    ...stretchJob.jobMatch,
    score: 20,
    decision: "skip",
  },
};

const appliedJob: ApplyFlowJob = {
  ...stretchJob,
  id: "job_applied",
  status: "applied",
  title: "Applied Role",
  jobMatch: {
    ...stretchJob.jobMatch,
    score: 95,
    decision: "apply",
  },
};

const remoteOkJob: ApplyFlowJob = {
  ...stretchJob,
  id: "job_ro_1",
  source: "remoteok",
  url: "https://remoteok.com/remote-jobs/1",
  title: "Remote Engineer",
};

const staleJob: ApplyFlowJob = {
  ...stretchJob,
  id: "job_stale",
  evaluatedWith: { variantId: "rv_old", variantName: "Old" },
  jobMatch: {
    ...stretchJob.jobMatch,
    evaluatedAt: "2026-01-01T00:00:00.000Z",
  },
};

function twoVariantLibrary(): ResumeLibrary {
  const seeded = createResumeLibraryFromProfile(gustavoProfile, {
    name: "Product Engineer",
    id: "rv_product",
  });
  const added = addResumeVariant(seeded, {
    profile: gustavoProfile,
    name: "Frontend React/Next.js",
    id: "rv_frontend",
  });
  if (!added.ok) throw new Error(added.error);
  return added.library;
}

const packedJob: ApplyFlowJob = {
  ...routedJob,
  id: "job_packed",
  url: "https://example.com/jobs/backend",
  applicationPack: {
    version: 1,
    packVersion: "application-pack-v1",
    createdAt: "2026-08-18T15:00:00.000Z",
    updatedAt: "2026-08-18T15:00:00.000Z",
    jobId: "job_packed",
    resume: { variantId: "rv_product", variantName: "Product Engineer", recommendedByRouter: true },
    match: {
      score: 92,
      decision: "apply",
      matchedSkills: ["Node.js", "PostgreSQL"],
      missingSkills: ["AWS"],
      scoringVersion: "v1",
    },
    highlights: ["Node.js", "PostgreSQL"],
    gaps: ["AWS"],
    candidateFacts: {
      name: "Gustavo Marques",
      location: "Brazil",
      englishLevel: "Advanced",
      answerBank: { professionalSummary: "I am a Senior Frontend / Full-Stack Software Engineer." },
    },
    checklist: [
      { id: "review-resume", done: false },
      { id: "review-highlights", done: false },
      { id: "review-gaps", done: false },
      { id: "review-answers", done: false },
      { id: "open-job", done: false },
      { id: "mark-applied", done: false },
    ],
  },
};

describe("job-inbox-content", () => {
  it("mapeia decisões para tons distintos", () => {
    expect(jobMatchDecisionTone("apply")).toBe("success");
    expect(jobMatchDecisionTone("stretch")).toBe("warning");
    expect(jobMatchDecisionTone("skip")).toBe("danger");
    expect(jobMatchDecisionTone("needs_info")).toBe("warning");
  });
});

describe("JobInboxPanel", () => {
  it("desativa avaliar vaga sem currículo e não promete um perfil seed", () => {
    const html = renderToStaticMarkup(
      <JobInboxPanel jobs={[]} error={null} matchAvailable={false} onEvaluatePaste={() => undefined} />,
    );
    expect(html).toContain(JOB_INBOX_NEEDS_RESUME);
    expect(html).toContain("disabled");
    expect(html).not.toMatch(/Gustavo/i);
    expect(html).not.toContain("Perfil principal");
  });

  it("mostra o recorte F1 e a decisão da vaga avaliada", () => {
    const html = renderToStaticMarkup(
      <JobInboxPanel
        jobs={[stretchJob]}
        error={null}
        evaluatedWithName="Product Engineer"
        onEvaluatePaste={() => undefined}
      />,
    );
    expect(html).toContain(JOB_INBOX_TITLE);
    expect(html).toContain(JOB_INBOX_SUBMIT_LABEL);
    expect(html).toContain(JOB_MATCH_DECISION_LABELS.stretch);
    expect(html).toContain("67/100");
    expect(html).toContain("Backend Engineer");
    expect(html).toContain(JOB_DECISION_V2_LINK);
    expect(html).toContain("/dashboard/jobs/job_stretch");
    expect(html).toContain("Avaliado com:");
    expect(html).toContain("Product Engineer");
    expect(html).not.toContain(CURRICULUM_ROUTER_TITLE);
    expect(html).not.toContain(CURRICULUM_ROUTER_COMPARE_LABEL);
    expect(html).not.toContain(JOB_INBOX_OPEN_MANUAL_PREP_LABEL);
  });

  it("destaca preparação manual só quando Pack está bloqueado (Stefanini-like)", () => {
    const stefaniniBlocked: ApplyFlowJob = {
      ...stretchJob,
      id: "job_stefanini_like",
      title: "Staff Backend Engineer",
      company: "Stefanini",
      descriptionSnapshot: "NestJS GCP Senioridade",
      jobMatch: {
        ...stretchJob.jobMatch,
        decision: "needs_info",
        unknownSkills: ["GCP", "NestJS"],
      },
      jobContext: {
        skills: ["React", "Kubernetes"],
        officialApplyUrl: "https://example.test/stefanini/apply",
      },
    };
    expect(
      jobNeedsManualPrepAttention(stefaniniBlocked, {
        decision: "needs_info",
        allowPack: false,
      }),
    ).toBe(true);

    const html = renderToStaticMarkup(
      <JobInboxPanel jobs={[stefaniniBlocked]} error={null} onEvaluatePaste={() => undefined} />,
    );
    expect(html).toContain(JOB_INBOX_MANUAL_PREP_BADGE);
    // needs_info already surfaces the incomplete hint (manual prep is named in that copy).
    expect(html).toContain(JOB_INBOX_INCOMPLETE_HINT);
    expect(html).toContain(JOB_INBOX_OPEN_MANUAL_PREP_LABEL);
    expect(html).toContain(`job-inbox-primary-cta-${stefaniniBlocked.id}`);
    expect(html).not.toContain(`>${JOB_DECISION_V2_LINK}<`);
  });

  it("mostra hint de preparação manual quando Pack está bloqueado sem needs_info na inbox", () => {
    const blockedStretch: ApplyFlowJob = {
      ...stretchJob,
      id: "job_pack_blocked_stretch",
      descriptionSnapshot: "Role text",
      jobMatch: {
        ...stretchJob.jobMatch,
        decision: "skip",
        score: 20,
      },
    };
    expect(
      jobNeedsManualPrepAttention(blockedStretch, {
        decision: "skip",
        allowPack: false,
      }),
    ).toBe(true);

    const html = renderToStaticMarkup(
      <JobInboxPanel jobs={[blockedStretch]} error={null} onEvaluatePaste={() => undefined} />,
    );
    expect(html).toContain(JOB_INBOX_MANUAL_PREP_BADGE);
    expect(html).toContain(JOB_INBOX_MANUAL_PREP_ATTENTION_HINT);
    expect(html).toContain(JOB_INBOX_OPEN_MANUAL_PREP_LABEL);
  });

  it("não encaminha para preparação manual quando Pack ainda é elegível apesar de unknownSkills", () => {
    const packEligibleGaps: ApplyFlowJob = {
      ...stretchJob,
      id: "job_pack_eligible_gaps",
      jobMatch: {
        ...stretchJob.jobMatch,
        unknownSkills: ["GCP"],
      },
    };
    expect(
      jobNeedsManualPrepAttention(packEligibleGaps, {
        decision: "stretch",
        allowPack: true,
      }),
    ).toBe(false);

    const html = renderToStaticMarkup(
      <JobInboxPanel jobs={[packEligibleGaps]} error={null} onEvaluatePaste={() => undefined} />,
    );
    expect(html).toContain(JOB_DECISION_V2_LINK);
    expect(html).not.toContain(JOB_INBOX_MANUAL_PREP_BADGE);
    expect(html).not.toContain(JOB_INBOX_OPEN_MANUAL_PREP_LABEL);
  });

  it("não destaca preparação manual com Pack salvo (Wagmo-like) nem em applied", () => {
    const wagmoPacked: ApplyFlowJob = {
      ...stretchJob,
      id: "job_wagmo_packed",
      status: "reviewing",
      jobMatch: {
        ...stretchJob.jobMatch,
        unknownSkills: ["obscure-skill"],
      },
      applicationPack: {
        version: 1,
        packVersion: "application-pack-v1",
        createdAt: "2026-11-13T14:21:00.907Z",
        updatedAt: "2026-11-13T14:21:00.907Z",
        jobId: "job_wagmo_packed",
        resume: { variantId: "rv_1", variantName: "CV ATS", recommendedByRouter: false },
        match: {
          score: 70,
          decision: "apply",
          matchedSkills: ["React"],
          missingSkills: [],
          scoringVersion: "v1",
        },
        highlights: ["React"],
        gaps: [],
        candidateFacts: {},
        checklist: [],
      },
    };
    expect(
      jobNeedsManualPrepAttention(wagmoPacked, {
        decision: "apply",
        allowPack: false,
      }),
    ).toBe(false);
    expect(
      jobNeedsManualPrepAttention(
        { ...wagmoPacked, status: "applied", applicationPack: undefined },
        { decision: "apply", allowPack: false },
      ),
    ).toBe(false);
  });

  it("mostra o Router separado do Job Match quando há 2+ variantes", () => {
    const html = renderToStaticMarkup(
      <JobInboxPanel
        jobs={[routedJob]}
        error={null}
        evaluatedWithName="Frontend React/Next.js"
        onEvaluatePaste={() => undefined}
      />,
    );
    expect(html).toContain(CURRICULUM_ROUTER_TITLE);
    expect(html).toContain("Product Engineer");
    expect(html).toContain("92/100");
    expect(html).toContain("Vantagem: +17 sobre Frontend React/Next.js");
    expect(html).toContain(CURRICULUM_ROUTER_COMPARE_LABEL);
    expect(html).toContain("O currículo padrão não é alterado");
    expect(html).toContain("O score da vaga usa Frontend React/Next.js");
  });

  it("em SKIP prioriza a decisão da vaga e não destaca o currículo recomendado", () => {
    const html = renderToStaticMarkup(
      <JobInboxPanel
        jobs={[skipRoutedJob]}
        error={null}
        evaluatedWithName="Product Engineer"
        onEvaluatePaste={() => undefined}
      />,
    );
    expect(html).toContain(JOB_MATCH_DECISION_LABELS.skip);
    expect(html).not.toContain(CURRICULUM_ROUTER_TITLE);
    expect(html).toContain(CURRICULUM_ROUTER_COMPARE_LABEL);
    expect(html).toContain(CURRICULUM_ROUTER_SKIP_HINT);
  });

  it("mostra Preparar candidatura em APPLY/STRETCH e pré-seleciona o currículo recomendado", () => {
    const html = renderToStaticMarkup(
      <JobInboxPanel
        jobs={[routedJob]}
        error={null}
        evaluatedWithName="Frontend React/Next.js"
        resumeLibrary={twoVariantLibrary()}
        onEvaluatePaste={() => undefined}
        onCreateApplicationPack={() => undefined}
      />,
    );
    expect(html).toContain(APPLICATION_PACK_PREPARE_LABEL);
    expect(html).toContain(APPLICATION_PACK_SELECT_LABEL);
    expect(html).toContain(APPLICATION_PACK_ROUTER_HINT);
    expect(html).toContain('value="rv_product"');
    expect(html).not.toContain(APPLICATION_PACK_OPEN_LABEL);
  });

  it("não mostra o CTA principal em SKIP mesmo com biblioteca e handler", () => {
    const html = renderToStaticMarkup(
      <JobInboxPanel
        jobs={[skipRoutedJob]}
        error={null}
        evaluatedWithName="Product Engineer"
        resumeLibrary={twoVariantLibrary()}
        onEvaluatePaste={() => undefined}
        onCreateApplicationPack={() => undefined}
      />,
    );
    expect(html).toContain(JOB_MATCH_DECISION_LABELS.skip);
    expect(html).not.toContain(APPLICATION_PACK_PREPARE_LABEL);
    expect(html).not.toContain(APPLICATION_PACK_OPEN_LABEL);
  });

  it("depois de criado, abre o Pack histórico sem regenerar", () => {
    const html = renderToStaticMarkup(
      <JobInboxPanel
        jobs={[packedJob]}
        error={null}
        evaluatedWithName="Frontend React/Next.js"
        resumeLibrary={twoVariantLibrary()}
        onEvaluatePaste={() => undefined}
        onCreateApplicationPack={() => undefined}
        onTogglePackChecklist={() => undefined}
        onMarkJobApplied={() => undefined}
      />,
    );
    expect(html).not.toContain(APPLICATION_PACK_PREPARE_LABEL);
    expect(html).toContain(APPLICATION_PACK_OPEN_LABEL);
    expect(html).toContain("Product Engineer");
    // No descriptionSnapshot → V2 unavailable; only snapshot (not job.jobMatch 67).
    expect(html).not.toContain(APPLICATION_PACK_CURRENT_ANALYSIS_LABEL);
    expect(html).toContain(APPLICATION_PACK_SNAPSHOT_V1_LABEL);
    expect(html).toContain(
      formatApplicationPackMatchLine({
        decisionLabel: JOB_MATCH_DECISION_LABELS.apply,
        score: 92,
        variantName: "Product Engineer",
      }),
    );
    expect(html).not.toContain("67/100 · Product Engineer");
    expect(html).toContain("✓ Node.js");
    expect(html).toContain("△ AWS");
    expect(html).toContain(APPLICATION_PACK_HINT);
    expect(html).toContain(APPLICATION_PACK_ANSWERS_LABEL);
    expect(html).toContain(APPLICATION_PACK_ANSWERS_HINT);
    expect(html).not.toContain("respostas geradas");
    expect(html).toContain("https://example.com/jobs/backend");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain(MANUAL_APPLICATION_PACK_RECORD_HINT);
    expect(html).not.toContain("Marcar como aplicada");
    expect(html).not.toContain(`application-pack-mark-applied-${packedJob.id}`);
    expect(html).toContain(`manual-app-open-${packedJob.id}`);
  });

  it("rótulos do snapshot do Pack respeitam scoringVersion ausente vs v1", () => {
    expect(applicationPackSnapshotLabel("v1")).toBe(APPLICATION_PACK_SNAPSHOT_V1_LABEL);
    expect(applicationPackSnapshotLabel(undefined)).toBe(APPLICATION_PACK_SNAPSHOT_LABEL);
    expect(applicationPackSnapshotLabel(null)).toBe(APPLICATION_PACK_SNAPSHOT_LABEL);
    expect(applicationPackSnapshotLabel("")).toBe(APPLICATION_PACK_SNAPSHOT_LABEL);
  });

  it.skipIf(!hasWagmoLocalFixture)(
    "Pack Wagmo (fixture local): score 100 sem diluição; decisão inconclusiva por LLM shipped sem evidência; snapshot V1 27; sem 80 do ingest",
    () => {
      const parsed = parseResumeLibrary(JSON.parse(fs.readFileSync(WAGMO_FIXTURE_LIB, "utf8")));
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      const library = parsed.library;
      const defaultVariant = getDefaultResumeVariant(library);
      const wagmoRaw = (
        JSON.parse(fs.readFileSync(WAGMO_FIXTURE_JOBS, "utf8")) as Array<{
          id: string;
          title?: string;
          company?: string | null;
          descriptionSnapshot?: string;
          url?: string;
        }>
      ).find((job) => job.id === "job_ro_1137572");
      expect(wagmoRaw?.descriptionSnapshot).toBeTruthy();

      const wagmoJob: ApplyFlowJob = {
        id: "job_ro_1137572",
        title: wagmoRaw!.title ?? "Senior Software Engineer LATAM",
        company: wagmoRaw!.company ?? "Wagmo",
        source: "remoteok",
        status: "reviewing",
        url: wagmoRaw!.url,
        descriptionSnapshot: wagmoRaw!.descriptionSnapshot,
        jobContext: {
          skills: [
            "dev",
            "design",
            "react",
            "sys admin",
            "python",
            "django",
            "typescript",
            "senior",
            "medical",
            "engineer",
            "digital nomad",
          ],
        },
        jobMatch: {
          score: 80,
          decision: "apply",
          matchedSkills: ["react", "python", "typescript"],
          missingSkills: [],
          evaluatedAt: "2026-11-11T16:51:21.186Z",
          scoringVersion: "v1",
        },
        applicationPack: {
          version: 1,
          packVersion: "application-pack-v1",
          createdAt: "2026-11-13T14:21:00.907Z",
          updatedAt: "2026-11-13T14:21:00.907Z",
          jobId: "job_ro_1137572",
          resume: {
            variantId: "rv_cv_ats_en_2026",
            variantName: "CV ATS EN 2026",
            recommendedByRouter: false,
          },
          match: {
            score: 27,
            decision: "needs_info",
            matchedSkills: ["react", "python", "typescript"],
            missingSkills: [],
            scoringVersion: "v1",
          },
          highlights: ["react", "python", "typescript"],
          gaps: [],
          candidateFacts: {},
          checklist: [
            { id: "review-resume", done: false },
            { id: "review-highlights", done: false },
            { id: "review-gaps", done: false },
            { id: "review-answers", done: false },
            { id: "open-job", done: false },
            { id: "mark-applied", done: false },
          ],
        },
        createdAt: "2026-11-11T16:51:22.213Z",
        updatedAt: "2026-11-13T14:21:00.907Z",
      };

      const live = presentInboxJobAnalysis(wagmoJob, defaultVariant.profile);
      expect(live).toMatchObject({ source: "v2", decision: "needs_info", score: 100 });

      const html = renderToStaticMarkup(
        <JobInboxPanel
          jobs={[wagmoJob]}
          error={null}
          resumeLibrary={library}
          onEvaluatePaste={() => undefined}
          onTogglePackChecklist={() => undefined}
        />,
      );

      expect(html).toContain(APPLICATION_PACK_CURRENT_ANALYSIS_LABEL);
      expect(html).toContain(APPLICATION_PACK_SNAPSHOT_V1_LABEL);
      expect(html).toContain(
        formatApplicationPackMatchLine({
          decisionLabel: JOB_MATCH_DECISION_LABELS.needs_info,
          score: 100,
          variantName: defaultVariant.name,
        }),
      );
      expect(html).toContain(
        formatApplicationPackMatchLine({
          decisionLabel: JOB_MATCH_DECISION_LABELS.needs_info,
          score: 27,
          variantName: "CV ATS EN 2026",
        }),
      );
      expect(html).not.toContain("APPLY · 80/100");
      expect(html).not.toContain(APPLICATION_PACK_VARIANT_MISMATCH_HINT);
      // Pack candidateFacts empty — no answer bank / PII in this render path.
      expect(html).not.toContain(APPLICATION_PACK_ANSWERS_LABEL);
    },
  );

  it("Pack antigo sem scoringVersion: só Snapshot do Pack; sem análise atual sem V2", () => {
    const legacy = {
      ...packedJob,
      applicationPack: {
        ...packedJob.applicationPack!,
        match: {
          score: 40,
          decision: "needs_info" as const,
          matchedSkills: ["react"],
          missingSkills: [],
          // intentional legacy payload
          scoringVersion: undefined as unknown as "v1",
        },
      },
    };
    // Strip scoringVersion at runtime the way old JSON would arrive.
    delete (legacy.applicationPack!.match as { scoringVersion?: string }).scoringVersion;

    const html = renderToStaticMarkup(
      <JobInboxPanel
        jobs={[legacy]}
        error={null}
        onEvaluatePaste={() => undefined}
        onTogglePackChecklist={() => undefined}
      />,
    );
    expect(html).toContain(APPLICATION_PACK_SNAPSHOT_LABEL);
    expect(html).not.toContain(APPLICATION_PACK_SNAPSHOT_V1_LABEL);
    expect(html).not.toContain(APPLICATION_PACK_CURRENT_ANALYSIS_LABEL);
    expect(html).toContain(
      formatApplicationPackMatchLine({
        decisionLabel: JOB_MATCH_DECISION_LABELS.needs_info,
        score: 40,
        variantName: "Product Engineer",
      }),
    );
  });

  it("variantes diferentes: deixa a divergência explícita e não compara como o mesmo currículo", () => {
    const library = twoVariantLibrary();
    const job: ApplyFlowJob = {
      ...packedJob,
      descriptionSnapshot:
        "Senior Software Engineer. Remote role based in Latin America. React TypeScript Python required.",
      applicationPack: {
        ...packedJob.applicationPack!,
        resume: {
          variantId: "rv_frontend",
          variantName: "Frontend React/Next.js",
          recommendedByRouter: false,
        },
        match: {
          score: 27,
          decision: "needs_info",
          matchedSkills: ["react"],
          missingSkills: [],
          scoringVersion: "v1",
        },
      },
    };
    const html = renderToStaticMarkup(
      <JobInboxPanel
        jobs={[job]}
        error={null}
        resumeLibrary={library}
        onEvaluatePaste={() => undefined}
        onTogglePackChecklist={() => undefined}
      />,
    );
    expect(html).toContain(APPLICATION_PACK_CURRENT_ANALYSIS_LABEL);
    expect(html).toContain(APPLICATION_PACK_SNAPSHOT_V1_LABEL);
    expect(html).toContain(APPLICATION_PACK_VARIANT_MISMATCH_HINT);
    expect(html).toContain("Product Engineer");
    expect(html).toContain("Frontend React/Next.js");
  });
});

describe("JobInboxPanel opportunity queue", () => {
  const mixed = [stretchJob, ignoredJob, appliedJob, skipRoutedJob, remoteOkJob];

  it("defaults to active queue with counts and hides ignored/applied", () => {
    const html = renderToStaticMarkup(
      <JobInboxPanel jobs={mixed} error={null} onEvaluatePaste={() => undefined} />,
    );
    expect(html).toContain(`${JOB_QUEUE_VIEW_ACTIVE} (3)`);
    expect(html).toContain(`${JOB_QUEUE_VIEW_ALL} (5)`);
    expect(html).toContain(`${JOB_QUEUE_VIEW_IGNORED} (1)`);
    expect(html).toContain(JOB_QUEUE_SORT_MATCH);
    expect(html).toContain("Backend Engineer");
    expect(html).toContain("Remote Engineer");
    expect(html).not.toContain("Ignored Role");
    expect(html).not.toContain("Applied Role");
    expect(html).not.toContain(JOB_QUEUE_EMPTY_ACTIVE);
  });

  it("shows ignore action on active cards", () => {
    const html = renderToStaticMarkup(
      <JobInboxPanel
        jobs={[stretchJob]}
        error={null}
        onEvaluatePaste={() => undefined}
        onIgnoreJob={() => undefined}
        onRestoreJob={() => undefined}
      />,
    );
    expect(html).toContain(JOB_QUEUE_IGNORE_LABEL);
    expect(html).toContain(`job-queue-ignore-${stretchJob.id}`);
    expect(html).not.toContain(JOB_QUEUE_RESTORE_LABEL);
  });

  it("preserves Remote OK attribution on active queue cards", () => {
    const html = renderToStaticMarkup(
      <JobInboxPanel jobs={[remoteOkJob]} error={null} onEvaluatePaste={() => undefined} />,
    );
    expect(html).toContain(JOB_DISCOVERY_SOURCE_REMOTEOK);
    expect(html).toContain('data-testid="remoteok-saved-attribution"');
    expect(html).toContain("https://remoteok.com/remote-jobs/1");
    expect(html).not.toContain("nofollow");
  });

  it("shows F1 manual application disclosure and listing CTA for reviewing jobs with URL", () => {
    const html = renderToStaticMarkup(
      <JobInboxPanel
        jobs={[remoteOkJob]}
        error={null}
        onEvaluatePaste={() => undefined}
        onMarkJobApplied={() => undefined}
      />,
    );
    expect(html).toContain(MANUAL_APPLICATION_DISCLOSURE);
    expect(html).toContain(MANUAL_APPLICATION_CTA_LISTING_LABEL);
    expect(html).toContain(`manual-app-open-${remoteOkJob.id}`);
    expect(html).not.toContain(`manual-app-confirm-${remoteOkJob.id}`);
  });

  it("preserves ignore and restore actions alongside F1 CTA", () => {
    const html = renderToStaticMarkup(
      <JobInboxPanel
        jobs={[remoteOkJob]}
        error={null}
        onEvaluatePaste={() => undefined}
        onIgnoreJob={() => undefined}
        onRestoreJob={() => undefined}
        onMarkJobApplied={() => undefined}
      />,
    );
    expect(html).toContain(JOB_QUEUE_IGNORE_LABEL);
    expect(html).toContain(`job-queue-ignore-${remoteOkJob.id}`);
    expect(html).toContain(MANUAL_APPLICATION_CTA_LISTING_LABEL);
  });

  it("keeps stale badge when match is outdated", () => {
    const library = twoVariantLibrary();
    const html = renderToStaticMarkup(
      <JobInboxPanel
        jobs={[staleJob]}
        error={null}
        resumeLibrary={library}
        onEvaluatePaste={() => undefined}
        onReevaluateJob={() => undefined}
      />,
    );
    expect(html).toContain(JOB_INBOX_STALE_LABEL);
  });

  it("keeps skip recommendation visible while status is reviewing", () => {
    const html = renderToStaticMarkup(
      <JobInboxPanel
        jobs={[skipRoutedJob]}
        error={null}
        onEvaluatePaste={() => undefined}
        onIgnoreJob={() => undefined}
      />,
    );
    expect(html).toContain(JOB_MATCH_DECISION_LABELS.skip);
    expect(html).toContain("Revisando");
    expect(html).toContain(JOB_QUEUE_IGNORE_LABEL);
  });

  it("queue focus prioritizes title, stage, fit, and next action without networking noise", () => {
    const html = renderToStaticMarkup(
      <JobInboxPanel
        focus="queue"
        jobs={[stretchJob]}
        error={null}
        onEvaluatePaste={() => undefined}
        onIgnoreJob={() => undefined}
      />,
    );
    expect(html).toContain(stretchJob.title);
    expect(html).toContain(JOB_QUEUE_STAGE_LABEL);
    expect(html).toContain(JOB_QUEUE_FIT_LABEL);
    expect(html).toContain(JOB_QUEUE_NEXT_ACTION_LABEL);
    expect(html).toContain(JOB_DECISION_V2_LINK);
    expect(html).not.toContain("Networking:");
    expect(html).not.toContain(MANUAL_APPLICATION_CTA_LISTING_LABEL);
  });
});
