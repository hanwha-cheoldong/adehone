import { COMMIT_MESSAGE_ALLOWED_TYPES } from '../../../../../../shared/source-control/ai/generation/commit-message-generation'
import { formatLinkedIssueTemplateValue } from '../../../../../../shared/source-control/ai/recipes/source-control-ai-action-variables'
import type { SourceControlTextActionId } from '../../../../../../shared/source-control/ai/recipes/source-control-ai-actions'

export function buildTextGenerationVariablePreviews(
  actionId: SourceControlTextActionId,
  basePromptPreview: string | undefined | null,
  linkedIssue: Parameters<typeof formatLinkedIssueTemplateValue>[0] | undefined
): Record<string, string> | undefined {
  const previews: Record<string, string> = {
    ...(basePromptPreview ? { basePrompt: basePromptPreview } : {}),
    ...(linkedIssue !== undefined
      ? { linkedIssue: formatLinkedIssueTemplateValue(linkedIssue) }
      : {}),
    ...(actionId === 'commitMessage' ? { allowedTypes: COMMIT_MESSAGE_ALLOWED_TYPES } : {})
  }
  return Object.keys(previews).length > 0 ? previews : undefined
}
