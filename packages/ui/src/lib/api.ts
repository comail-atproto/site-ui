// Typed fetch wrapper for the Go `/api/v1/*` JSON endpoints.
//
// The wrapper is the single funnel every Astro client island uses to
// reach the backend. Conventions Phase 2/3 must follow:
//
//   - Always `credentials: 'include'` — auth is the session cookie set
//     by the OAuth callback (see decisions doc, Decision 5).
//   - 401 redirects to `/` — the marketing landing now doubles as the
//     sign-in surface (the consolidation PR merged the old /signup
//     form into the landing). Previous targets were /account → loop,
//     then /signup → consolidated.
//   - The redirect is suppressed when the user is ALREADY on `/`, so
//     the landing's own funnel-resume probe doesn't trigger an
//     unauthenticated self-redirect.
//   - Caller passes a path like "/api/v1/account"; the wrapper does not
//     prefix a base URL — the SPA is same-origin with the Go binary.

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string };

export interface ApiFetchOptions extends RequestInit {
  /** If true (default), a 401 response redirects the browser to
   *  the landing at `/` instead of returning an error. Set false for
   *  endpoints where the caller wants to handle 401 itself (e.g. a
   *  probe). The redirect is also skipped automatically when the
   *  caller is already on `/` so the landing's own resume-probe
   *  doesn't trigger a self-redirect. */
  redirectOnUnauthorized?: boolean;
}

export async function apiFetch<T>(
  path: string,
  opts: ApiFetchOptions = {},
): Promise<ApiResult<T>> {
  const { redirectOnUnauthorized = true, headers, ...rest } = opts;

  let response: Response;
  try {
    response = await fetch(path, {
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...headers,
      },
      ...rest,
    });
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : "network error",
    };
  }

  if (response.status === 401) {
    if (
      redirectOnUnauthorized &&
      typeof window !== "undefined" &&
      // Same loop-guard as AuthGuard: never redirect / → /.
      window.location.pathname !== "/"
    ) {
      window.location.href = "/";
    }
    return { ok: false, status: 401, error: "unauthorized" };
  }

  if (!response.ok) {
    let bodyText = "";
    try {
      bodyText = await response.text();
    } catch {
      // intentional empty
    }
    return {
      ok: false,
      status: response.status,
      error: bodyText || response.statusText || `HTTP ${response.status}`,
    };
  }

  // Successful mutation endpoints commonly return 204 No Content. Treat an
  // intentionally empty response as success instead of trying to decode it as
  // JSON. This keeps callers typed as `void` honest while preserving strict
  // JSON validation for every response that actually has a body.
  if (response.status === 204 || response.status === 205) {
    return { ok: true, data: undefined as T };
  }

  try {
    const data = (await response.json()) as T;
    return { ok: true, data };
  } catch (err) {
    return {
      ok: false,
      status: response.status,
      error: err instanceof Error ? err.message : "invalid JSON",
    };
  }
}

// Response types — mirror internal/admin/ui/apitypes.go. Phase 2/3 add
// new shapes here as new endpoints are wired.

export interface MeResponse {
  did?: string;
  handle?: string;
  authenticated: boolean;
}

// Per-domain warming detail (chainlink #1217). Present on a DomainSummary
// only while the domain is still warming or ramping; absent once warmed, so
// the account page renders the warming block on new domains and nothing on
// warmed ones.
export interface DomainWarming {
  tier: "warming" | "ramping";
  hourly: number; // effective per-domain hourly cap right now
  daily: number; // effective per-domain daily cap right now
  day: number; // day N of the ramp (1-based)
  totalDays: number; // full speed at this many days
  warmedAt: string; // YYYY-MM-DD full-speed date
}

export interface DomainSummary {
  domain: string;
  attestationPublished: boolean;
  createdAt: string;
  dkimSelector?: string;
  offeringStatus?: string;
  offeringProvisioning?: string;
  offeringDefault?: boolean;
  // Each domain warms on its OWN clock, so a member with a warmed account
  // can still have a brand-new domain throttled. Present only while
  // warming/ramping (chainlink #1217).
  warming?: DomainWarming;
}

// In-flight enrollment row (chainlink #507). Surfaced on /account so a
// user who abandoned the wizard before DNS verification can see the
// domain and either Resume or Cancel — without this list, the domain
// is hidden but still consumes a slot against MaxDomainsPerMember.
export interface PendingDomainSummary {
  domain: string;
  token: string;
  createdAt: string;
  expiresAt: string;
}

