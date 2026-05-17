import { createRequire } from "module";
import fs from "fs";

const require = createRequire(import.meta.url);
const { chromium } = require("/Users/daiichironakanishi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");

const outDir = new URL("./verification/", import.meta.url);
fs.mkdirSync(outDir, { recursive: true });
const uploadFixture = new URL("./upload-fixture.svg", outDir);
fs.writeFileSync(uploadFixture, `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
    <rect width="640" height="420" fill="#ff6a2a"/>
    <g fill="none" stroke="#fff000" stroke-width="4" opacity="0.7">
      <circle cx="320" cy="210" r="54"/>
      <circle cx="320" cy="210" r="104"/>
      <circle cx="320" cy="210" r="154"/>
    </g>
    <text x="44" y="220" fill="#050505" font-family="Arial" font-size="58" font-weight="800">PHRASE TEST</text>
  </svg>
`);

const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const messages = [];
page.on("console", (msg) => {
  if (["error", "warning"].includes(msg.type())) messages.push(`${msg.type()}: ${msg.text()}`);
});
page.on("pageerror", (error) => messages.push(`pageerror: ${error.message}`));

async function canvasIsAlive() {
  await page.waitForTimeout(1600);
  return page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    if (!canvas) return { ok: false, reason: "missing canvas" };
    const ctx = canvas.getContext("2d");
    if (!ctx) return { ok: true, reason: "webgl canvas" };
    const width = Math.min(canvas.width, 160);
    const height = Math.min(canvas.height, 100);
    const data = ctx.getImageData(0, 0, width, height).data;
    let colored = 0;
    for (let i = 0; i < data.length; i += 16) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a > 0 && (r > 12 || g > 12 || b > 12)) colored += 1;
    }
    return { ok: colored > 40, colored };
  });
}

const baseUrl = process.env.FOLIO_URL || "http://127.0.0.1:4174/";
await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
await page.screenshot({ path: new URL("./desktop-landing.png", outDir).pathname, fullPage: false });
const landingCanvas = await canvasIsAlive();

await page.evaluate(() => navigateTo("main"));
await page.waitForSelector(".work-card");
await page.screenshot({ path: new URL("./desktop-main.png", outDir).pathname, fullPage: false });
const mainCards = await page.locator(".work-card").count();
const majorCards = await page.locator(".major-card").count();
const mainCanvas = await canvasIsAlive();
await page.evaluate(() => toggleTheme());
await page.waitForTimeout(300);
await page.screenshot({ path: new URL("./desktop-main-light.png", outDir).pathname, fullPage: false });
const themeMode = await page.evaluate(() => document.documentElement.dataset.theme);
await page.evaluate(() => toggleTheme());
await page.waitForTimeout(200);

await page.evaluate(() => openArtwork(document.querySelector(".work-card")?.dataset.artworkId || "1"));
await page.waitForSelector(".detail-title");
await page.screenshot({ path: new URL("./desktop-detail.png", outDir).pathname, fullPage: false });
const detailTitle = await page.locator(".detail-title").innerText();
await page.evaluate(() => toggleTheme());
await page.waitForTimeout(300);
await page.screenshot({ path: new URL("./desktop-detail-light.png", outDir).pathname, fullPage: false });
const detailThemeMode = await page.evaluate(() => document.documentElement.dataset.theme);
await page.evaluate(() => toggleTheme());
await page.waitForTimeout(200);

await page.evaluate(() => navigateTo("login"));
await page.fill("#login-email", "achen@newschool.edu");
await page.fill("#login-password", "password123");
await page.locator("button", { hasText: "Login" }).click();
await page.waitForSelector(".work-card");
await page.evaluate(() => navigateTo("mypage"));
await page.waitForSelector(".profile-name");
const profileName = await page.locator(".profile-name").innerText();
await page.evaluate(() => navigateTo("post"));
await page.waitForSelector("#post-title");
await page.fill("#post-title", "Phrase Reflection");
await page.fill("#post-price", "120");
await page.setInputFiles("#main-visual-input", uploadFixture.pathname);
await page.waitForSelector("#main-visual-preview img");
await page.fill("#post-description", "A posted work used to verify that project phrases are committed on submit.");
await page.fill("#post-tag-input", "site specific memory");
await page.locator("button", { hasText: "Upload Work" }).click();
await page.waitForSelector(".profile-name");
await page.evaluate(() => openArtwork(document.querySelector(".gallery-work")?.dataset.artworkId));
await page.waitForSelector(".phrase-section");
const phraseSectionText = await page.locator(".phrase-section").innerText();
const pendingPhraseReflected = phraseSectionText.includes("SITE SPECIFIC MEMORY");
await page.locator("button", { hasText: /Like/ }).click();
await page.locator("button", { hasText: /Comments/ }).click();
await page.fill("#comment-input", "Persistent critique note.");
await page.locator("button", { hasText: "Post" }).click();
await page.waitForSelector(".comment");
await page.evaluate(() => {
  const scroller = document.getElementById("detail-scroll");
  if (scroller) {
    scroller.scrollLeft = scroller.scrollWidth;
    updateDetailProgress();
  }
});
await page.waitForTimeout(300);
await page.screenshot({ path: new URL("./desktop-phrases.png", outDir).pathname, fullPage: false });
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.folioReady === true);
await page.evaluate(() => navigateTo("mypage"));
await page.waitForSelector(".profile-name");
await page.evaluate(() => {
  const card = [...document.querySelectorAll(".gallery-work")]
    .find((item) => item.textContent.includes("Phrase Reflection"));
  if (card) openArtwork(card.dataset.artworkId);
});
await page.waitForSelector(".phrase-section");
const reloadedPhraseText = await page.locator(".phrase-section").innerText();
const phrasePersistedAfterReload = reloadedPhraseText.includes("SITE SPECIFIC MEMORY");
await page.locator("button", { hasText: /Comments/ }).click();
const commentPersistedAfterReload = await page.locator(".comments-list").innerText().then((text) => text.includes("Persistent critique note."));

await page.setViewportSize({ width: 390, height: 844 });
await page.evaluate(() => navigateTo("main"));
await page.waitForSelector(".work-card");
await page.screenshot({ path: new URL("./mobile-main.png", outDir).pathname, fullPage: false });
const mobileCanvas = await canvasIsAlive();

await browser.close();

const result = {
  landingCanvas,
  mainCanvas,
  mobileCanvas,
  mainCards,
  majorCards,
  themeMode,
  detailThemeMode,
  detailTitle,
  profileName,
  pendingPhraseReflected,
  phrasePersistedAfterReload,
  commentPersistedAfterReload,
  messages,
};

console.log(JSON.stringify(result, null, 2));