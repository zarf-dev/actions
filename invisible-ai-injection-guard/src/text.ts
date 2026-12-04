// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026-Present The Zarf Authors

import { parse, postprocess, preprocess } from 'micromark'
import { gfm } from 'micromark-extension-gfm'

/** Formats a code point as `U+XXXX`. */
export function codePointLabel(cp: number): string {
  return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`
}

/** Resolves a UTF-16 offset to a 1-based line and code-point column. */
export function locate(text: string, index: number): { line: number; column: number } {
  let line = 1
  let lineStart = 0
  for (let i = 0; i < index && i < text.length; i++) {
    if (text.charCodeAt(i) === 0x0a) {
      line++
      lineStart = i + 1
    }
  }
  const column = Array.from(text.slice(lineStart, index)).length + 1
  return { line, column }
}

const SAFE_CHAR = /[\p{L}\p{N}\p{P}\p{S} ]/u

/**
 * Renders untrusted text so that it is safe to show in a Markdown code span:
 * every invisible, control, format or non-space whitespace character is shown as
 * an escape, backticks are escaped, and the result is truncated.
 */
export function escapeForDisplay(text: string, maxLength = 60): string {
  let out = ''
  let count = 0
  for (const ch of text) {
    if (count >= maxLength) {
      out += '…'
      break
    }
    const cp = ch.codePointAt(0) ?? 0
    if (ch === '`') out += '\\x60'
    else if (ch === '\\') out += '\\\\'
    else if (ch === '\n') out += '\\n'
    else if (ch === '\t') out += '\\t'
    else if (ch === '|') out += '\\|'
    else if (SAFE_CHAR.test(ch) && !isInvisibleish(cp)) out += ch
    else out += `\\u{${cp.toString(16).toUpperCase()}}`
    count++
  }
  return out
}

function isInvisibleish(cp: number): boolean {
  return (
    (cp >= 0xe0000 && cp <= 0xe0fff) ||
    (cp >= 0xfe00 && cp <= 0xfe0f) ||
    cp === 0x2800 ||
    cp === 0x3164 ||
    cp === 0xffa0 ||
    cp === 0x115f ||
    cp === 0x1160
  )
}

/** Collapses whitespace so that comments can be compared regardless of formatting. */
export function normalizeSnippet(text: string): string {
  return text.replace(/\s+/gu, ' ').trim().toLowerCase()
}

const MARKDOWN_EXTENSIONS = [gfm()]
const CODE_TOKENS = new Set(['codeFenced', 'codeIndented', 'codeText'])

/**
 * Masks visible Markdown code while preserving line breaks and UTF-16 offsets.
 * The parser keeps literal backticks in HTML and reference definitions out of code spans.
 */
export function maskCode(text: string): string {
  const chunks = preprocess()(text, undefined, true)
  const events = postprocess(parse({ extensions: MARKDOWN_EXTENSIONS }).document().write(chunks))
  // micromark removes a leading byte-order mark before calculating offsets.
  const offset = text.startsWith('\uFEFF') ? 1 : 0
  const parts: string[] = []
  let previousEnd = 0

  for (const [event, token] of events) {
    if (event !== 'enter' || !CODE_TOKENS.has(token.type)) continue
    const start = token.start.offset + offset
    const end = token.end.offset + offset
    parts.push(text.slice(previousEnd, start), text.slice(start, end).replace(/[^\r\n]/g, ' '))
    previousEnd = end
  }
  parts.push(text.slice(previousEnd))
  return parts.join('')
}
