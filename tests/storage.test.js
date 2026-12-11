/*
 * Regression test: two quick settings saves must not let an older snapshot
 * win. Run with: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const INDEX = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/index.json"), "utf8"));
const SOURCE = fs.readFileSync(path.join(__dirname, "../lib/i18n-content.js"), "utf8");

function browserWith(store, options) {
  const opts = options || {};
  let active = 0;
  let maxActive = 0;
  const chrome = {
    runtime: { id: "test", lastError: undefined },
    i18n: { getMessage: (key) => key, getUILanguage: () => "en" },
    storage: {
      local: area("local"),
      sync: area("sync")
    }
  };

  function area(name) {
    return {
      get(key, callback) {
        setTimeout(() => callback({ [key]: store[name] && store[name][key] }), 0);
      },
      set(value, callback) {
        active++;
        maxActive = Math.max(maxActive, active);
        setTimeout(() => {
          active--;
          if (opts.fail && opts.fail.indexOf(name) !== -1) {
            chrome.runtime.lastError = { message: "storage unavailable" };
          } else {
            store[name] = Object.assign({}, store[name], value);
          }
          callback();
          chrome.runtime.lastError = undefined;
        }, 2);
      }
    };
  }

  const context = { chrome, console, setTimeout, clearTimeout };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(SOURCE, context);
  return { MR: context.MR, stats: () => ({ active, maxActive }) };
}

function settings(MR, changes) {
  const value = MR.defaultSettings(INDEX);
  Object.keys(changes).forEach((key) => { value[key] = changes[key]; });
  return value;
}

test("quick saves keep the last snapshot and never overlap across saves", async () => {
  const store = { local: {}, sync: {} };
  const first = browserWith(store);
  const saves = [];
  for (let i = 0; i < 4; i++) {
    saves.push(first.MR.saveSettings(settings(first.MR, { lang: i % 2 ? "es" : "en" })));
  }
  await Promise.all(saves);
  assert.ok(first.stats().maxActive <= 2, "only one save (two areas) may be in flight");
  assert.strictEqual(first.stats().active, 0);

  const second = browserWith(store);
  const loaded = await second.MR.loadSettings(INDEX);
  assert.strictEqual(loaded.lang, "es", "the last save must win");
  assert.strictEqual(store.local.settings.lang, "es");
  assert.strictEqual(store.sync.settings.lang, "es");
});

test("settings survive when sync is unavailable", async () => {
  const store = { local: {}, sync: {} };
  const first = browserWith(store, { fail: ["sync"] });
  await first.MR.saveSettings(settings(first.MR, { lang: "es" }));
  const second = browserWith(store, { fail: ["sync"] });
  const loaded = await second.MR.loadSettings(INDEX);
  assert.strictEqual(loaded.lang, "es");
});

test("saving rejects when both areas fail", async () => {
  const store = { local: {}, sync: {} };
  const browser = browserWith(store, { fail: ["local", "sync"] });
  await assert.rejects(browser.MR.saveSettings(settings(browser.MR, { lang: "es" })));
});
