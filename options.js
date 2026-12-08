/* Mental Refresh — página de opciones. */
(function () {
  "use strict";

  var el = {};
  var state = { index: null, defaults: null, settings: null };
  var catControls = {};
  var statusTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function label(key, fallback) {
    var value = MR.t(key);
    return value === key && fallback ? fallback : value;
  }

  /** Aplica el tema y deja que "auto" use prefers-color-scheme. */
  function applyTheme(theme) {
    if (theme === "light" || theme === "dark") {
      document.documentElement.setAttribute("data-theme", theme);
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
  }

  /** Traduce todos los nodos con data-i18n y el título del documento. */
  function localize() {
    document.querySelectorAll("[data-i18n]").forEach(function (node) {
      node.textContent = MR.t(node.getAttribute("data-i18n"));
    });
    document.title = MR.t("options_title") + " · " + MR.t("app_name");
    document.documentElement.lang = MR.normalizeLang(MR.getUILanguage());
  }

  function setStatus(message) {
    el.saveStatus.textContent = message;
    clearTimeout(statusTimer);
    if (message) {
      statusTimer = setTimeout(function () {
        el.saveStatus.textContent = "";
      }, 2000);
    }
  }

  /** Guarda los ajustes y muestra el resultado. */
  async function persist() {
    try {
      await MR.saveSettings(state.settings);
      setStatus(MR.t("settings_saved"));
    } catch (err) {
      console.error("[Mental Refresh] Could not save settings:", err);
      setStatus(MR.t("settings_error"));
    }
  }

  /**
   * Sincroniza el estado visual de una categoría:
   * padre marcado, indeterminado si falta alguna subcategoría, hijos desactivados si el padre está off.
   */
  function syncCategory(cat) {
    var controls = catControls[cat.id];
    var current = state.settings.categories[cat.id];
    var values = Object.keys(current.subcategories).map(function (subId) {
      return current.subcategories[subId];
    });
    var allOn = values.every(Boolean);

    controls.parent.checked = current.enabled;
    controls.parent.indeterminate = current.enabled && !allOn;

    Object.keys(controls.subs).forEach(function (subId) {
      controls.subs[subId].checked = Boolean(current.subcategories[subId]);
      controls.subs[subId].disabled = !current.enabled;
    });
  }

  /** Crea la lista jerárquica de categorías y subcategorías. */
  function buildCategories() {
    el.categoriesList.replaceChildren();
    catControls = {};

    state.index.categories.forEach(function (cat) {
      var block = document.createElement("div");
      block.className = "category-block";

      var title = document.createElement("label");
      title.className = "check category-title";

      var parent = document.createElement("input");
      parent.type = "checkbox";
      parent.setAttribute("aria-label", label(cat.nameKey, cat.id));

      var dot = document.createElement("span");
      dot.className = "dot";
      dot.style.backgroundColor = cat.color || "var(--accent)";

      var name = document.createElement("span");
      name.textContent = label(cat.nameKey, cat.id);

      title.append(parent, dot, name);

      var grid = document.createElement("div");
      grid.className = "sub-grid";
      var subs = {};

      (cat.subcategories || []).forEach(function (sub) {
        var wrap = document.createElement("label");
        wrap.className = "check";
        var input = document.createElement("input");
        input.type = "checkbox";
        input.setAttribute("aria-label", label(sub.nameKey, sub.id));
        var text = document.createElement("span");
        text.textContent = label(sub.nameKey, sub.id);
        wrap.append(input, text);
        grid.appendChild(wrap);
        subs[sub.id] = input;

        input.addEventListener("change", function () {
          var current = state.settings.categories[cat.id];
          current.subcategories[sub.id] = input.checked;
          if (input.checked) current.enabled = true;
          syncCategory(cat);
          persist();
        });
      });

      parent.addEventListener("change", function () {
        var current = state.settings.categories[cat.id];
        current.enabled = parent.checked;
        if (parent.checked) {
          var anyOn = Object.keys(current.subcategories).some(function (subId) {
            return current.subcategories[subId];
          });
          if (!anyOn) {
            Object.keys(current.subcategories).forEach(function (subId) {
              current.subcategories[subId] = true;
            });
          }
        }
        syncCategory(cat);
        persist();
      });

      block.append(title, grid);
      el.categoriesList.appendChild(block);
      catControls[cat.id] = { parent: parent, subs: subs };
    });

    state.index.categories.forEach(syncCategory);
  }

  /** Refleja los ajustes en todos los controles. */
  function render() {
    el.language.value = state.settings.lang;
    el.theme.value = state.settings.theme;
    el.typeCode.checked = state.settings.types.code;
    el.typeQuestion.checked = state.settings.types.question;
    el.typeFact.checked = state.settings.types.fact;
    el.diffBasic.checked = state.settings.difficulties.basic;
    el.diffIntermediate.checked = state.settings.difficulties.intermediate;
    el.diffAdvanced.checked = state.settings.difficulties.advanced;
    buildCategories();
    applyTheme(state.settings.theme);
  }

  /** Exporta la configuración como JSON descargable. */
  function exportSettings() {
    var blob = new Blob([JSON.stringify(state.settings, null, 2)], {
      type: "application/json"
    });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "mental-refresh-settings.json";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /** Importa un JSON, lo valida de forma superficial y lo mezcla con los defaults. */
  async function importSettings(file) {
    try {
      var text = await file.text();
      var parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("not a settings object");
      }
      state.settings = MR.mergeSettings(state.defaults, parsed);
      await MR.saveSettings(state.settings);
      render();
      setStatus(MR.t("import_success"));
    } catch (err) {
      console.error("[Mental Refresh] Import failed:", err);
      setStatus(MR.t("import_error"));
    } finally {
      el.importFile.value = "";
    }
  }

  /** Restablece los ajustes por defecto tras confirmar. */
  async function resetSettings() {
    if (!window.confirm(MR.t("reset_confirm"))) return;
    state.settings = MR.defaultSettings(state.index);
    render();
    await persist();
  }

  function bindEvents() {
    el.language.addEventListener("change", function () {
      state.settings.lang = el.language.value;
      persist();
    });

    el.theme.addEventListener("change", function () {
      state.settings.theme = el.theme.value;
      applyTheme(state.settings.theme);
      persist();
    });

    el.typeCode.addEventListener("change", function () {
      state.settings.types.code = el.typeCode.checked;
      persist();
    });
    el.typeQuestion.addEventListener("change", function () {
      state.settings.types.question = el.typeQuestion.checked;
      persist();
    });
    el.typeFact.addEventListener("change", function () {
      state.settings.types.fact = el.typeFact.checked;
      persist();
    });

    el.diffBasic.addEventListener("change", function () {
      state.settings.difficulties.basic = el.diffBasic.checked;
      persist();
    });
    el.diffIntermediate.addEventListener("change", function () {
      state.settings.difficulties.intermediate = el.diffIntermediate.checked;
      persist();
    });
    el.diffAdvanced.addEventListener("change", function () {
      state.settings.difficulties.advanced = el.diffAdvanced.checked;
      persist();
    });

    el.exportBtn.addEventListener("click", exportSettings);
    el.importBtn.addEventListener("click", function () { el.importFile.click(); });
    el.importFile.addEventListener("change", function () {
      var file = el.importFile.files && el.importFile.files[0];
      if (file) importSettings(file);
    });
    el.resetBtn.addEventListener("click", resetSettings);
  }

  async function init() {
    el = {
      language: $("language"),
      theme: $("theme"),
      typeCode: $("type-code"),
      typeQuestion: $("type-question"),
      typeFact: $("type-fact"),
      diffBasic: $("diff-basic"),
      diffIntermediate: $("diff-intermediate"),
      diffAdvanced: $("diff-advanced"),
      categoriesList: $("categoriesList"),
      exportBtn: $("exportBtn"),
      importBtn: $("importBtn"),
      importFile: $("importFile"),
      resetBtn: $("resetBtn"),
      saveStatus: $("saveStatus")
    };

    localize();

    try {
      var response = await fetch(MR.ext.runtime.getURL("data/index.json"));
      if (!response.ok) throw new Error("index.json " + response.status);
      state.index = await response.json();
      if (!state.index || !Array.isArray(state.index.categories)) {
        throw new Error("invalid index.json");
      }
      state.defaults = MR.defaultSettings(state.index);
      state.settings = await MR.loadSettings(state.index);

      render();
      bindEvents();
    } catch (err) {
      console.error("[Mental Refresh] Options failed:", err);
      setStatus(MR.t("error_loading"));
    }
  }

  init();
})();
