// (n) "Wer wuerde eher": Modus-Karte im Erstellen-Tab, 3 Kontexte, geheime Wahl, Aufloesung "Die Mehrheit sagt: <Name>", Endtitel; Gemischt-Einstellung
const { test, expect } = require('@playwright/test');
const { real, mpGroup } = require('./helpers');

test('Wer wuerde eher: Karte waehlt den Modus, geheime Wahl, Mehrheit, Endtitel fuer alle', async ({ browser }) => {
  test.setTimeout(270_000);
  const g = await mpGroup(browser, 3, { mode: 'wwe' });
  const [a, b, c] = g.pages;
  try {
    // Host stellt die Rundenzahl auf das Minimum, falls moeglich (kuerzerer Lauf)
    const r10 = a.locator('#host-settings [data-key="rounds"] [data-v="10"]');
    if (await r10.isVisible().catch(() => false)) await r10.click();
    await expect(a.locator('#host-settings [data-key="wwe"] [data-v="only"]')).toHaveAttribute('aria-pressed', 'true', { timeout: 10000 });   // Karte hat den Modus gesetzt
    for (const p of g.pages) await p.locator('#btn-ready').click();
    let rounds = 0, sawMajority = false;
    for (let guard = 0; guard < 14; guard++) {
      const final = a.locator('.wwe-final');
      const card = a.locator('#wwe-panel .wwe-card').first();
      await expect(final.or(card)).toBeVisible({ timeout: 60000 });
      if (await final.isVisible()) break;
      await expect(card).toBeEnabled();
      const q = (await a.locator('#wwe-q').innerText()).trim();
      expect(q.length).toBeGreaterThan(5);
      // Geheime Wahl: alle waehlen den ersten Kandidaten ausser sich selbst nicht erzwungen; A und B gleich, C anders
      const n = await a.locator('#wwe-panel .wwe-card').count();
      expect(n).toBeGreaterThanOrEqual(3);
      await a.locator('#wwe-panel .wwe-card').nth(0).click();
      await b.locator('#wwe-panel .wwe-card').nth(0).click();
      await c.locator('#wwe-panel .wwe-card').nth(1).click();
      for (const p of g.pages) await expect(p.locator('#wwe-msg')).toHaveText(/Die Mehrheit sagt: .+|Gleichstand: .+/, { timeout: 40000 });   // Aufloesung bei allen
      for (const p of g.pages) await expect(p.locator('#wwe-panel .wwe-card.win').first()).toBeVisible();
      const msg = (await a.locator('#wwe-msg').innerText()).trim();
      expect(msg).toMatch(/Die Mehrheit sagt: .+|Gleichstand: .+/);
      sawMajority = true; rounds++;
      await a.waitForTimeout(500);
    }
    expect(sawMajority).toBe(true);
    for (const p of g.pages) {
      await expect(p.locator('.wwe-final h2')).toBeVisible({ timeout: 90000 });
      await expect(p.locator('.wwe-final li')).toHaveCount(3);                        // ein Spass-Titel je Spieler, keine Punkte
    }
    test.info().annotations.push({ type: 'runden', description: String(rounds) });
    g.errs.forEach((e) => expect(real(e)).toEqual([]));
  } finally { await g.close(); }
});

test('Wer wuerde eher: Host-Einstellung Gemischt mit Rhythmus, Offene Abstimmung Standard aus', async ({ browser }) => {
  test.setTimeout(120_000);
  const g = await mpGroup(browser, 2, { mode: 'quiz' });
  const [a, b] = g.pages;
  try {
    const hs = a.locator('#host-settings');
    await expect(hs).toBeVisible();
    await hs.locator('[data-key="wwe"] [data-v="mix"]').click();
    await expect(hs.locator('[data-key="wwe"] [data-v="mix"]')).toHaveAttribute('aria-pressed', 'true', { timeout: 8000 });
    await hs.locator('[data-key="wweShare"] [data-v="4"]').click();
    await expect(hs.locator('[data-key="wweShare"] [data-v="4"]')).toHaveAttribute('aria-pressed', 'true', { timeout: 8000 });
    await expect(hs.locator('[data-key="wwe_open"] [data-v="false"]')).toHaveAttribute('aria-pressed', 'true');   // offene Abstimmung standardmaessig aus
    await expect(b.locator('#settings-summary')).not.toBeEmpty({ timeout: 8000 });    // Mitspieler sehen die Zusammenfassung
    g.errs.forEach((e) => expect(real(e)).toEqual([]));
  } finally { await g.close(); }
});
