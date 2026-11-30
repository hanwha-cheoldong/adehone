import {
  createBot,
  readBotsEnabled,
  readHostBots,
  refreshBotHost,
  updateBot
} from '@/lib/bot-catalog'
import { useAppStore } from '@/store'
import { proposalCreateParams, templateProposal } from '../../../../shared/bots/bot-proposal'
import { botTemplate } from '../../../../shared/bots/bot-templates'
import { botTemplateBotName, botTemplateWord } from '../../../../shared/bots/bot-template-text'
import {
  installMobileBots,
  readMobileBotInstall
} from '../feature-wall/setup/mobile-bots/mobile-bot-setup-install'
import {
  MOBILE_BOT_KINDS,
  withMobileBotSelection,
  type MobileBotKind
} from '../../../../shared/bots/mobile-bot-setup'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import { isBotAgent } from '../../../../shared/bot-types'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'

const PRODUCT_PLANNING_TEMPLATE = 'product-planning'
const STARTER_BOT_ORDER: readonly string[] = [PRODUCT_PLANNING_TEMPLATE, ...MOBILE_BOT_KINDS]

// Why: unplaced bots list newest first, so the starting order has to be saved.
async function orderStarterBots(
  hostId: ExecutionHostId,
  idsBefore: ReadonlySet<string>
): Promise<void> {
  const listed = readHostBots(hostId)
  const starters = STARTER_BOT_ORDER.flatMap(
    (templateId) => listed.find((bot) => bot.templateId === templateId) ?? []
  )
  const madeNone = starters.every((bot) => idsBefore.has(bot.id))
  const ownerArranged = listed.some(
    (bot) => !starters.includes(bot) && bot.sidebarOrder !== undefined
  )
  if (madeNone || ownerArranged) {
    return
  }
  for (const [sidebarOrder, bot] of starters.entries()) {
    await updateBot(bot, { sidebarOrder })
  }
}

export async function createOnboardingStarterBots(
  kinds: readonly MobileBotKind[],
  agent: TuiAgent | null
): Promise<void> {
  const hostId = LOCAL_EXECUTION_HOST_ID
  const selectedAgent = agent && isBotAgent(agent) ? agent : 'claude'
  await refreshBotHost(hostId)
  let listed = [...readHostBots(hostId)]
  const idsBefore = new Set(listed.map((bot) => bot.id))
  const planning = botTemplate(PRODUCT_PLANNING_TEMPLATE)
  if (!planning) {
    throw new Error('The product planning bot template is unavailable.')
  }

  if (!listed.some((bot) => bot.templateId === PRODUCT_PLANNING_TEMPLATE)) {
    const name = botTemplateBotName(
      planning,
      listed.map((bot) => bot.name),
      translate
    )
    await createBot(hostId, {
      ...proposalCreateParams(templateProposal(planning, { name }), selectedAgent, {
        templatePackages: true,
        templateNameShown: botTemplateWord(planning, 'name', translate)
      })
    })
  }

  if (kinds.length > 0) {
    await installMobileBots({
      hostId,
      kinds,
      designations: {},
      agentSetup: { agent: selectedAgent }
    })
    const outcomes = readMobileBotInstall().outcomes[hostId] ?? {}
    const failed = kinds.find((kind) => outcomes[kind]?.status === 'failed')
    if (failed) {
      throw new Error(`Could not create the ${failed} starter bot.`)
    }
  }

  await refreshBotHost(hostId)
  await orderStarterBots(hostId, idsBefore)
  listed = [...readHostBots(hostId)]
  const setup = useAppStore.getState().mobileBotSetup
  const designations = Object.fromEntries(
    kinds.flatMap((kind) => {
      const bot = listed.find((entry) => entry.templateId === kind)
      return bot ? [[kind, bot.id]] : []
    })
  )
  useAppStore
    .getState()
    .setMobileBotSetup(withMobileBotSelection(setup, hostId, kinds, designations))
}

export async function ensureOnboardingStarterBots(
  kinds: readonly MobileBotKind[],
  agent: TuiAgent | null,
  setError: (message: string | null) => void
): Promise<boolean> {
  if (!readBotsEnabled()) {
    return true
  }
  try {
    await createOnboardingStarterBots(kinds, agent)
    return true
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    setError(message)
    toast.error(
      translate(
        'components.onboarding.flow.actions.starterBotsFailed',
        'Could not finish setting up starter bots'
      ),
      { description: message }
    )
    return false
  }
}
