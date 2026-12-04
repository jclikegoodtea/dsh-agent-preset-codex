/**
 * Codex behavior agent preset: swaps the deployment persona for the prompt this
 * bundle ships and drops the harness identity line, leaving every DSH tool, its
 * description, and the other prompt sections untouched.
 *
 * The behavior change rides on the persona text alone. Shadowing DSH tool
 * descriptions with copied text is what broke glob/grep result spillover in an
 * earlier Claude port, so this package deliberately does not do it: a DSH
 * upgrade cannot desynchronize a description copy that does not exist.
 *
 * `complete` stays false on purpose: a complete section would suppress every
 * other section, including DSH-only capabilities this preset still wants.
 * @module dsh-agent-preset-codex
 */

import { CODEX_PROMPT } from './prompt-text.js';

/** Cordis plugin name. */
export const name = 'codex-prompt';

/** The prompt registry this row contributes to. */
export const inject = ['systemPrompt'];

/**
 * Register the Codex prompt sections.
 * @param ctx - an agent-scope context owned by the selected preset revision.
 */
export function apply(ctx) {
  // Empty text is dropped at render, so this only removes the harness identity line.
  ctx.effect(() => ctx.systemPrompt.section({
    name: 'harness:identity',
    order: ctx.systemPrompt.getSectionOrder('HARNESS_IDENTITY'),
    text: '',
  }), 'codex-prompt.identity()');

  ctx.effect(() => ctx.systemPrompt.section({
    name: 'deployment:persona-prefix',
    order: ctx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX'),
    // Literal prose: the text is shipped verbatim, so no {{variable}} scanning.
    text: CODEX_PROMPT,
    interpolate: false,
  }), 'codex-prompt.persona()');
}
