import { describe, expect, it } from 'vitest'
import type {
  APIKey,
  AuditLog,
  CheckResult,
  CheckResultHour,
  Incident,
  Integration,
  MaintenanceWindow,
  Membership,
  Monitor,
  MonitorLatestSummary,
  StatusPage,
  StatusPageDetail,
  User,
  UptimeStats,
} from '../api/types'
import {
  toApiKeyViewModel,
  toAuditLogViewModel,
  toIncidentViewModel,
  toIntegrationViewModel,
  toMaintenanceWindowViewModel,
  toMonitorViewModel,
  toStatusPageViewModel,
  toTeamMemberViewModel,
  toUserTeamMemberViewModel,
} from './viewAdapters'

const now = '2026-07-25T12:00:00.000Z'

const user: User = {
  id: 'user-1',
  email: 'alex@example.com',
  name: 'Alex Morgan',
  phone: '+12025550199',
  locale: 'en',
  timezone: 'UTC',
  email_verified_at: '2026-01-01T00:00:00.000Z',
  two_factor_enabled: true,
  system_role: 'user',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-07-01T00:00:00.000Z',
}

const monitor: Monitor = {
  id: 'monitor-1',
  workspace_id: 'workspace-1',
  name: 'Production API',
  type: 'keyword',
  status: 'up',
  config: {
    http: {
      url: 'https://api.example.com/health',
      validate_tls: true,
      keyword: { value: 'ok', mode: 'present', case_sensitive: false },
    },
  },
  interval_seconds: 60,
  timeout_seconds: 30,
  regions: ['eu-west', 'us-east'],
  tags: ['production', 'api'],
  group_name: 'Production',
  retry_policy: {
    failure_threshold: 2,
    recovery_threshold: 2,
    confirmation_delay_seconds: 0,
  },
  paused: false,
  last_check_at: '2026-07-25T11:59:50.000Z',
  last_status_change_at: '2026-07-24T08:00:00.000Z',
  next_check_at: '2026-07-25T12:00:50.000Z',
  consecutive_failures: 0,
  consecutive_recoveries: 4,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-07-25T11:59:50.000Z',
}

const checks: CheckResult[] = [
  {
    id: 'check-new',
    workspace_id: 'workspace-1',
    monitor_id: monitor.id,
    region: 'eu-west',
    status: 'ok',
    latency_ms: 147,
    started_at: '2026-07-25T11:59:49.000Z',
    finished_at: '2026-07-25T11:59:50.000Z',
    incident_id: 'incident-open',
    details: {
      tls: {
        issuer: 'Example Trust Services',
        expires_at: '2026-09-01T00:00:00.000Z',
      },
    },
  },
  {
    id: 'check-old',
    workspace_id: 'workspace-1',
    monitor_id: monitor.id,
    region: 'eu-west',
    status: 'failed',
    latency_ms: 4_200,
    started_at: '2026-07-25T11:58:49.000Z',
    finished_at: '2026-07-25T11:58:50.000Z',
  },
]

const incident: Incident = {
  id: 'incident-1',
  workspace_id: 'workspace-1',
  monitor_id: monitor.id,
  status: 'resolved',
  title: 'Production API is unavailable',
  root_cause: 'Connection timeout',
  started_at: '2026-07-25T11:00:00.000Z',
  resolved_at: '2026-07-25T11:05:30.000Z',
  assigned_to: user.id,
  visibility: 'included',
  created_at: '2026-07-25T11:00:00.000Z',
  updated_at: '2026-07-25T11:05:30.000Z',
}

const page: StatusPage = {
  id: 'page-1',
  workspace_id: 'workspace-1',
  name: 'Public status',
  slug: 'public-status',
  custom_domain: 'status.example.com',
  custom_domain_verified_at: '2026-07-20T00:00:00.000Z',
  language: 'ru',
  published: true,
  robots: 'index,follow',
  settings: {
    show_bar_charts: true,
    show_response_time: true,
    show_uptime_percentage: true,
    show_overall_percentage: true,
    show_outage_details: true,
    enable_details_page: true,
    show_monitor_url: false,
    hide_paused_monitors: true,
    enable_subscribe: true,
    show_latest_downtime: true,
    small_cookie_dialog: false,
    share_analytics: false,
  },
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-07-25T10:00:00.000Z',
}

