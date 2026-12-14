import { expect, test } from "@playwright/test";
import { bifid, keyedSquare } from "../../src/utils/fractionation";
import { PRACTICE } from "../../src/utils/samples";

test("Vigenère variants change the result, alphabet and selected-stream histogram together", async ({
  page,
}) => {
  await page.goto("/ciphers/tools/#vigenere");
  await page.getByLabel("Your message", { exact: true }).fill("LLTOL BETLN PR");
  await page.getByLabel("Key", { exact: true }).fill("LEMON");
  await page.getByLabel("Cipher variant").selectOption("beaufort");
  await page.getByLabel("Spacing", { exact: true }).selectOption("none");
  await expect(page.getByLabel("Output", { exact: true })).toHaveValue("ATTACKATDAWN");
  const alphabet = page.getByRole("table", { name: "Selected position: decoding alphabet" });
  await expect(alphabet.locator("tr").last().locator("td").first()).toHaveText("L");
  await expect(alphabet.locator("tr").last().locator("td").nth(1)).toHaveText("K");
  await expect(page.locator('.cipher-bar[data-letter="A"]')).toHaveAttribute("data-count", "1");
  await page.getByLabel("Key operation").selectOption("add");
  await expect(page.getByLabel("Output", { exact: true })).toHaveValue("ATTACKATDAWN");
  await page.getByLabel("Cipher variant").selectOption("variant-beaufort");
  await page.getByLabel("Your message", { exact: true }).fill("ATTACKATDAWN");
  await expect(page.getByLabel("Output", { exact: true })).toHaveValue("PPHMPZWHPNLJ");
  await page.getByLabel("Your message", { exact: true }).fill("PPHMPZWHPNLJ");
  await page.getByLabel("Key operation").selectOption("subtract");
  await expect(page.getByLabel("Output", { exact: true })).toHaveValue("ATTACKATDAWN");
  await page.getByLabel("Cipher variant").selectOption("gronsfeld");
  await page.getByLabel("Key", { exact: true }).fill("314");
  await page.getByLabel("Your message", { exact: true }).fill("DUXDDODUHDXR");
  await expect(page.getByLabel("Output", { exact: true })).toHaveValue("ATTACKATDAWN");
  await page.getByLabel("Selected shift number", { exact: true }).fill("9");
  await page.getByRole("button", { name: "Increase key character 1", exact: true }).click();
  await expect(page.getByLabel("Key", { exact: true })).toHaveValue("014");
  await page.getByLabel("Key", { exact: true }).fill("");
  await expect(page.getByRole("alert")).toContainText("only digits");
  await page.getByLabel("Cipher variant").selectOption("vigenere");
  await expect(page.getByLabel("Key", { exact: true })).toHaveValue("LEMON");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("Polybius counts codes and converts them for the existing substitution tool", async ({
  page,
}, testInfo) => {
  await page.goto("/ciphers/tools/#polybius");
  await page.getByLabel("Your message", { exact: true }).fill("11!?12abc —11🙂/55\\24 06789");
  await page.getByLabel("Spacing", { exact: true }).selectOption("none");
  const output = page.getByLabel("Output", { exact: true });
  await expect(output).toHaveValue("ABAZI");
  await expect(
    page.getByRole("img", { name: "Two-digit code frequencies", exact: true }),
  ).toBeVisible();
  await expect(page.locator('.code-histogram [data-code="11"]')).toHaveAttribute("data-count", "2");
  await expect(page.locator(".code-histogram .chart-column")).toHaveCount(25);
  await expect(page.getByLabel("Square keyphrase")).toHaveCount(0);
  await expect(page.getByRole("table")).toHaveCount(1);
  await expect(page.locator(".stats")).toContainText("5Two-digit codes");
  await page.getByLabel("Coordinate order").selectOption("column-row");
  await expect(output).toHaveValue("AFAZR");
  await page.getByLabel("Coordinate order").selectOption("row-column");
  await page.getByLabel("Coordinate labels").fill("01234");
  await page.getByLabel("Your message", { exact: true }).fill("00 01 44");
  await expect(output).toHaveValue("ABZ");
  await page.getByLabel("Your message", { exact: true }).fill("00 01 4");
  await expect(page.getByRole("alert")).toContainText("incomplete pair");
  await expect(output).toHaveValue("");
  await expect(page.getByRole("button", { name: "Copy output", exact: true })).toBeDisabled();
  await page.getByLabel("Your message", { exact: true }).fill("00 99");
  await expect(output).toHaveValue("A");
  await page.getByLabel("Coordinate labels").fill("ADFGX");
  await page.getByLabel("Your message", { exact: true }).fill("AA!AD?XX:1236789🙂");
  await expect(output).toHaveValue("ABZ");
  await page.getByLabel("Coordinate labels").fill("01234");
  await page.getByLabel("Your message", { exact: true }).fill("00!01 word00?44...13🙂6789");
  await expect(output).toHaveValue("ABAZI");
  await page.getByRole("button", { name: "Copy output", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(/Output copied|Clipboard unavailable/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: `artifacts/${testInfo.project.name}-polybius.png`,
    fullPage: true,
  });
  const converted = await output.inputValue();
  await page.getByLabel("Your message", { exact: true }).fill(converted);
  await page
    .getByRole("navigation", { name: "Cipher tools" })
    .getByRole("button", { name: /Substitution/ })
    .click();
  await page.getByLabel("Plaintext for A", { exact: true }).fill("T");
  await expect(page.getByLabel("Output", { exact: true })).toHaveText("tBtZI");
});

test("Bifid offers a clickable period chart and actually rearranges coordinate digits", async ({
  page,
}, testInfo) => {
  await page.goto("/ciphers/tools/#bifid");
  await page.getByLabel("Your message", { exact: true }).fill("11!11?11 23 45🙂6789");
  const output = page.getByLabel("Output", { exact: true });
  await expect(output).toHaveValue("ABCDE");
  await expect(
    page.getByLabel("Restored IC by candidate Bifid period", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Square keyphrase")).not.toBeVisible();
  await page.getByText("Reordered coordinates", { exact: true }).click();
  await expect(page.getByTestId("bifid-coordinates")).toHaveText("11 12 13 14 15");
  await page.getByLabel("Bifid period", { exact: true }).fill("3");
  await expect(output).toHaveValue("AAAIP");
  await expect(page.getByTestId("bifid-coordinates")).toHaveText("11 11 11 24 35");
  await page.getByRole("button", { name: /^Try Bifid period 2,/ }).click();
  await expect(page.getByLabel("Bifid period", { exact: true })).toHaveValue("2");
  await expect(output).toHaveValue("AABCU");
  await page.getByLabel("Bifid period", { exact: true }).fill("0");
  await expect(page.getByRole("alert")).toContainText("whole-number period");
  await expect(output).toHaveValue("");
  await page.getByLabel("Bifid period", { exact: true }).fill("5");
  await page.getByLabel("Your message", { exact: true }).fill("111");
  await expect(page.getByRole("alert")).toContainText("incomplete pair");
  await expect(output).toHaveValue("");
  await page.getByLabel("Your message", { exact: true }).fill("🙂!6789");
  await expect(output).toHaveValue("");
  await page.getByText("Square and input settings", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Input format", exact: true })
    .selectOption("coordinates");
  await page.getByLabel("Your message", { exact: true }).fill("11 notes11!11?23/45");
  await expect(output).toHaveValue("ABCDE");
  await page.getByRole("combobox", { name: "Input format", exact: true }).selectOption("auto");
  await page.getByLabel("Square keyphrase").fill("ORANGE");
  await page.getByRole("button", { name: "Build square from keyphrase" }).click();
  await page.getByLabel("Your message", { exact: true }).fill("RBCCP");
  await expect(output).toHaveValue("ABCDE");
  await page.getByLabel("Output alphabet").selectOption("labels");
  await expect(output).toHaveValue("CGHIF");
  await page.getByLabel("Bifid operation").selectOption("encode");
  await page.getByLabel("Your message", { exact: true }).fill("Abcde!");
  await page.getByLabel("Spacing", { exact: true }).selectOption("preserve");
  await page.getByLabel("Uppercase", { exact: false }).uncheck();
  await expect(output).toHaveValue("Rbccp!");
  await page.getByLabel("Bifid operation").selectOption("decode");
  await page.getByLabel("Output alphabet").selectOption("square");
  await page.getByLabel("Square alphabet (row by row)").fill("AAAA");
  await expect(page.getByRole("alert")).toContainText("exactly once");
  await page.getByRole("button", { name: "Reset square" }).click();
  await page.getByLabel("Try a practice cipher").selectOption({ label: "Bifid · period 5" });
  await page.getByRole("button", { name: /^Try Bifid period 5,/ }).click();
  await page.getByLabel("Uppercase", { exact: false }).check();
  await page.getByLabel("Spacing", { exact: true }).selectOption("none");
  await expect(output).toHaveValue(/^THEOTHEREXPLORERS/);
  await expect(page.locator(".bifid-analysis .length-chart button")).toHaveCount(30);
  await page.getByText("Square and input settings", { exact: true }).click();
  await page.getByText("Reordered coordinates", { exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `artifacts/${testInfo.project.name}-bifid.png`, fullPage: true });
});

test("new practice examples open the matching tool and variant", async ({ page }) => {
  await page.goto("/ciphers/tools/");
  for (const [name, hash] of [
    ["Beaufort · BOT", "vigenere"],
    ["Variant Beaufort · BOT", "vigenere"],
    ["Gronsfeld · 314", "vigenere"],
    ["Vigenère · BOT", "vigenere"],
    ["Polybius · standard square", "polybius"],
    ["Bifid · period 5", "bifid"],
  ]) {
    await page.getByLabel("Try a practice cipher").selectOption({ label: name });
    await expect(page).toHaveURL(new RegExp(`#${hash}$`));
    await page.getByLabel("Spacing", { exact: true }).selectOption("none");
    await expect(page.getByLabel("Output", { exact: true })).toHaveValue(/^THEOTHEREXPLORERS/);
  }
});

test("Bifid exposes letter and coordinate modes and explains complete blocks", async ({ page }) => {
  await page.goto("/ciphers/tools/#bifid");
  await page.getByLabel("Your message", { exact: true }).fill("AZ");
  await page.getByLabel("Bifid period", { exact: true }).fill("2");
  await page.getByLabel("Bifid operation").selectOption("encode");
  await expect(page.getByLabel("Input format", { exact: true })).toBeVisible();
  const output = page.getByLabel("Output", { exact: true });
  await expect(output).toHaveValue("EE");
  await page.getByText("Show the digit steps", { exact: true }).click();
  await expect(page.getByTestId("bifid-step-input")).toHaveText("AZ");
  await expect(page.getByTestId("bifid-step-digits")).toHaveText("1515");
  await expect(page.getByTestId("bifid-step-output")).toHaveText("EE");
  await page.getByLabel("Bifid operation").selectOption("decode");
  await page.getByLabel("Your message", { exact: true }).fill("EE");
  await expect(output).toHaveValue("AZ");
  await expect(page.getByTestId("bifid-step-digits")).toHaveText("1155");
  await page.getByLabel("Your message", { exact: true }).fill("15!15?");
  await expect(output).toHaveValue("AZ");
  await page.getByLabel("Input format", { exact: true }).selectOption("coordinates");
  await page.getByLabel("Your message", { exact: true }).fill("15 notes15");
  await expect(output).toHaveValue("AZ");
  await page.getByLabel("Input format", { exact: true }).selectOption("letters");
  await page.getByLabel("Bifid operation").selectOption("encode");
  await page.getByLabel("Your message", { exact: true }).fill("AZAZT");
  await page.getByLabel("Block to inspect").fill("3");
  await expect(page.getByTestId("bifid-step-input")).toHaveText("T");
  await expect(page.getByTestId("bifid-step-output")).toHaveText("T");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("Bifid solver steps, replays, pauses, applies guesses and clears stale searches", async ({
  page,
}, testInfo) => {
  await page.goto("/ciphers/tools/#bifid");
  await page
    .getByLabel("Your message", { exact: true })
    .fill(bifid(PRACTICE.slice(0, 500), keyedSquare("MONARCHY"), 7, false));
  await page.getByLabel("Bifid period", { exact: true }).fill("7");
  await page.getByText("Automated solver: watch the search", { exact: true }).click();
  const panel = page.locator(".bifid-solver"),
    guesses = panel.locator(".stats strong").first();
  await panel.getByLabel("Guesses per step", { exact: true }).selectOption("1");
  await panel.getByRole("button", { name: "Step 1 guess", exact: true }).click();
  await expect(guesses).toHaveText("1");
  await expect(panel.getByRole("status")).toContainText("Paused");
  await expect(panel.locator(".changed-cell")).toHaveCount(2);
  const first = (await panel
    .getByRole("group", { name: "Proposed square", exact: true })
    .textContent())!;
  await panel.getByRole("button", { name: "Reset search", exact: true }).click();
  await panel.getByRole("button", { name: "Step 1 guess", exact: true }).click();
  await expect(guesses).toHaveText("1");
  await expect(panel.getByRole("group", { name: "Proposed square", exact: true })).toHaveText(
    first,
  );
  await panel.getByLabel("Guesses per step", { exact: true }).selectOption("100");
  await panel.getByRole("button", { name: "Step 100 guesses", exact: true }).click();
  await expect(guesses).toHaveText("101");
  await panel.getByRole("button", { name: "Run search", exact: true }).click();
  await expect(panel.getByRole("button", { name: "Pause search", exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Pause search", exact: true }).click();
  await expect(panel.getByRole("status")).toContainText("Paused");
  const stopped = await guesses.textContent();
  await page.waitForTimeout(150);
  await expect(guesses).toHaveText(stopped!);
  const best = await panel.getByLabel("Best solver plaintext").inputValue();
  await panel.getByRole("button", { name: "Use best square and period" }).click();
  await page.getByLabel("Spacing", { exact: true }).selectOption("none");
  await expect(page.getByLabel("Output", { exact: true })).toHaveValue(best);
  await expect(panel.getByRole("img", { name: /Search history/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await panel.screenshot({ path: `artifacts/${testInfo.project.name}-bifid-solver.png` });
  await page
    .getByLabel("Your message", { exact: true })
    .fill("SOME DIFFERENT CIPHERTEXT FOR THE NEXT SEARCH");
  await expect(panel.locator(".stats")).toHaveCount(0);
  await panel.getByText("Search settings and scoring", { exact: true }).click();
  await panel.getByLabel("Guesses per restart").fill("100");
  await panel.getByLabel("Periods to search", { exact: true }).selectOption("range");
  await panel.getByLabel("Minimum solver period").fill("2");
  await panel.getByLabel("Maximum solver period").fill("3");
  await panel.getByLabel("Guesses per step", { exact: true }).selectOption("1000");
  await panel.getByRole("button", { name: "Step 1,000 guesses", exact: true }).click();
  await expect(guesses).toHaveText("1,000");
  await panel.getByText("Period scores and recorded samples", { exact: true }).click();
  await expect(
    panel
      .getByRole("table", { name: "Best score found for each visited period" })
      .locator("tbody tr"),
  ).toHaveCount(2);
});
