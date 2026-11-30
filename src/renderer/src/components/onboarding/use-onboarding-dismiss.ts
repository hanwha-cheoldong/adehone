import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { translate } from '@/i18n/i18n'
import { ensureOnboardingStarterBots } from './onboarding-starter-bots'
import type { CloseWith } from './use-onboarding-flow-actions'
import type { StepNumber } from './use-onboarding-flow-types'
import { MOBILE_BOT_KINDS } from '../../../../shared/bots/mobile-bot-setup'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'

export function useOnboardingDismiss({
  inFlightRef,
  busyLabel,
  setBusyLabel,
  setError,
  stepNumber,
  selectedAgent,
  consumeStepDurationMs,
  closeWith
}: {
  inFlightRef: MutableRefObject<boolean>
  busyLabel: string | null
  setBusyLabel: Dispatch<SetStateAction<string | null>>
  setError: Dispatch<SetStateAction<string | null>>
  stepNumber: StepNumber
  selectedAgent: TuiAgent | null
  consumeStepDurationMs: () => number
  closeWith: CloseWith
}) {
  return useCallback(
    async (advancedVia: 'button' | 'keyboard' = 'button'): Promise<boolean> => {
      if (inFlightRef.current || busyLabel) {
        return false
      }
      inFlightRef.current = true
      const durationMs = consumeStepDurationMs()
      setError(null)
      setBusyLabel(translate('components.onboarding.flow.actions.continue', 'Continue'))
      try {
        await ensureOnboardingStarterBots(MOBILE_BOT_KINDS, selectedAgent, setError)
        return await closeWith('dismissed', stepNumber, undefined, {
          durationMs,
          advancedVia
        })
      } finally {
        setBusyLabel(null)
        inFlightRef.current = false
      }
    },
    [
      inFlightRef,
      busyLabel,
      closeWith,
      consumeStepDurationMs,
      stepNumber,
      selectedAgent,
      setBusyLabel,
      setError
    ]
  )
}