export interface AccountResponse {
  did: string;
  handle?: string;
  email?: string;
  emailVerified: boolean;
  status: string;
  hasOperatorLabel: boolean;
  // Mirrors the backend's account.HasRelayLabel (internal/admin/ui
  // apitypes.AccountResponse) — true once the per-account relay
  // label has been published. Required because the backend always
  // emits it; the /account label-status card reads it directly.
  hasRelayLabel: boolean;
  // Mirrors account.HasCleanSenderLabel. True only when the labeler
  // currently issues `clean-sender` (effective state). The account UI
  // shows this label ONLY when true — it's an earned reputation signal,
  // so there is no pending/missing render (chainlink #857).
  hasCleanSenderLabel: boolean;
  labelsKnown: boolean;
  domains: DomainSummary[];
  // Billing/feature tier (chainlink #531). One of the relaystore
  // ValidMemberPlans constants ("self-host" | "personal" | "business"
  // | "agency"); empty / missing for sessions whose member row hasn't
  // landed yet. The /account "Current plan" card (chainlink #537)
  // renders the display name + support tier off this field and falls
  // back to the self-host copy when unknown. The response does not expose a
  // `coopMember` boolean; chainlink #541 tracks it, and the plan card omits
  // the co-op badge instead of inventing the field client-side.
  plan?: string;
  // Monthly send COUNT — activity telemetry only, NOT a cap. comail is
  // rate-based (hourly/daily); there is no monthly cap (chainlink #868).
  // Optional: pre-#536 backends omit it, and the SPA hides the activity
  // figure when missing or zero.
  monthlyUsed?: number;
  // Operative sending-domain ceiling, resolved + founder-aware by the
  // backend (chainlink #993): founders get 3 even with paid tiers off.
  // The SPA renders "<n> of <domainCap>" from this — never a hardcoded
  // per-plan map, which would be blind to founder status. Optional so a
  // pre-#993 cached response degrades gracefully to the plan-copy fallback.
  domainCap?: number;
  // In-flight wizard rows the user hasn't verified yet (chainlink #507).
  // Optional + may be omitted when empty so existing consumers keep
  // working unchanged.
  pendingDomains?: PendingDomainSummary[];
  // Account-deletion cooldown state (chainlink #471 / Gitea #655).
  // Optional because the backend agent's endpoint may land after the
  // UI does — when absent, the banner and the scheduled landing simply
  // render "no deletion pending" / suppress themselves. Both timestamps
  // are RFC 3339 strings; the SPA formats them to YYYY-MM-DD locally
  // so we don't depend on backend-side date formatting.
  pendingDeletion?: boolean;
  deletionScheduledAt?: string;
  cooldownEndsAt?: string;
  // FeaturePaidTiers kill switch mirror (chainlink #532). When false
  // (default), commercial-tier surfaces stay hidden client-side and the
  // /pricing CTA is suppressed.
  paidTiersEnabled?: boolean;
  // State-machine gate from internal/admin/ui canAddDomain. Mirrors
  // CanAddDomainStatus in internal/admin/ui/apitypes.go: when
  // `allowed` is false, the dashboard disables the Add Domain button
  // and surfaces `reason` so the user knows why.
  canAddDomain?: CanAddDomainStatus;
  // ATMOS_FEATURE_SENT_EMAILS flag mirror (chainlink #1000). When false
  // (the default) the dashboard hides the "Sent emails" link so a member
  // never lands on a page whose API 404s. Optional so pre-#1000 backends
  // (which omit the field) read as undefined → falsy → link hidden.
  sentEmailsEnabled?: boolean;
  // ATMOS_FEATURE_BUILDERS_CONSOLE flag mirror (chainlink #1583). The single
  // UI-shell gate for the redesigned full-width "comail for builders" console.
  // When false (the default) the frontend serves the legacy /account pages and
  // a console page bounces to /account, so the console bakes dark until an
  // operator flips the flag per-DID. Optional so pre-#1583 backends (which omit
  // the field) read as undefined → falsy → legacy pages. UI-shell gate only:
  // each page's data still respects its own backend flag.
  buildersConsoleEnabled?: boolean;
  // ATMOS_FEATURE_INBOUND_APPS mirror. The builders console uses this same
  // per-DID gate before loading member-owned inbound endpoints and routes,
  // whose APIs return 404 while the feature is disabled.
  inboundAppsEnabled?: boolean;
  // Public builder origin supplied by the backend only for an enabled DID.
  // The legacy /account shell uses it to start the nonce-bound cross-host
  // session handoff without hardcoding production or staging hostnames.
  buildersConsoleUrl?: string;
  // Cross-product navigation gates. Both default closed when omitted so a
  // frontend talking to an older backend never reveals inaccessible links.
  inboxEnabled?: boolean;
  // ATMOS_FEATURE_DOMAIN_OFFERINGS flag mirror (chainlink #1562). When false
  // (the default) the domain-detail Offering tab stays dark and its API 404s.
  // Optional so pre-#1562 backends read as undefined → falsy.
  domainOfferingsEnabled?: boolean;
  // ATMOS_FEATURE_BOUNCES flag mirror (chainlink #1346). When false (the
  // default) the dashboard hides the "Bounces" link so a member never
  // lands on a page whose API 404s. Optional so pre-#1346 backends (which
  // omit the field) read as undefined → falsy → link hidden.
  bouncesEnabled?: boolean;
  // ATMOS_FEATURE_ALIAS_FORWARDING flag mirror (chainlink #1100 part
  // 3/5, gitea #1427). When false (the default) the dashboard hides the
  // "Email aliases" link so a member never lands on a page whose API
  // 404s. Optional so pre-#1427 backends (which omit the field) read as
  // undefined → falsy → link hidden.
  aliasForwardingEnabled?: boolean;
  // ATMOS_FEATURE_MEMBER_EVENTS flag mirror (chainlink #1350). When false
  // (the default) the dashboard hides the "Events" link so a member never
  // lands on a page whose API 404s while the surface ships dark. Optional
  // so pre-#1350 backends (which omit the field) read as undefined →
  // falsy → link hidden.
  memberEventsEnabled?: boolean;
  // ATMOS_FEATURE_SUPPRESSIONS flag mirror (chainlink #1347). When false
  // (the default) the dashboard hides the "Suppressions" link so a member
  // never lands on a page whose API 404s. Optional so pre-#1347 backends
  // (which omit the field) read as undefined → falsy → link hidden. Mirrors
  // sentEmailsEnabled (#1000).
  suppressionsEnabled?: boolean;
  // ATMOS_FEATURE_DMARC_DETAIL flag mirror (chainlink #1351). When false
  // (the default) the DMARC health page hides the per-report drill-down
  // link so a member never lands on a page whose API 404s. Distinct from
  // the per-domain dmarcHealthEnabled (#1007): the overview and the
  // per-report detail ship behind independent kill switches. Optional so
  // pre-#1351 backends read as undefined → falsy → link hidden.
  dmarcDetailEnabled?: boolean;
  // ATMOS_FEATURE_REPUTATION_LANDING flag mirror (chainlink #1352). When
  // false (the default) the dashboard hides the "Reputation" link so a member
  // never lands on a page whose API 404s while the surface ships dark.
  // Optional so pre-#1352 backends read as undefined → falsy → link hidden.
  // Mirrors sentEmailsEnabled (#1000) / suppressionsEnabled (#1347).
  reputationLandingEnabled?: boolean;
  // ATMOS_FEATURE_RULES_FILTERS flag mirror (chainlink #1368). When false
  // (the default) the dashboard hides the "Rules" link so a member never
  // lands on a page whose API 404s while the surface ships dark. Optional so
  // pre-#1368 backends read as undefined → falsy → link hidden. Mirrors
  // sentEmailsEnabled (#1000) / suppressionsEnabled (#1347).
  rulesFiltersEnabled?: boolean;
  // ATMOS_FEATURE_VACATION_RESPONDER flag mirror (chainlink #1372). When
  // false (the default) the dashboard hides the "Vacation" link so a member
  // never lands on a page whose API 404s while the surface ships dark.
  // Optional so pre-#1372 backends read as undefined -> falsy -> link hidden.
  // Mirrors sentEmailsEnabled (#1000) / suppressionsEnabled (#1347).
  vacationResponderEnabled?: boolean;
  // Inbox/BYOMC flag mirror (chainlink #1626, epic #1624). When false (the
  // default, owner-only until permissioned data ships) the dashboard hides
  // the "Connected clients" link so a member never lands on the app-passwords
  // page whose API 404s. Optional so pre-#1626 backends read undefined ->
  // falsy -> link hidden. Same gate the /account/app-passwords endpoints use.
  byomcEnabled?: boolean;
  // Effective sending limits + graduation dates (chainlink #838). The
  // per-DID warming limit that actually binds the member, derived
  // server-side from member.CreatedAt + the warming config — the same
  // values submission enforces. The dashboard leads with these (and the
  // graduation date) — sending is rate-based, not metered by month
  // (chainlink #868). All optional: a pre-enrollment session (no member row) omits
  // them, and pre-#838 backends won't emit them either.
  currentTier?: "warming" | "ramping" | "warmed";
  effectiveHourlyLimit?: number;
  effectiveDailyLimit?: number;
  // Current-window send counts (chainlink #886): numerators for the
  // hourly/daily usage bars, against effectiveHourlyLimit/effectiveDailyLimit.
  // Present whenever there's a member row; pre-#886 backends omit them.
  hourlyUsed?: number;
  dailyUsed?: number;
  // Graduation dates (YYYY-MM-DD). rampingAt: warming→ramping;
  // warmedAt: ramping→full configured limits. Omitted when no member row.
  rampingAt?: string;
  warmedAt?: string;
  // Authoritative "Day N of M" counter (chainlink #849), derived
  // server-side from the same UTC clock that drives tier enforcement.
  // The card renders these verbatim — never recompute the day in the
  // browser, which drifted to "Day 15 of 14" at the UTC/local boundary.
  // warmingDay is clamped to [1, warmingTotalDays]. Omitted by a
  // pre-#849 backend, in which case the card falls back to the local
  // computation.
  warmingDay?: number;
  warmingTotalDays?: number;
}

