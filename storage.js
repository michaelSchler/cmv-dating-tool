/**
 * Data layer — stable interface for persisting cases.
 *
 * Stage 1 (current): no real persistence. saveCase keeps the case in an
 * in-memory array for the current browser session only (cleared on reload);
 * loadCase/listCases read it back. Nothing is written to disk or sent
 * anywhere.
 *
 * Stage 2 (future): once a server + DB exists, only the bodies of these
 * functions change to call a real API — ui.js and algorithm.js do not need
 * to change, per the architecture doc's layering rule.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Storage = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const sessionCases = [];
  let nextId = 1;

  async function saveCase(caseData) {
    const id = nextId++;
    sessionCases.push({ id: id, caseData: caseData, savedAt: new Date().toISOString() });
    return id;
  }

  async function loadCase(id) {
    const entry = sessionCases.find(function (e) { return e.id === id; });
    return entry ? entry.caseData : null;
  }

  async function listCases() {
    return sessionCases.map(function (e) { return { id: e.id, savedAt: e.savedAt }; });
  }

  return {
    saveCase: saveCase,
    loadCase: loadCase,
    listCases: listCases
  };
});
