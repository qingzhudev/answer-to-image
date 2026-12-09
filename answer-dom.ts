export const ANSWER_SELECTOR = '[data-markdown-text-style="assistant-message"], [data-message-author-role="assistant"]'
export const BUTTON_ATTRIBUTE = "data-ati-button"

export interface AnswerTarget { copy: HTMLButtonElement; content: HTMLElement; turn: HTMLElement }

/** Resolve within an observed turn boundary, never by global position or text. */
export function resolveAnswer(copy: HTMLButtonElement): AnswerTarget | null {
  if (!copy.closest('.turn-action-controls') && copy.dataset.testid !== 'copy-turn-action-button') return null
  const turn = copy.closest<HTMLElement>('[data-talvt-turn-state], article[data-testid^="conversation-turn-"], [data-content-search-turn-key]')
  if (!turn) return null
  let candidates = [...turn.querySelectorAll<HTMLElement>(ANSWER_SELECTOR)]
    .filter(e => !e.parentElement?.closest(ANSWER_SELECTOR))
  const finalMessages = candidates.filter(e => e.parentElement?.hasAttribute('data-chatgpt-selection-message-id'))
  if(finalMessages.length === 1) candidates = finalMessages
  // Final rendered assistant message only. Multiple unrelated roots are ambiguous.
  if (candidates.length !== 1) return null
  const root = candidates[0]
  const content = root
  if (!content || !content.textContent?.trim()) return null
  return {copy, content, turn}
}

export function isStreaming(target: AnswerTarget): boolean {
  const state = target.turn.getAttribute('data-talvt-turn-state')
  return (state !== null && state !== 'complete') || !!target.turn.querySelector('[data-is-streaming="true"], .result-streaming') || target.copy.disabled
}

export function findTargets(): AnswerTarget[] {
  return [...document.querySelectorAll<HTMLButtonElement>('button[data-testid="copy-turn-action-button"], .turn-action-controls button[aria-label="Copy"], .turn-action-controls button[aria-label="复制"], .turn-action-controls button[aria-label="复制回答"]')]
    .map(resolveAnswer).filter((value): value is AnswerTarget => value !== null)
}
