// Typed fetch wrapper and DTO contracts for `/api/v1/*` JSON endpoints.

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string };

export interface ApiFetchOptions extends RequestInit {
  /** Redirect to `/` on 401 (default: true). Set false for background probes
   *  where the caller handles 401 itself. Skipped when already on `/` to avoid
   *  a self-redirect loop. */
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
      // Ignore body read errors on failed responses.
    }
    return {
      ok: false,
      status: response.status,
      error: bodyText || response.statusText || `HTTP ${response.status}`,
    };
  }

  // Mutation endpoints often return 204/205 with no body.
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

export interface MeResponse {
  did?: string;
  handle?: string;
  authenticated: boolean;
}

// Present on DomainSummary only while a domain is warming or ramping; omitted
// once warmed.
export interface DomainWarming {
  tier: "warming" | "ramping";
  hourly: number;
  daily: number;
  day: number; // 1-based day of the ramp
  totalDays: number;
  warmedAt: string; // YYYY-MM-DD
}

export interface DomainSummary {
  domain: string;
  attestationPublished: boolean;
  createdAt: string;
  dkimSelector?: string;
  offeringStatus?: string;
  offeringProvisioning?: string;
  offeringDefault?: boolean;
  // Each domain warms on its own clock independently of account age.
  warming?: DomainWarming;
}

// Unverified domain setup still holding a slot against the member's domain cap.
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
  hasRelayLabel: boolean;
  // Shown only when true (earned reputation signal, no pending state).
  hasCleanSenderLabel: boolean;
  labelsKnown: boolean;
  domains: DomainSummary[];
  // Relay member plan ("self-host" | "personal" | "business" | "agency").
  plan?: string;
  // Monthly send count for activity display only; sending is rate-limited
  // hourly and daily rather than capped monthly.
  monthlyUsed?: number;
  // Authoritative sending-domain ceiling from the backend (includes founder overrides).
  domainCap?: number;
  pendingDomains?: PendingDomainSummary[];
  // RFC 3339 timestamps formatted locally to YYYY-MM-DD when pendingDeletion is true.
  pendingDeletion?: boolean;
  deletionScheduledAt?: string;
  cooldownEndsAt?: string;
  paidTiersEnabled?: boolean;
  canAddDomain?: CanAddDomainStatus;
  // Per-DID feature gates. Omitted/false flags keep unshipped routes hidden.
  sentEmailsEnabled?: boolean;
  buildersConsoleEnabled?: boolean;
  inboundAppsEnabled?: boolean;
  buildersConsoleUrl?: string;
  inboxEnabled?: boolean;
  domainOfferingsEnabled?: boolean;
  bouncesEnabled?: boolean;
  aliasForwardingEnabled?: boolean;
  memberEventsEnabled?: boolean;
  suppressionsEnabled?: boolean;
  dmarcDetailEnabled?: boolean;
  reputationLandingEnabled?: boolean;
  rulesFiltersEnabled?: boolean;
  vacationResponderEnabled?: boolean;
  byomcEnabled?: boolean;
  // Effective rate limits, current-window usage, and UTC graduation counters.
  currentTier?: "warming" | "ramping" | "warmed";
  effectiveHourlyLimit?: number;
  effectiveDailyLimit?: number;
  hourlyUsed?: number;
  dailyUsed?: number;
  rampingAt?: string;
  warmedAt?: string;
  // Server-computed UTC day counter; render verbatim to avoid local-timezone drift.
  warmingDay?: number;
  warmingTotalDays?: number;
}

export interface CanAddDomainStatus {
  allowed: boolean;
  reason: string;
  target: string;
}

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

// Envelope metadata only (no subject or body). Timestamps are RFC 3339 UTC.
export interface SentEmailRow {
  recipient: string;
  sender: string;
  status: string;
  smtpCode?: number;
  messageId?: string;
  sentAt: string;
  deliveredAt?: string;
}

export interface SentEmailsResponse {
  rows: SentEmailRow[];
  limit: number;
  offset: number;
  hasMore: boolean;
  availableDomains: string[];
  domain?: string;
  status?: string;
}

// Keyset-paginated member relay events; empty `nextCursor` marks the final page.
export interface MemberEventsResponse {
  events: MemberEventRow[];
  nextCursor: string;
}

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

export interface SuppressionRow {
  recipient: string;
  source: string;
  suppressedAt: string;
}

export interface SuppressionsResponse {
  rows: SuppressionRow[];
  limit: number;
  offset: number;
  hasMore: boolean;
}

// Exactly one of from/to/subject/header is set; `header` also uses `value`.
export interface RuleCondSpec {
  from?: string;
  to?: string;
  subject?: string;
  header?: string;
  value?: string;
}

export interface RuleRow {
  id: string;
  position: number;
  dest: string;
  conds: RuleCondSpec[];
  enabled: boolean;
}

