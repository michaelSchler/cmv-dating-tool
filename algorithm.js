/**
 * CMV congenital-infection dating algorithm — pure logic layer.
 *
 * No DOM/browser dependency: takes plain data in, returns plain data out, so
 * it can run unmodified in Node (tests, or a future server) or a browser.
 * Transcribed from "אלגוריתם 2025 ערוך על ידי.docx" chapters 4, 5, 6, 7.
 *
 * Entry point: evaluateCase(caseData) — see the JSDoc above the function.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./data/reference-data.js'));
  } else {
    root.Algorithm = factory(root.ReferenceData);
  }
})(typeof self !== 'undefined' ? self : this, function (REF) {
  'use strict';

  const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;

  function parseDate(dateStr) {
    const d = new Date(dateStr + 'T00:00:00Z');
    if (isNaN(d.getTime())) throw new Error('Invalid date: ' + dateStr);
    return d;
  }

  function weeksBetween(fromDateStr, toDateStr) {
    return (parseDate(toDateStr).getTime() - parseDate(fromDateStr).getTime()) / MS_PER_WEEK;
  }

  // Screening ELISA IgM Borderline behaves like Positive for branch routing —
  // the source doc treats any non-negative IgM as "needs VIDAS to verify"
  // (chapter 1: "בכל מקרה צריך VIDAS אחכ לאמת"). Flagged as a warning so the
  // clinician sees this interpretation was applied.
  function normalizeIgM(igM, warnings) {
    if (igM === 'Borderline') {
      warnings.push('Screening IgM was reported as Borderline; treated as Positive pending VIDAS confirmation.');
      return 'Positive';
    }
    return igM;
  }

  /**
   * Chapter 4 dating model: estimate how many weeks before the test date the
   * infection likely occurred, from Avidity category and an optional anchor
   * (a prior test/status known to have negative IgG, which bounds how
   * recently the infection could have started).
   *
   * @param {string} avidity - 'Low' | 'Borderline' | 'High' | 'NotDrawn'
   * @param {number|null} maxPossibleWeeksAgo - weeks between the anchor date
   *        and the test date, i.e. the latest possible "weeks ago" the
   *        infection could be (infection cannot predate the anchor's
   *        negative test). null if there is no anchor.
   * @returns {{minWeeksAgo:number, maxWeeksAgo:number|null, confidence:string, warnings:string[]}|null}
   */
  function estimateWeeksAgo(avidity, maxPossibleWeeksAgo) {
    const warnings = [];
    const base = REF.AVIDITY_DATING_WINDOWS[avidity];
    if (!base) return null; // Avidity not drawn — dating model cannot run

    let minWeeksAgo = base.minWeeksAgo;
    let maxWeeksAgo = base.maxWeeksAgo;
    let confidence;

    if (maxPossibleWeeksAgo === null || maxPossibleWeeksAgo === undefined) {
      // No anchor: Avidity alone gives a wide window.
      confidence = 'Low';
    } else {
      confidence = avidity === 'Borderline' ? 'Medium' : 'High';
      if (avidity === 'Low') {
        maxWeeksAgo = Math.min(12, maxPossibleWeeksAgo);
      } else if (avidity === 'Borderline') {
        // "narrow toward the middle of the window" per chapter 4, step 2
        minWeeksAgo = 10;
        maxWeeksAgo = 14;
        maxWeeksAgo = Math.min(maxWeeksAgo, maxPossibleWeeksAgo);
      } else if (avidity === 'High') {
        maxWeeksAgo = maxPossibleWeeksAgo;
      }
      if (maxWeeksAgo < minWeeksAgo) {
        warnings.push('The prior-test anchor date is inconsistent with the window implied by Avidity; treat this result with caution.');
        maxWeeksAgo = minWeeksAgo;
      }
    }

    return { minWeeksAgo: minWeeksAgo, maxWeeksAgo: maxWeeksAgo, confidence: confidence, warnings: warnings };
  }

  function weeksAgoRangeToLMPRange(testWeekRelLMP, weeksAgo) {
    const max = (weeksAgo.maxWeeksAgo === null) ? Infinity : weeksAgo.maxWeeksAgo;
    return {
      min: testWeekRelLMP - max,
      max: testWeekRelLMP - weeksAgo.minWeeksAgo
    };
  }

  function rangesOverlap(a, b) {
    return a.min <= b.max && b.min <= a.max;
  }

  function findMatchingClusters(lmpRange) {
    return Object.keys(REF.CLUSTERS)
      .map(function (code) { return REF.CLUSTERS[code]; })
      .filter(function (c) { return c.weekRangeRelLMP && rangesOverlap(c.weekRangeRelLMP, lmpRange); });
  }

  // Sentinel used only to compute a midpoint when a bound is +/-Infinity —
  // never used for the actual overlap test above.
  const FAR = 10000;

  function pickClusterByMidpoint(matches, range) {
    const lo = (range.min === -Infinity) ? -FAR : range.min;
    const hi = (range.max === Infinity) ? FAR : range.max;
    const mid = (lo + hi) / 2;
    let best = matches[0];
    let bestDist = Infinity;
    matches.forEach(function (c) {
      const cmin = (c.weekRangeRelLMP.min === -Infinity) ? -FAR : c.weekRangeRelLMP.min;
      const cmax = (c.weekRangeRelLMP.max === Infinity) ? FAR : c.weekRangeRelLMP.max;
      const dist = (mid >= cmin && mid <= cmax) ? 0 : Math.min(Math.abs(mid - cmin), Math.abs(mid - cmax));
      if (dist < bestDist) { bestDist = dist; best = c; }
    });
    return best;
  }

  /**
   * Runs the full chapter-4 dating model + cluster mapping for a branch that
   * needs it, given the current test, gestational week, and an optional
   * anchor. Returns { dating, cluster, alternateClusters, warnings }.
   */
  function runDatingModel(current, testWeekRelLMP, anchorWeekRelLMP) {
    const maxPossibleWeeksAgo = (anchorWeekRelLMP === null || anchorWeekRelLMP === undefined)
      ? null
      : testWeekRelLMP - anchorWeekRelLMP;

    const weeksAgo = estimateWeeksAgo(current.avidity, maxPossibleWeeksAgo);
    if (!weeksAgo) {
      return { dating: null, cluster: REF.CLUSTERS.H, alternateClusters: [], warnings: ['Avidity was not drawn — infection cannot be dated; showing cluster H (undated).'] };
    }

    const lmpRange = weeksAgoRangeToLMPRange(testWeekRelLMP, weeksAgo);
    const matches = findMatchingClusters(lmpRange);
    const warnings = weeksAgo.warnings.slice();

    if (matches.length === 0) {
      return { dating: { weeksAgo: weeksAgo, weekRangeRelLMP: lmpRange }, cluster: REF.CLUSTERS.H, alternateClusters: [], warnings: warnings.concat(['Estimated window did not map to a defined cluster; showing cluster H (undated).']) };
    }

    if (matches.length === 1) {
      return { dating: { weeksAgo: weeksAgo, weekRangeRelLMP: lmpRange }, cluster: matches[0], alternateClusters: [], warnings: warnings };
    }

    // Range spans multiple clusters: pick whichever cluster contains (or is
    // closest to) the midpoint of the estimated range as the primary
    // estimate, and surface the rest as alternates. An open (-Infinity)
    // lower bound — Avidity High with no anchor — pulls the midpoint far
    // into the past, correctly defaulting to the oldest matching cluster
    // rather than the most recent one.
    const primary = pickClusterByMidpoint(matches, lmpRange);
    const alternates = matches.filter(function (c) { return c !== primary; });
    warnings.push('Estimated window spans more than one dating cluster; showing the most likely cluster with alternates listed.');

    return { dating: { weeksAgo: weeksAgo, weekRangeRelLMP: lmpRange }, cluster: primary, alternateClusters: alternates, warnings: warnings };
  }

  function classifyBranch(current, priorNegativeIgGDuringPregnancy, prePregnancy, warnings) {
    const igG = current.igG;
    const igM = normalizeIgM(current.igM, warnings);

    if (igG === 'Negative' && igM === 'Negative') return 'A';
    if (igG === 'Negative' && igM === 'Positive') return 'B';

    if (igG === 'Positive' && igM === 'Negative') {
      if (priorNegativeIgGDuringPregnancy) return 'C1';
      if (prePregnancy && prePregnancy.igG === 'Positive') return 'C2';
      if (prePregnancy && prePregnancy.igG === 'Negative') return 'C3';
      if (current.avidity === 'High') return 'C4a';
      if (current.avidity === 'Borderline') return 'C4b';
      if (current.avidity === 'Low') return 'C4c';
      return 'C4-pending-avidity';
    }

    if (igG === 'Positive' && igM === 'Positive') {
      if (priorNegativeIgGDuringPregnancy) return 'D1';
      if (prePregnancy && prePregnancy.igG === 'Negative') return 'D2';
      if (prePregnancy && prePregnancy.igG === 'Positive') return 'D3';
      // Avidity Low + VIDAS IgM Negative is an unusual combination that
      // Michael resolved (2026-07-15) as belonging to D4d's "repeat
      // testing" outcome, not D4a's "VIDAS doesn't matter" default.
      if (current.avidity === 'Low' && current.vidasIgM === 'Negative') return 'D4d-avidity-low';
      if (current.avidity === 'Low') return 'D4a';
      if (current.vidasIgM === 'NotDone') return 'D4e';
      if (current.vidasIgM === 'Negative') return 'D4d';
      if (current.vidasIgM === 'Positive' && current.avidity === 'Borderline') return 'D4b';
      if (current.vidasIgM === 'Positive' && current.avidity === 'High') return 'D4c';
      return 'D4-pending-avidity';
    }

    throw new Error('Unreachable: IgG/IgM must each be Positive or Negative.');
  }

  const BRANCH_TO_CODE = {
    'A': 'R-A', 'B': 'R-B',
    'C1': 'R-C1', 'C2': 'R-C2', 'C3': 'R-C3',
    'C4a': 'R-C4a', 'C4b': 'R-C4b', 'C4c': 'R-C4c', 'C4-pending-avidity': 'R-C4-pending-avidity',
    'D1': 'R-D1', 'D2': 'R-D2', 'D3': 'R-D3',
    'D4a': 'R-D4a', 'D4b': 'R-D4b', 'D4c': 'R-D4c', 'D4d': 'R-D4d', 'D4e': 'R-D4e',
    'D4d-avidity-low': 'R-D4d-avidity-low',
    'D4-pending-avidity': 'R-D4-pending-avidity'
  };

  /**
   * Evaluates a case and returns dating, cluster, and recommendation.
   *
   * @param {Object} caseData
   * @param {string} caseData.lmp - LMP date, 'YYYY-MM-DD'
   * @param {Object} [caseData.prePregnancy] - known status before this
   *        pregnancy: { igG: 'Positive'|'Negative'|'Unknown', date }
   * @param {Array<Object>} caseData.tests - one row per test date:
   *        { date, igM, igG, avidity, vidasIgM, vidasIgG }
   *        The chronologically last test is evaluated as "current"; earlier
   *        rows are used to look for a prior-negative-IgG anchor.
   * @returns {Object} result — see fields below.
   */
  function evaluateCase(caseData) {
    if (!caseData || !caseData.lmp) throw new Error('LMP date is required.');
    if (!caseData.tests || caseData.tests.length === 0) throw new Error('At least one test is required.');

    const warnings = [];
    const sortedTests = caseData.tests.slice().sort(function (a, b) {
      return parseDate(a.date).getTime() - parseDate(b.date).getTime();
    });
    const current = sortedTests[sortedTests.length - 1];
    const priorTests = sortedTests.slice(0, -1);

    const priorNegativeIgGDuringPregnancy = priorTests
      .filter(function (t) { return t.igG === 'Negative'; })
      .slice(-1)[0] || null;

    const prePregnancy = caseData.prePregnancy && caseData.prePregnancy.igG !== 'Unknown'
      ? caseData.prePregnancy
      : null;

    const branch = classifyBranch(current, priorNegativeIgGDuringPregnancy, prePregnancy, warnings);
    const outputCode = BRANCH_TO_CODE[branch];
    const codeInfo = REF.OUTPUT_CODES[outputCode];

    const currentWeekRelLMP = weeksBetween(caseData.lmp, current.date);

    let dating = null;
    let cluster = null;
    let alternateClusters = [];

    if (codeInfo.clusterRule === null) {
      // R-A / R-B: no dating performed, no cluster.
    } else if (codeInfo.clusterRule === 'A') {
      cluster = REF.CLUSTERS.A;
    } else if (codeInfo.clusterRule === 'H') {
      cluster = REF.CLUSTERS.H;
    } else if (codeInfo.clusterRule === 'fromDatingModel') {
      let anchorWeekRelLMP = null;
      if (branch === 'C1' || branch === 'D1') {
        anchorWeekRelLMP = weeksBetween(caseData.lmp, priorNegativeIgGDuringPregnancy.date);
      } else if (branch === 'C3' || branch === 'D2') {
        anchorWeekRelLMP = prePregnancy.date ? weeksBetween(caseData.lmp, prePregnancy.date) : null;
      }
      const modelResult = runDatingModel(current, currentWeekRelLMP, anchorWeekRelLMP);
      dating = modelResult.dating;
      cluster = modelResult.cluster;
      alternateClusters = modelResult.alternateClusters;
      warnings.push.apply(warnings, modelResult.warnings);
    }

    const management = cluster ? REF.CLUSTER_MANAGEMENT[cluster.code] : null;

    return {
      outputCode: outputCode,
      branch: branch,
      classification: codeInfo.classification,
      action: codeInfo.action,
      currentTest: current,
      currentWeekRelLMP: currentWeekRelLMP,
      dating: dating,
      cluster: cluster,
      alternateClusters: alternateClusters,
      management: management,
      warnings: warnings
    };
  }

  return {
    evaluateCase: evaluateCase,
    // exposed for unit testing:
    _internal: {
      weeksBetween: weeksBetween,
      estimateWeeksAgo: estimateWeeksAgo,
      classifyBranch: classifyBranch
    }
  };
});
