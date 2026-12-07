import { test, expect } from '@playwright/test';

test.describe('<zylem-editor> web component', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name.includes('Mobile'),
      'Desktop launcher coverage only',
    );

    await page.goto('/');
  });

  test('renders the zylem-editor element', async ({ page }) => {
    // The zylem-editor web component should be present in the DOM
    const editor = page.locator('zylem-editor');
    await expect(editor).toBeAttached();
  });

  test('renders the editor toggle button', async ({ page }) => {
    // The toggle button lives inside the shadow DOM of zylem-editor
    const editor = page.locator('zylem-editor');
    const toggleButton = editor.locator('#zylem-editor-toggle');
    
    await expect(toggleButton).toBeVisible();
    await expect(toggleButton).toHaveAttribute('type', 'button');
  });

  test('shows both desktop toolbars by default', async ({ page }) => {
    const editor = page.locator('zylem-editor');
    await expect(editor.getByRole('toolbar', { name: 'Common toolbar' })).toBeVisible();
    await expect(editor.getByRole('toolbar', { name: 'Options toolbar' })).toBeVisible();
  });

  test('the launcher closes and reopens the toolbar', async ({ page }) => {
    const editor = page.locator('zylem-editor');
    const toggleButton = editor.locator('#zylem-editor-toggle');
    const toolbar = editor.getByRole('toolbar', { name: 'Common toolbar' });
    await expect(toolbar).toBeVisible();
    await toggleButton.click();
    await expect(toolbar).toBeHidden();
    await toggleButton.click();
    await expect(toolbar).toBeVisible();
  });

  test('returns from Level Mesh to Stage Editor in a playable demo', async ({ page }) => {
    await page.goto('/demos/zuchons-watch');
    const editor = page.locator('zylem-editor');
    const stage = editor.getByRole('button', { name: 'Stage Editor', exact: true });
    const launcher = editor.locator('#zylem-editor-toggle');
    await expect(launcher).toBeVisible();
    if (!(await stage.isVisible())) await launcher.click();
    await editor.getByRole('button', { name: 'Level Mesh', exact: true }).click();
    await stage.click();
    await expect(stage).toHaveAttribute('aria-pressed', 'true');
  });
});
