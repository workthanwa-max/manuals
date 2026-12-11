export const userFlow = {
  key: 'user',
  async run({ page, baseUrl, capture }) {
    await capture('01_login', '/login', [
      { label: 'Phone or Email input', locate: (p) => p.locator('input[type="text"], input[type="email"]').first() },
      { label: 'Password input', locate: (p) => p.locator('input[type="password"]').first() },
      { label: 'Sign In button', locate: (p) => p.getByRole('button', { name: /sign in|login/i }).first() },
    ]);

    // Example login step before capturing authenticated pages:
    // await page.locator('input').first().fill('demo@example.com');
    // Load demo credentials from your private local environment; never commit them.
    // await page.getByRole('button', { name: /sign in/i }).click();

    await capture('02_home', '/home', [
      { label: 'Primary action card', locate: (p) => p.locator('[data-testid="primary-action"]').first() },
      { label: 'Bottom navigation bar', locate: (p) => p.locator('nav[data-bottom-nav]').first(), allowBottomNav: true },
    ]);
  },
  async cleanup() {
    // Delete any temporary records created during capture if needed.
  },
};
