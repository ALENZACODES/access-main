/** App routes that need their own index.html so a reload is not a 404. */
export const APP_ROUTES = [
  "about",
  "onboarding",
  "profile",
  "data-status",
  "build-card",
  "offline",
  "input-workbench",
  "access-rehearsal",
  "question-packet",
  "places",
  "near",
  "rules",
  "map",
  "journey",
  "finders",
  "navigator",
  "games",
  "privacy",
  "accessibility",
  "sources",
  "help",
  "contribute",
  "contribute/event",
  "settings",
  "settings/controls",
  "settings/consent",
  "settings/caregiver",
  "settings/sync",
  "settings/advocacy",
  "settings/sources",
  "more",
  "more/employment",
  "more/housing",
  "more/safety",
  "more/diary",
  "more/auditors",
  "more/handoff",
  "more/peers",
  "more/peer-request",
  "more/events",
  "more/games",
  "more/route-reports",
  "more/accessible-taxis",
  "more/event-organiser",
  "more/event-plan",
  "more/reports",
  "dev/narrow",
] as const;

/** A small redirect document. The target is a relative path such as "more". */
export function redirectDocument(target: string): string {
  const href = `../${target}/`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${target}</title>
<link rel="canonical" href="${href}">
<meta http-equiv="refresh" content="0; url=${href}">
</head>
<body>
<p><a href="${href}">Continue</a></p>
</body>
</html>
`;
}