// CanAddDomainStatus mirrors the Go-side CanAddDomainStatus.
// `target` is a path the SPA can deep-link to (typically /account or
// /signup) for the next step.
export interface CanAddDomainStatus {
  allowed: boolean;
  reason: string;
  target: string;
}

// Account-deletion status probe response. Mirrors
// internal/admin/ui/apitypes.go AccountDeletionStatusResponse — used
// by /account/settings/delete and /account/settings/delete/scheduled
// when the backend gains a dedicated status endpoint. Until then the
// fields are read straight off AccountResponse.
export interface AccountDeletionStatusResponse {
  pending: boolean;
  requestedAt?: string;
  cooldownEndsAt?: string;
  reason?: string;
}

export interface DomainsListResponse {
  domains: DomainSummary[];
  hasOperatorLabel: boolean;
  labelsKnown: boolean;
}

// SentEmailRow mirrors internal/admin/ui apitypes.SentEmailRow
// (chainlink #1000). Envelope metadata only — no subject/body. Timestamps
// are RFC3339 UTC strings; deliveredAt is omitted until the message
// reaches a delivered state.
export interface SentEmailRow {
  recipient: string;
  sender: string;
  status: string;
  smtpCode?: number;
  messageId?: string;
  sentAt: string;
  deliveredAt?: string;
}

// SentEmailsResponse mirrors internal/admin/ui apitypes.SentEmailsResponse.
// Rows are newest-first, scoped to the session DID. limit/offset echo the
// clamp the backend applied; hasMore is a cheap "there may be another
// page" hint (true when a full page came back).
export interface SentEmailsResponse {
  rows: SentEmailRow[];
  limit: number;
  offset: number;
  hasMore: boolean;
  availableDomains: string[];
  domain?: string;
  status?: string;
}

// MemberEventsResponse mirrors internal/admin/ui apitypes.MemberEventsResponse
// (chainlink #1350). Events are newest-first (event_timestamp DESC, id DESC),
// scoped to the session DID — a member only ever sees their own relay events.
// nextCursor is the opaque keyset token to pass back as ?cursor= to fetch the
// next page; empty/absent means there is no older page (the SPA hides the
// "Older" button then). Cursor pagination is stable under concurrent inserts,
// so paging never repeats or skips a seen event.
export interface MemberEventsResponse {
  events: MemberEventRow[];
  nextCursor: string;
}

// MemberEventRow mirrors internal/admin/ui apitypes.MemberEventRow — the
// non-sensitive projection of one relay event on the /account/events timeline.
// eventType/actionName say what happened; recipientDomain/senderDomain say to
// whom; deliveryStatus/smtpCode/reason carry the delivery outcome; verdicts/
// labelsApplied are the short rule-name summaries that fired; timestamp is the
// RFC3339 UTC event time. Optional fields are omitted (not null) when the
// event carries no value for them, so the SPA renders "–" for absent data.
export interface MemberEventRow {
  eventType: string;
  actionName: string;
  recipientDomain?: string;
  senderDomain?: string;
  deliveryStatus?: string;
  smtpCode?: number;
  reason?: string;
  verdicts: string[];
  labelsApplied: string[];
  timestamp: string;
}

// SuppressionRow mirrors internal/admin/ui apitypes.SuppressionRow
// (chainlink #1347). Metadata-only — recipient, source, when it was
// recorded. No message content. SuppressedAt is an RFC3339 UTC string.
// Mirrors SentEmailRow's metadata-only contract (#1000).
export interface SuppressionRow {
  recipient: string;
  source: string;
  suppressedAt: string;
}

// SuppressionsResponse mirrors internal/admin/ui apitypes.SentEmailsResponse.
// Rows are newest-first, scoped to the session DID. limit/offset echo the
// clamp the backend applied; hasMore is a cheap "there may be another
// page" hint (true when a full page came back). Mirrors
// SentEmailsResponse (#1000).
export interface SuppressionsResponse {
  rows: SuppressionRow[];
  limit: number;
  offset: number;
  hasMore: boolean;
}

// RuleCondSpec mirrors internal/admin/ui apitypes.RuleCondSpec (chainlink
// #1368). Exactly one of from/to/subject/header is set; a header condition
// additionally sets value. The JSON form of one match condition.
export interface RuleCondSpec {
  from?: string;
  to?: string;
  subject?: string;
  header?: string;
  value?: string;
}

