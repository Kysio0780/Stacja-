# Firestore Admin Data Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the admin Data screen into a filterable, full collection list and safely delete only date-matched data from selected collections.

**Architecture:** Firebase Functions v2 callable handlers authorize each request against `uzytkownicy/{uid}.rola`. A testable backend service resolves collection-specific dates and stores paginated analysis/deletion jobs in `admin_data_jobs`; the existing admin Data screen calls the functions, renders progress, and resumes unfinished jobs. The job state is visible in analysis but protected from deletion.

**Tech Stack:** Vanilla JavaScript, Firebase Web SDK 10.8.0, Firebase Functions v2, Firebase Admin SDK 12.7.0, Node.js 22, existing Node mock-test harness.

**Spec:** `docs\superpowers\specs\2026-12-08-firestore-admin-data-management-design.md`

## Global Constraints

- Show the sorted union of an explicit catalog of known application collections (including empty ones), discovered top-level collections and the protected internal `admin_data_jobs` collection.
- Every callable operation must verify authentication and `uzytkownicy/{uid}.rola === 'admin'` on the server.
- Count Firestore documents, not nested rows; when deleting nested date-bearing data, remove only matching elements.
- Date-only ranges are inclusive full days in `Europe/Warsaw`.
- Unknown or invalid date schemas are reported separately and are never deleted by a date-range operation.
- Collection-interval documents count when their interval overlaps the selected range; range deletion includes only intervals fully contained in it.
- Deletion is range-only and requires one or more selected date-supported collections; there is no full-collection or all-collections clear action.
- Do not delete associated Firebase Storage files for `notatki`; disclose that they remain.
- Do not change Firestore rules or run Firestore permission tests in this task.
- Use resumable, bounded job steps; revalidate the preview snapshot and report partial results explicitly.
- Functions remain in `europe-central2` on Node 22; do not deploy without separate user approval.
- Do not push without separate user approval; back up to `D:\OpenCode Backup` first. One feature = one code commit; sync the codemap in a separate docs commit immediately after the code push.
- Bump changed asset `?v=` values, preserve script load order, run `node scripts/prepare-web.js`, and verify generated `www` copies.

## File Structure

