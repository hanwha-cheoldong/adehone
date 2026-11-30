import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  closeTestStores,
  createStore,
  readPersistedState,
  testState
} from '../persistence/persistence-test-harness'
import type { Store } from '../persistence/loading-store/store'
import { profileStateDatabaseFile } from '../../shared/orca-profiles/profile-state-storage-paths'
import type { Bot } from '../../shared/bot-types'
import { linkBotOwnSkills } from './bot-own-skills'
import {
  BOT_SKILL_RENAME_STEPS,
  renameHostBotTemplateSkills,
  type BotSkillRenameDeps,
  type BotSkillRenameIssue,
  type BotSkillRenameSteps
} from './bot-skill-rename'

vi.mock('electron', () => ({
  app: { getPath: () => testState.dir },
  safeStorage: { isEncryptionAvailable: () => false }
}))

const skillMd = (name: string, body: string): string =>
  `---\nname: ${name}\ndescription: A skill.\n---\n\n# Adehone Title\n\n${body}\n`

describe('moving an adehone-dev bot to the electron-* skill names', () => {
  let root: string
  let store: Store
  let bots: Bot[]
  let reports: Map<string, readonly BotSkillRenameIssue[]>

  const home = (id = 'dev'): string => join(root, id)
  const put = (path: string, text: string | Buffer, id = 'dev'): void => {
    const target = join(home(id), path)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, text)
  }
  const read = (path: string, id = 'dev'): string => readFileSync(join(home(id), path), 'utf8')
  const bot = (id: string, templateId?: string): Bot =>
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the rename reads only these fields of a bot.
    ({ id, name: `My ${id}`, folder: id, templateId }) as Bot

  /** Every file and link in a home, so two states compare exactly. */
  function snapshot(id = 'dev'): Record<string, string> {
    const found: Record<string, string> = {}
    const walk = (folder: string): void => {
      for (const name of readdirSync(folder)) {
        const path = join(folder, name)
        const key = relative(home(id), path)
        const info = lstatSync(path)
        if (info.isSymbolicLink()) {
          found[key] =
            `link:${relative(home(id), readlinkSync(path)).replace(/^.*?(?=skills)/, '')}`
        } else if (info.isDirectory()) {
          walk(path)
        } else if (!name.endsWith('.tmp')) {
          found[key] = readFileSync(path).toString('base64')
        }
      }
    }
    walk(home(id))
    return found
  }

  function addAutomation(botId: string, prompt: string, enabled: boolean): string {
    return store.createAutomation({
      name: `${botId} automation`,
      prompt,
      agentId: 'claude',
      bot: { botId, runsIn: 'new', resultsTo: 'chat' },
      ...(enabled
        ? { on: [{ id: 'rule-1', source: 'github', event: 'pr_opened', in: ['acme/web'] }] }
        : {}),
      projectId: '',
      workspaceMode: 'new_per_run',
      timezone: 'UTC',
      rrule: '0 9 * * 1-5',
      dtstart: 1_700_000_000_000,
      enabled
    }).id
  }

  const prompts = (botId: string): string[] =>
    store
      .listAutomations()
      .filter((entry) => entry.bot?.botId === botId)
      .map((entry) => entry.prompt)

  function deps(steps: Partial<BotSkillRenameSteps> = {}): BotSkillRenameDeps {
    return {
      bots: () => bots,
      homeOf: (entry) => home(entry.folder),
      recordFolder: join(testState.dir, 'bot-skill-renames'),
      automations: () => store.listAutomations(),
      setAutomationPrompt: (id, prompt) => void store.updateAutomation(id, { prompt }),
      saveAutomations: () => store.flushPendingOrThrowAsync({ drainToStableGeneration: false }),
      report: (entry, issues) => void reports.set(entry.id, issues),
      steps: { ...BOT_SKILL_RENAME_STEPS, ...steps }
    }
  }

  const run = async (steps?: Partial<BotSkillRenameSteps>) => {
    reports = new Map()
    await renameHostBotTemplateSkills(deps(steps))
    return reports.get('dev') ?? []
  }

  beforeEach(() => {
    testState.dir = mkdtempSync(join(tmpdir(), 'orca-skill-rename-profile-'))
    root = mkdtempSync(join(tmpdir(), 'orca-skill-rename-bots-'))
    store = createStore()
    bots = [bot('dev', 'adehone-dev')]
    reports = new Map()
  })

  afterEach(async () => {
    await closeTestStores()
    rmSync(testState.dir, { recursive: true, force: true })
    rmSync(root, { recursive: true, force: true })
  })

  async function seedSmallBot(): Promise<void> {
    put(
      'skills/adehone-planner/SKILL.md',
      skillMd('adehone-planner', 'Then adehone-code-review. My own note.')
    )
    put(
      'skills/adehone-planner/references/paths.md',
      'See skills/adehone-planner/ and adehone-react-ui.'
    )
    put('skills/adehone-code-review/SKILL.md', skillMd('adehone-code-review', 'After planning.'))
    put('SOUL.md', 'Use `adehone-planner`로, adehone-react-ui, adehone-planner-custom.\n')
    put('AUTOMATIONS.md', 'adehone-code-review\n')
    put('import/shared-setup.json', '{"prompt":"Review with adehone-code-review."}\n')
    await linkBotOwnSkills(home())
    addAutomation('dev', 'Run adehone-code-review.', true)
    addAutomation('dev', 'Run adehone-planner.', false)
    await store.flushPendingOrThrowAsync()
  }

  it('changes names only, keeping everything the owner edited, removed or wrote', async () => {
    await seedSmallBot()
    const crlf = '﻿adehone-planner\r\nadehone-planner_x xadehone-planner\r\n'
    put('skills/adehone-planner/references/crlf.md', crlf)
    const binary = Buffer.from([0, 1, 2, ...Buffer.from('adehone-planner')])
    put('skills/adehone-planner/references/blob.bin', binary)
    const mine = skillMd('my-notes', 'I like adehone-planner.')
    put('skills/my-notes/SKILL.md', mine)
    put('MEMORY.md', 'adehone-planner\n')
    put('memory/topic.md', 'adehone-planner\n')
    put('SOUL.md', 'adehone-planner', 'other')
    put('skills/adehone-planner/SKILL.md', skillMd('adehone-planner', 'x'), 'other')
    bots.push(bot('other', 'android-dev'), bot('plain'))
    addAutomation('other', 'adehone-planner', true)
    await store.flushPendingOrThrowAsync()
    const untouched = snapshot('other')
    const before = store.listAutomations()
    const savedAtRename: string[][] = []

    const issues = await run({
      renameFolder: async (from, to) => {
        savedAtRename.push(
          readPersistedState().automations!.map((entry) => `${entry.bot?.botId}:${entry.prompt}`)
        )
        await BOT_SKILL_RENAME_STEPS.renameFolder(from, to)
      }
    })

    expect(issues).toEqual([])
    // The prompts are on disk before the first folder moves.
    expect(savedAtRename[0]).toEqual([
      'dev:Run electron-code-review.',
      'dev:Run electron-planner.',
      'other:adehone-planner'
    ])
    expect(read('skills/electron-planner/SKILL.md')).toBe(
      skillMd('electron-planner', 'Then electron-code-review. My own note.')
    )
    expect(read('skills/electron-planner/references/paths.md')).toBe(
      'See skills/electron-planner/ and electron-react-ui.'
    )
    expect(read('skills/electron-planner/references/crlf.md')).toBe(
      '﻿electron-planner\r\nadehone-planner_x xadehone-planner\r\n'
    )
    expect(readFileSync(join(home(), 'skills/electron-planner/references/blob.bin'))).toEqual(
      binary
    )
    // A skill the owner removed: its references move, its folder does not come back.
    expect(read('SOUL.md')).toBe(
      'Use `electron-planner`로, electron-react-ui, adehone-planner-custom.\n'
    )
    expect(existsSync(join(home(), 'skills/electron-react-ui'))).toBe(false)
    expect(read('AUTOMATIONS.md')).toBe('electron-code-review\n')
    expect(read('import/shared-setup.json')).toBe(
      '{"prompt":"Review with electron-code-review."}\n'
    )
    expect(read('skills/my-notes/SKILL.md')).toBe(mine)
    expect(read('MEMORY.md')).toBe('adehone-planner\n')
    expect(read('memory/topic.md')).toBe('adehone-planner\n')
    for (const folder of ['.claude/skills', '.agents/skills']) {
      expect(readdirSync(join(home(), folder)).sort()).toEqual([
        'electron-code-review',
        'electron-planner',
        'my-notes'
      ])
      expect(read(`${folder}/electron-planner/SKILL.md`)).toContain('name: electron-planner')
    }
    expect(snapshot('other')).toEqual(untouched)
    const kept = (list: typeof before) =>
      list.map(({ prompt: _prompt, updatedAt: _updatedAt, ...rest }) => rest)
    expect(kept(store.listAutomations())).toEqual(kept(before))
    expect(prompts('other')).toEqual(['adehone-planner'])
    expect(readdirSync(join(testState.dir, 'bot-skill-renames'))).toEqual([])

    const moved = snapshot()
    put('SOUL.md', `${read('SOUL.md')}I wrote adehone-planner later.\n`)
    const edited = snapshot()
    expect(await run()).toEqual([])
    expect(snapshot()).toEqual(edited)
    expect(moved).not.toEqual(edited)
  })

  it('leaves every reference to a skill it can’t move, and says why until it is resolved', async () => {
    const names = [
      'adehone-planner',
      'adehone-electron-security',
      'adehone-react-ui',
      'adehone-testing-proof',
      'adehone-code-review'
    ]
    for (const name of names) {
      put(`skills/${name}/SKILL.md`, skillMd(name, names.join(' ')))
    }
    // A new-name folder, a changed name, an agent's own entry, and another skill with the name.
    put('skills/electron-planner/SKILL.md', skillMd('electron-planner', 'mine adehone-planner'))
    put('skills/adehone-electron-security/SKILL.md', skillMd('my-security', names.join(' ')))
    put('.claude/skills/electron-react-ui/note.md', 'mine')
    put('skills/elsewhere/SKILL.md', skillMd('electron-testing-proof', 'mine'))
    // Not Orca's: kept, while skills/ still moves.
    put('.agents/skills/adehone-code-review/SKILL.md', skillMd('adehone-code-review', 'mine'))
    put('SOUL.md', names.join(' '))
    await linkBotOwnSkills(home())
    addAutomation('dev', names.join(' '), true)
    await store.flushPendingOrThrowAsync()
    const blocked = names.slice(0, 4)
    const blockedFiles = () => blocked.map((name) => read(`skills/${name}/SKILL.md`))
    const blockedBefore = blockedFiles()
    const expected = [...blocked, 'electron-code-review'].join(' ')

    const issues = await run()

    expect(issues).toEqual([
      { kind: 'newNameTaken', skill: 'adehone-planner', where: 'skills/electron-planner' },
      { kind: 'nameChanged', skill: 'adehone-electron-security', name: 'my-security' },
      {
        kind: 'newNameTaken',
        skill: 'adehone-react-ui',
        where: '.claude/skills/electron-react-ui'
      },
      { kind: 'newNameTaken', skill: 'adehone-testing-proof', where: 'skills/elsewhere' },
      {
        kind: 'oldNameStillLoads',
        skill: 'adehone-code-review',
        where: '.agents/skills/adehone-code-review'
      }
    ])
    expect(read('SOUL.md')).toBe(expected)
    expect(prompts('dev')).toEqual([expected])
    expect(blockedFiles()).toEqual(blockedBefore)
    expect(read('skills/electron-planner/SKILL.md')).toContain('mine adehone-planner')
    expect(read('skills/electron-code-review/SKILL.md')).toContain(expected)
    expect(read('.agents/skills/adehone-code-review/SKILL.md')).toContain('mine')
    // The kept skills' links still load them.
    expect(read('.claude/skills/adehone-planner/SKILL.md')).toBe(blockedBefore[0])
    const after = snapshot()
    expect(await run()).toEqual(issues)
    expect(snapshot()).toEqual(after)

    rmSync(join(home(), 'skills/electron-planner'), { recursive: true })
    rmSync(join(home(), '.claude/skills/electron-react-ui'), { recursive: true })
    rmSync(join(home(), 'skills/elsewhere'), { recursive: true })
    rmSync(join(home(), '.agents/skills/adehone-code-review'), { recursive: true })
    put('skills/adehone-electron-security/SKILL.md', skillMd('adehone-electron-security', 'back'))

    expect(await run()).toEqual([])
    expect(read('SOUL.md')).toBe(
      'electron-planner electron-security electron-react-ui electron-testing-proof electron-code-review'
    )
    expect(readdirSync(join(testState.dir, 'bot-skill-renames'))).toEqual([])
  })

  // Why: every failure point reseeds a real home and store.
  it('finishes on the next start after a failure or a quit at any disk step', async () => {
    const stepNames = [
      'replaceFile',
      'saveAutomations',
      'renameFolder',
      'linkSkills',
      'removeLink'
    ] as const
    /** Runs with the `at`th disk step failing (or never returning, as a quit would). */
    async function interrupted(at: number, mode: 'throw' | 'quit') {
      let calls = 0
      let stopped = ''
      let quit = () => {}
      const quitReached = new Promise<void>((resolve) => (quit = resolve))
      const base = deps()
      const gate = <A extends unknown[]>(name: string, step: (...args: A) => Promise<unknown>) => {
        return async (...args: A): Promise<void> => {
          calls += 1
          if (calls === at) {
            stopped = name
            if (mode === 'throw') {
              throw new Error('disk failed')
            }
            quit()
            await new Promise(() => {})
          }
          await step(...args)
        }
      }
      const wrapped: BotSkillRenameDeps = {
        ...base,
        saveAutomations: gate('saveAutomations', base.saveAutomations),
        steps: {
          replaceFile: gate('replaceFile', BOT_SKILL_RENAME_STEPS.replaceFile),
          renameFolder: gate('renameFolder', BOT_SKILL_RENAME_STEPS.renameFolder),
          linkSkills: gate('linkSkills', BOT_SKILL_RENAME_STEPS.linkSkills),
          removeLink: gate('removeLink', BOT_SKILL_RENAME_STEPS.removeLink)
        }
      }
      reports = new Map()
      await Promise.race([renameHostBotTemplateSkills(wrapped), quitReached])
      return { stopped, issues: reports.get('dev') ?? [] }
    }

    await seedSmallBot()
    await run()
    const finished = snapshot()
    const finishedPrompts = prompts('dev')
    expect(finishedPrompts).toEqual(['Run electron-code-review.', 'Run electron-planner.'])
    const reached = new Set<string>()

    for (const mode of ['throw', 'quit'] as const) {
      for (let at = 1; ; at += 1) {
        rmSync(home(), { recursive: true, force: true })
        rmSync(join(testState.dir, 'bot-skill-renames'), { recursive: true, force: true })
        for (const automation of store.listAutomations()) {
          store.deleteAutomation(automation.id)
        }
        await seedSmallBot()
        const { stopped, issues } = await interrupted(at, mode)
        if (!stopped) {
          break
        }
        reached.add(stopped)
        if (mode === 'throw') {
          expect(issues.map((issue) => issue.kind)).toContain('failed')
        }
        // As if the app quit before the prompts' own save reached the disk.
        if (stopped === 'saveAutomations') {
          for (const automation of store.listAutomations()) {
            store.updateAutomation(automation.id, {
              prompt: automation.prompt.replaceAll('electron-', 'adehone-')
            })
          }
        }
        expect(await run(), `${mode} at ${at} (${stopped})`).toEqual([])
        expect(snapshot(), `${mode} at ${at} (${stopped})`).toEqual(finished)
        expect(prompts('dev')).toEqual(finishedPrompts)
      }
    }
    expect([...reached].sort()).toEqual([...stepNames].sort())
  }, 60_000)

  // Why: SQLite waits out its busy timeout against the held lock.
  it('renames no folder while the automation prompts can’t be saved', async () => {
    await seedSmallBot()
    const other = new DatabaseSync(profileStateDatabaseFile(testState.dir))
    other.exec('BEGIN EXCLUSIVE')
    let issues: readonly BotSkillRenameIssue[]
    try {
      issues = await run()
    } finally {
      other.exec('ROLLBACK')
      other.close()
    }

    expect(issues.map((issue) => issue.kind)).toEqual(['failed'])
    expect(readPersistedState().automations!.map((entry) => entry.prompt)).toEqual([
      'Run adehone-code-review.',
      'Run adehone-planner.'
    ])
    expect(readdirSync(join(home(), 'skills')).sort()).toEqual([
      'adehone-code-review',
      'adehone-planner'
    ])
    expect(await run()).toEqual([])
    expect(readPersistedState().automations!.map((entry) => entry.prompt)).toEqual([
      'Run electron-code-review.',
      'Run electron-planner.'
    ])
  }, 60_000)

  it('moves the other bots when one can’t be moved', async () => {
    await seedSmallBot()
    put('skills/adehone-planner/SKILL.md', skillMd('adehone-planner', 'x'), 'broken')
    bots.unshift(bot('broken', 'adehone-dev'))
    mkdirSync(join(testState.dir, 'bot-skill-renames'), { recursive: true })
    writeFileSync(join(testState.dir, 'bot-skill-renames', 'broken.json'), 'not json')

    expect(await run()).toEqual([])

    expect(reports.get('broken')?.map((issue) => issue.kind)).toEqual(['failed'])
    expect(existsSync(join(home(), 'skills/electron-planner'))).toBe(true)
    expect(existsSync(join(home('broken'), 'skills/adehone-planner'))).toBe(true)
  })
})
