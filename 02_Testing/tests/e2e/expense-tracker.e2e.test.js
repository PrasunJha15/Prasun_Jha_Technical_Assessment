import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { chromium } from 'playwright-core';
import http from 'node:http';
import { createExpenseTrackerApp } from '../../app/server.js';

function getBrowserChannel() {
  return process.env.PW_CHANNEL || 'chrome';
}

describe('ExpenseTracker v1.0.0 — Playwright Browser E2E Suite', () => {
  let server;
  let baseUrl;
  let browser;

  beforeAll(async () => {
    const { app } = createExpenseTrackerApp({ dbPath: ':memory:', jwtSecret: 'e2e-secret' });
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;

    browser = await chromium.launch({
      headless: true,
      channel: getBrowserChannel(),
    });
  }, 30000);

  afterAll(async () => {
    await browser?.close();
    await new Promise((resolve) => server?.close(resolve));
  });

  it('TC-17/18/19: Register, persist across reload, add/filter/edit/delete expenses, and prevent XSS', async () => {
    const context = await browser.newContext();
    const page = await context.newPage();

    let dialogFired = false;
    page.on('dialog', async (d) => {
      dialogFired = true;
      await d.dismiss();
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    // TC-17: Register in browser
    await page.click('#tab-register');
    await page.fill('#auth-name', 'Priya Nair');
    await page.fill('#auth-email', 'priya@ledger-qa.dev');
    await page.fill('#auth-password', 'SecurePass99!');
    await page.click('#auth-submit');

    await page.waitForSelector('#app-section:not(.hidden)');
    expect(await page.textContent('#user-greeting')).toContain('Priya Nair');

    // Reload persistence check
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#app-section:not(.hidden)');
    expect(await page.textContent('#user-greeting')).toContain('priya@ledger-qa.dev');

    // TC-18: Add two expenses (including TC-19 XSS payload in title)
    const xssTitle = '<img src=x onerror="window.__xss=true"> Coffee';
    await page.fill('#exp-title', xssTitle);
    await page.fill('#exp-amount', '12.50');
    await page.selectOption('#exp-category', 'Food');
    await page.fill('#exp-date', '2026-12-10');
    await page.click('#expense-submit');

    await page.waitForSelector('#expense-tbody tr');

    await page.fill('#exp-title', 'Airport Taxi');
    await page.fill('#exp-amount', '45.00');
    await page.selectOption('#exp-category', 'Transport');
    await page.fill('#exp-date', '2026-12-12');
    await page.click('#expense-submit');

    await page.waitForFunction(() => document.querySelectorAll('#expense-tbody tr').length === 2);
    expect(await page.textContent('#expense-total')).toBe('Total: $57.50');

    // TC-19: Verify XSS did not execute and title rendered literally
    const xssRan = await page.evaluate(() => Boolean(window.__xss));
    expect(xssRan).toBe(false);
    expect(dialogFired).toBe(false);
    expect(await page.textContent('#expense-tbody')).toContain('<img src=x onerror="window.__xss=true"> Coffee');

    // Filter by category = Food
    await page.selectOption('#filter-category', 'Food');
    await page.click('#apply-filters');
    await page.waitForFunction(() => document.querySelectorAll('#expense-tbody tr').length === 1);
    expect(await page.textContent('#expense-total')).toBe('Total: $12.50');

    // Reset filter
    await page.click('#reset-filters');
    await page.waitForFunction(() => document.querySelectorAll('#expense-tbody tr').length === 2);

    // Edit Airport Taxi -> 50.00
    const taxiRow = page.locator('#expense-tbody tr', { hasText: 'Airport Taxi' });
    await taxiRow.locator('.edit-btn').click();
    await page.fill('#exp-amount', '50.00');
    await page.click('#expense-submit');
    await page.waitForFunction(() => document.getElementById('expense-total')?.textContent === 'Total: $62.50');

    // Delete Coffee row
    const coffeeRow = page.locator('#expense-tbody tr', { hasText: 'Coffee' });
    await coffeeRow.locator('.delete-btn').click();
    await page.waitForFunction(() => document.querySelectorAll('#expense-tbody tr').length === 1);
    expect(await page.textContent('#expense-total')).toBe('Total: $50.00');

    await context.close();
  }, 30000);
});