describe('toMonitorViewModel', () => {
  it('combines monitor, check, metrics, incident, and expiry data without mutating checks', () => {
    const originalOrder = checks.map((check) => check.id)
    const result = toMonitorViewModel(monitor, {
      checks,
      stats: {
        from: '2026-07-24T12:00:00.000Z',
        to: now,
        availability: 99.975,
        average_latency_ms: 220,
        p50_latency_ms: 180,
        p95_latency_ms: 410,
        p99_latency_ms: 980,
        checks: 1_440,
        failures: 1,
        incidents: 1,
        downtime_seconds: 22,
        mtbf_seconds: 86_400,
      },
      activeIncident: { id: 'incident-current' },
      now,
    })

    expect(result).toMatchObject({
      id: monitor.id,
      typeLabel: 'Keyword',
      target: 'https://api.example.com/health',
      status: 'up',
      responseTimeMs: 147,
      uptime24h: 99.975,
      incidentCount24h: 1,
      downtimeSeconds24h: 22,
      mtbfSeconds24h: 86_400,
      incidentId: 'incident-current',
    })
    expect(result.last24Hours).toHaveLength(23)
    expect(result.last24Hours.slice(0, -1).every((bar) => bar.status === 'no-data')).toBe(true)
    expect(result.last24Hours.at(-1)?.status).toBe('up')
    expect(result.sslCertificate).toMatchObject({
      expiresAt: '2026-09-01T00:00:00.000Z',
      issuer: 'Example Trust Services',
      state: 'ok',
    })
    expect(checks.map((check) => check.id)).toEqual(originalOrder)
  })

  it('requires a failure at every assigned keyword location for a red hour', () => {
    const distributedMonitor: Monitor = { ...monitor, regions: ['eu', 'us', 'ap'] }
    const result = (region: string, status: CheckResult['status']): CheckResult => ({
      id: `${region}-${status}`,
      workspace_id: monitor.workspace_id,
      monitor_id: monitor.id,
      region,
      status,
      latency_ms: 100,
      started_at: '2026-07-25T11:40:00.000Z',
      finished_at: '2026-07-25T11:40:01.000Z',
    })

    const singleFailure = toMonitorViewModel(distributedMonitor, {
      checks: [result('eu', 'failed'), result('us', 'ok'), result('ap', 'ok')],
      now,
    })
    expect(singleFailure.last24Hours.at(-1)?.status).toBe('up')

    const oneSuccess = toMonitorViewModel(distributedMonitor, {
      checks: [result('eu', 'failed'), result('us', 'failed'), result('ap', 'ok')],
      now,
    })
    expect(oneSuccess.last24Hours.at(-1)?.status).toBe('up')

    const incomplete = toMonitorViewModel(distributedMonitor, {
      checks: [result('eu', 'failed'), result('us', 'failed'), result('old', 'failed'), result('ap', 'skipped')],
      now,
    })
    expect(incomplete.last24Hours.at(-1)?.status).toBe('no-data')

    const confirmedFailure = toMonitorViewModel(distributedMonitor, {
      checks: [result('eu', 'failed'), result('us', 'failed'), result('ap', 'failed')],
      now,
    })
    expect(confirmedFailure.last24Hours.at(-1)?.status).toBe('down')
    const tcp = toMonitorViewModel({ ...distributedMonitor, type: 'tcp' }, {
      checks: [result('eu', 'failed'), result('us', 'failed'), result('ap', 'ok')],
      now,
    })
    expect(tcp.last24Hours.at(-1)?.status).toBe('down')
  })

  it('builds the 24-hour bars from bounded server aggregates', () => {
    const history: CheckResultHour[] = [
      { monitor_id: monitor.id, at: '2026-07-25T11:00:00.000Z', region: 'eu', status: 'failed', latency_sum_ms: 300, samples: 3 },
      { monitor_id: monitor.id, at: '2026-07-25T11:00:00.000Z', region: 'us', status: 'failed', latency_sum_ms: 100, samples: 1 },
    ]
    const result = toMonitorViewModel(
      { ...monitor, regions: ['eu', 'us'] },
      { checks: [checks[0]], history, now },
    )

    expect(result.last24Hours).toHaveLength(23)
    expect(result.last24Hours.at(-1)).toMatchObject({
      startedAt: '2026-07-25T11:00:00.000Z',
      status: 'down',
      responseTimeMs: 100,
    })
  })

  it('adapts the compact latest summary without a full check payload', () => {
    const result = toMonitorViewModel(monitor, {
      latest: {
        monitor_id: monitor.id,
        checked_at: '2026-07-25T11:59:50.000Z',
        latency_ms: 321,
        incident_id: 'incident-compact',
        certificate_expires_at: '2026-07-26T12:00:00.000Z',
        certificate_issuer: 'Compact CA',
        domain_expires_at: '2027-07-25T12:00:00.000Z',
        domain_registrar: 'Compact Registrar',
        domain_evidence: {
          attempted: true,
          checked_at: '2026-07-25T11:58:00.000Z',
          status: 'down',
          root_cause: 'rdap_error',
        },
      },
      now,
    })

    expect(result).toMatchObject({
      responseTimeMs: 321,
      incidentId: 'incident-compact',
      sslCertificate: { issuer: 'Compact CA', state: 'warning' },
      domainRegistration: { issuer: 'Compact Registrar', state: 'ok' },
      domainRegistrationEvidence: {
        state: 'lookup-failed',
        attempted: true,
        checkedAt: '2026-07-25T11:58:00.000Z',
        rootCause: 'rdap_error',
      },
    })
  })

  it('distinguishes unpublished, transiently failed, and unattempted domain lookups', () => {
    const latest = (domain_evidence?: MonitorLatestSummary['domain_evidence']) => toMonitorViewModel(monitor, {
      latest: {
        monitor_id: monitor.id,
        checked_at: '2026-07-25T11:59:50.000Z',
        latency_ms: 321,
        domain_evidence,
      },
      now,
    }).domainRegistrationEvidence

    expect(latest({
      attempted: true,
      checked_at: '2026-07-25T11:58:00.000Z',
      status: 'unknown',
      root_cause: 'domain_expiry_unknown',
      source: 'whois',
      registry_server: 'whois.example',
    })).toEqual({
      state: 'unpublished',
      attempted: true,
      checkedAt: '2026-07-25T11:58:00.000Z',
      status: 'unknown',
      rootCause: 'domain_expiry_unknown',
      source: 'whois',
      registryServer: 'whois.example',
    })
    expect(latest({ attempted: true, status: 'down', root_cause: 'timeout' })).toMatchObject({
      state: 'lookup-failed', attempted: true, rootCause: 'timeout',
    })
    expect(latest()).toEqual({ state: 'not-checked', attempted: false })
  })

  it('adds the current-hour bar only after a check is recorded', () => {
    const before = toMonitorViewModel(monitor, { checks, now })
    expect(before.last24Hours).toHaveLength(23)

    const currentCheck: CheckResult = {
      ...checks[0],
      id: 'check-current-hour',
      started_at: '2026-07-25T12:00:10.000Z',
      finished_at: '2026-07-25T12:00:11.000Z',
    }
    const after = toMonitorViewModel(monitor, { checks: [...checks, currentCheck], now: '2026-07-25T12:01:00.000Z' })
    expect(after.last24Hours).toHaveLength(24)
    expect(after.last24Hours.at(-1)?.status).toBe('up')
  })

  it('treats a lone Frankfurt network failure as location evidence rather than an outage', () => {
    const localMonitor: Monitor = { ...monitor, regions: ['local'] }
    const localFailure: CheckResult = {
      id: 'local-failed',
      workspace_id: monitor.workspace_id,
      monitor_id: monitor.id,
      region: 'local',
      status: 'failed',
      latency_ms: 100,
      started_at: '2026-07-25T11:40:00.000Z',
      finished_at: '2026-07-25T11:40:01.000Z',
    }

    const result = toMonitorViewModel(localMonitor, { checks: [localFailure], now })
    expect(result.last24Hours.at(-1)?.status).toBe('up')
  })

  it('uses safe defaults for incomplete runtime payloads', () => {
    const incomplete = {
      ...monitor,
      id: '',
      name: '',
      type: 'future-type',
      status: 'future-status',
      config: {},
      tags: undefined,
      regions: undefined,
      group_name: '',
      paused: true,
    } as unknown as Monitor

    expect(toMonitorViewModel(incomplete, { now })).toMatchObject({
      id: 'unknown-monitor',
      name: 'Unnamed monitor',
      type: 'http',
      status: 'paused',
      target: 'Target unavailable',
      group: 'Ungrouped',
      tags: [],
      regions: [],
    })
  })

  it('adapts supplemental domain evidence even when reminders are disabled', () => {
    const result = toMonitorViewModel({
      ...monitor,
      type: 'http',
      config: {
        http: {
          url: 'https://api.example.com/health',
          tls_expiry_warn_days: [30, 14, 7, 0],
          domain_expiry_warn_days: null,
        },
      },
    }, {
      checks: [{
        ...checks[0],
        details: {
          domain_expires_at: '2027-08-01T00:00:00.000Z',
          registrar: 'Example Registrar',
        },
      }],
      now,
    })

    expect(result.domainRegistration).toMatchObject({
      expiresAt: '2027-08-01T00:00:00.000Z',
      issuer: 'Example Registrar',
      state: 'ok',
    })
  })

  it('does not invent supplemental expiry evidence when results do not contain it', () => {
    const disabled = {
      ...monitor,
      type: 'http' as const,
      config: {
        http: {
          url: 'https://api.example.com/health',
          tls_expiry_warn_days: null,
          domain_expiry_warn_days: null,
        },
      },
    }

    expect(toMonitorViewModel(disabled, { checks, now })).toMatchObject({
      sslCertificate: undefined,
      domainRegistration: undefined,
      domainRegistrationEvidence: { state: 'not-checked', attempted: false },
    })
  })
})