// RuleRow mirrors internal/admin/ui apitypes.RuleRow (chainlink #1368). One
// member-owned inbound filter rule: a destination collection (standard:
// inbox/sent/drafts/junk/trash, or one of the member's own folders) and an
// AND-ed list of conditions; the first matching rule wins at delivery.
// position is the evaluation order (0 first). enabled false means the rule
// is stored but skipped at delivery.
export interface RuleRow {
  id: string;
  position: number;
  dest: string;
  conds: RuleCondSpec[];
  enabled: boolean;
}

// RuleSpec is the request body for POST/PUT /api/v1/account/rules{,/:id}
// (chainlink #1368): the destination + conditions (+ enabled on update) for a
// rule. The member DID is NOT in the body — it comes only from the session.
export interface RuleSpec {
  dest: string;
  conds: RuleCondSpec[];
  enabled: boolean;
}

// RulesResponse mirrors internal/admin/ui apitypes.RulesResponse (chainlink
// #1368). Rows are in evaluation order (position ASC), scoped to the session
// DID. A member with no rules returns an empty rows array.
export interface RulesResponse {
  rules: RuleRow[];
}

// ReputationOverall mirrors internal/admin/ui apitypes.ReputationOverall
// (chainlink #1352). The DID-scoped overall aggregate on the reputation
// landing: send/bounce/complaint counts over a rolling 30-day window plus
// the current suspension state. DID-scoped to the session member. Since/Until
// are RFC3339 UTC strings.
export interface ReputationOverall {
  window: string;
  since: string;
  until: string;
  total: number;
  bounces: number;
  complaints: number;
  suspendedNow: boolean;
}

// ReputationDomainRow mirrors internal/admin/ui apitypes.ReputationDomainRow
// (chainlink #1352). One owned domain's per-domain reputation snapshot: 14-day
// deliverability counters + 30-day DMARC pass-rate aggregate. The domain list
// is sourced ONLY from ListMemberDomains(session did) — a member never sees
// another member's domain row.
export interface ReputationDomainRow {
  domain: string;
  deliverabilityPath?: string;
  dmarcPath?: string;
  sent14d: number;
  bounced14d: number;
  complaints14d: number;
  dmarcTotal30d: number;
  dmarcPass30d: number;
  dmarcFail30d: number;
  dmarcPassRate30d: number;
}

// ReputationLandingResponse mirrors internal/admin/ui
// apitypes.ReputationLandingResponse (chainlink #1352). The member-facing
// reputation landing: an overall DID-scoped aggregate plus a per-owned-domain
// table. Domains is always non-nil (empty array when the member owns none).
export interface ReputationLandingResponse {
  did: string;
  handle?: string;
  overall: ReputationOverall;
  domains: ReputationDomainRow[];
  deliverabilityPath?: string;
  dmarcPath?: string;
}

// BounceRow mirrors internal/admin/ui apitypes.BounceRow (chainlink
// #1346). Envelope metadata only — no subject/body. bounceKind is
// "bounce_hard" | "bounce_soft" | "" (the latest feedback_events
// classification; "" means no feedback row landed yet). bouncedAt is an
// RFC3339 UTC string.
export interface BounceRow {
  recipient: string;
  bounceKind: string;
  smtpCode?: number;
  messageId?: string;
  bouncedAt: string;
}

// BouncesResponse mirrors internal/admin/ui apitypes.BouncesResponse.
// Rows are newest-first, scoped to the session DID. limit/offset echo
// the clamp the backend applied; hasMore is a cheap "there may be
// another page" hint (true when a full page came back).
export interface BouncesResponse {
  rows: BounceRow[];
  limit: number;
  offset: number;
  hasMore: boolean;
}

