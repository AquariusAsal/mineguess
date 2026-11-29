// (p) Emotes im Multiplayer: Rad per Taste B (in der Runde), Mitspieler bekommt Ansage, Tempolimit-Hinweis, Host-Schalter "Aus"
const { test, expect } = require('@playwright/test');
const { real, mpPair, mpStartRound } = require('./helpers');

test('Emotes: Rad (B), Seiten, Mitspieler bekommt Ansage, Tempolimit-Hinweis', async ({ browser }) => {
  test.setTimeout(150_000);
  const { a, b, ea, eb, close } = await mpPair(browser, { viewport: { width: 1280, height: 720 } });
  try {
    await mpStartRound(a, b);                                                          // Szene ist erst in der Runde da
    await expect(a.locator('.mge-fab')).toBeVisible({ timeout: 10000 });
    await a.locator('body').click({ position: { x: 3, y: 3 } });
    await a.keyboard.press('b');
    await expect(a.locator('#mg-emote')).toBeVisible({ timeout: 8000 });
    await expect(a.locator('#mg-emote .mge-seg')).toHaveCount(8);                      // 8 Segmente je Seite
    await a.locator('#mg-emote .mge-nav[data-d="1"]').click();                         // Seite 2 und zurueck
    await a.locator('#mg-emote .mge-nav[data-d="-1"]').click();
    await a.locator('#mg-emote .mge-seg').first().click();                             // Emote senden, Rad schliesst
    await expect(a.locator('#mg-emote')).toBeHidden();
    await expect(b.locator('.sr-only[aria-live="polite"]').filter({ hasText: /\S/ }).first()).toBeAttached({ timeout: 10000 });   // Ansage beim Mitspieler
    await a.keyboard.press('b');                                                       // sofort das naechste: Tempolimit-Hinweis
    await expect(a.locator('#mg-emote')).toBeVisible();
    await a.locator('#mg-emote .mge-seg').nth(1).click();
    await expect(a.locator('#mge-toast')).toBeVisible({ timeout: 4000 });
    expect(real(ea)).toEqual([]); expect(real(eb)).toEqual([]);
  } finally { await close(); }
});

test('Emotes: Host schaltet im Raum "Aus", dann gibt es weder Knopf noch Rad', async ({ browser }) => {
  test.setTimeout(150_000);
  const { a, b, ea, eb, close } = await mpPair(browser, { viewport: { width: 1280, height: 720 } });
  try {
    const sw = a.locator('#mp2-buildrow [data-g="emotes"]');
    await expect(sw).toBeVisible({ timeout: 10000 });
    await sw.locator('[data-v="off"]').click();
    await expect(sw.locator('[data-v="off"]')).toHaveAttribute('aria-pressed', 'true', { timeout: 8000 });
    await mpStartRound(a, b);
    await a.locator('body').click({ position: { x: 3, y: 3 } });
    await a.keyboard.press('b');
    await a.waitForTimeout(800);
    await expect(a.locator('.mge-fab')).toBeHidden({ timeout: 8000 });
    // Emotes aus: Taste B oeffnet das Rad bewusst nicht, es erscheint der Hinweis; der Mitspieler bekommt nichts
    await expect(a.locator('#mg-emote')).toBeHidden();
    await expect(a.locator('#mge-toast')).toBeVisible({ timeout: 5000 });
    await expect(a.locator('#mge-toast')).toContainText(/ausgeschaltet/i);
    await expect(b.locator('.sr-only[aria-live="polite"]').filter({ hasText: /S/ })).toHaveCount(0);
    await expect(b.locator('.mge-fab')).toBeHidden({ timeout: 8000 });
    expect(real(ea)).toEqual([]); expect(real(eb)).toEqual([]);
  } finally { await close(); }
});
