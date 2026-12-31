import { test, expect } from "@playwright/test";
test("review, edit and approve", async ({ page, request }) => {
  for (const message of [
    "How do I cancel my subscription?",
    "My password reset link expired. Can you help?",
  ]) {
    await request.put("/api/tickets/" + crypto.randomUUID(), {
      data: { message },
    });
  }
  await page.goto("/");
  await page.getByText("New ticket", { exact: true }).click();
  await page.getByText("Run agent").click();
  await expect(page.getByText("Lookup timed out")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("article").getByText("Duplicate charges", { exact: true }),
  ).toBeVisible();
  if (process.env.CAPTURE)
    await page.screenshot({ path: "docs/review-queue.png" });
  const search = page.getByLabel("Search tickets");
  await search.fill("password");
  await expect(page.getByRole("heading", { name: /password/ })).toBeVisible();
  await page.getByRole("button", { name: /password reset link/ }).click();
  await search.clear();
  await page.getByLabel("Suggested reply").fill("Saved access draft");
  await page.reload();
  await expect(page.getByLabel("Suggested reply")).toHaveValue(
    "Saved access draft",
  );
  await page.getByRole("button", { name: /charged twice/ }).click();
  await page.getByLabel("Suggested reply").fill("Temporary edit");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.getByLabel("Suggested reply")).toHaveValue(
    /check those charges/,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(390);
  await page.getByLabel("Suggested reply").fill("Please share the two dates.");
  await page.getByText("Approve to outbox").click();
  await page.getByRole("button", { name: "Outbox 1" }).click();
  await expect(page.getByText("Please share the two dates.")).toBeVisible();
});