// Per-domain detail (GET /api/v1/account/domains/{domain}). Mirrors
// internal/admin/ui/apitypes.go DomainDetailResponse.
export interface DomainDetailResponse {
  domain: string;
  did: string;
  handle?: string;
  createdAt: string;
  dkimSelector?: string;
  dkimRsaName?: string;
  // Raw logical TXT value for provider dashboards. Zone-file renderers
  // split values longer than 255 bytes into adjacent quoted strings.
  dkimRsaRecord?: string;
  dkimEdName?: string;
  dkimEdRecord?: string;
  spfValue: string;
  dmarcValue: string;
  relayPublicIP?: string;
  attestationPublished: boolean;
  attestationRkey?: string;
  attestationPublishedAt?: string;
  hasOperatorLabel: boolean;
  hasRelayLabel: boolean;
  labelsKnown: boolean;
  contactEmail?: string;
  // True when the user's PDS holds an at.marque.domain/<domain>
  // record. Drives the 1-click Marque DNS publish banner on the
  // per-domain detail page.
  marqueDetected: boolean;
  // True when the user's PDS already holds an at.marque.dns/<domain>
  // record — meaning a prior publish OAuth (legacy or bundle) wrote
  // the records and Marque is now syncing. Suppresses the
  // "Publish via Marque" banner so the user isn't re-prompted to
  // publish what's already live (chainlink #521).
  marqueDNSPublished?: boolean;
  // Sending-DNS checks. DKIM must match the stored signing keys;
  // SPF, DMARC, and MX use the DNS verifier's checks.
  verificationChecked?: boolean;
  dkimVerified?: boolean;
  // Live key comparison shared with the sending check.
  dkimDNS?: {
    rsa: "match" | "mismatch" | "missing" | "unavailable";
    ed25519: "match" | "mismatch" | "missing" | "unavailable";
  };
  spfVerified?: boolean;
  dmarcVerified?: boolean;
  mxVerified?: boolean;
  mxRecords?: Array<{ host: string; preference: number }>;
  // Per-record failure strings emitted by the labeler's verifier
  // (e.g. "DMARC: policy is none (must be quarantine or reject)",
  // "DKIM: no record for selector atmos20260516r",
  // "SPF: no v=spf1 record found"). Surfaced so a member whose
  // pill is "pending" can self-diagnose without operator help.
  // Absent when verification didn't run or every check passed.
  // The SPA filters out MX-prefixed entries — the labeler doesn't
  // gate on MX (sending-only domains legitimately have none).
  verificationFailures?: string[];
  // Domain-control TXT (chainlink #499 / #500). True when domain control
  // is proven — via the canonical _atmos-control record, a matching
  // _atproto record, or handle authority. The Astro page reads this to
  // (a) gate the Force re-label button and (b) flip the Domain control
  // section's pill between pending and verified.
  domainControlVerified?: boolean;
  // DomainControlConflictDid (chainlink #865 / #878 / #922). Set when
  // _atproto.<domain> is held by a DID other than the member's — the domain
  // is also another atproto account's handle, so its _atproto record points
  // elsewhere. Purely informational now: control is proven through the
  // canonical _atmos-control record either way, so the page surfaces a short
  // "heads up" note when this is present. Empty in the normal case.
  domainControlConflictDid?: string;
  // AtmosControlHost / AtmosControlValue (chainlink #865 / #878 / #922). The
  // comail domain-control record: "_atmos-control.<domain>" and
  // "did=<member DID>". Decoupled from atproto handle resolution, an accepted
  // proof in all cases. ALWAYS present for an enrolled domain (harmless string
  // construction) so the page can render it whether it's the primary record or
  // the "also accepted" alternative. Use atmosControlCanonical to decide which.
  atmosControlHost?: string;
  atmosControlValue?: string;
  // AtmosControlCanonical (chainlink #923, narrowing #922). Tells the page
  // which control record to present as the primary "publish this" record. The
  // axis is whether the domain is already control-verified through its _atproto
  // record (so existing-working users see no churn). True only when the handle
  // does NOT match the domain AND the domain is NOT verified via _atproto:
  //   - handle == domain                 → false (handle covers control)
  //   - verified via _atproto             → false (_atproto stays primary, shown ✓)
  //   - verified via atmos-control / collision / new / unverified → true
  // When false, _atproto is the canonical control record and _atmos-control is
  // the optional "also accepted" alternative. NOT gated on marqueDetected (that
  // drives only the publish banner). Purely UI framing — the verifier accepts
  // handle authority, _atmos-control, AND _atproto regardless.
  atmosControlCanonical?: boolean;
  // CanForceRelabel (chainlink #499). True when the relay has a wired
  // LabelReverifier — the Astro page ANDs this with the all-DNS-green
  // state before surfacing the Force re-label affordance so clicks
  // never hit a 503.
  canForceRelabel?: boolean;
  // Reconciliation lifecycle (chainlink #900). Sourced from the labeler's
  // attestations table (NOT the live-DNS pills above) so the page can
  // render a human status line explaining WHY a domain isn't verified yet.
  // All absent when the labeler is unwired/unreachable — the page falls
  // back to the per-section DNS pills.
  verificationStatus?: "pending" | "verified" | "failed";
  verificationFailureKind?: "transient" | "action_required" | "";
  verificationReason?: string;
  verificationAttemptCount?: number;
  nextCheckAt?: string;
  // HandleMatchesDomain (chainlink #364 / #500). True when the session
  // handle equals the enrolled domain — handle authority proves
  // control, so the _atproto.<domain> TXT becomes optional.
  handleMatchesDomain?: boolean;
  canTestSend: boolean;
  canTestSendReason?: string;
  // Per-receiver send-test rows (chainlink #495). Empty / absent when
  // the test-send gate is closed or no tests have been issued yet —
  // the SPA hides the results panel in that case.
  sendTestResults?: DomainDetailTestResult[];
  // Mirrors the ATMOS_FEATURE_DMARC_HEALTH gate (chainlink #1007). When
  // false/absent (default), the per-domain page hides the "View DMARC
  // health" link so members aren't sent to an empty page — the relay
  // doesn't yet collect rua reports for member domains.
  dmarcHealthEnabled?: boolean;
}

// One row in DomainDetailResponse.sendTestResults. Mirrors
// internal/admin/ui/apitypes.go DomainDetailTestResult.
export interface DomainDetailTestResult {
  receiver: string;
  sentAt: string;
  // "delivered" | "bounced" | "deferred" | "queued" — kept as a free-form
  // string so a new state added on the backend doesn't break the SPA.
  state: string;
}

// Enrollment funnel resume probe (GET /api/v1/enroll/resume). The SPA
// reads this on /signup load to skip steps the user already completed.
export type EnrollResumeState =
  | "needs-contact-step"
  | "needs-domain-entry"
  | "needs-attestation-publish"
  | "complete";

export interface EnrollResumeResponse {
  state: EnrollResumeState;
  did?: string;
  handle?: string;
  domain?: string;
}

// Publish-attestation kickoff (POST /api/v1/account/domains/{d}/publish-attestation).
export interface PublishAttestationResponse {
  authorize_url: string;
}

// VerifyState — JSON twin of the DNS-publish + verify wizard
// (chainlink #717 / #574 slice 5). Mirrors VerifyStateResponse in
// internal/admin/ui/apitypes.go. Phase strings:
//   - "pending"  — no member-domain row yet; user must publish the
//     `_atmos-enroll.<domain>` TXT then POST /verify.
//   - "verified" — member-domain row landed; DKIM/SPF/DMARC values
//     surface and the attestation-publish CTA appears.
export type VerifyStatePhase = "pending" | "verified";

export interface VerifyStateRecord {
  name: string;
  type: string;
  expectedValue: string;
  required: boolean;
  verified: boolean;
}

export interface VerifyStateRecords {
  atmosVerify?: VerifyStateRecord;
  // Canonical comail domain-control record (_atmos-control.<domain> TXT
  // did=<did>), the verifier's preferred proof — independent of atproto
  // handle resolution (chainlink #865 / #878 / #922). Primary control
  // record; atprotoControl below is the accepted-alternative fallback.
  atmosControl?: VerifyStateRecord;
  atprotoControl?: VerifyStateRecord;
  dkimRsa?: VerifyStateRecord;
  dkimEd?: VerifyStateRecord;
  spf?: VerifyStateRecord;
  dmarc?: VerifyStateRecord;
}

export interface VerifyStateResponse {
  domain: string;
  did: string;
  handle?: string;
  phase: VerifyStatePhase;
  // Pending-phase only: enrollment token that drives the POST /verify
  // submit. Empty in the verified phase.
  token?: string;
  // RFC3339 expiry of the pending row. Empty when no row exists.
  expiresAt?: string;
  records: VerifyStateRecords;
  marqueDetected: boolean;
  handleMatchesDomain: boolean;
  verificationChecked: boolean;
  // Verified-phase only: base DKIM selector for the publish-attestation
  // form hidden input.
  dkimSelector?: string;
  // Verified-phase only: the next-step CTA URL the SPA POSTs to.
  attestationPublishURL?: string;
  attestationPublished: boolean;
  // Optional inline error — surfaced when the pending row can't be
  // located or the previous POST hit /admin/enroll and was rejected.
  error?: string;
}

