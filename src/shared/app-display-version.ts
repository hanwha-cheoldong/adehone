export const ADEHONE_VERSION = '0.1.3'

// Legacy 2-part `0.1` prefix from pre-SemVer builds normalizes to 3-part SemVer `0.1.0` for other builds.
const LEGACY_TWO_PART_PREFIX = /^0\.1-(\d+\.\d+\.\d+.*)$/
const SEMVER_PREFIX = /^(\d+\.\d+\.\d+)-(\d+\.\d+\.\d+.*)$/

export type ParsedAdehonePrefixedVersion = {
  adehoneVersion: string
  orcaVersion: string
}

export type TargetDisplayVersion = {
  brand: 'Synapse Lab' | 'Orca'
  version: string
  fullLabel: string
}

export type SplitAdehoneDisplayVersion = {
  core: string
  suffix: string
  full: string
}

/** Parses `<adehoneVersion>-<orcaVersion>` from a build version string, returning null for unprefixed Orca versions. */
export function parseAdehonePrefixedVersion(
  rawVersion: string
): ParsedAdehonePrefixedVersion | null {
  const trimmed = rawVersion.trim()
  const legacyMatch = LEGACY_TWO_PART_PREFIX.exec(trimmed)
  if (legacyMatch) {
    return { adehoneVersion: '0.1.0', orcaVersion: legacyMatch[1] }
  }
  const semverMatch = SEMVER_PREFIX.exec(trimmed)
  if (semverMatch) {
    return { adehoneVersion: semverMatch[1], orcaVersion: semverMatch[2] }
  }
  return null
}

/**
 * Formats the user-facing running Synapse Lab version alongside the underlying Orca version.
 * Internal comparisons and updater/daemon protocols continue using raw `app.getVersion()`.
 */
export function formatAdehoneDisplayVersion(
  orcaVersion: string,
  currentAdehoneVersion: string = ADEHONE_VERSION
): string {
  const trimmed = orcaVersion.trim()
  if (!trimmed || trimmed === currentAdehoneVersion || trimmed === '0.1') {
    return currentAdehoneVersion
  }
  const prefixed = parseAdehonePrefixedVersion(trimmed)
  const underlying = prefixed ? prefixed.orcaVersion : trimmed
  return `${currentAdehoneVersion} (Orca ${underlying})`
}

/** Splits the running display version so narrow cards keep `Synapse Lab <A>` whole (`shrink-0`) and truncate the `(Orca ...)` tail with a full `title`. */
export function splitAdehoneDisplayVersion(
  rawVersion: string | null,
  currentAdehoneVersion: string = ADEHONE_VERSION
): SplitAdehoneDisplayVersion {
  if (!rawVersion || !rawVersion.trim()) {
    return { core: '…', suffix: '', full: '…' }
  }
  const full = formatAdehoneDisplayVersion(rawVersion, currentAdehoneVersion)
  const markerIndex = full.indexOf(' (Orca ')
  if (markerIndex === -1) {
    return { core: full, suffix: '', full }
  }
  return {
    core: full.slice(0, markerIndex),
    suffix: full.slice(markerIndex),
    full
  }
}

/** Formats a non-running build (update target, remote server, picker entry) preserving its own Synapse Lab prefix or labeling unprefixed builds as `Orca <version>`. */
export function formatTargetDisplayVersion(rawVersion: string): TargetDisplayVersion {
  const trimmed = rawVersion.trim()
  const prefixed = parseAdehonePrefixedVersion(trimmed)
  if (prefixed) {
    const version = `${prefixed.adehoneVersion} (Orca ${prefixed.orcaVersion})`
    return { brand: 'Synapse Lab', version, fullLabel: `Synapse Lab ${version}` }
  }
  return { brand: 'Orca', version: trimmed, fullLabel: `Orca ${trimmed}` }
}
