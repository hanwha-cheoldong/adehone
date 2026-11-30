import { useCallback } from 'react'
import { track } from '@/diagnostics/telemetry/telemetry'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import { buildWindowsTerminalSnapshotPayload } from './windows-terminal-onboarding-telemetry'
import type { STEPS } from './use-onboarding-flow-types'
import type { TaskSourcesExitAction } from './onboarding-flow-state'

export function useOnboardingStepCompletionTelemetry({
  currentStep,
  consumeStepDurationMs,
  trackTaskSourcesSnapshot,
  settings
}: {
  currentStep: (typeof STEPS)[number]
  consumeStepDurationMs: () => number
  trackTaskSourcesSnapshot: (
    exitAction: TaskSourcesExitAction,
    durationMs: number,
    advancedVia: 'button' | 'keyboard'
  ) => void
  settings: GlobalSettings | null
}) {
  return useCallback(
    (advancedVia: 'button' | 'keyboard'): void => {
      // Step 1 spans the Chat/Terminal page and the agent page; only the agent page completes it.
      if (currentStep.id === 'agent_surface') {
        return
      }
      const durationMs = consumeStepDurationMs()
      track('onboarding_step_completed', {
        step: currentStep.stepNumber,
        value_kind: currentStep.valueKind,
        duration_ms: durationMs,
        advanced_via: advancedVia
      })
      if (currentStep.id === 'integrations') {
        trackTaskSourcesSnapshot('continue', durationMs, advancedVia)
      }
      if (currentStep.id === 'windows_terminal') {
        track(
          'onboarding_windows_terminal_snapshot',
          buildWindowsTerminalSnapshotPayload({
            settings,
            exitAction: 'continue',
            durationMs,
            advancedVia
          })
        )
      }
    },
    [
      consumeStepDurationMs,
      currentStep.id,
      currentStep.stepNumber,
      currentStep.valueKind,
      settings,
      trackTaskSourcesSnapshot
    ]
  )
}
