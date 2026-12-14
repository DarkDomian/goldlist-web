import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function mockExamples(page: Page) {
  await page.route("https://api.tatoeba.org/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: [] }),
    }),
  );
}

async function onboard(
  page: Page,
  engine: "local" | "libre" | "manual" = "local",
) {
  await mockExamples(page);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "A quieter way to grow your English." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Choose how GoldList translates." }),
  ).toBeVisible();

  if (engine === "libre") {
    await page.getByRole("button", { name: "LibreTranslate" }).click();
  } else if (engine === "manual") {
    await page.getByRole("button", { name: "Manual" }).click();
    await expect(
      page.getByText(/You enter each translation yourself/),
    ).toBeVisible();
  } else {
    await page.getByRole("button", { name: "Download and prepare" }).click();
    await expect(page.getByText(/is ready\. The first card/)).toBeVisible();
  }

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Everything is ready." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start learning" }).click();
  await expect(page.getByRole("heading", { name: "Words from today" })).toBeVisible();
}

async function addWord(page: Page, word: string) {
  await page.getByRole("button", { name: "Add a word" }).click();
  await page.getByLabel("English word or phrase").fill(word);
  await page.getByRole("button", { name: "Translate", exact: true }).click();
  await expect(page.getByLabel("Russian translation")).toHaveValue(`${word} (ru)`);
  await page.getByRole("button", { name: "Save card" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByRole("heading", { name: word })).toBeVisible();
}

async function makeDue(page: Page, word: string) {
  await page.evaluate(async (target) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("goldlist");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("cards", "readwrite");
      const store = transaction.objectStore("cards");
      const request = store.getAll();
      request.onsuccess = () => {
        const card = (request.result as Array<Record<string, unknown>>).find(
          (entry) => entry.wordKey === target,
        );
        if (!card) {
          reject(new Error(`missing card ${target}`));
          return;
        }
        card.scheduledFor = new Date(Date.now() - 86_400_000).toISOString();
        store.put(card);
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    database.close();
  }, word);
}

test("onboarding, adding a word, duplicate blocking, and theme persistence", async ({
  page,
}) => {
  await onboard(page);
  await addWord(page, "curious");

  const previewPadding = await page
    .locator(".card--preview .card__body")
    .evaluate((node) => {
      const styles = getComputedStyle(node);
      return {
        top: styles.paddingTop,
        right: styles.paddingRight,
        bottom: styles.paddingBottom,
        left: styles.paddingLeft,
      };
    });
  expect(previewPadding).toEqual({
    top: "22px",
    right: "22px",
    bottom: "20px",
    left: "22px",
  });

  await page.getByRole("button", { name: "Add a word" }).click();
  await page.getByLabel("English word or phrase").fill("CURIOUS");
  await page.getByRole("button", { name: "Translate", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("you already knew that");
  await page.getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Make it comfortable" })).toBeVisible();
  await page.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.reload();
  await expect(page.getByRole("heading", { name: "Make it comfortable" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("button", { name: "System" }).click();
  await expect(page.getByRole("button", { name: "System" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.waitForFunction(() => localStorage.getItem("goldlist-theme") === "system");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Make it comfortable" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => localStorage.getItem("goldlist-theme"))).toBe(
    "system",
  );
});

test("onboarding can choose LibreTranslate without a model download", async ({
  page,
}) => {
  await onboard(page, "libre");
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(
    page.getByRole("button", { name: "LibreTranslate" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/Submitted words are sent to/)).toBeVisible();
});

test("onboarding can choose manual translation", async ({ page }) => {
  await onboard(page, "manual");
  await page.getByRole("link", { name: "Settings" }).click();
  const translation = page.getByRole("group", { name: "Translation engine" });
  await expect(
    translation.getByRole("button", { name: "Manual" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText(/You enter each translation yourself/),
  ).toBeVisible();
});

test("onboarding gates confirmation until the local model is prepared", async ({
  page,
}) => {
  await mockExamples(page);
  await page.addInitScript(() => {
    window.__goldlistE2eUncached = true;
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(
    page.getByRole("heading", { name: "Choose how GoldList translates." }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await page.getByRole("button", { name: "Download and prepare" }).click();
  await expect(
    page.getByRole("alertdialog", { name: "Download translation model?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Download and use" }).click();
  await expect(page.getByText(/is ready\. The first card/)).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Everything is ready." }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Start learning" })).toBeEnabled();
});

test("Settings switches translation modes and configures an endpoint", async ({
  page,
}) => {
  await onboard(page);
  await page.getByRole("link", { name: "Settings" }).click();
  const translation = page.getByRole("group", { name: "Translation engine" });

  await translation.getByRole("button", { name: "Manual" }).click();
  await expect(
    page.getByText(/You enter each translation yourself/),
  ).toBeVisible();
  await expect(page.getByText("Active model")).not.toBeVisible();

  await translation.getByRole("button", { name: "LibreTranslate" }).click();
  await page.getByLabel("LibreTranslate endpoint").fill(
    "https://translate.example",
  );
  await page.getByRole("button", { name: "Save endpoint" }).click();
  await expect(page.getByText("LibreTranslate endpoint saved.")).toBeVisible();

  await translation.getByRole("button", { name: "Local model" }).click();
  await expect(page.getByText("Active model")).toBeVisible();
});

test("compact fixed-pair model is an explicit choice and keeps the default", async ({
  page,
  browser,
}) => {
  await onboard(page);
  await page.getByRole("link", { name: "Settings" }).click();

  await expect(page.getByText(/English → Russian only/)).toBeVisible();
  await expect(
    page.getByText(/Multilingual · tested English → Russian/).first(),
  ).toBeVisible();
  await expect(
    page.getByText(/Compact fixed-pair translation model for English to Russian/),
  ).toBeVisible();

  const compact = page.getByRole("radio", {
    name: /Opus-MT English → Russian/,
  });
  await expect(compact).toBeEnabled();
  await compact.check();
  await expect(page.getByText("Active model")).toBeVisible();
  await expect(
    page.locator("dl.settings-list").getByText(/Opus-MT English → Russian/),
  ).toBeVisible();

  await page.getByRole("button", { name: /Prepare again/ }).click();
  await expect(page.getByText("The translation model is ready.")).toBeVisible();

  const freshContext = await browser.newContext();
  const freshPage = await freshContext.newPage();
  await onboard(freshPage);
  await freshPage.getByRole("link", { name: "Settings" }).click();
  await expect(
    freshPage.getByRole("radio", { name: /TranslateGemma 4B · WebGPU/ }),
  ).toBeChecked();
  await freshContext.close();
});

test("manual mode requires a typed translation before saving", async ({ page }) => {
  await onboard(page, "manual");
  await page.getByRole("button", { name: "Add a word" }).click();
  await page.getByLabel("English word or phrase").fill("manual");
  await page.getByRole("button", { name: "Translate", exact: true }).click();

  const translation = page.getByLabel("Russian translation");
  await expect(translation).toHaveValue("");
  await page.getByRole("button", { name: "Save card" }).click();
  await expect(
    page.getByText("Enter the Russian translation before saving this card."),
  ).toBeVisible();
  await translation.fill("вручную");
  await page.getByRole("button", { name: "Save card" }).click();
  await expect(page.getByRole("heading", { name: "manual" })).toBeVisible();
});

test("per-card translation mode override keeps the Settings default", async ({
  page,
}) => {
  await onboard(page);
  await page.getByRole("button", { name: "Add a word" }).click();

  const cardModes = page.getByRole("group", {
    name: "Translation mode for this card",
  });
  await expect(
    cardModes.getByRole("button", { name: "Local model" }),
  ).toHaveAttribute("aria-pressed", "true");
  await cardModes.getByRole("button", { name: "Manual" }).click();
  await expect(
    cardModes.getByRole("button", { name: "Manual" }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.getByLabel("English word or phrase").fill("override");
  await page.getByRole("button", { name: "Translate", exact: true }).click();
  const translation = page.getByLabel("Russian translation");
  await expect(translation).toHaveValue("");
  await translation.fill("переопределение");
  await page.getByRole("button", { name: "Save card" }).click();
  await expect(page.getByRole("heading", { name: "override" })).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  const settingsModes = page.getByRole("group", { name: "Translation engine" });
  await expect(
    settingsModes.getByRole("button", { name: "Local model" }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("link", { name: "Today" }).click();
  await page.getByRole("button", { name: "Add a word" }).click();
  const nextCardModes = page.getByRole("group", {
    name: "Translation mode for this card",
  });
  await expect(
    nextCardModes.getByRole("button", { name: "Local model" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    nextCardModes.getByRole("button", { name: "Manual" }),
  ).toHaveAttribute("aria-pressed", "false");
});

test("per-card manual recovery from consent makes no endpoint request", async ({
  page,
}) => {
  const translationRequests: string[] = [];
  page.on("request", (request) => {
    if (/libretranslate/i.test(request.url())) {
      translationRequests.push(request.url());
    }
  });

  await onboard(page);
  await page.getByRole("link", { name: "Settings" }).click();
  await page.evaluate(() => {
    window.__goldlistE2eUncached = true;
  });
  await page.getByRole("button", { name: "Delete downloaded model" }).click();
  await expect(
    page.getByRole("button", { name: "Delete downloaded model" }),
  ).toBeDisabled();

  await page.getByRole("link", { name: "Today" }).click();
  await page.getByRole("button", { name: "Add a word" }).click();
  await page.getByLabel("English word or phrase").fill("recover");
  await page.getByRole("button", { name: "Translate", exact: true }).click();
  await expect(
    page.getByRole("alertdialog", { name: "Download translation model?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Enter manually" }).click();

  const cardModes = page.getByRole("group", {
    name: "Translation mode for this card",
  });
  await expect(
    cardModes.getByRole("button", { name: "Manual" }),
  ).toHaveAttribute("aria-pressed", "true");
  const translation = page.getByLabel("Russian translation");
  await expect(translation).toHaveValue("");
  await translation.fill("восстановление");
  await page.getByRole("button", { name: "Save card" }).click();
  await expect(page.getByRole("heading", { name: "recover" })).toBeVisible();
  expect(translationRequests).toEqual([]);
});

test("distillation pass and fail, archive, re-learn, and delete", async ({ page }) => {
  await onboard(page);
  await addWord(page, "alpha");
  await addWord(page, "beta");
  await makeDue(page, "alpha");
  await makeDue(page, "beta");
  await page.reload();

  await page.getByRole("link", { name: /^Distill/ }).click();
  await expect(page.getByRole("heading", { name: "Recall the Russian" })).toBeVisible();
  await page.getByLabel("Your Russian translation").fill("alpha (ru)");
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByRole("heading", { name: "Learned." })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Recall the Russian" })).toBeVisible();
  await page.getByLabel("Your Russian translation").fill("not the answer");
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByRole("heading", { name: "Not yet." })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Nothing due right now" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Archive" }).click();
  await expect(
    page.getByRole("heading", { name: "Everything you have gathered" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Learned" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Waiting" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open card alpha" })).toBeVisible();
  await expect(page.getByText("alpha (ru)")).not.toBeVisible();
  await expect(page.getByRole("img", { name: "Waiting silver card" })).toBeVisible();

  await page.getByRole("link", { name: "Open card alpha" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "alpha" })).toBeVisible();
  await page.getByRole("button", { name: "Re-learn this card" }).click();
  await expect(page.getByRole("heading", { name: "Words from today" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "alpha" })).toBeVisible();

  await page.getByRole("link", { name: "Open card alpha" }).click();
  await page.getByRole("button", { name: "Delete card" }).click();
  await expect(page.getByRole("dialog", { name: "Delete this card?" })).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Everything you have gathered" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Open card alpha" })).not.toBeVisible();
});

test("midnight cutoff moves the Current Day into the archive", async ({ page }) => {
  await mockExamples(page);
  await page.clock.install({ time: new Date("2026-03-07T23:59:00") });
  await page.goto("/");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Download and prepare" }).click();
  await expect(page.getByText(/is ready\. The first card/)).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Start learning" }).click();
  await addWord(page, "midnight");

  await page.clock.fastForward(120_000);
  await page.getByRole("link", { name: "Archive" }).click();
  await expect(page.getByRole("heading", { name: "Waiting" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Waiting copper card" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "midnight" })).not.toBeVisible();
});

test("mobile layout keeps actions reachable and avoids horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await onboard(page);
  await addWord(page, "pocket");

  await expect(page.getByRole("button", { name: "Add a word" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();

  for (const [link, heading] of [
    ["Archive", "Everything you have gathered"],
    ["Settings", "Make it comfortable"],
    ["Today", "Words from today"],
  ] as const) {
    await page.getByRole("link", { name: link }).click();
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await expect(page.getByRole("main")).toBeFocused();

    const layout = await page.evaluate(() => {
      const shell = document.querySelector(".app-shell");
      const nav = document.querySelector(".bottom-nav");
      if (!shell || !nav) {
        return null;
      }
      const shellRect = shell.getBoundingClientRect();
      const navRect = nav.getBoundingClientRect();
      return {
        fits: document.documentElement.scrollWidth <= window.innerWidth + 1,
        shellFillsViewport: shellRect.height >= window.innerHeight - 1,
        paddingCoversNav:
          Number.parseFloat(getComputedStyle(shell).paddingBottom) >=
          window.innerHeight - navRect.top - 1,
        navInsideViewport: navRect.bottom <= window.innerHeight + 1,
      };
    });

    expect(layout).toEqual({
      fits: true,
      shellFillsViewport: true,
      paddingCoversNav: true,
      navInsideViewport: true,
    });
  }
});

test("export/import round trip replaces data and downloads a backup", async ({
  page,
}) => {
  await onboard(page);
  await addWord(page, "portable");

  await page.getByRole("link", { name: "Settings" }).click();
  const exportDownloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export data" }).click();
  const exportDownload = await exportDownloadPromise;
  const exportPath = await exportDownload.path();
  expect(exportPath).toBeTruthy();
  const exported = JSON.parse(await readFile(exportPath!, "utf8")) as {
    schemaVersion: number;
    payload: { cards: Array<{ word: string }> };
  };
  expect(exported.schemaVersion).toBe(1);
  expect(exported.payload.cards.map((card) => card.word)).toContain("portable");

  await page.getByRole("link", { name: "Today" }).click();
  await addWord(page, "extra");
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("Import data file").setInputFiles(exportPath!);
  await expect(page.getByText("Ready to import")).toBeVisible();

  await page.getByRole("button", { name: "Replace all data" }).click();
  const backupDownloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Replace and download backup" }).click();
  const backupDownload = await backupDownloadPromise;
  const backupPath = await backupDownload.path();
  expect(backupPath).toBeTruthy();
  const backup = JSON.parse(await readFile(backupPath!, "utf8")) as {
    payload: { cards: Array<{ word: string }> };
  };
  expect(backup.payload.cards.map((card) => card.word)).toContain("extra");
  await expect(page.getByText(/Imported 1 settings, 1 cards/)).toBeVisible();

  await page.getByRole("link", { name: "Today" }).click();
  await expect(page.getByRole("heading", { name: "portable" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "extra" })).not.toBeVisible();
});