// Account email (GET + POST /api/v1/account/email). Mirrors
// internal/admin/ui/apitypes.go EmailResponse / EmailChangeResponse.
// Replaces the Templ AccountEmailForm render (chainlink #458 Phase 3).
export interface EmailResponse {
  did: string;
  handle?: string;
  contactEmail?: string;
  pendingEmail?: string;
  emailVerified: boolean;
}

export interface EmailChangeResponse {
  pendingEmail: string;
  confirmationDispatched: boolean;
}

// Account API keys (GET /api/v1/account/api-keys, POST /api/v1/account/
// regenerate). Mirrors internal/admin/ui/apitypes.go APIKeysResponse /
// RegenerateResponse. Replaces the Templ AccountAPIKeysList render
// (chainlink #458 Phase 4).
export interface APIKeysRow {
  domain: string;
  createdAt: string;
  // RFC3339 UTC timestamp of the most recent successful API key auth
  // (SMTP submit, REST /v1/send, /member/status). Absent when the key
  // has never been used or when the relay version predates the field.
  lastUsedAt?: string;
  // RFC3339 UTC timestamp of the most recent key rotation. Absent when
  // the original enrollment-minted key is still in use, or when the
  // relay version predates the field.
  keyRegeneratedAt?: string;
}

export interface APIKeysResponse {
  did: string;
  handle?: string;
  rows: APIKeysRow[];
  // Multi-key model (chainlink #350). An account owns multiple named
  // keys, each scoped to one domain or to all account domains. `rows`
  // above is the legacy per-domain shape, retained for backends that
  // predate the decoupling; the page reads `keys` exclusively.
  keys?: APIKey[];
  // Owned sending domains, for the create-key scope picker.
  domains?: string[];
}

// One named account API key (chainlink #350). The plaintext is never
// present here: it is shown once at creation in CreateAPIKeyResponse
// and is not retrievable afterward.
export interface APIKey {
  id: string;
  name: string;
  // The single domain this key is scoped to. Absent/"" when allDomains
  // is true.
  scopeDomain?: string;
  allDomains: boolean;
  createdAt: string;
  // RFC3339 UTC timestamp of the most recent successful auth. Absent
  // when the key has never been used.
  lastUsedAt?: string;
  // RFC3339 UTC timestamp of revocation. Absent when the key is live.
  revokedAt?: string;
  revoked: boolean;
}

export interface CreateAPIKeyRequest {
  name: string;
  // "" = all account domains; otherwise a single owned domain.
  scopeDomain: string;
}

export interface CreateAPIKeyResponse {
  id: string;
  name: string;
  scopeDomain?: string;
  allDomains: boolean;
  // Plaintext key, shown exactly once. Never returned by the list
  // endpoint.
  apiKey: string;
}

// BYOMC app-passwords (chainlink #1625/#1626, epic #1624). A member mints named
// app-passwords to log an external mail client (Thunderbird, Apple Mail) into
// their Stalwart mailbox over IMAPS/SMTPS via the relay's L4 proxy (#1628).
// Mirrors internal/admin/ui/apitypes.go AppPasswordsResponse / AppPasswordRow /
// AppPasswordIssued. The plaintext is NEVER present in the list — it is shown
// exactly once at creation in CreateAppPasswordResponse.appPassword.
export interface AppPasswordRow {
  id: string;
  name: string;
  // RFC3339 UTC creation timestamp. May be empty if the backend doesn't
  // expose one.
  created: string;
  // RFC3339 UTC timestamp of the most recent successful auth. Absent when
  // the app-password has never been used.
  lastUsed?: string;
}

export interface AppPasswordsResponse {
  appPasswords: AppPasswordRow[];
}

export interface CreateAppPasswordRequest {
  name: string;
}

export interface CreateAppPasswordResponse {
  id: string;
  name: string;
  created: string;
  // Plaintext app-password, shown exactly once. Never returned by the list
  // endpoint.
  appPassword: string;
}

export interface RegenerateResponse {
  domain: string;
  apiKey: string;
}

// Deliverability (GET /api/v1/account/domains/{domain}/deliverability).
// Mirrors internal/admin/ui/apitypes.go DeliverabilityResponse. Same
// data the legacy Templ DeliverabilityPage rendered — 14-day counts,
// daily sparkline, warming-tier copy, account-status banner.
export interface BounceCodeBucket {
  code: number;
  count: number;
  class: "permanent" | "transient" | "unknown";
}

export interface BounceBreakdown {
  permanent: number;
  transient: number;
  unknown: number;
  codes: BounceCodeBucket[];
}

export interface DeliverabilityResponse {
  domain: string;
  did: string;
  handle?: string;
  // "active" | "suspended" | "no_domain" | etc. The shell renders a
  // red banner when status==="suspended".
  status: string;
  suspendReason?: string;
  sent14d: number;
  bounced14d: number;
  complaints14d: number;
  bounceRate: number; // 0.0–1.0
  dailySends: number[]; // 14 buckets, oldest-to-newest
  // Per-day bounce + complaint histograms, aligned 1:1 with dailySends
  // (same 14 oldest-to-newest buckets) so all three overlay on one chart.
  dailyBounces: number[];
  dailyComplaints: number[];
  // 14-day SMTP-code bounce rollup. permanent=5xx, transient=4xx,
  // unknown=0/other. codes is most-frequent-first; empty when no bounces.
  bounceBreakdown: BounceBreakdown;
  hourlyLimit: number;
  dailyLimit: number;
  // "warming" | "ramping" | "warmed" — empty when the field has the
  // pre-computed-on-server value. The shell hides the Warming section
  // when warmingTier === "warmed".
  warmingTier: string;
  // Human-readable form ("Warming (0–7 days)", "Ramping (7–14 days)").
  // Empty for the warmed tier.
  warmingLabel?: string;
  // Graduation dates (YYYY-MM-DD) for the warming timeline (chainlink
  // #846). rampingAt: warming→ramping (CreatedAt+7d); warmedAt:
  // ramping→full limits (CreatedAt+14d). Present whenever a member row
  // exists; pre-#846 backends omit them.
  rampingAt?: string;
  warmedAt?: string;
  // Smart alerts (gitea #268): contextual warning/info/success banners
  // with a recommended action, computed server-side. `[]` when quiet;
  // optional only so a dist tree newer than its backend degrades to
  // "no banners" instead of crashing.
  alerts?: DeliverabilityAlert[];
}

