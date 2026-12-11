/*
 * Mental Refresh — capa compartida.
 * Funciones puras de selección/i18n + envoltorio de almacenamiento compatible
 * con Chrome (callbacks) y Firefox (promesas). Sin dependencias externas.
 */
(function () {
  "use strict";

  var SUPPORTED = ["en", "es"];
  var FALLBACK = "en";
  var SETTINGS_KEY = "settings";
  var HISTORY_KEY = "history";
  var HISTORY_LIMIT = 5;

  // Firefox expone browser.* con promesas; Chrome MV3 usa chrome.* con callbacks.
  var nativeBrowser = typeof globalThis.browser !== "undefined" &&
    globalThis.browser.runtime && globalThis.browser.runtime.id;
  var ext = nativeBrowser ? globalThis.browser : globalThis.chrome;

  /**
   * Normaliza un código BCP-47 a un idioma soportado.
   * "es-MX" -> "es", "en-GB" -> "en", "fr-FR" -> "en" (fallback).
   * @param {string} raw
   * @returns {"en"|"es"}
   */
  function normalizeLang(raw) {
    var tag = String(raw || "").trim().toLowerCase().replace(/_/g, "-");
    var base = tag.split("-")[0];
    return SUPPORTED.indexOf(base) !== -1 ? base : FALLBACK;
  }

  /** Comprueba que una traducción tiene los campos que su tipo necesita. */
  function isComplete(type, tr) {
    if (!tr || typeof tr !== "object") return false;
    if (typeof tr.title !== "string" || !tr.title.trim()) return false;
    if (type === "code") {
      return typeof tr.explanation === "string" && tr.explanation.trim().length > 0;
    }
    if (typeof tr.prompt !== "string" || !tr.prompt.trim()) return false;
    if (type === "fact") {
      return typeof tr.explanation === "string" && tr.explanation.trim().length > 0;
    }
    return typeof tr.answer === "string" && tr.answer.trim().length > 0 &&
      typeof tr.explanation === "string" && tr.explanation.trim().length > 0;
  }

  /**
   * Devuelve la traducción de una entrada con fallback a inglés.
   * Si falta el idioma pedido cae a en; si falta en, devuelve null.
   * @param {object} entry
   * @param {string} lang
   * @returns {{title:string,prompt:string|null,answer:string|null,explanation:string,lang:string,fallback:boolean}|null}
   */
  function getTranslation(entry, lang) {
    var requested = normalizeLang(lang);
    var all = entry && entry.translations;
    if (!all) {
      console.warn("[Mental Refresh] Entry without translations:", entry && entry.id);
      return null;
    }
    if (!isComplete(entry.type, all[FALLBACK])) {
      console.warn("[Mental Refresh] Entry discarded, no complete en translation:", entry.id);
      return null;
    }
    var used = requested;
    var tr = all[requested];
    if (!isComplete(entry.type, tr)) {
      if (requested !== FALLBACK) {
        console.warn("[Mental Refresh] Missing " + requested + " translation for " + entry.id + "; using en.");
      }
      used = FALLBACK;
      tr = all[FALLBACK];
    }
    if (!isComplete(entry.type, tr)) {
      console.warn("[Mental Refresh] Entry discarded, incomplete translation:", entry.id);
      return null;
    }
    return {
      title: tr.title,
      prompt: tr.prompt == null ? null : tr.prompt,
      answer: tr.answer == null ? null : tr.answer,
      explanation: tr.explanation,
      lang: used,
      fallback: used !== requested
    };
  }

  /**
   * Construye los ajustes por defecto a partir de data/index.json.
   * Todo activo, idioma y tema automáticos.
   * @param {object} index
   * @returns {object}
   */
  function defaultSettings(index) {
    var categories = {};
    (index.categories || []).forEach(function (cat) {
      var subs = {};
      (cat.subcategories || []).forEach(function (sub) {
        subs[sub.id] = true;
      });
      categories[cat.id] = { enabled: true, subcategories: subs };
    });
    return {
      version: 1,
      lang: "auto",
      theme: "auto",
      types: { code: true, question: true, fact: true },
      difficulties: { basic: true, intermediate: true, advanced: true },
      categories: categories
    };
  }

  /** Copia profunda sencilla para no mutar los defaults. */
  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  /**
   * Mezcla ajustes guardados con los defaults, ignorando valores inválidos.
   * Las categorías/subcategorías nuevas quedan activas.
   * @param {object} defaults
   * @param {object} saved
   * @returns {object}
   */
  function mergeSettings(defaults, saved) {
    var out = clone(defaults);
    if (!saved || typeof saved !== "object") return out;

    out.lang = ["auto", "es", "en"].indexOf(saved.lang) !== -1 ? saved.lang : defaults.lang;
    out.theme = ["auto", "light", "dark"].indexOf(saved.theme) !== -1 ? saved.theme : defaults.theme;

    ["types", "difficulties"].forEach(function (group) {
      Object.keys(out[group]).forEach(function (key) {
        if (typeof saved[group] === "object" && saved[group] &&
            typeof saved[group][key] === "boolean") {
          out[group][key] = saved[group][key];
        }
      });
    });

    Object.keys(out.categories).forEach(function (catId) {
      var savedCat = saved.categories && saved.categories[catId];
      if (!savedCat || typeof savedCat !== "object") return;
      if (typeof savedCat.enabled === "boolean") {
        out.categories[catId].enabled = savedCat.enabled;
      }
      Object.keys(out.categories[catId].subcategories).forEach(function (subId) {
        var value = savedCat.subcategories && savedCat.subcategories[subId];
        if (typeof value === "boolean") {
          out.categories[catId].subcategories[subId] = value;
        }
      });
    });
    return out;
  }

  /**
   * Filtra por tipo, dificultad y categorías/subcategorías activas.
   * Descarta entradas sin traducción inglesa completa.
   * @param {object[]} entries
   * @param {object} settings
   * @returns {object[]}
   */
  function filterBySettings(entries, settings) {
    var types = (settings && settings.types) || {};
    var diffs = (settings && settings.difficulties) || {};
    var cats = (settings && settings.categories) || {};
    var validTypes = ["code", "question", "fact"];
    var validDiffs = ["basic", "intermediate", "advanced"];

    return (entries || []).filter(function (entry) {
      if (!entry || typeof entry !== "object") return false;
      if (validTypes.indexOf(entry.type) === -1) return false;
      if (validDiffs.indexOf(entry.difficulty) === -1) return false;
      if (types[entry.type] === false || diffs[entry.difficulty] === false) return false;

      var cat = cats[entry.category];
      if (cat && cat.enabled === false) return false;
      if (cat && cat.subcategories && cat.subcategories[entry.subcategory] === false) return false;

      if (entry.type === "code" &&
          (typeof entry.code !== "string" || !entry.code.trim() || !entry.language)) {
        console.warn("[Mental Refresh] Code entry without code/language:", entry.id);
        return false;
      }
      if (!getTranslation(entry, FALLBACK)) return false;
      return true;
    });
  }

  /**
   * Elige una entrada al azar, dando el mismo peso a cada subcategoría activa
   * (no a cada entrada, para que las categorías grandes no dominen).
   * Evita las últimas entradas del historial; si no queda ninguna, permite repetir.
   * @param {object[]} entries
   * @param {object} settings
   * @param {string[]} [history]
   * @param {() => number} [random]
   * @returns {object|null}
   */
  function pickNextEntry(entries, settings, history, random) {
    var rnd = typeof random === "function" ? random : Math.random;
    var recent = Array.isArray(history) ? history.slice(-HISTORY_LIMIT) : [];
    var pool = filterBySettings(entries, settings);
    if (!pool.length) return null;

    var groups = {};
    pool.forEach(function (entry) {
      var key = entry.category + "/" + entry.subcategory;
      if (!groups[key]) groups[key] = [];
      groups[key].push(entry);
    });
    var keys = Object.keys(groups);
    if (!keys.length) return null;

    var group = groups[keys[Math.floor(rnd() * keys.length)]];
    var fresh = group.filter(function (entry) {
      return recent.indexOf(entry.id) === -1;
    });
    var candidates = fresh.length ? fresh : group;
    return candidates[Math.floor(rnd() * candidates.length)];
  }

  // ---------- Compatibilidad de almacenamiento ----------

  function storageArea(name) {
    return ext && ext.storage ? ext.storage[name] : null;
  }

  /** get() con callbacks (Chrome) o promesas (Firefox). */
  function storageGet(areaName, keys) {
    var area = storageArea(areaName);
    if (!area) return Promise.reject(new Error("storage." + areaName + " unavailable"));
    if (nativeBrowser) return area.get(keys);
    return new Promise(function (resolve, reject) {
      area.get(keys, function (value) {
        var err = ext.runtime && ext.runtime.lastError;
        if (err) reject(new Error(err.message)); else resolve(value || {});
      });
    });
  }

  /** set() con callbacks (Chrome) o promesas (Firefox). */
  function storageSet(areaName, value) {
    var area = storageArea(areaName);
    if (!area) return Promise.reject(new Error("storage." + areaName + " unavailable"));
    if (nativeBrowser) return area.set(value);
    return new Promise(function (resolve, reject) {
      area.set(value, function () {
        var err = ext.runtime && ext.runtime.lastError;
        if (err) reject(new Error(err.message)); else resolve();
      });
    });
  }

  /**
   * Carga ajustes de storage.local y storage.sync, quedándose con el más
   * reciente. Local gana si empatan. Firefox puede no tener storage.sync en
   * add-ons temporales, así que local actúa de respaldo y evita perder cambios.
   */
  async function loadSettings(index) {
    var defaults = defaultSettings(index);
    var candidates = [];
    var areas = ["local", "sync"];

    for (var i = 0; i < areas.length; i++) {
      try {
        var stored = await storageGet(areas[i], SETTINGS_KEY);
        var value = stored && stored[SETTINGS_KEY];
        if (value && typeof value === "object") candidates.push(value);
      } catch (err) {
        // Un área no disponible no debe impedir leer la otra.
      }
    }

    candidates.sort(function (a, b) {
      return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);
    });
    return mergeSettings(defaults, candidates[0]);
  }

  var settingsWriteQueue = Promise.resolve();

  /** Escribe el mismo snapshot en local y sync; solo falla si fallan ambas. */
  function writeSettings(payload) {
    var areas = ["local", "sync"];
    var failed = 0;
    return Promise.all(areas.map(function (area) {
      return Promise.resolve()
        .then(function () { return storageSet(area, payload); })
        .catch(function (err) {
          failed++;
          console.warn("[Mental Refresh] Could not save settings in storage." + area + ":", err);
        });
    })).then(function () {
      if (failed === areas.length) throw new Error("settings storage unavailable");
      return payload[SETTINGS_KEY];
    });
  }

  /**
   * Guarda en local y sync. Las escrituras se encolan: sin cola, dos cambios
   * rápidos podían terminar en orden inverso y dejar guardada una foto vieja.
   */
  function saveSettings(settings) {
    var payload = {};
    payload[SETTINGS_KEY] = Object.assign(clone(settings || {}), { updatedAt: Date.now() });
    var run = function () { return writeSettings(payload); };
    settingsWriteQueue = settingsWriteQueue.then(run, run);
    return settingsWriteQueue;
  }

  /**
   * Historial de sesión (últimas 5 entradas). Usa storage.session si existe
   * y cae a storage.local si no está disponible o falla.
   * @returns {Promise<string[]>}
   */
  async function loadHistory() {
    var areas = storageArea("session") ? ["session", "local"] : ["local"];
    for (var i = 0; i < areas.length; i++) {
      try {
        var stored = await storageGet(areas[i], HISTORY_KEY);
        var value = stored[HISTORY_KEY];
        return Array.isArray(value) ? value.slice(-HISTORY_LIMIT) : [];
      } catch (err) {
        // Prueba la siguiente área.
      }
    }
    return [];
  }

  /** Añade un id al historial persistente (máximo 5, sin duplicados). */
  async function saveHistory(history) {
    var value = Array.isArray(history) ? history.slice(-HISTORY_LIMIT) : [];
    var payload = {};
    payload[HISTORY_KEY] = value;
    var areas = storageArea("session") ? ["session", "local"] : ["local"];
    for (var i = 0; i < areas.length; i++) {
      try {
        await storageSet(areas[i], payload);
        return;
      } catch (err) {
        // Prueba la siguiente área.
      }
    }
  }

  // ---------- UI ----------

  /** Texto localizado de la UI nativa. */
  function t(key) {
    try {
      return (ext && ext.i18n && ext.i18n.getMessage(key)) || key;
    } catch (err) {
      return key;
    }
  }

  /** Idioma declarado por el navegador, sin normalizar. */
  function getUILanguage() {
    try {
      return ext.i18n.getUILanguage();
    } catch (err) {
      return "en";
    }
  }

  /** Idioma efectivo para el contenido. */
  function contentLang(settings) {
    return normalizeLang(settings && settings.lang && settings.lang !== "auto"
      ? settings.lang
      : getUILanguage());
  }

  /** Color de texto legible sobre un fondo hexadecimal (contraste WCAG). */
  function readableText(hex) {
    var value = String(hex || "").replace("#", "");
    if (value.length === 3) {
      value = value.split("").map(function (c) { return c + c; }).join("");
    }
    if (!/^[0-9a-f]{6}$/i.test(value)) return "#111111";
    function channel(part) {
      var n = parseInt(part, 16) / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    }
    var lum = 0.2126 * channel(value.slice(0, 2)) +
      0.7152 * channel(value.slice(2, 4)) +
      0.0722 * channel(value.slice(4, 6));
    return lum > 0.179 ? "#111111" : "#ffffff";
  }

  globalThis.MR = {
    normalizeLang: normalizeLang,
    getTranslation: getTranslation,
    filterBySettings: filterBySettings,
    pickNextEntry: pickNextEntry,
    defaultSettings: defaultSettings,
    mergeSettings: mergeSettings,
    loadSettings: loadSettings,
    saveSettings: saveSettings,
    loadHistory: loadHistory,
    saveHistory: saveHistory,
    contentLang: contentLang,
    readableText: readableText,
    t: t,
    getUILanguage: getUILanguage,
    HISTORY_LIMIT: HISTORY_LIMIT,
    ext: ext
  };
})();
