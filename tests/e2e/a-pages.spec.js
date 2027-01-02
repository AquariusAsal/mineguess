// (a) index/game/multiplayer laden ohne Konsolenfehler und 404, Menue/Eingaben sichtbar (390 und 1280 px)
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu } = require('./helpers');

const VIEWS = [{ name: '390', width: 390, height: 844 }, { name: '1280', width: 1280, height: 800 }];
for (const v of VIEWS) {
  test.describe('Seiten laden @' + v.name, () => {
    test.use({ viewport: { width: v.width, height: v.height } });
    test.beforeEach(async ({ context }) => { await prep(context); });

    test('index.html: Startseite sichtbar, keine Fehler', async ({ page }) => {
      const errors = watch(page);
      await page.goto('/index.html');
      await expect(page.locator('#b-sp')).toBeVisible();          // Minecraft-Titelbildschirm (mg-title.js)
      await expect(page.locator('#b-mp, #b-cl, #b-set').first()).toBeVisible();
      await page.waitForTimeout(1800);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);      // kein waagerechtes Scrollen
      expect(real(errors)).toEqual([]);
    });

    test('game.html: Anmeldung/Gast, Menue mit Modus-Karten, keine Fehler', async ({ page }) => {
      const errors = watch(page);
      await openMenu(page);
      await page.waitForTimeout(1800);
      expect(await page.locator('.mode-card').count()).toBeGreaterThanOrEqual(8);
      await expect(page.locator('button.mg-gear:visible').first()).toBeVisible();
      expect(real(errors)).toEqual([]);
    });

    test('multiplayer.html: Namenseingabe und Raum-Erstellung sichtbar, keine Fehler', async ({ page }) => {
      const errors = watch(page);
      await page.goto('/multiplayer.html');
      await page.waitForTimeout(1800);
      if (await page.locator('#mg-profile-close').isVisible().catch(() => false)) await page.locator('#mg-profile-close').click();
      await expect(page.locator('#input-name')).toBeVisible();
      await expect(page.locator('.btn-primary:has-text("Raum erstellen")')).toBeVisible();
      expect(real(errors)).toEqual([]);
    });
  });
}