// One smart-alert banner on the deliverability page (gitea #268).
// Mirrors internal/admin/ui/apitypes.go DeliverabilityAlert. `id` is
// the stable key the shell combines with the domain for cookie-backed
// dismissal (30-day expiry).
export interface DeliverabilityAlert {
  id: string;
  type: "warning" | "info" | "success";
  message: string;
  action?: string;
}

// DMARC aggregate-report health
// (GET /api/v1/account/domains/{domain}/dmarc). Mirrors
// internal/admin/ui/apitypes.go DMARCHealthResponse (chainlink #997).
// The member-facing twin of the operator reputation dashboard's
// per-domain DMARC row: 7-day/30-day pass-rate aggregates, a colour-coded
// health status, a 30-day daily trend, and the most recent reporters.
export interface DMARCHealthResponse {
  domain: string;
  did: string;
  handle?: string;
  // "healthy" | "warning" | "critical" | "no-data". Drives the badge
  // colour; "no-data" means fewer than the operator's min-records floor.
  status: string;
  total7d: number;
  pass7d: number;
  fail7d: number;
  passRate7d: number; // 0.0–1.0
  total30d: number;
  pass30d: number;
  fail30d: number;
  passRate30d: number; // 0.0–1.0
  otherTotal7d: number;
  otherPass7d: number;
  otherFail7d: number;
  otherTotal30d: number;
  otherPass30d: number;
  otherFail30d: number;
  dailyTrend: DMARCHealthDay[]; // up to 30 days, oldest-to-newest
  recentReports: DMARCHealthReport[];
}

export interface DMARCHealthDay {
  date: string; // "YYYY-MM-DD"
  passCount: number;
  failCount: number;
}

export interface DMARCHealthReport {
  // Stable report identifier for the independently-gated detail endpoint.
  id: number;
  orgName: string;
  reporterEmail?: string;
  dateBegin: string; // "YYYY-MM-DD"
  dateEnd: string; // "YYYY-MM-DD"
  policy?: string;
}

// DMARC report DETAIL
// (GET /api/v1/account/domains/{domain}/dmarc/{report}). Mirrors
// internal/admin/ui/apitypes.go DMARCReportDetailResponse (chainlink
// #1351). The member-facing twin of the operator reputation dashboard's
// per-report drill-down: one aggregate report header + its per-source-IP
// record rows. Ownership is enforced server-side (report.domain ->
// member_did); a non-owned/non-matching request 404s (never 403) and
// never reaches this shape.
export interface DMARCReportDetailResponse {
  domain: string;
  did: string;
  handle?: string;
  report: DMARCReportHeader;
  // Always non-nil (empty array when the report has no records).
  records: DMARCRecordRow[];
}

export interface DMARCReportHeader {
  id: number;
  orgName: string;
  reporterEmail?: string;
  domain: string;
  dateBegin: string; // "YYYY-MM-DD"
  dateEnd: string; // "YYYY-MM-DD"
  policy?: string;
  adkim?: string;
  aspf?: string;
  ingestedAt?: string; // RFC3339 (UTC)
}

export interface DMARCRecordRow {
  sourceIp: string;
  count: number;
  // "none" (delivered) | "quarantine" | "reject"
  disposition?: string;
  dkimResult?: string;
  spfResult?: string;
  headerFrom?: string;
  dkimDomain?: string;
  spfDomain?: string;
  // "comail" when the source matches a configured relay egress IP.
  sourceClass: "comail" | "other";
}

// Outbound webhooks (chainlink #482 / #779). Mirrors
// internal/admin/ui/account_api_webhooks.go DTO shapes — keep the two
// in lockstep when fields are added.
export interface WebhookEndpoint {
  id: number;
  url: string;
  // CSV of event types or "*" for all. Server canonicalises on write.
  eventFilter: string;
  active: boolean;
  description?: string;
  createdAt: string;
  updatedAt: string;
  lastFiredAt?: string;
  lastStatus?: number;
  lastError?: string;
  deliveredCount: number;
  failedCount: number;
  // Populated only on create and rotate-secret responses, never on
  // list/get — the relay stores the raw secret and reveals it once.
  secret?: string;
}

export interface WebhookEndpointsResponse {
  endpoints: WebhookEndpoint[];
  // Closed enumeration of event types this relay version can emit.
  // The UI uses it to render the create-form's filter options without
  // hardcoding strings client-side.
  supportedEvents: string[];
}

export interface WebhookDelivery {
  id: string;
  endpointId: number;
  eventType: string;
  // "pending" | "delivered" | "dead"
  status: string;
  attemptCount: number;
  nextAttemptAt?: string;
  lastStatus?: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
  succeededAt?: string;
  deadAt?: string;
}

export interface WebhookDeliveriesResponse {
  deliveries: WebhookDelivery[];
}

export interface CreateWebhookEndpointRequest {
  url: string;
  eventFilter?: string;
  active?: boolean;
  description?: string;
}

// Builder inbound routing. These endpoints receive complete inbound messages;
// routes bind an exact localpart or catch-all to one endpoint. The surface is
// independently gated by ATMOS_FEATURE_INBOUND_APPS.
export interface InboundWebhookEndpoint {
  id: number;
  url: string;
  payloadMode: "raw" | "form";
  staticHeaders?: Record<string, string>;
  active: boolean;
  createdAt: string;
  disabledAt?: string;
  // Returned once on create, then omitted from list responses.
  secret?: string;
}

export interface InboundWebhookEndpointsResponse {
  endpoints: InboundWebhookEndpoint[];
}

export interface InboundWebhookCreateResponse {
  endpoint: InboundWebhookEndpoint;
}

export interface InboundRoute {
  id: number;
  match: string;
  domain: string;
  webhookEndpointId: number;
  enabled: boolean;
  createdAt: string;
  revokedAt?: string;
}

export interface InboundRoutesResponse {
  routes: InboundRoute[];
}

export interface InboundRouteResponse {
  route: InboundRoute;
}

