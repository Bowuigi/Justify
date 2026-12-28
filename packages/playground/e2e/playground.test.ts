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

const ADD_QUERY = JSON.stringify({
  variables: { x: 'x', y: 'y', z: 'z' },
  literals: {},
  max_results: 1,
  relation: 'add',
  args: [
    { is: 'ref', to: 'x' },
    { is: 'ref', to: 'y' },
    { is: 'ref', to: 'z' },
  ],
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

  const preview = page.getByTestId('preview-tool');
  await expect(preview.getByTestId('relation-add')).toBeVisible();
  await expect(preview.locator('.katex-error')).toHaveCount(0);

  await page.getByRole('combobox').first().selectOption('grid');
  await expect(page.getByText('All good!')).toBeVisible();

  await replaceEditorText(page, `${BASE_SYSTEM}\n${INVALID_IS_ZERO}`);

  const alert = page.getByRole('alert');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('Validator');
  await expect(alert).toContainText('Undefined relation in premise: missing');
  await expect(alert).toContainText('Expected relations: add or is_zero');
  await expect(page.getByText('Stale').first()).toBeVisible();

  await replaceEditorText(page, `${BASE_SYSTEM}\n${VALID_IS_ZERO}`);

  await expect(page.getByText('All good!')).toBeVisible();
  await expect(page.getByText('Stale')).toHaveCount(0);

  const isZeroRelation = preview.getByTestId('relation-is_zero');
  await expect(isZeroRelation).toBeVisible();
  await expect(isZeroRelation.getByRole('heading', { name: 'Is Zero' })).toBeVisible();
  await expect(preview.getByTestId('rules-is_zero')).toBeVisible();
  await expect(preview.locator('.katex-error')).toHaveCount(0);

  await page.getByRole('textbox').fill(IS_ZERO_QUERY);

  const solution = page.getByTestId('try-solution');
  await expect(solution).toBeVisible();
  await expect(solution.getByRole('heading', { name: 'Solution N° 1:' })).toBeVisible();
  await expect(solution.getByRole('heading', { name: 'Bindings' })).toBeVisible();
  await expect(solution.getByRole('heading', { name: 'Derivation' })).toBeVisible();
  await expect(solution.locator('.katex-error')).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId('relation-is_zero')).toBeVisible();
});

test('theme picker switches theme and persists across reload', async ({ page }) => {
  await page.goto('/');

  const nav = page.locator('nav');
  const initialBackground = await nav.evaluate(el => getComputedStyle(el).backgroundColor);

  await page.getByRole('button', { name: 'Theme' }).click();
  await page.getByRole('radio', { name: 'Dracula' }).check();
  await expect(page.getByRole('radio', { name: 'Dracula' })).toBeChecked();

  const draculaBackground = await nav.evaluate(el => getComputedStyle(el).backgroundColor);
  expect(draculaBackground).not.toBe(initialBackground);

  await page.reload();

  await expect(nav).toHaveCSS('background-color', draculaBackground);
  await page.getByRole('button', { name: 'Theme' }).click();
  await expect(page.getByRole('radio', { name: 'Dracula' })).toBeChecked();
});

test('layout and tool pickers enforce exclusivity and support the none tool', async ({ page }) => {
  await page.goto('/');

  const layoutPicker = page.getByRole('combobox').nth(0);
  const leftTool = page.getByRole('combobox').nth(1);
  const rightTool = page.getByRole('combobox').nth(2);

  await expect(leftTool.locator('option[value="preview"]')).toBeDisabled();
  await expect(rightTool.locator('option[value="edit"]')).toBeDisabled();

  await rightTool.selectOption('none');
  await expect(page.getByText('No tool selected')).toBeVisible();
  await expect(leftTool.locator('option[value="preview"]')).toBeEnabled();
  await expect(leftTool.locator('option[value="none"]')).toBeDisabled();

  await layoutPicker.selectOption('mainStack');
  await expect(page.getByRole('combobox')).toHaveCount(4);
  await expect(page.getByTestId('preview-tool')).toBeVisible();
  await expect(page.getByRole('textbox')).toBeVisible();
});

test('try tool preserves previous result across invalid input and resets on clear', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('combobox').first().selectOption('mainStack');

  const queryInput = page.getByRole('textbox');
  const clearButton = page.getByRole('button', { name: 'Clear' });
  await expect(clearButton).toBeDisabled();

  await queryInput.fill(ADD_QUERY);
  await expect(page.getByTestId('try-solution')).toBeVisible();
  await expect(clearButton).toBeEnabled();

  await queryInput.fill('{ bad json');
  await expect(page.getByRole('alert')).toContainText('JSON parsing');
  await expect(page.getByText('Previous result')).toBeVisible();
  await expect(page.getByTestId('try-solution')).toBeVisible();

  await clearButton.click();
  await expect(queryInput).toHaveValue('');
  await expect(clearButton).toBeDisabled();
  await expect(page.getByText('Enter a Query to get started.')).toBeVisible();
});
