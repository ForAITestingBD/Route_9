import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, code: string, password: string) {
  await page.goto("/en/login");
  await page.getByLabel(/employee id/i).fill(code);
  await page.getByLabel(/^password$/i).fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
}

const employeeCode = process.env.E2E_EMPLOYEE_CODE;
const employeePassword = process.env.E2E_EMPLOYEE_PASSWORD;
const driverCode = process.env.E2E_DRIVER_CODE;
const driverPassword = process.env.E2E_DRIVER_PASSWORD;
const adminCode = process.env.E2E_ADMIN_CODE;
const adminPassword = process.env.E2E_ADMIN_PASSWORD;

test.describe("employee", () => {
  test.skip(!employeeCode || !employeePassword, "Set E2E_EMPLOYEE_CODE/E2E_EMPLOYEE_PASSWORD.");

  test("signs in, sees dashboard and route, signs out", async ({ page }) => {
    await login(page, employeeCode!, employeePassword!);
    await expect(page).toHaveURL(/\/employee/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.goto("/en/employee/my-route");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page
      .getByRole("button", { name: /sign out/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
  });

  test("cannot open the admin area", async ({ page }) => {
    await login(page, employeeCode!, employeePassword!);
    await page.goto("/en/admin");
    await expect(page).not.toHaveURL(/\/admin$/);
  });
});

test.describe("driver", () => {
  test.skip(!driverCode || !driverPassword, "Set E2E_DRIVER_CODE/E2E_DRIVER_PASSWORD.");

  test("driver dashboard renders", async ({ page }) => {
    await login(page, driverCode!, driverPassword!);
    await expect(page).toHaveURL(/\/driver/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});

test.describe("admin", () => {
  test.skip(!adminCode || !adminPassword, "Set E2E_ADMIN_CODE/E2E_ADMIN_PASSWORD.");

  const pages = [
    "/en/admin",
    "/en/admin/tracking",
    "/en/admin/trips",
    "/en/admin/schedules",
    "/en/admin/allocations",
    "/en/admin/routes",
    "/en/admin/vehicles",
    "/en/admin/employees",
    "/en/admin/offices",
    "/en/admin/reports",
    "/en/admin/audit",
    "/en/admin/settings",
  ];

  test("all admin screens render", async ({ page }) => {
    // Warm dev servers compile each route on first visit; 12 pages can exceed the default 30s.
    test.slow();
    await login(page, adminCode!, adminPassword!);
    for (const path of pages) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible();
    }
  });

  test("seat builder renders and swaps seats by drag and drop", async ({ page }) => {
    await login(page, adminCode!, adminPassword!);
    await page.goto("/en/admin/vehicles");

    const seatPlanLink = page.getByRole("link", { name: /seat plan/i }).first();
    await expect(seatPlanLink).toBeVisible();
    const seatPlanHref = await seatPlanLink.getAttribute("href");
    expect(seatPlanHref).toBeTruthy();
    await page.goto(seatPlanHref!);

    await expect(page).toHaveURL(/\/admin\/vehicles\/.+\/seats/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const seat2 = page.getByRole("button", { name: /^Seat number 2\b/ });
    const seat3 = page.getByRole("button", { name: /^Seat number 3\b/ });
    await expect(seat2).toHaveAttribute("aria-label", /Column 2/);
    await expect(seat3).toHaveAttribute("aria-label", /Column 3/);

    await seat2.dragTo(seat3);
    await expect(seat2).toHaveAttribute("aria-label", /Column 3/);
    await expect(seat3).toHaveAttribute("aria-label", /Column 2/);
  });
});
