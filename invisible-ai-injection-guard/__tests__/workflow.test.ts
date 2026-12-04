// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026-Present The Zarf Authors

import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('gates the repository close job on high severity for issue and pull request descriptions', () => {
  const workflow = readFileSync(
    new URL('../../.github/workflows/invisible-ai-injection-guard.yaml', import.meta.url),
    'utf8'
  )

  expect(workflow).toContain('max-severity: ${{ steps.guard.outputs.max-severity }}')
  expect(workflow).toContain(
    [
      '  close:',
      '    needs: scan',
      '    if: >-',
      "      needs.scan.outputs.max-severity == 'high' &&",
      "      (github.event_name == 'issues' || github.event_name == 'pull_request_target')"
    ].join('\n')
  )
})