describe('incident and maintenance adapters', () => {
  it('resolves monitor and assignee context and calculates duration', () => {
    expect(
      toIncidentViewModel(incident, {
        monitor,
        assignee: user,
        commentCount: 3,
        now,
      }),
    ).toMatchObject({
      monitorName: 'Production API',
      monitorType: 'keyword',
      rootCauseCode: 'T/O',
      durationSeconds: 330,
      commentCount: 3,
      assignedTo: 'Alex Morgan',
    })
  })

  it('maps the location quorum evidence captured with an incident', () => {
    const withQuorum: Incident = {
      ...incident,
      details: {
        location_quorum: {
          policy: 'two-location-confirmation',
          expected_locations: 3,
          required_failures: 2,
          required_recoveries: 2,
          evaluated_at: '2026-07-25T11:00:10.000Z',
          observations: [
            { region: 'eu-west', status: 'failed', root_cause: 'timeout', latency_ms: 30000, finished_at: '2026-07-25T11:00:09.000Z' },
            { region: 'us-east', status: 'ok', latency_ms: 87, finished_at: '2026-07-25T11:00:08.000Z' },
          ],
        },
      },
    }

    expect(toIncidentViewModel(withQuorum).locationQuorum).toEqual({
      policy: 'two-location-confirmation',
      expectedLocations: 3,
      requiredFailures: 2,
      requiredRecoveries: 2,
      evaluatedAt: '2026-07-25T11:00:10.000Z',
      observations: [
        { region: 'eu-west', status: 'failed', rootCause: 'timeout', latencyMs: 30000, finishedAt: '2026-07-25T11:00:09.000Z' },
        { region: 'us-east', status: 'ok', rootCause: undefined, latencyMs: 87, finishedAt: '2026-07-25T11:00:08.000Z' },
      ],
    })
  })

  it('recognises active recurring windows and maps missing monitor names safely', () => {
    const window: MaintenanceWindow = {
      id: 'maintenance-1',
      workspace_id: 'workspace-1',
      name: 'Daily deploy',
      monitor_ids: [monitor.id, 'deleted-monitor'],
      starts_at: '2026-07-20T11:50:00.000Z',
      duration_minutes: 30,
      timezone: 'UTC',
      recurrence: 'daily',
      weekdays: [5, 5, 9, -1],
      active: true,
      created_at: '2026-07-20T00:00:00.000Z',
      updated_at: '2026-07-20T00:00:00.000Z',
    }
    const result = toMaintenanceWindowViewModel(window, { monitors: [monitor], now })

    expect(result.state).toBe('active')
    expect(result.monitorNames).toEqual(['Production API', 'Unknown monitor'])
    expect(result.weekdays).toEqual([5])
  })
})

