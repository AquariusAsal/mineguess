// (v) F2: Nach "Als Gast spielen" geht das Anmeldefenster nicht erneut auf (bewusst OHNE den automatischen Gast-Klick aus watch()); seit v463 ohne Gast-Klick
const { test, expect } = require('@playwright/test');
const { prep, modeCard } = require('./helpers');

test('Gast: Anmeldefenster bleibt nach "Als Gast spielen" zu (Menue, Modus-Start, 8 s)', async ({ page, context }) => {
  test.setTimeout(60_000);
  await prep(context);
  await page.goto('/game.html');
  // Neuer Gast-Start (v463+): Gaeste sehen das Anmeldefenster gar nicht mehr, Google-Login liegt im Profil
  const modal = page.locator('#auth-modal');
  await expect(page.locator('.mode-card').first()).toBeVisible({ timeout: 15000 });
  await expect(modal).toHaveClass(/hidden/);
  await expect(page.locator('#btn-guest-play')).toBeHidden();
  await modeCard(page, 'competition').click();                                         // Ranked als Gast starten
  for (let i = 0; i < 8; i++) { await page.waitForTimeout(1000); await expect(modal).toHaveClass(/hidden/); }   // Firebase-Antwort kommt verspaetet: Fenster darf nicht wieder aufgehen
  await expect(page.locator('#question-text')).toBeVisible();
});
