/**
 * UI layer — form handling, DOM rendering, event wiring.
 *
 * This file knows nothing about how a case is evaluated (branches, dating
 * windows, cluster tables). It collects input in the agreed shape, calls
 * Algorithm.evaluateCase(), and renders whatever comes back. All medical
 * logic lives in algorithm.js / data/reference-data.js.
 */
(function () {
  'use strict';

  const testsList = document.getElementById('tests-list');
  const addTestBtn = document.getElementById('add-test-btn');
  const rowTemplate = document.getElementById('test-row-template');
  const form = document.getElementById('case-form');
  const formError = document.getElementById('form-error');
  const resultEmpty = document.getElementById('result-empty');
  const resultContent = document.getElementById('result-content');

  // ---------------------------------------------------------------------
  // Collapsible sections
  // ---------------------------------------------------------------------
  document.querySelectorAll('.collapse-toggle').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const body = document.getElementById(btn.dataset.target);
      const expanded = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!expanded));
      body.hidden = expanded;
    });
  });

  // ---------------------------------------------------------------------
  // Dynamic test rows
  // ---------------------------------------------------------------------
  function addTestRow() {
    const node = rowTemplate.content.cloneNode(true);
    testsList.appendChild(node);
    renumberRows();
    updateRemoveButtons();
  }

  function renumberRows() {
    testsList.querySelectorAll('[data-test-row]').forEach(function (row, i) {
      row.querySelector('.test-row-index').textContent = 'Test ' + (i + 1);
    });
  }

  function updateRemoveButtons() {
    const rows = testsList.querySelectorAll('[data-test-row]');
    rows.forEach(function (row) {
      row.querySelector('.row-remove').disabled = rows.length <= 1;
    });
  }

  testsList.addEventListener('click', function (e) {
    const btn = e.target.closest('.row-remove');
    if (!btn || btn.disabled) return;
    btn.closest('[data-test-row]').remove();
    renumberRows();
    updateRemoveButtons();
  });

  addTestBtn.addEventListener('click', addTestRow);

  // seed with one row on load
  addTestRow();

  // ---------------------------------------------------------------------
  // Form submit -> evaluate -> render
  // ---------------------------------------------------------------------
  function collectCaseData() {
    const lmp = document.getElementById('lmp').value;
    if (!lmp) throw new Error('Please enter the LMP date.');

    const preIgg = document.getElementById('pre-igg').value;
    const preDate = document.getElementById('pre-date').value;
    const prePregnancy = preIgg === 'Unknown' ? null : { igG: preIgg, date: preDate || null };

    const rows = Array.from(testsList.querySelectorAll('[data-test-row]'));
    const tests = rows.map(function (row) {
      const date = row.querySelector('.t-date').value;
      if (!date) throw new Error('Every test row needs a date.');
      return {
        date: date,
        igM: row.querySelector('.t-igm').value,
        igG: row.querySelector('.t-igg').value,
        avidity: row.querySelector('.t-avidity').value,
        vidasIgM: row.querySelector('.t-vidas-igm').value,
        vidasIgG: row.querySelector('.t-vidas-igg').value
      };
    });
    if (tests.length === 0) throw new Error('Please add at least one test.');

    const symptoms = Array.from(document.querySelectorAll('input[name="symptom"]:checked')).map(function (cb) { return cb.value; });
    const amnioDate = document.getElementById('amnio-date').value;
    const amnioPcr = document.getElementById('amnio-pcr').value;
    const amnioWeek = document.getElementById('amnio-week').value;

    return {
      lmp: lmp,
      prePregnancy: prePregnancy,
      tests: tests,
      knownExposureDate: document.getElementById('exposure-date').value || null,
      symptoms: symptoms,
      priorAmniocentesis: amnioDate ? { date: amnioDate, pcr: amnioPcr || null, week: amnioWeek || null } : null
    };
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    formError.hidden = true;

    let caseData;
    try {
      caseData = collectCaseData();
    } catch (err) {
      formError.textContent = err.message;
      formError.hidden = false;
      return;
    }

    let result;
    try {
      result = Algorithm.evaluateCase(caseData);
    } catch (err) {
      formError.textContent = 'Could not evaluate this case: ' + err.message;
      formError.hidden = false;
      return;
    }

    if (typeof Storage !== 'undefined' && Storage.saveCase) {
      Storage.saveCase(caseData);
    }

    renderResult(result);
  });

  // ---------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------
  function esc(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  function confidenceChipClass(conf) {
    if (conf === 'High') return 'chip-confidence-high';
    if (conf === 'Medium') return 'chip-confidence-medium';
    return 'chip-confidence-low';
  }

  function formatWeekRange(range) {
    if (!range) return '—';
    const fmt = function (w) {
      if (w === Infinity) return 'onward';
      if (w === -Infinity) return 'earliest possible';
      const rounded = Math.round(w);
      return (rounded >= 0 ? 'week +' : 'week ') + rounded;
    };
    return fmt(range.min) + ' to ' + fmt(range.max) + ' relative to LMP';
  }

  const ICONS = {
    antiviral: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10.5 20.5L3.5 13.5a5 5 0 017-7l7 7a5 5 0 01-7 7z"/><path d="M8 13l3 3"/></svg>',
    amnio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v6M9 5h6"/><path d="M6 8h12l-1.2 10.2A3 3 0 0113.8 21h-3.6a3 3 0 01-3-2.8L6 8z"/></svg>',
    imaging: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>'
  };

  function renderResult(result) {
    resultEmpty.hidden = true;
    resultContent.hidden = false;

    const parts = [];

    // --- top chips ---
    parts.push('<div class="result-top">');
    parts.push('<span class="chip chip-code">' + esc(result.outputCode) + '</span>');
    if (result.dating) {
      parts.push('<span class="chip ' + confidenceChipClass(result.dating.weeksAgo.confidence) + '">' + esc(result.dating.weeksAgo.confidence) + ' confidence</span>');
    }
    if (result.cluster && result.cluster.draft) {
      parts.push('<span class="chip callout-draft" style="padding:5px 11px;">DRAFT — pending clinical validation</span>');
    }
    parts.push('</div>');

    // --- classification ---
    parts.push('<p class="result-classification">' + esc(result.classification) + '</p>');

    // --- info grid: dating + cluster ---
    parts.push('<div class="result-grid">');
    parts.push('<div class="info-card"><div class="info-card-label">Estimated infection window</div><div class="info-card-value">' +
      (result.dating ? esc(formatWeekRange(result.dating.weekRangeRelLMP)) : 'Not applicable') + '</div></div>');

    if (result.cluster) {
      parts.push('<div class="info-card"><div class="info-card-label">Dating cluster</div><div class="info-card-value"><span class="cluster-badge">' +
        esc(result.cluster.code) + '</span>' + esc(result.cluster.label) + '</div>' +
        '<div class="info-card-sub">Transmission risk: ' + esc(result.cluster.transmissionRisk) + '</div></div>');
    } else {
      parts.push('<div class="info-card"><div class="info-card-label">Dating cluster</div><div class="info-card-value">Not applicable</div></div>');
    }
    parts.push('</div>');

    if (result.alternateClusters && result.alternateClusters.length > 0) {
      parts.push('<p class="alt-clusters">Estimated window also overlaps cluster' + (result.alternateClusters.length > 1 ? 's ' : ' ') +
        result.alternateClusters.map(function (c) { return esc(c.code); }).join(', ') + '.</p>');
    }

    // --- clinical meaning ---
    if (result.cluster) {
      parts.push('<p class="alt-clusters" style="margin-top:14px;"><strong>Clinical meaning:</strong> ' + esc(result.cluster.clinicalMeaning) + '</p>');
    }

    // --- management recommendations ---
    if (result.management) {
      parts.push('<div class="section-heading">Recommended management</div>');
      parts.push('<div class="management-list">');
      parts.push(managementRow('antiviral', 'Antiviral treatment', result.management.antiviral));
      parts.push(managementRow('amnio', 'Amniocentesis', result.management.amniocentesis));
      parts.push(managementRow('imaging', 'Imaging follow-up', result.management.imaging));
      parts.push('</div>');
    }

    // --- action ---
    parts.push('<div class="callout callout-action"><strong>Next step:</strong> ' + esc(result.action) + '</div>');

    // --- warnings ---
    if (result.warnings && result.warnings.length > 0) {
      parts.push('<div class="callout callout-warning"><strong>Please note</strong><ul>' +
        result.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div>');
    }

    resultContent.innerHTML = parts.join('\n');
  }

  function managementRow(iconKey, label, value) {
    return '<div class="management-row"><div class="management-icon">' + ICONS[iconKey] + '</div>' +
      '<div><div class="management-text-label">' + esc(label) + '</div><div class="management-text-value">' + esc(value) + '</div></div></div>';
  }

})();
