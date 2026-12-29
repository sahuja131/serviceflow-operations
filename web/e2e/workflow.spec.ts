import { expect, test, type Page } from "@playwright/test";

async function checkLayout(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
}

test("owner intake, employee handoff, completion and reload", async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on("pageerror", (e) => errors.push(e));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Service requests" }),
  ).toBeVisible();
  await checkLayout(page);
  const switcher = page.getByRole("combobox", { name: "Demo view" });
  const item = page.getByRole("button", { name: /Porch repair/ });
  await page.getByRole("button", { name: "New request" }).click();
  await page.getByLabel("Customer", { exact: true }).fill("Fin Harper");
  await page.getByLabel("Service", { exact: true }).fill("Porch repair");
  await page
    .getByLabel("Work notes (optional)")
    .fill("Replace the loose step.");
  await page.getByRole("button", { name: "Create request" }).click();
  await expect(item).toContainText("Unassigned");
  await item.click();
  await page
    .getByRole("combobox", { name: "Assigned to" })
    .selectOption("maya");
  await page.getByRole("button", { name: "Save assignment" }).click();
  await expect(item).toContainText("Maya Ellis");
  await switcher.selectOption("noah");
  await expect(page.getByText("Work assigned to Noah Bell.")).toBeVisible();
  await expect(item).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New request" })).toHaveCount(
    0,
  );
  await switcher.selectOption("maya");
  await item.click();
  await expect(page.getByText("Replace the loose step.")).toBeVisible();
  await page.getByRole("button", { name: "Start work" }).click();
  await expect(item).toContainText("In progress");
  await item.click();
  await page.getByRole("button", { name: "Mark complete" }).click();
  await expect(item).toContainText("Completed");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Service requests" }),
  ).toBeVisible();
  await expect(item).toContainText("Completed");
  expect(errors).toEqual([]);
});

test("mobile filters, search, detail and employee layout", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const job = page.getByRole("button", { name: /Hedge trimming/ });
  await expect(job).toBeVisible();
  await checkLayout(page);
  await page.getByRole("button", { name: /^New \d/ }).click();
  await expect(job).toHaveCount(0);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("searchbox").fill("Owen Rivers");
  await expect(job).toBeVisible();
  await expect(page.getByRole("button", { name: /Fence repair/ })).toHaveCount(
    0,
  );
  await job.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await checkLayout(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Demo view" }).selectOption("sam");
  await expect(page.getByRole("heading", { name: "My tasks" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Garden cleanup/ }),
  ).toBeVisible();
  await checkLayout(page);
});

test("refresh recovers from a failed read", async ({ page }) => {
  await page.route(
    "**/api/board",
    (route) => route.fulfill({ status: 503, body: "Unavailable" }),
    { times: 1 },
  );
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Could not load requests",
  );
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(
    page.getByRole("heading", { name: "Service requests" }),
  ).toBeVisible();
});

test("team filter and stale update recovery", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("button", { name: /Fence repair/ });
  const onlyMaya = page.getByRole("button", {
    name: /Maya Ellis .*Filter queue/,
  });
  await onlyMaya.click();
  await expect(card).toHaveCount(0);
  await onlyMaya.click();
  await card.click();
  await page
    .getByRole("combobox", { name: "Assigned to" })
    .selectOption("maya");
  const headers = { "X-Demo-Actor": "alex" };
  const current = await (
    await page.request.get("/api/board", { headers })
  ).json();
  const job = current.requests.find(
    (r: { service: string }) => r.service === "Fence repair",
  );
  const competingEdit = await page.request.put(
    "/api/requests/" + job.id + "/assignment",
    {
      headers,
      data: { version: job.version, assignee_id: "noah" },
    },
  );
  expect(competingEdit.ok()).toBe(true);
  await page.getByRole("button", { name: "Save assignment" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "request changed",
  );
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Refresh queue" }).click();
  await expect(card).toContainText("Noah Bell");
});
