import { expect, test } from "@playwright/test";

test.describe("public shell", () => {
  test("root redirects to a locale and the login screen", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/(en|bn)\/login\/?$/);
  });

  test("login screen exposes employee ID + password fields", async ({ page }) => {
    await page.goto("/en/login");
    await expect(page.getByRole("heading", { name: /sign in to aristo route/i })).toBeVisible();
    await expect(page.getByLabel(/employee id/i)).toBeVisible();
    await expect(page.getByLabel(/^password$/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
  });

  test("Bangla login copy renders", async ({ page }) => {
    await page.goto("/bn/login");
    await expect(page.getByRole("heading", { name: /অ্যারিস্টো রুট/ })).toBeVisible();
    await expect(page.getByLabel(/কর্মী আইডি/)).toBeVisible();
  });

  test("offline fallback is available", async ({ page }) => {
    await page.goto("/en/offline");
    await expect(page.getByRole("heading", { name: /offline/i })).toBeVisible();
  });

  test("manifest and icons are valid", async ({ request }) => {
    const manifest = await request.get("/manifest.webmanifest");
    expect(manifest.ok()).toBeTruthy();
    const json = (await manifest.json()) as {
      name: string;
      start_url: string;
      icons: Array<{ src: string; sizes: string }>;
    };
    expect(json.start_url).toContain("/en");
    expect(json.icons.some((icon) => icon.sizes === "192x192")).toBeTruthy();
    expect(json.icons.some((icon) => icon.sizes === "512x512")).toBeTruthy();

    for (const src of ["/icons/icon-192.png", "/icons/icon-512.png", "/icons/maskable-512.png"]) {
      const icon = await request.get(src);
      expect(icon.ok(), src).toBeTruthy();
      expect(icon.headers()["content-type"]).toContain("image/png");
    }
  });

  test("health endpoint does not leak secrets", async ({ request }) => {
    const response = await request.get("/api/health");
    expect([200, 503]).toContain(response.status());
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toHaveProperty("ok");
    expect(body).toHaveProperty("timestamp");
    const text = JSON.stringify(body).toLowerCase();
    expect(text).not.toContain("secret");
    expect(text).not.toContain("service_role");
    expect(text).not.toContain("password");
  });

  test("unknown page shows a 404", async ({ page }) => {
    const response = await page.goto("/en/this-page-does-not-exist");
    expect(response?.status()).toBe(404);
    await expect(page.getByText("404")).toBeVisible();
  });

  test("language switcher changes locale", async ({ page }) => {
    await page.goto("/en/login");
    await page.getByRole("combobox", { name: /language/i }).selectOption("bn");
    await expect(page).toHaveURL(/\/bn\/login/);
  });
});
