/* Mental Refresh — pestaña nueva. */
(function () {
  "use strict";

  var LANG_MAP = {
    html: "xml",
    css: "css",
    javascript: "javascript",
    typescript: "typescript",
    python: "python",
    c: "c",
    cpp: "cpp",
    rust: "rust",
    go: "go",
    bash: "bash",
    sql: "sql",
    regex: "javascript",
    docker: "dockerfile",
    dockerfile: "dockerfile",
    kubernetes: "yaml",
    yaml: "yaml",
    hcl: "ini",
    terraform: "ini",
    aws: "plaintext",
    powershell: "powershell",
    http: "http",
    nginx: "nginx",
    apache: "apache",
    ini: "ini",
    json: "json",
    bat: "dos"
  };

  var el = {};
  var state = {
    index: null,
    entries: [],
    settings: null,
    history: [],
    current: null,
    translation: null,
    revealed: false,
    contentLang: "en"
  };
  var statusTimer = null;

  /** Atajo para document.getElementById. */
  function $(id) {
    return document.getElementById(id);
  }

  /** Texto de UI con fallback si falta la clave de locale. */
  function label(key, fallback) {
    var value = MR.t(key);
    return value === key && fallback ? fallback : value;
  }

  /** Aplica el tema guardado; "auto" borra el atributo y usa prefers-color-scheme. */
  function applyTheme(theme) {
    if (theme === "light" || theme === "dark") {
      document.documentElement.setAttribute("data-theme", theme);
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
  }

  /** Rellena los textos fijos de la interfaz con browser.i18n. */
  function setupStaticText() {
    el.brandName.textContent = MR.t("app_name");
    el.brandTagline.textContent = MR.t("brand_tagline");
    el.settingsLink.textContent = MR.t("open_settings");
    el.settingsLink.title = MR.t("options_title");
    el.answerLabel.textContent = MR.t("answer_label");
    el.explanationLabel.textContent = MR.t("explanation_label");
    el.copyBtn.textContent = MR.t("copy");
    el.nextBtn.textContent = MR.t("new_entry");
    el.keyboardHint.textContent = MR.t("keyboard_hint");
    el.footerHint.textContent = MR.t("brand_tagline");
    el.emptySettings.textContent = MR.t("open_settings");
    document.documentElement.lang = MR.normalizeLang(MR.getUILanguage());
  }

  /** URL interna de un recurso empaquetado. */
  function assetUrl(path) {
    return MR.ext.runtime.getURL(path);
  }

  /** Carga index.json y todos los archivos de categoría en paralelo. */
  async function loadData() {
    var indexResponse = await fetch(assetUrl("data/index.json"));
    if (!indexResponse.ok) throw new Error("index.json " + indexResponse.status);
    var index = await indexResponse.json();
    if (!index || !Array.isArray(index.categories)) throw new Error("invalid index.json");

    var failures = [];
    var groups = await Promise.all(index.categories.map(async function (cat) {
      try {
        var response = await fetch(assetUrl("data/" + cat.id + ".json"));
        if (!response.ok) throw new Error("HTTP " + response.status);
        var entries = await response.json();
        if (!Array.isArray(entries)) throw new Error("not an array");
        return entries;
      } catch (err) {
        failures.push(cat.id);
        console.warn("[Mental Refresh] Could not load data/" + cat.id + ".json:", err);
        return [];
      }
    }));

    return {
      index: index,
      entries: [].concat.apply([], groups),
      allFailed: failures.length === index.categories.length
    };
  }

  /** Metadatos de categoría/subcategoría desde index.json. */
  function findMeta(categoryId, subcategoryId) {
    if (!state.index) return null;
    for (var i = 0; i < state.index.categories.length; i++) {
      var cat = state.index.categories[i];
      if (cat.id !== categoryId) continue;
      var subs = cat.subcategories || [];
      for (var j = 0; j < subs.length; j++) {
        if (subs[j].id === subcategoryId) {
          return { category: cat, subcategory: subs[j] };
        }
      }
      return { category: cat, subcategory: null };
    }
    return null;
  }

  /** Resalta código con highlight.js; si falla, muestra texto plano seguro. */
  function renderCode(entry) {
    var pre = document.createElement("pre");
    pre.className = "code-block";
    pre.dir = "ltr";

    var code = document.createElement("code");
    code.className = "hljs";
    code.dir = "ltr";
    code.dataset.language = entry.language;

    var language = LANG_MAP[entry.language] || "plaintext";
    if (typeof hljs !== "undefined" && hljs.highlight) {
      try {
        code.innerHTML = hljs.highlight(entry.code, {
          language: language,
          ignoreIllegals: true
        }).value;
      } catch (err) {
        code.textContent = entry.code;
      }
    } else {
      code.textContent = entry.code;
    }
    pre.appendChild(code);
    return pre;
  }

  /** Pinta la entrada actual. */
  function renderEntry() {
    var entry = state.current;
    var tr = state.translation;
    if (!entry || !tr) {
      showEmpty();
      return;
    }

    var meta = findMeta(entry.category, entry.subcategory);
    var cat = meta && meta.category;
    var sub = meta && meta.subcategory;

    el.card.hidden = false;
    el.empty.hidden = true;
    el.categoryBadge.textContent = cat
      ? label(cat.nameKey, cat.id)
      : entry.category;
    el.categoryBadge.style.backgroundColor = cat ? cat.color : "var(--accent)";
    el.categoryBadge.style.color = MR.readableText(cat ? cat.color : "#c2410c");
    el.subcategoryLabel.textContent = sub ? label(sub.nameKey, sub.id) : entry.subcategory;
    el.difficultyBadge.textContent = MR.t("difficulty_" + entry.difficulty);
    el.difficultyBadge.dataset.difficulty = entry.difficulty;
    el.hint.textContent = MR.t("hint_" + entry.type);

    el.title.textContent = tr.title;
    el.title.lang = tr.lang;
    el.title.dir = "auto";

    while (el.body.firstChild) el.body.removeChild(el.body.firstChild);

    if (entry.type === "code") {
      el.body.appendChild(renderCode(entry));
    } else {
      var prompt = document.createElement("p");
      prompt.className = "prompt";
      prompt.textContent = tr.prompt || "";
      prompt.lang = tr.lang;
      prompt.dir = "auto";
      el.body.appendChild(prompt);
    }

    el.answerText.textContent = tr.answer || "";
    el.answerText.lang = tr.lang;
    el.explanationText.textContent = tr.explanation;
    el.explanationText.lang = tr.lang;

    state.revealed = false;
    updateReveal();
    document.title = tr.title + " · " + MR.t("app_name");
  }

  /** Muestra u oculta respuesta/explicación y ajusta la etiqueta del botón. */
  function updateReveal() {
    if (!state.current || !state.translation) return;
    var hasAnswer = state.current.type === "question" &&
      typeof state.translation.answer === "string" &&
      state.translation.answer.trim().length > 0;

    el.answerBlock.hidden = !(state.revealed && hasAnswer);
    el.explanationBlock.hidden = !state.revealed;

    var key;
    if (state.revealed) {
      key = hasAnswer ? "hide_answer" : "hide_explanation";
    } else {
      key = hasAnswer ? "reveal_answer" : "reveal_explanation";
    }
    el.revealBtn.textContent = MR.t(key);
    el.revealBtn.setAttribute("aria-expanded", String(state.revealed));
  }

  /** Alterna la explicación/respuesta con el botón o la tecla E. */
  function toggleReveal() {
    if (!state.current) return;
    state.revealed = !state.revealed;
    updateReveal();
  }

  /** Estado vacío: filtros sin resultados o datos ilegibles. */
  function showEmpty() {
    el.card.hidden = true;
    el.empty.hidden = false;
    el.emptyText.textContent = MR.t("error_no_entries") + " " + MR.t("no_results_hint");
    el.emptySettings.textContent = MR.t("open_settings");
    el.emptySettings.hidden = false;
    el.status.textContent = "";
    document.title = MR.t("app_name");
  }

  /** Error global de carga. */
  function showLoadError() {
    el.card.hidden = true;
    el.empty.hidden = false;
    el.emptyText.textContent = MR.t("error_loading");
    el.emptySettings.textContent = MR.t("open_settings");
    el.emptySettings.hidden = false;
    el.status.textContent = "";
    document.title = MR.t("app_name");
  }

  /** Pide una entrada nueva sin recargar y actualiza el historial. */
  function nextEntry() {
    if (!state.settings) return;
    var next = MR.pickNextEntry(state.entries, state.settings, state.history);
    if (!next) {
      state.current = null;
      state.translation = null;
      showEmpty();
      return;
    }
    state.current = next;
    state.translation = MR.getTranslation(next, state.contentLang);
    state.revealed = false;
    renderEntry();

    state.history = state.history.filter(function (id) {
      return id !== next.id;
    }).concat(next.id).slice(-MR.HISTORY_LIMIT);
    MR.saveHistory(state.history);
  }

  /** Copia código o título + explicación. */
  async function copyEntry() {
    if (!state.current || !state.translation) return;
    var text = state.current.code ||
      (state.translation.title + "\n\n" + state.translation.explanation);
    try {
      await navigator.clipboard.writeText(text);
      flash(MR.t("copied"));
    } catch (err) {
      flash(fallbackCopy(text) ? MR.t("copied") : MR.t("copy_failed"));
    }
  }

  /** Copia de respaldo para navegadores sin clipboard API. */
  function fallbackCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (err) {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }

  /** Mensaje temporal en la línea de estado. */
  function flash(message) {
    el.status.textContent = message;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () {
      el.status.textContent = "";
    }, 1800);
  }

  /** Atajos R / E / C, ignorados mientras se escribe. */
  function onKeyDown(event) {
    if (event.defaultPrevented || event.repeat ||
        event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    var target = event.target;
    var tag = target && target.tagName ? target.tagName : "";
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) ||
        (target && target.isContentEditable)) {
      return;
    }
    var key = String(event.key || "").toLowerCase();
    if (key === "r") {
      event.preventDefault();
      nextEntry();
    } else if (key === "e") {
      event.preventDefault();
      toggleReveal();
    } else if (key === "c") {
      event.preventDefault();
      copyEntry();
    }
  }

  /** Arranque: textos, datos, ajustes, tema e historial. */
  async function init() {
    el = {
      brandName: $("brandName"),
      brandTagline: $("brandTagline"),
      settingsLink: $("settingsLink"),
      card: $("card"),
      categoryBadge: $("categoryBadge"),
      subcategoryLabel: $("subcategoryLabel"),
      difficultyBadge: $("difficultyBadge"),
      hint: $("hint"),
      title: $("title"),
      body: $("body"),
      answerBlock: $("answerBlock"),
      answerLabel: $("answerLabel"),
      answerText: $("answerText"),
      explanationBlock: $("explanationBlock"),
      explanationLabel: $("explanationLabel"),
      explanationText: $("explanationText"),
      revealBtn: $("revealBtn"),
      copyBtn: $("copyBtn"),
      nextBtn: $("nextBtn"),
      keyboardHint: $("keyboardHint"),
      empty: $("empty"),
      emptyText: $("emptyText"),
      emptySettings: $("emptySettings"),
      status: $("status"),
      footerHint: $("footerHint")
    };

    setupStaticText();
    el.empty.hidden = false;
    el.emptyText.textContent = MR.t("loading");
    el.emptySettings.hidden = true;

    try {
      var data = await loadData();
      if (data.allFailed) throw new Error("all category files failed");
      state.index = data.index;
      state.entries = data.entries;

      var results = await Promise.all([
        MR.loadSettings(state.index),
        MR.loadHistory()
      ]);
      state.settings = results[0];
      state.history = results[1];
      state.contentLang = MR.contentLang(state.settings);
      applyTheme(state.settings.theme);

      el.revealBtn.addEventListener("click", toggleReveal);
      el.copyBtn.addEventListener("click", copyEntry);
      el.nextBtn.addEventListener("click", nextEntry);
      document.addEventListener("keydown", onKeyDown);

      if (!state.entries.length) {
        showEmpty();
        return;
      }
      nextEntry();
    } catch (err) {
      console.error("[Mental Refresh] Init failed:", err);
      showLoadError();
    }
  }

  init();
})();