export interface RuleSpec {
  dest: string;
  conds: RuleCondSpec[];
  enabled: boolean;
}

export interface RulesResponse {
  rules: RuleRow[];
}

export interface ReputationOverall {
  window: string;
  since: string;
  until: string;
  total: number;
  bounces: number;
  complaints: number;
  suspendedNow: boolean;
}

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

export interface ReputationLandingResponse {
  did: string;
  handle?: string;
  overall: ReputationOverall;
  domains: ReputationDomainRow[];
  deliverabilityPath?: string;
  dmarcPath?: string;
}

// Envelope metadata only; bounceKind is "bounce_hard" | "bounce_soft" | "".
export interface BounceRow {
  recipient: string;
  bounceKind: string;
  smtpCode?: number;
  messageId?: string;
  bouncedAt: string;
}

export interface BouncesResponse {
  rows: BounceRow[];
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface DomainDetailResponse {
  domain: string;
  did: string;
  handle?: string;
  createdAt: string;
  dkimSelector?: string;
  dkimRsaName?: string;
  // Raw logical TXT value; zone-file downloads split values >255 bytes into quoted chunks.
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
  marqueDetected: boolean;
  marqueDNSPublished?: boolean;
  verificationChecked?: boolean;
  dkimVerified?: boolean;
  dkimDNS?: {
    rsa: "match" | "mismatch" | "missing" | "unavailable";
    ed25519: "match" | "mismatch" | "missing" | "unavailable";
  };
  spfVerified?: boolean;
  dmarcVerified?: boolean;
  mxVerified?: boolean;
  mxRecords?: Array<{ host: string; preference: number }>;
  // Per-record verifier failure strings; callers filter out MX entries for sending-only domains.
  verificationFailures?: string[];
  domainControlVerified?: boolean;
  // Set when `_atproto.<domain>` points to a different DID; control still succeeds via `_atmos-control`.
  domainControlConflictDid?: string;
  atmosControlHost?: string;
  atmosControlValue?: string;
  // True when `_atmos-control` should be presented as the primary control record rather than `_atproto`.
  atmosControlCanonical?: boolean;
  canForceRelabel?: boolean;
  verificationStatus?: "pending" | "verified" | "failed";
  verificationFailureKind?: "transient" | "action_required" | "";
  verificationReason?: string;
  verificationAttemptCount?: number;
  nextCheckAt?: string;
  handleMatchesDomain?: boolean;
  canTestSend: boolean;
  canTestSendReason?: string;
  sendTestResults?: DomainDetailTestResult[];
  dmarcHealthEnabled?: boolean;
}

export interface DomainDetailTestResult {
  receiver: string;
  sentAt: string;
  state: string;
}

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

export interface PublishAttestationResponse {
  authorize_url: string;
}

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
  token?: string;
  expiresAt?: string;
  records: VerifyStateRecords;
  marqueDetected: boolean;
  handleMatchesDomain: boolean;
  verificationChecked: boolean;
  dkimSelector?: string;
  attestationPublishURL?: string;
  attestationPublished: boolean;
  error?: string;
}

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

export interface APIKeysRow {
  domain: string;
  createdAt: string;
  lastUsedAt?: string;
  keyRegeneratedAt?: string;
}

export interface APIKeysResponse {
  did: string;
  handle?: string;
  // Retained for backward compatibility with older per-domain payloads; UI reads `keys`.
  rows: APIKeysRow[];
  keys?: APIKey[];
  domains?: string[];
}

export interface APIKey {
  id: string;
  name: string;
  scopeDomain?: string;
  allDomains: boolean;
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
  revoked: boolean;
}

export interface CreateAPIKeyRequest {
  name: string;
  // Empty string scopes the key to all owned domains.
  scopeDomain: string;
}

export interface CreateAPIKeyResponse {
  id: string;
  name: string;
  scopeDomain?: string;
  allDomains: boolean;
  // Plaintext key returned once on creation and omitted from list responses.
  apiKey: string;
}

export interface AppPasswordRow {
  id: string;
  name: string;
  created: string;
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
  // Plaintext app-password returned once on creation.
  appPassword: string;
}

export interface RegenerateResponse {
  domain: string;
  apiKey: string;
}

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
  status: string;
  suspendReason?: string;
  sent14d: number;
  bounced14d: number;
  complaints14d: number;
  bounceRate: number; // 0.0–1.0
  // 14 daily buckets ordered oldest-to-newest across sends, bounces, and complaints.
  dailySends: number[];
  dailyBounces: number[];
  dailyComplaints: number[];
  bounceBreakdown: BounceBreakdown;
  hourlyLimit: number;
  dailyLimit: number;
  warmingTier: string;
  warmingLabel?: string;
  rampingAt?: string;
  warmedAt?: string;
  alerts?: DeliverabilityAlert[];
}

