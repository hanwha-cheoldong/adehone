import { useCallback, useLayoutEffect, useRef, type MutableRefObject } from 'react'
import { track } from '@/diagnostics/telemetry/telemetry'
import type { AppState } from '@/store/types'
import { buildAgentPickedPayload } from './agent-picked-payload'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'

export function useOnboardingAgentPick({
  selectedAgent,
  setSelectedAgent,
  agentInteractedRef,
  detectedAgentIds,
  isDetectingAgents,
  pathSource,
  pathFailureReason
}: {
  selectedAgent: TuiAgent | null
  setSelectedAgent: (agent: TuiAgent | null) => void
  agentInteractedRef: MutableRefObject<boolean>
  detectedAgentIds: AppState['detectedAgentIds']
  isDetectingAgents: boolean
  pathSource: AppState['pathSource']
  pathFailureReason: AppState['pathFailureReason']
}) {
  const detectedAgentIdsRef = useRef<readonly TuiAgent[]>(detectedAgentIds ?? [])
  const isDetectingRef = useRef<boolean>(isDetectingAgents)
  const selectedAgentRef = useRef(selectedAgent)
  // Stable selection handlers need current hydration evidence at click time.
  const pathSourceRef = useRef(pathSource)
  const pathFailureReasonRef = useRef(pathFailureReason)
  useLayoutEffect(() => {
    selectedAgentRef.current = selectedAgent
    detectedAgentIdsRef.current = detectedAgentIds ?? []
    isDetectingRef.current = isDetectingAgents
    pathSourceRef.current = pathSource
    pathFailureReasonRef.current = pathFailureReason
  }, [selectedAgent, detectedAgentIds, isDetectingAgents, pathSource, pathFailureReason])
  const setSelectedAgentInteractive = useCallback(
    (value: TuiAgent | null, fromCollapsedSection = false) => {
      agentInteractedRef.current = true
      const prev = selectedAgentRef.current
      setSelectedAgent(value)
      if (value === null || value === prev) {
        return
      }
      // Track picks at click time so telemetry captures changes before step completion.
      track(
        'onboarding_agent_picked',
        buildAgentPickedPayload({
          agent: value,
          detectedAgentIds: detectedAgentIdsRef.current,
          isDetecting: isDetectingRef.current,
          fromCollapsedSection,
          pathSource: pathSourceRef.current,
          pathFailureReason: pathFailureReasonRef.current
        })
      )
    },
    [agentInteractedRef, setSelectedAgent]
  )

  return { selectedAgentRef, setSelectedAgentInteractive }
}
