# Regression ledger

Each line is an invariant from the safety and data pass, and the test that locks it.

| Invariant | Test |
| --- | --- |
| A generic `wheelchair=yes` does not hide `step_free=no` or a step count above zero. The map uses `entrance_status` and `resolveStepFree`. | `apps/web/src/map/accessStatus.test.ts` |
| The step-free filter matches recorded yes unless "Include not recorded" is on. Unknown is not labelled yes. | `apps/web/src/map/accessStatus.test.ts` |
| Baby changing tables and adult changing tables are separate fields. | `apps/web/src/places/placeFacts.ts` labels `changing_table` and `adult_changing_table` |
| Door width comparison uses `compareMobilityProfile`, including mm, cm, and m. Conflicting widths are not a yes. An invalid transfer side is not a match. | `apps/web/src/places/profileFit.ts`, `apps/web/src/dev/fixturePack.test.ts` |
| Descriptions render as plain text. A closure or construction note is shown before the place is chosen. | `apps/web/src/places/plainText.test.ts` |
| A failed, timed-out, corrupt, or offline fetch is not shown as zero results. A rejected manifest can be read again. | `packages/data-client/src/onDemand.test.ts` |
| A search that loaded can still be read offline from IndexedDB. A place that was opened can be read offline. | `packages/data-client/src/onDemand.test.ts` |
| Cold place search reads the search index and does not download detail files. | `apps/web/src/places/indexSearch.test.ts` |
| Emergency numbers 911, 9-8-8, Health811, 211, ConnexOntario, and the Ontario Poison Centre are in the shell. | `@access/help` `emergency-contacts.ts`, `apps/web/src/shell/EmergencyContacts.tsx` |
| Unreviewed safety articles stay hidden. Reviewed general articles show their text and https links. | `apps/web/src/pages/HelpArticleBody.tsx` |
| Directory rows link to their official https page. Games link to play. Each of those links is at least 44 by 44 CSS pixels. | `apps/web/src/modules/ResultItems.tsx`, `apps/web/src/styles/target-minimums.css` |
| `/data` opens Data status and `/tools` opens More, with the skip link as the first Tab stop and focus at the top of the page. | `apps/web/src/shell/AppShell.tsx`, `apps/web/e2e/audit.spec.ts` |
| Each app route has a static `index.html`. `/tools` redirects to `/more` and `/data` redirects to `/data-status`. | `apps/web/src/release/staticRoutes.test.ts` |
| The build records the git commit and the build date. | `apps/web/vite.config.ts`, `apps/web/src/buildInfo.ts` |
| Two main places within 25 m are not treated as one venue. A venue still groups with its entrance and other named parts. | `apps/web/src/states/venueGroups.test.ts` |
| The dev fixture pack is imported only by tests. It is not part of the production data or the precache. | `apps/web/src/dev/fixturePack.ts` |