describe('status page adapters', () => {
  it('uses component counts, verified custom domain, language, and access context', () => {
    const detail: StatusPageDetail = {
      page,
      components: [
        {
          id: 'component-1',
          status_page_id: page.id,
          monitor_id: monitor.id,
          name: monitor.name,
          position: 0,
          created_at: now,
        },
      ],
    }
    expect(
      toStatusPageViewModel(detail, {
        passwordProtected: true,
        announcementCount: 4,
        subscribers: 120,
      }),
    ).toMatchObject({
      url: 'https://status.example.com',
      monitorCount: 1,
      accessLevel: 'password',
      status: 'published',
      language: 'Русский',
      customDomainVerified: true,
      announcementCount: 4,
      subscribers: 120,
    })
  })
})

describe('team adapters', () => {
  it('maps backend membership vocabulary to dashboard vocabulary', () => {
    const membership: Membership = {
      workspace_id: 'workspace-1',
      user_id: user.id,
      role: 'notifier',
      status: 'disabled',
      user,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: now,
    }
    expect(toTeamMemberViewModel(membership, { currentUserId: user.id })).toMatchObject({
      name: 'Alex Morgan',
      initials: 'AM',
      role: 'notify-only',
      status: 'suspended',
      twoFactorEnabled: true,
      isCurrentUser: true,
    })
  })

  it('can adapt a user independently and survives a missing embedded user', () => {
    expect(toUserTeamMemberViewModel(user, { role: 'admin' }).role).toBe('admin')
    expect(
      toTeamMemberViewModel({
        workspace_id: 'workspace-1',
        user_id: 'missing-user',
        role: 'viewer',
        status: 'invited',
        created_at: now,
        updated_at: now,
      }),
    ).toMatchObject({
      id: 'missing-user',
      name: 'Unknown member',
      email: 'Unavailable',
      initials: 'UM',
      role: 'reader',
      status: 'invited',
    })
  })
})

