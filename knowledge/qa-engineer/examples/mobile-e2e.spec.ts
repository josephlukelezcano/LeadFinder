// Playwright sketch: main flow on iPhone and Pixel with an axe scan. Not run yet: there is no app to test.
import { test, expect, devices } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const name of ["iPhone 15", "Pixel 7"]) {
  test.describe(name, () => {
    test.use({ ...devices[name], geolocation: { latitude: 30.2672, longitude: -97.7431 }, permissions: ["geolocation"] });

    test("search shows tiered results and passes axe", async ({ page }) => {
      await page.route("**/api/search**", (r) => r.fulfill({ path: "tests/fixtures/search-salons.json" }));
      await page.goto("/");
      await page.getByLabel("City or zip code").fill("78701");
      await page.getByLabel("Category").selectOption("salons");
      await page.getByRole("button", { name: "Find leads" }).click();
      await expect(page.getByRole("status")).toContainText("businesses found");
      await expect(page.getByText("No website listed").first()).toBeVisible();
      const axe = await new AxeBuilder({ page }).analyze();
      expect(axe.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
    });
  });
}
