import { readFileSync } from 'node:fs';

import { type Page, expect, test } from '@playwright/test';

const BASE_SYSTEM = readFileSync(new URL('../base-system.jtf.md', import.meta.url), 'utf8');

const INVALID_IS_ZERO = String.raw`
## is_zero

${'```'}jtf-relation
desc: Checks whether $n$ is zero
is: n = 0
where:
  n: number
${'```'}

${'```'}jtf-rule
? n

missing n
--------- [Z] z
is_zero n
${'```'}
`;

const VALID_IS_ZERO = INVALID_IS_ZERO.replace('missing n\n', '');

const IS_ZERO_QUERY = JSON.stringify({
  variables: { n: 'n' },
  literals: {},
  max_results: 1,
  relation: 'is_zero',
  args: [{ is: 'ref', to: 'n' }],
});

async function replaceEditorText(page: Page, text: string): Promise<void> {
  const editor = page.locator('code.language-markdown[contenteditable]');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.insertText(text);
}

test('edit, validate error, fix, preview, query, and persist', async ({ page }) => {
  await page.goto('/');

  // Initial load shows the base system with Add rendered in KaTeX.
  const preview = page.getByTestId('preview-tool');
  await expect(preview.getByTestId('relation-add')).toBeVisible();
  await expect(preview.locator('.katex-error')).toHaveCount(0);

  // Switch to 2x2 grid so Edit, Preview, Validate, and Try are visible together.
  await page.locator('select').first().selectOption('grid');
  await expect(page.getByText('All good!')).toBeVisible();

  // Add a relation with an undefined premise to trigger a validator error.
  await replaceEditorText(page, `${BASE_SYSTEM}\n${INVALID_IS_ZERO}`);

  const alert = page.getByRole('alert');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('Validator');
  await expect(alert).toContainText('Undefined relation in premise: missing');
  await expect(alert).toContainText('Expected relations: add or is_zero');
  await expect(page.getByText('Stale').first()).toBeVisible();

  // Fix the relation and verify diagnostics clear and Preview renders the new relation.
  await replaceEditorText(page, `${BASE_SYSTEM}\n${VALID_IS_ZERO}`);

  await expect(page.getByText('All good!')).toBeVisible();
  await expect(page.getByText('Stale')).toHaveCount(0);

  const isZeroRelation = preview.getByTestId('relation-is_zero');
  await expect(isZeroRelation).toBeVisible();
  await expect(isZeroRelation.getByRole('heading', { name: 'Is Zero' })).toBeVisible();
  await expect(preview.getByTestId('rules-is_zero')).toBeVisible();
  await expect(preview.locator('.katex-error')).toHaveCount(0);

  // Run a simple pasted JSON query against the newly added relation.
  const queryInput = page.locator('textarea');
  await queryInput.fill(IS_ZERO_QUERY);

  const solution = page.getByTestId('try-solution');
  await expect(solution).toBeVisible();
  await expect(solution.getByRole('heading', { name: 'Solution N° 1:' })).toBeVisible();
  await expect(solution.getByRole('heading', { name: 'Bindings' })).toBeVisible();
  await expect(solution.getByRole('heading', { name: 'Derivation' })).toBeVisible();
  await expect(solution.locator('.katex-error')).toHaveCount(0);

  // Reloading persists the valid edited system via localStorage.
  await page.reload();
  await expect(page.getByTestId('relation-is_zero')).toBeVisible();
});