- Modify `functions\src\admin-dane.js`: collection catalog, date/interval resolution, admin-data job service, bounded progress and snapshot validation.
- Modify `functions\src\admin-dane.test.js`: pure and mocked tests for date resolution, collection enumeration and job safety.
- Create `scripts\test-admin-dane-client.js`: Node VM harness with mocked `window`, DOM and callable responses for the Data screen.
- Modify `functions\src\index.js`: export callable start/advance/list/delete handlers and apply the existing `europe-central2` options.
- Modify `functions\package.json`: run the new focused tests along with the existing Functions tests.
- Modify `index.html`: import Firebase Functions SDK 10.8.0 and update the existing admin Data module markup.
- Modify `js\core\firebase.js`: expose `getFunctions`/`httpsCallable` and initialize the Functions client in `europe-central2`.
- Modify `js\modules\statystyki.js`: replace direct Firestore bulk operations in the Data tool with the callable job API; render the collection table, filters, range selection, confirmations, progress and resume actions.
- Modify `css\09-modules-misc.css`: style the collection results, warnings and job progress using current theme variables.
- After code approval/push, update the relevant files in `docs\codemap\` in a separate docs commit; do not update the map's code SHA to the docs commit.

## Review Focus

1. Missing auth, non-admin role, or changed role between job steps must not read or mutate data — test all callable entry points with mocked auth/profile lookups.
2. Date boundaries and formats (ISO strings, `Timestamp`, Unix milliseconds, date-only strings and month/year IDs) must use inclusive Warsaw days, including DST boundaries — test each supported conversion and invalid input.
3. Partial periods, nested cleaning entries, and documents with no recognized date must not cause out-of-range data loss — test overlap counts, full-containment delete eligibility, and per-entry preservation.
4. Candidate documents changing after preview or a resumed job must not broaden deletion — test preflight abort, snapshot-only targets, idempotent continuation and explicit partial failure.
5. Range deletion must affect only selected, supported collections and exact approved preview IDs; unsupported collections and job-state documents stay protected — test collection selection and preview-target enforcement.

---

### Task 1: Implement date resolution and collection-specific classification

**Files:**
- Modify: `functions\src\admin-dane.js`
- Modify: `functions\src\admin-dane.test.js`
- Modify: `functions\package.json`

**Interfaces:**
- Produces `resolveAdminDataDate(collectionName, documentId, data) -> { kind, startMs, endMs } | null`.
- Produces `listAdminDataCollections(discoveredCollections) -> { name, dateSupported, protected }[]`; it returns the sorted union of the verified application catalog, Firestore-discovered top-level names and `admin_data_jobs`.
- Produces `classifyAdminDataDocument(collectionName, documentId, data, fromMs, toMs) -> { inRange, deletable, nestedTargets }`.
- Unknown collections or unverified schemas return no date and cannot be selected for range deletion; they must not fall through to `updatedAt`.

- [ ] **Step 1: Write these failing tests** in `functions\src\admin-dane.test.js`:

```js
testWarsawDayEndUsesNextWarsawMidnightAcrossDST()
testInvalidBusinessDateIsNotRangeDeletable()
testCollectionCatalogIncludesEmptyKnownAndDiscoveredCollections()
```

The existing tests already cover ISO/Timestamp values, unknown `updatedAt`, Marketing interval overlap, monthly IDs and nested Sprzątanie entries; retain them and add the cases above. Assert that the DST-day end is the instant before Warsaw midnight on `2026-03-30` (not a fixed 24 hours after the prior midnight); an invalid calendar date in a recognized business-date field is undated and not deletable; the catalog contains all 29 known application collections even when empty, includes discovered names, marks `admin_data_jobs` protected, and disables unsupported names. The existing test harness must exit nonzero on an unexpected test failure instead of reporting failure with exit code 0.
- [ ] **Step 2: Run the focused test file and confirm the new cases fail** because the DST end calculation and complete catalog are not implemented.
- [ ] **Step 3: Implement an explicit known-collection catalog and per-collection date metadata** in `functions\src\admin-dane.js`. Verify every mapping against current module writes and document-ID formats; represent any unverified mapping as unsupported. Make `hasDateSupport()` and `getDateSupportType()` read that metadata instead of probing a resolver with empty data. Compute each Warsaw day end as one millisecond before the next Warsaw calendar day's start.
- [ ] **Step 4: Keep and strengthen tests for `sprzatanie` nested-map classification** proving only dated entries in range are targets and all other entries/document fields remain.
- [ ] **Step 5: Ensure `functions\package.json` runs both `src/testy.js` and `src/admin-dane.test.js`.**
- [ ] **Step 6: Run `node functions\src\admin-dane.test.js` and `npm --prefix functions test`;** confirm all new and existing Functions tests pass.

### Task 2: Add authenticated, resumable Functions job service

**Files:**
- Modify: `functions\src\admin-dane.js`
- Modify: `functions\src\admin-dane.test.js`
- Modify: `functions\src\index.js`
- Modify: `functions\package.json`

**Interfaces:**
- `startAdminDataAnalysis({ from, to }) -> { jobId }` creates a durable range-preview job with inclusive `YYYY-MM-DD` dates and scans all known and discovered collections.
- `advanceAdminDataJob({ jobId }) -> { jobId, status, phase, processed, total, summary }` processes one bounded page and persists its cursor/state. `summary.collections` contains `{ name, totalDocuments, inRangeDocuments, outOfRangeDocuments, undatedDocuments, eligibleDocuments, eligibleEntries, dateSupport, protected }`; `summary.totals` contains the corresponding sums. For ordinary documents `eligibleEntries` equals the eligible document count; nested data reports matched entries separately.
- `listAdminDataJobs() -> { jobs }` returns resumable jobs owned by the authenticated admin.
- `startAdminDataDelete({ previewJobId, collectionNames, confirmation }) -> { jobId }` requires one or more date-supported collection names present in the completed preview and both `confirmation.reviewed === true` and `confirmation.irreversible === true`.
- All handlers verify `request.auth.uid` and the Firestore user profile role. Each job is bound to its owner UID.
- Persist job metadata under `admin_data_jobs/{jobId}` and exact preview target IDs under a job subcollection; range jobs store the full in-range snapshot with eligibility status. Re-scan before the first deletion and compare the candidate set; mutate only IDs marked eligible in the approved snapshot. The job collection and its targets cannot be delete targets.

- [ ] **Step 1: Add these failing mocked-service tests** in `functions\src\admin-dane.test.js`:

```js
testAdminRoleIsRecheckedBeforeEveryJobStep()
testJobsAreBoundToTheirCreatingAdmin()
testChangedPreviewSnapshotAbortsBeforeFirstDelete()
testResumeProcessesOnlySnapshotIdsAndIsIdempotent()
testRangeDeleteCannotTargetUnsupportedOrInternalCollections()
testRangeDeleteTargetsOnlySelectedCollectionsAndPreviewIds()
testPartialFailurePersistsProgressAndReturnsFailure()
```

Assert that missing auth and non-admin role perform zero collection reads, and a role change after preview blocks each later step; a different admin cannot read, advance or delete another admin's job; a changed candidate set yields `failed-precondition` and zero deletes; resumed execution deletes only IDs stored in the preview; unsupported collections and `admin_data_jobs` cannot be deletion targets; a request cannot delete unselected collections or target IDs absent from the preview; and a later batch failure returns an explicit failure with the already-deleted count persisted.
- [ ] **Step 2: Run `node functions\src\admin-dane.test.js` and confirm the new service cases fail.**
- [ ] **Step 3: Implement bounded job creation/advance/list/delete operations** using injected Firestore dependencies so tests do not connect to Firebase. Preflight must compare the exact candidate set shown in preview; abort and require a new preview if it changed.
- [ ] **Step 4: Revalidate each persisted target before mutation;** process only confirmed IDs, stop on detected changes, preserve nested out-of-range data, and persist enough state to resume safely after a timeout.
- [ ] **Step 5: Export the callable handlers from `functions\src\index.js`** with the existing region configuration; map service errors to explicit callable errors rather than success-shaped results.
- [ ] **Step 6: Run focused service tests and `npm --prefix functions test`;** verify existing Functions tests remain green.

### Task 3: Connect the web client and admin Data screen

**Files:**
- Modify: `index.html`
- Modify: `js\core\firebase.js`
- Modify: `js\modules\statystyki.js`
- Modify: `css\09-modules-misc.css`

**Interfaces:**
- Initialize the Functions client using `getFunctions(app, 'europe-central2')` and expose `httpsCallable` through the existing `window.FB` bridge.
- The Data screen calls only `startAdminDataAnalysis`, `advanceAdminDataJob`, `listAdminDataJobs`, and `startAdminDataDelete`; it must not directly call Firestore delete APIs for these bulk actions.

- [ ] **Step 1: Add failing cases** in `scripts\test-admin-dane-client.js`:

```js
testAnalysisRendersAllCollectionCountsAndDateStatus()
testSearchAndDateSupportFilterKeepSelection()
testRangeDeleteRequiresTwoConfirmationsAndUsesCallable()
testRangeDeleteRequiresBothDatesAndAtLeastOneEligibleSelection()
testResumeActionLoadsOnlyCurrentAdminJobs()
testPartialFailureIsNotRenderedAsSuccess()
```

Use mocked callable responses to assert the complete known/discovered collection list and separate counts, selection persistence across filters, no direct `deleteDoc` calls, blocking when dates/eligible selection are absent, exact selected names and range passed to the callable, only the current admin's resumable jobs, and a visible partial-failure message with the completed count.
- [ ] **Step 2: Run `node scripts\test-admin-dane-client.js` and confirm these cases fail** before the client flow exists.
- [ ] **Step 3: Add the Functions SDK imports/bridge and initialize the regional Functions client** without changing the existing deferred script order.
- [ ] **Step 4: Replace the old static category view and all direct client-side bulk-delete paths** with the searchable/filterable collection table showing total, in-range, out-of-range, undated, deletion-eligible and date-support counts, plus active/resumable jobs.
- [ ] **Step 5: Add the range-delete flow for one or more selected supported collections.** Show the exact collection names, date range and target counts (including nested-entry counts) before two confirmations; preserve selection when search or status filters change; warn that `notatki` image files in Firebase Storage will remain.
- [ ] **Step 6: Add loading, progress, resume, success, stale-preview and failure states**; partial completion must never render as full success.
- [ ] **Step 7: Add responsive styles in `css\09-modules-misc.css`,** then bump `?v=` for each modified JS/HTML/CSS asset in `index.html`.
- [ ] **Step 8: Run `node scripts\test-admin-dane-client.js` and confirm all client-flow cases pass** with mocked callable responses.

### Task 4: Verify, QA and prepare the gated release

**Files:**
- Verify all files from Tasks 1–3.
- After approved code push only: update relevant `docs\codemap\` sections in a separate documentation commit.

- [ ] **Step 1: Run `node --check` on each changed JavaScript file** (`functions\src\admin-dane.js`, `functions\src\index.js`, `js\core\firebase.js`, `js\modules\statystyki.js`).
- [ ] **Step 2: Run `npm --prefix functions test` and `node scripts\test-admin-dane-client.js`;** do not run Firestore rules/emulator permission tests.
- [ ] **Step 3: Run `node scripts\prepare-web.js` and verify `www` mirrors changed source assets.**
- [ ] **Step 4: Verify `?v=` cache-busting values and script order** (Firebase bridge before modules, `statystyki.js` before final `auth.js`); confirm no unrelated diffs.
- [ ] **Step 5: Ask Stacja UI for an independent review** of responsive layout, readability of date-support/deletion states, destructive-action warnings and keyboard/screen-reader usability; incorporate only directly relevant fixes before QA.
- [ ] **Step 6: Ask Stacja QA for an independent review** of authorization, collection enumeration/date coverage, preview drift, resumed/partial operations, protection of undated `uzytkownicy` and `admin_data_jobs`, and UI states using mocks only.
- [ ] **Step 7: After QA PASS, create one code commit. Do not push or deploy Functions without separate user approval; before any push, create the required project backup.**
- [ ] **Step 8: Immediately after an approved code push, update the codemap to the code commit SHA and make the separate docs commit.**

## Handoff Notes

- Stacja Dev owns implementation; Stacja UI owns the independent UI review; Stacja QA owns independent QA. Each handoff must reference the project map and ask Stacja Mapa for data-source locations where needed.
- The exact date registry is an implementation prerequisite. Source code is not a complete guarantee of the live Firestore schema; unsupported records remain visible as undated and are excluded from range deletes.
- No live Firestore data operation, Functions deployment, code push or rules change is authorized by this plan alone.
