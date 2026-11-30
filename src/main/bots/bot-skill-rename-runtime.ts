// This host's skill rename: its bots, their automations, and one owner notice for each bot with
// something left over.
import { join } from 'node:path'
import type { Bot } from '../../shared/bot-types'
import { ELECTRON_DEV_SKILL_RENAMES } from '../../shared/bots/electron-dev-skill-renames'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { getProfileUserDataPath } from '../orca-profiles/profile-storage-paths'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { runtimeBotOwnerNotice } from './bot-could-not-finish'
import { botHomeFolder } from './bot-home'
import { botOwnerNoticeText } from './bot-owner-notice-copy'
import { renameHostBotTemplateSkills, type BotSkillRenameIssue } from './bot-skill-rename'

export function botSkillRenameIssueText(issue: BotSkillRenameIssue): string {
  switch (issue.kind) {
    case 'failed':
      return botOwnerNoticeText('skillRenameFailed', { error: issue.error })
    case 'linkedFile':
      return botOwnerNoticeText('skillRenameLinkedFile', {
        where: issue.where,
        skills: issue.skills.join(', ')
      })
    case 'oldNameStillLoads':
      return botOwnerNoticeText('skillRenameOldNameStillLoads', {
        skill: issue.skill,
        where: issue.where
      })
    case 'newNameTaken':
    case 'nameChanged':
    case 'notPlainSkill': {
      const newName =
        ELECTRON_DEV_SKILL_RENAMES.find((entry) => entry.from === issue.skill)?.to ?? issue.skill
      const reason =
        issue.kind === 'newNameTaken'
          ? botOwnerNoticeText('skillRenameNewNameTaken', {
              skill: issue.skill,
              where: issue.where,
              newName
            })
          : issue.kind === 'nameChanged'
            ? botOwnerNoticeText('skillRenameNameChanged', { skill: issue.skill, name: issue.name })
            : botOwnerNoticeText('skillRenameNotPlainSkill', { skill: issue.skill })
      return issue.partly ? botOwnerNoticeText('skillRenamePartly', { reason }) : reason
    }
  }
}

/** The owner notice, under the notifications switch; the log keeps it either way. */
function reportBotSkillRename(
  runtime: OrcaRuntimeService,
  bot: Bot,
  issues: readonly BotSkillRenameIssue[]
): void {
  const body = issues.map(botSkillRenameIssueText).join('\n')
  console.warn(`[bots] skill names of bot "${bot.name}" (${bot.id}):\n${body}`)
  runtimeBotOwnerNotice(runtime).notify({
    id: `bot-skill-rename:${bot.id}`,
    title: botOwnerNoticeText('skillRenameTitle', { bot: bot.name }),
    body,
    worktreeId: folderWorkspaceKey(bot.folderWorkspaceId)
  })
}

export async function renameRuntimeBotTemplateSkills(runtime: OrcaRuntimeService): Promise<void> {
  const store = runtime.requireStore()
  await renameHostBotTemplateSkills({
    bots: () => runtime.bots.list(),
    homeOf: (bot) => botHomeFolder(bot),
    recordFolder: join(getProfileUserDataPath(), 'bot-skill-renames'),
    automations: () => store.listAutomations?.() ?? [],
    setAutomationPrompt: (id, prompt) => {
      if (!store.updateAutomation) {
        throw new Error('runtime_unavailable')
      }
      // Only the prompt: its switch, schedule and triggers stay as they are.
      store.updateAutomation(id, { prompt })
      runtime.notifyAutomationsChanged({ reason: 'definition' })
    },
    // The update's own save only logs a failure; this one rejects until the prompts are on disk.
    saveAutomations: async () => {
      await store.flushPendingOrThrowAsync?.({ drainToStableGeneration: false })
    },
    report: (bot, issues) => reportBotSkillRename(runtime, bot, issues)
  })
}
