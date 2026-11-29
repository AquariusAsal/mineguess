// (v) F2: Nach "Als Gast spielen" geht das Anmeldefenster nicht erneut auf (bewusst OHNE den automatischen Gast-Klick aus watch())
const { test, expect } = require('@playwright/test');
const { prep, modeCard } = require('./helpers');

test('Gast: Anmeldefenster bleibt nach "Als Gast spielen" zu (Menue, Modus-Start, 8 s)', async ({ page, context }) => {
  test.setTimeout(60_000);
  await prep(context);
  await page.goto('/game.html');
  await page.locator('#btn-guest-play').click();
  const modal = page.locator('#auth-modal');
  await expect(page.locator('.mode-card').first()).toBeVisible({ timeout: 15000 });
  await expect(modal).toHaveClass(/hidden/);
  await modeCard(page, 'competition').click();                                         // Ranked als Gast starten
  for (let i = 0; i < 8; i++) { await page.waitForTimeout(1000); await expect(modal).toHaveClass(/hidden/); }   // Firebase-Antwort kommt verspaetet: Fenster darf nicht wieder aufgehen
  await expect(page.locator('#question-text')).toBeVisible();
});
