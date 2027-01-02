// Automatic tests for the version codes in index.html (tools/stamp.py). They fail when
// a script or style.css was changed without running: python tools/stamp.py

import { loadIndexPage, runAll } from "./form-fixture.js";

const read = async (name) => (await (await fetch(name, { cache: "no-store" })).text()).replaceAll("\r\n", "\n");
const digest = async (text) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
const codeOf = async (name) => [...await digest(await read(name))].slice(0, 4).map((byte) => byte.toString(16).padStart(2, "0")).join("");
const isCurrent = async (address) => { const [name, code] = address.split("?v="); return code === await codeOf(name); };
const mapIn = (page) => page.querySelector('script[type="importmap"]').textContent;

// Every script the app loads, found by following the imports from app.js.
async function scriptsInUse(name = "./js/app.js", found = new Set()) {
  if (!found.has(name)) {
    found.add(name);
    for (const [, file] of (await read(name)).matchAll(/from "\.\/([\w-]+\.js)"/g)) {
      await scriptsInUse(`./js/${file}`, found);
    }
  }
  return found;
}

const tests = [
  ["Versions: every script in index.html's list has the code of its current content (if not: python tools/stamp.py)",
    async () => (await Promise.all(Object.values(JSON.parse(mapIn(await loadIndexPage())).imports).map(isCurrent))).every(Boolean)],
  ["Versions: style.css, theme-start.js and app.js have it too", async () => {
    const page = await loadIndexPage();
    const addresses = [page.querySelector('link[rel="stylesheet"]').getAttribute("href"), ...[...page.querySelectorAll("script[src]")].map((script) => script.getAttribute("src"))];
    return addresses.length === 3 && (await Promise.all(addresses.map(isCurrent))).every(Boolean);
  }],
  ["Versions: every script the app imports is in the list", async () => {
    const { imports } = JSON.parse(mapIn(await loadIndexPage()));
    const used = await scriptsInUse();
    return used.size > 30 && [...used].every((name) => Object.hasOwn(imports, name));
  }],
  ["Versions: the security policy allows exactly this list, and no other inline script", async () => {
    const page = await loadIndexPage();
    const policy = page.querySelector('meta[http-equiv="Content-Security-Policy"]').content;
    const code = btoa(String.fromCharCode(...await digest(mapIn(page))));
    return policy.includes(`script-src 'self' 'sha256-${code}';`) && !policy.includes("unsafe");
  }],
];

export const runTests = () => runAll(tests);
