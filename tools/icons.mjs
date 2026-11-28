// Draws the Home Screen icons from icons/icon.svg (original artwork for this game) with the test browser:
//   node tools/icons.mjs        (CHROME=/path/to/chrome to use an installed Chrome)
// iPhone needs a PNG for its Home Screen icon (180 x 180); Android and the web app manifest use 192 and 512.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const svg = fs.readFileSync(path.join(ROOT, "icons/icon.svg"), "utf8");
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || undefined, headless: "new", args: ["--no-sandbox", "--disable-gpu"] });
const page = await browser.newPage();
for (const size of [180, 192, 512]) {
	await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
	await page.setContent(`<html><body style="margin:0">${svg.replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`);
	await page.screenshot({ path: path.join(ROOT, `icons/icon-${size}.png`), clip: { x: 0, y: 0, width: size, height: size } });
	console.log(`icons/icon-${size}.png`);
}
await browser.close();
