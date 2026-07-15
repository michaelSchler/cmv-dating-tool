/**
 * Reference data for the CMV congenital-infection dating tool.
 *
 * Transcribed from "אלגוריתם 2025 ערוך על ידי.docx" (chapters 3, 4, 6, 7).
 * This file holds ONLY constants — no logic. See algorithm.js for the logic
 * that consumes these values, per the architecture doc's separation of
 * layers (medical constants must be editable without touching algorithm code).
 *
 * DRAFT markers below are not this build's invention — they transcribe the
 * source document's own open questions (explicitly addressed "to Dafna /
 * Prof. Weiss" in the docx). Anything marked DRAFT must be reviewed before
 * clinical use.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ReferenceData = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // -----------------------------------------------------------------------
  // Input field option lists (chapter 1)
  // -----------------------------------------------------------------------
  const OPTIONS = {
    IgM: ['Positive', 'Negative', 'Borderline'],
    IgG: ['Positive', 'Negative'],
    Avidity: ['NotDrawn', 'Low', 'Borderline', 'High'],
    Vidas: ['Positive', 'Negative', 'NotDone'],
    PrePregnancyStatus: ['Positive', 'Negative', 'Unknown']
  };

  // -----------------------------------------------------------------------
  // Chapter 4: Avidity -> weeks-since-infection dating windows
  // (used when no anchor test is available)
  // -----------------------------------------------------------------------
  const AVIDITY_DATING_WINDOWS = {
    Low: { minWeeksAgo: 0, maxWeeksAgo: 8 },
    Borderline: { minWeeksAgo: 8, maxWeeksAgo: 16 },
    High: { minWeeksAgo: 16, maxWeeksAgo: null } // null = unbounded ("more than 16 weeks")
  };

  // Numeric Avidity % cutoffs per lab kit — NOT YET DEFINED.
  // The source doc explicitly defers this ("תלוי קיט... נגדיר בהמשך" — kit-
  // dependent, to be defined later). The tool uses categorical Avidity input
  // only, per architecture doc decision (2026-07-15). Kept here so a future
  // per-kit calibration table has an obvious home.
  const AVIDITY_KIT_THRESHOLDS = {
    // DRAFT — empty until Prof. Weiss defines per-kit numeric cutoffs.
    // Example shape once defined:
    // "Liaison-XL": { lowMax: 20, borderlineMax: 40 }
  };

  // -----------------------------------------------------------------------
  // Chapters 3 + 6: Dating clusters A-H
  // Week ranges are relative to LMP (week 0); negative = before LMP.
  // Chapter 3's table is explicitly marked "needs validation" in the source
  // doc, so week boundaries below are taken from Chapter 6 wherever it gives
  // concrete numbers (more implementable), with Chapter 3 filling in
  // risk %/clinical meaning where available.
  // -----------------------------------------------------------------------
  const CLUSTERS = {
    A: {
      code: 'A',
      label: 'More than 3 months before LMP',
      weekRangeRelLMP: { min: -Infinity, max: -13 },
      transmissionRisk: 'Negligible',
      clinicalMeaning: 'Safe to conceive / continue pregnancy',
      draft: false
    },
    B: {
      code: 'B',
      label: '8 weeks to 3 months before LMP',
      weekRangeRelLMP: { min: -13, max: -8 },
      transmissionRisk: 'Negligible',
      clinicalMeaning: 'Safe to conceive / continue pregnancy',
      notes: 'Based on a cohort with 0/97 transmissions when infection occurred >8 weeks before LMP.',
      draft: false
    },
    C: {
      code: 'C',
      label: '4-8 weeks before LMP',
      weekRangeRelLMP: { min: -8, max: -4 },
      transmissionRisk: 'Unknown',
      clinicalMeaning: 'DRAFT — not explicitly stated in the source paper',
      draft: true
    },
    D: {
      code: 'D',
      label: 'Peri-conception (4 weeks before LMP to 3 weeks after)',
      weekRangeRelLMP: { min: -4, max: 3 },
      transmissionRisk: '5-20%',
      clinicalMeaning: 'DRAFT — flagged as an open question ("safe?") in the source doc',
      draft: true
    },
    E: {
      code: 'E',
      label: 'First trimester',
      weekRangeRelLMP: { min: 3, max: 13 },
      transmissionRisk: '30%',
      clinicalMeaning: '15-20% risk of future morbidity (mainly sensorineural hearing loss)',
      draft: false
    },
    F: {
      code: 'F',
      label: 'Second trimester (weeks 14-20)',
      weekRangeRelLMP: { min: 14, max: 20 },
      transmissionRisk: '40%',
      clinicalMeaning: 'DRAFT — risk of future morbidity decreases significantly vs. first trimester; exact figure not stated in source paper',
      notes: 'Week range (14-20) taken from Chapter 6’s management table — narrower than the standard second-trimester definition (14-27 weeks).',
      draft: true
    },
    G: {
      code: 'G',
      label: 'From week 21 onward',
      weekRangeRelLMP: { min: 21, max: Infinity },
      transmissionRisk: '60%',
      clinicalMeaning: 'Negligible risk of future morbidity',
      notes: 'Labelled "third trimester" in the source doc’s risk table, but Chapter 6 defines it operationally as week 21 onward (not the standard week-28+ definition). Kept as in the source.',
      draft: false
    },
    H: {
      code: 'H',
      label: 'Cannot be dated',
      weekRangeRelLMP: null,
      transmissionRisk: '--',
      clinicalMeaning: 'Present the range of possible windows to the clinician',
      draft: false
    }
  };

  // -----------------------------------------------------------------------
  // Chapter 6: management recommendations by cluster
  // -----------------------------------------------------------------------
  const CLUSTER_MANAGEMENT = {
    A: {
      antiviral: 'Not indicated.',
      amniocentesis: 'Not indicated.',
      imaging: 'Routine ultrasound follow-up.'
    },
    B: {
      antiviral: 'Not indicated.',
      amniocentesis: 'Not indicated.',
      imaging: 'Routine ultrasound follow-up.'
    },
    C: {
      antiviral: 'No formal indication.',
      amniocentesis: 'Possible, around weeks 17-20.',
      imaging: 'Targeted scan, plus ultrasound every 4 weeks if amniocentesis is positive or was not performed.'
    },
    D: {
      antiviral: 'Consider Valacyclovir 8 g/day in 2-4 divided doses, until amniocentesis (weeks 17-21) or until week 21 if amniocentesis is not performed.',
      amniocentesis: 'Preferably weeks 17-21.',
      imaging: 'If amniocentesis positive: ultrasound every 4 weeks plus fetal brain MRI at 32-34 weeks. If negative: a single targeted scan at 30-32 weeks.'
    },
    E: {
      antiviral: 'Consider Valacyclovir 8 g/day in 2-4 divided doses, until amniocentesis (weeks 17-21) or until week 21 if amniocentesis is not performed.',
      amniocentesis: 'Preferably weeks 17-21.',
      imaging: 'If amniocentesis positive: ultrasound every 4 weeks plus fetal brain MRI at 32-34 weeks. If negative: a single targeted scan at 30-32 weeks.'
    },
    F: {
      antiviral: 'Only if infection occurred before week 16; not indicated afterward.',
      amniocentesis: 'From week 21 onward, and at least 7 weeks after the estimated infection date.',
      imaging: 'If infection occurred after week 16, ultrasound follow-up alone may be sufficient.'
    },
    G: {
      antiviral: 'Not recommended.',
      amniocentesis: 'Per clinical judgement.',
      imaging: 'Standard ultrasound follow-up.'
    },
    H: {
      antiviral: 'Clinical judgement required.',
      amniocentesis: 'Clinical judgement required.',
      imaging: 'Clinical judgement required.'
    }
  };

  // -----------------------------------------------------------------------
  // Chapters 5 + 7: branch classification text and output codes
  // "clusterRule" tells algorithm.js how to resolve the cluster for this
  // branch: 'fromDatingModel' (run the chapter-4 model), a literal cluster
  // code, or 'fromDatingModel-defaultA' (dating model result, else A).
  // -----------------------------------------------------------------------
  const OUTPUT_CODES = {
    'R-A': {
      classification: 'Seronegative — not previously exposed to CMV.',
      clusterRule: null,
      action: 'Counsel on exposure-prevention measures (see patient handout, Appendix 1) and repeat serology at weeks 11-14 and 16-19. No need to repeat after week 20.'
    },
    'R-B': {
      classification: 'Unclear — pending verification (possible false-positive screening IgM, or an early window before IgG has risen).',
      clusterRule: null,
      action: 'Repeat serology in 2 weeks, including VIDAS IgM. If IgG becomes positive, re-evaluate as a documented seroconversion. If IgG remains negative and IgM remains positive, treat as a false positive (a negative VIDAS IgM supports this).'
    },
    'R-C1': {
      classification: 'Seroconversion (asymptomatic) — confirmed by a prior negative IgG test earlier in this pregnancy.',
      clusterRule: 'fromDatingModel',
      action: 'See the recommendation for the resulting cluster below.'
    },
    'R-C2': {
      classification: 'Infection predates pregnancy (documented positive IgG before pregnancy); no change.',
      clusterRule: 'A',
      action: 'No further work-up required.'
    },
    'R-C3': {
      classification: 'Seroconversion — confirmed by a documented negative IgG test before pregnancy.',
      clusterRule: 'fromDatingModel',
      action: 'See the recommendation for the resulting cluster below.'
    },
    'R-C4a': {
      classification: 'Old infection (typically more than 6 months), no prior test available for comparison.',
      clusterRule: 'fromDatingModel',
      action: 'Cluster A, unless the dating model indicates otherwise.'
    },
    'R-C4b': {
      classification: 'Infection approximately 3 months old, no prior test available for comparison.',
      clusterRule: 'fromDatingModel',
      action: 'See the recommendation for the resulting cluster below. Also consider repeating Avidity in 4-6 weeks.'
    },
    'R-C4c': {
      classification: 'Atypical result — possibly the tail of a resolving IgM (Pattern A), no prior test available for comparison.',
      clusterRule: 'fromDatingModel',
      action: 'Repeat IgM including VIDAS to confirm it is negative.'
    },
    'R-D1': {
      classification: 'Documented primary infection (seroconversion) during this pregnancy.',
      clusterRule: 'fromDatingModel',
      action: 'See the recommendation for the resulting cluster below.'
    },
    'R-D2': {
      classification: 'Seroconversion since a documented pre-pregnancy negative test.',
      clusterRule: 'fromDatingModel',
      action: 'See the recommendation for the resulting cluster below.'
    },
    'R-D3': {
      classification: 'IgG positive before pregnancy with current IgM also positive — either a persistent IgM from an old infection, or a secondary infection; the two are serologically difficult to distinguish.',
      clusterRule: 'A',
      action: 'Fetal risk is substantially lower than for a primary infection.'
    },
    'R-D4a': {
      classification: 'Acute primary infection (Avidity Low; the VIDAS result does not change this classification).',
      clusterRule: 'fromDatingModel',
      action: 'See the recommendation for the resulting cluster below.'
    },
    'R-D4b': {
      classification: 'Primary infection approximately 3 months old (VIDAS IgM positive, Avidity Borderline).',
      clusterRule: 'fromDatingModel',
      action: 'See the recommendation for the resulting cluster below. Also repeat Avidity in 4-6 weeks.'
    },
    'R-D4c': {
      classification: 'Either a persistent IgM from an old infection, or a secondary infection; the two are serologically difficult to distinguish (VIDAS IgM positive, Avidity High).',
      clusterRule: 'fromDatingModel',
      action: 'See the recommendation for the resulting cluster below. Also repeat Avidity in 4-6 weeks.'
    },
    'R-D4d': {
      classification: 'Likely not an acute infection — the screening ELISA IgM was probably a false positive (a high Avidity confirms an old infection).',
      clusterRule: 'A',
      action: 'Cluster A.'
    },
    'R-D4d-avidity-low': {
      classification: 'Unusual combination — Avidity Low together with a negative VIDAS IgM. Per Michael\'s clarification (2026-07-15), this takes priority over branch D4a\'s "VIDAS doesn\'t matter" rule: a negative VIDAS specifically contradicts the screening IgM enough to warrant repeat testing rather than a confident acute classification.',
      clusterRule: 'H',
      action: 'Repeat serology testing (screening IgM, VIDAS IgM, and Avidity) before drawing a conclusion.'
    },
    'R-D4e': {
      classification: 'Cannot yet be determined.',
      clusterRule: 'H',
      action: 'Complete VIDAS and Avidity testing urgently; until then, treat as a possible infection.'
    },
    'R-D4-pending-avidity': {
      classification: 'VIDAS IgM is positive but Avidity has not been drawn — cannot yet distinguish a recent from an old/secondary infection.',
      clusterRule: 'H',
      action: 'Obtain IgG Avidity urgently to complete the classification.'
    },
    'R-C4-pending-avidity': {
      classification: 'IgG positive, IgM negative, no prior test available, and Avidity has not been drawn.',
      clusterRule: 'H',
      action: 'Obtain IgG Avidity to complete the classification.'
    }
  };

  return {
    OPTIONS: OPTIONS,
    AVIDITY_DATING_WINDOWS: AVIDITY_DATING_WINDOWS,
    AVIDITY_KIT_THRESHOLDS: AVIDITY_KIT_THRESHOLDS,
    CLUSTERS: CLUSTERS,
    CLUSTER_MANAGEMENT: CLUSTER_MANAGEMENT,
    OUTPUT_CODES: OUTPUT_CODES
  };
});