// Email aliases (chainlink #1100 part 3/5, gitea #1427). Mirrors
// internal/admin/ui/account_api_aliases.go DTO shapes — keep the two
// in lockstep when fields are added. The whole surface is flag-gated
// behind ATMOS_FEATURE_ALIAS_FORWARDING: every endpoint 404s while the
// flag is off, so callers should treat a 404 as "feature not
// available" rather than an error.
export interface EmailAlias {
  id: number;
  localpart: string;
  domain: string;
  // One bare mailbox or a canonical comma-separated recipient circle.
  target: string;
  // False once revoked (or soft-disabled); a disabled alias never
  // resolves on the inbound path.
  enabled: boolean;
  createdAt: string;
  // Omitted while the alias is active.
  revokedAt?: string;
  // Omitted when the alias has never carried mail.
  lastForwardedAt?: string;
  // Best-effort count of forwarding bounces — a rising number usually
  // means the target mailbox is rejecting mail.
  bounceCount: number;
}

export interface EmailAliasesResponse {
  aliases: EmailAlias[];
}

export interface EmailAliasResponse {
  alias: EmailAlias;
}

// Domain offering (chainlink #1562). The owner's policy for handing out
// addresses on a verified domain. Mirrors internal/admin/ui offeringUI.
// GET /api/v1/account/domains/{domain}/offering (404 when none or the
// domain_offerings flag is off); PUT upserts. Provider policy determines
// whether requested automatic provisioning is effective.
export interface OfferingResponse {
  domain: string;
  did: string;
  // "open" | "allowlist" | "pdsUsers"
  eligibilityMode: string;
  // Required only for eligibilityMode === "pdsUsers".
  pdsEndpoint: string;
  // "account" is server-derived from the owner DID; "specific" is explicit.
  pdsScope: string;
  // Handles allowed to claim, for eligibilityMode === "allowlist".
  allowlist: string[];
  // Requested owner policy: "approval" or "auto".
  provisioning: string;
  // "mailbox" | "sending" | "both"
  accountType: string;
  tieToHandle: boolean;
  // Local parts nobody can claim. The default set (postmaster, abuse, …)
  // is always present and not removable.
  reserved: string[];
  minLength: number;
  // Total accounts this offering will hand out. Caps at 25 (tier 0).
  maxAccounts: number;
  // Per-claimant cap.
  perUserCap: number;
  accountability: string;
  // "draft" | "published" | "revoked"
  status: string;
  // at:// record URI once PDS publishing exists; empty today.
  recordUri: string;
  createdAt: string;
  updatedAt: string;
  providerDid: string;
  providerAutoAllowed: boolean;
  platformDefault: boolean;
  providerMaxAccounts: number;
  serviceReady: boolean;
  // Effective mode after applying provider readiness and safety policy.
  effectiveProvisioning: string;
}

export type DomainInboundMode = "external" | "none" | "forward_all" | "offering";

export interface DomainInboundModeResponse {
  domain: string;
  desiredMode: DomainInboundMode;
  effectiveMode: DomainInboundMode | "legacy_mixed";
  transitionStatus: "active" | "awaiting_dns" | "propagating" | "blocked";
  dnsClassification: "external" | "null" | "comail" | "mixed" | "missing" | "unknown";
  dnsMatchesDesiredMode: boolean;
  mxRecords: Array<{ host: string; preference: number }>;
  requiredMxHost: string;
  requiredMxPreference: number;
  nullMxValue: string;
  forwardTo?: string;
  // True for either a draft or published offering, so existing setup remains reachable.
  offeringConfigured: boolean;
  offeringPublished: boolean;
  offeringReceives: boolean;
  allocatedAddressCount: number;
  legacyMixed: boolean;
  requiresDomainConfirmation: boolean;
  // False only for the conservative state created before an operator saves
  // an incoming-mail choice.
  operatorChoiceRecorded: boolean;
  dnsMatchAt?: string;
  propagationEndsAt?: string;
  version: number;
  updatedAt: string;
}

// One address claim against an offering. Mirrors offeringClaimUI. The
// claimant is shown by HANDLE only (DIDs stay backend-only); claims are
// visible only to the domain owner — comail never publishes a claim
// registry (decision 2026-07-17-domain-offering-claim-privacy).
export interface OfferingClaim {
  id: number;
  domain: string;
  // Stable only within this offered domain; raw member DIDs stay backend-only.
  holderRef: string;
  // Resolved only for a pending request that needs an owner decision.
  claimantHandle: string;
  localpart: string;
  address: string;
  accountType: string;
  // "pending" | "approved" | "denied" | "blocked"
  status: string;
  // Denial reason, shown to the claimant.
  reason: string;
  createdAt: string;
  decidedAt?: string;
}
// GET /api/v1/account/domains/{domain}/offering/claims returns a BARE
// array (OfferingClaim[]), optionally filtered by ?status=. There is no
// wrapper object.

export interface OfferingAddressDirectoryRow {
  address: string;
  localpart: string;
  holderRef: string;
  owner: boolean;
  kind: string;
  accountType: string;
  state: string;
  source: string;
  mailboxProvisioned: boolean;
  messagesSent30d: number;
  messagesBounced30d: number;
  lastSenderActivityAt?: string;
  createdAt: string;
  updatedAt: string;
  lastAction?: OfferingAllocationActionSummary;
}

export interface OfferingAllocationActionSummary {
  action: "suspend" | "restore" | "release";
  status: "pending" | "succeeded" | "failed";
  reason: string;
  updatedAt: string;
}

export interface OfferingAddressDirectory {
  domain: string;
  allocatedAddresses: number;
  activeAddresses: number;
  addressHolders: number;
  pendingRequests: number;
  provisionedMailboxes: number;
  activeSenderAddresses30d: number;
  messagesSent30d: number;
  messagesBounced30d: number;
  windowStart: string;
  generatedAt: string;
  activityDaily: OfferingActivityDay[];
  addresses: OfferingAddressDirectoryRow[];
  historyTruncated: boolean;
}

export interface OfferingActivityDay {
  date: string;
  activeSenderAddresses: number;
  messagesSent: number;
  messagesBounced: number;
}

export interface CreateEmailAliasRequest {
  localpart: string;
  domain: string;
  target: string;
}

// legacyAccountURL returns the same-host legacy member dashboard. The public
// router deliberately reserves /account on build.comail.at for the old UI,
// while / remains the new console. Keeping this relative also avoids moving a
// host-only account cookie between origins.
export function legacyAccountURL(): string {
  return "/account";
}