export interface DeliverabilityAlert {
  id: string;
  type: "warning" | "info" | "success";
  message: string;
  action?: string;
}

export interface DMARCHealthResponse {
  domain: string;
  did: string;
  handle?: string;
  status: string; // "healthy" | "warning" | "critical" | "no-data"
  total7d: number;
  pass7d: number;
  fail7d: number;
  passRate7d: number;
  total30d: number;
  pass30d: number;
  fail30d: number;
  passRate30d: number;
  otherTotal7d: number;
  otherPass7d: number;
  otherFail7d: number;
  otherTotal30d: number;
  otherPass30d: number;
  otherFail30d: number;
  dailyTrend: DMARCHealthDay[];
  recentReports: DMARCHealthReport[];
}

export interface DMARCHealthDay {
  date: string; // YYYY-MM-DD
  passCount: number;
  failCount: number;
}

export interface DMARCHealthReport {
  id: number;
  orgName: string;
  reporterEmail?: string;
  dateBegin: string;
  dateEnd: string;
  policy?: string;
}

export interface DMARCReportDetailResponse {
  domain: string;
  did: string;
  handle?: string;
  report: DMARCReportHeader;
  records: DMARCRecordRow[];
}

export interface DMARCReportHeader {
  id: number;
  orgName: string;
  reporterEmail?: string;
  domain: string;
  dateBegin: string;
  dateEnd: string;
  policy?: string;
  adkim?: string;
  aspf?: string;
  ingestedAt?: string;
}

export interface DMARCRecordRow {
  sourceIp: string;
  count: number;
  disposition?: string;
  dkimResult?: string;
  spfResult?: string;
  headerFrom?: string;
  dkimDomain?: string;
  spfDomain?: string;
  sourceClass: "comail" | "other";
}

export interface WebhookEndpoint {
  id: number;
  url: string;
  // CSV of event types or "*" for all.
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
  // Returned once on create and secret rotation; omitted on list/get.
  secret?: string;
}

export interface WebhookEndpointsResponse {
  endpoints: WebhookEndpoint[];
  supportedEvents: string[];
}

export interface WebhookDelivery {
  id: string;
  endpointId: number;
  eventType: string;
  status: string; // "pending" | "delivered" | "dead"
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

export interface InboundWebhookEndpoint {
  id: number;
  url: string;
  payloadMode: "raw" | "form";
  staticHeaders?: Record<string, string>;
  active: boolean;
  createdAt: string;
  disabledAt?: string;
  // Returned once on create; omitted on list responses.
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

export interface EmailAlias {
  id: number;
  localpart: string;
  domain: string;
  // Single mailbox or comma-separated recipient list.
  target: string;
  enabled: boolean;
  createdAt: string;
  revokedAt?: string;
  lastForwardedAt?: string;
  bounceCount: number;
}

export interface EmailAliasesResponse {
  aliases: EmailAlias[];
}

export interface EmailAliasResponse {
  alias: EmailAlias;
}

export interface OfferingResponse {
  domain: string;
  did: string;
  eligibilityMode: string; // "open" | "allowlist" | "pdsUsers"
  pdsEndpoint: string;
  pdsScope: string;
  allowlist: string[];
  provisioning: string; // "approval" | "auto"
  accountType: string; // "mailbox" | "sending" | "both"
  tieToHandle: boolean;
  reserved: string[];
  minLength: number;
  maxAccounts: number;
  perUserCap: number;
  accountability: string;
  status: string; // "draft" | "published" | "revoked"
  recordUri: string;
  createdAt: string;
  updatedAt: string;
  providerDid: string;
  providerAutoAllowed: boolean;
  platformDefault: boolean;
  providerMaxAccounts: number;
  serviceReady: boolean;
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
  offeringConfigured: boolean;
  offeringPublished: boolean;
  offeringReceives: boolean;
  allocatedAddressCount: number;
  legacyMixed: boolean;
  requiresDomainConfirmation: boolean;
  operatorChoiceRecorded: boolean;
  dnsMatchAt?: string;
  propagationEndsAt?: string;
  version: number;
  updatedAt: string;
}

// Claimants are exposed to the domain owner by handle/holderRef only; raw DIDs
// stay on the backend. GET /offering/claims returns a bare OfferingClaim[] array.
export interface OfferingClaim {
  id: number;
  domain: string;
  holderRef: string;
  claimantHandle: string;
  localpart: string;
  address: string;
  accountType: string;
  status: string; // "pending" | "approved" | "denied" | "blocked"
  reason: string;
  createdAt: string;
  decidedAt?: string;
}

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

// Relative path to the legacy same-host member dashboard so host-only session
// cookies never cross origins.
export function legacyAccountURL(): string {
  return "/account";
}
