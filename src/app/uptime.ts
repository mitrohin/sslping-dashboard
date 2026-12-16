import type { CheckStatus, MonitorType } from '../api/types'
import type { UptimeBarStatus } from '../data/models'

type MonitorLocations = { type: MonitorType; regions: readonly string[] }

export function isMultiLocationWebsite(monitor: MonitorLocations): boolean {
  return (monitor.type === 'http' || monitor.type === 'keyword') && monitor.regions?.length > 1
}

// Both owned and followed monitors use the latest sample per assigned location.
// Missing and skipped observations cannot establish a website outage or recovery.
export function hourlyAvailability(monitor: MonitorLocations, latest: ReadonlyMap<string, CheckStatus>): UptimeBarStatus {
  const website = isMultiLocationWebsite(monitor)
  const statuses = website
    ? monitor.regions.map((region) => latest.get(region))
    : [...latest.values()]
  const failures = statuses.filter((status) => status === 'failed').length
  const distributed = ['http', 'keyword', 'tcp', 'udp', 'tls', 'dns', 'domain', 'reachability'].includes(monitor.type)
  const requiredFailures = website ? monitor.regions.length : distributed ? 2 : 1
  if (failures >= requiredFailures) return 'down'
  if (statuses.includes('degraded')) return 'degraded'
  if (statuses.includes('ok') || (!website && failures > 0)) return 'up'
  return 'no-data'
}