describe('integration and API key adapters', () => {
  it('keeps integration destinations redacted and flags unconfigured integrations', () => {
    const integration: Integration = {
      id: 'integration-1',
      workspace_id: 'workspace-1',
      name: 'On-call email',
      type: 'email',
      events: ['monitor.down', 'monitor.up'],
      monitor_ids: [monitor.id],
      config: { to: ['ops@example.com', 'owner@example.com'] },
      active: true,
      created_at: now,
      updated_at: now,
    }
    expect(toIntegrationViewModel(integration)).toMatchObject({
      category: 'email',
      destinationLabel: '2 recipients',
      needsAttention: false,
      monitorIds: [monitor.id],
    })

    expect(toIntegrationViewModel({ ...integration, type: 'webhook', config: undefined })).toMatchObject(
      { category: 'webhook', needsAttention: true },
    )
  })

  it('classifies monitor-specific and expiring API keys', () => {
    const key: APIKey = {
      id: 'key-1',
      workspace_id: 'workspace-1',
      name: 'Public widget',
      prefix: 'sp_live_widget',
      scopes: ['monitors:read'],
      monitor_id: monitor.id,
      last_used_at: '2026-07-25T10:00:00.000Z',
      expires_at: '2026-07-30T12:00:00.000Z',
      created_by: user.id,
      created_at: '2026-07-01T00:00:00.000Z',
    }
    expect(toApiKeyViewModel(key, { monitor, now })).toMatchObject({
      prefix: 'sp_live_widget…',
      kind: 'monitor-specific',
      monitorName: monitor.name,
      status: 'expiring',
    })
  })
})

describe('toAuditLogViewModel', () => {
  it('derives category, target, outcome, actor, and details from an audit record', () => {
    const entry: AuditLog = {
      id: 'audit-1',
      workspace_id: 'workspace-1',
      actor_id: user.id,
      action: 'integration.update_failed',
      resource: 'integration',
      resource_id: 'integration-1',
      ip: '198.51.100.20',
      metadata: {
        name: 'Production alerts',
        detail: 'Endpoint rejected the validation request.',
      },
      created_at: now,
    }
    expect(toAuditLogViewModel(entry, { actor: user })).toMatchObject({
      actorName: user.name,
      actorEmail: user.email,
      category: 'integration',
      target: 'Production alerts',
      outcome: 'failure',
      detail: 'Endpoint rejected the validation request.',
    })
  })
})


it('does not present missing observations as measured availability and retains freshness metadata', () => {
  const result = toMonitorViewModel(monitor, {
    now,
    stats: { availability: 100, availability_known: false, sample_coverage_complete: false, unknown_seconds: 86400, observation_stale: true } as UptimeStats,
    latest: {
      monitor_id: monitor.id, checked_at: now, latency_ms: 100, root_cause: 'timeout',
      certificate_expires_at: '2027-08-01T00:00:00Z',
      certificate_evidence: { checked_at: now, refresh_after: '2026-07-26T12:00:00Z', stale: true },
    },
  })
  expect(result.uptime24h).toBeUndefined()
  expect(result.availabilityCoverage).toMatchObject({ known: false, complete: false, unknownSeconds: 86400 })
  expect(result.observationStale).toBe(true)
  expect(result.statusReason).toBe('timeout')
  expect(result.sslCertificate).toMatchObject({ checkedAt: now, refreshAfter: '2026-07-26T12:00:00Z', stale: true })
})
