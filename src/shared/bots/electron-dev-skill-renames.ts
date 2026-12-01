// The adehone-dev template's skills as they were named before and are named now.
export const ELECTRON_DEV_SKILL_RENAMES = [
  { from: 'adehone-planner', to: 'electron-planner' },
  { from: 'adehone-electron-architecture', to: 'electron-architecture' },
  { from: 'adehone-electron-security', to: 'electron-security' },
  { from: 'adehone-react-ui', to: 'electron-react-ui' },
  { from: 'adehone-testing-proof', to: 'electron-testing-proof' },
  { from: 'adehone-build-resolver', to: 'electron-build-resolver' },
  { from: 'adehone-code-review', to: 'electron-code-review' },
  { from: 'adehone-verification-loop', to: 'electron-verification-loop' }
] as const

/** The name this build installs for a skill an older client may still ask for. */
export function currentTemplateSkillName(skill: string): string {
  return ELECTRON_DEV_SKILL_RENAMES.find((entry) => entry.from === skill)?.to ?? skill
}

/** A bots.create skill list a host of either version can match: an older host knows only the old
 *  names and ignores the rest. */
export function skillNamesForAnyHost(kept: readonly string[]): string[] {
  return kept.flatMap((skill) => {
    const old = ELECTRON_DEV_SKILL_RENAMES.find((entry) => entry.to === skill)?.from
    return old ? [skill, old] : [skill]
  })
}
