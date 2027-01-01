/* Grimmealie in-page capture panel (injected by the extension action). */
(() => {
  "use strict";

  const DEFAULT_MEALIE_URL = "https://mealie.vandijke.xyz";
  const REGIONS = [
    ["full", "Full"],
    ["top", "Top"],
    ["bottom", "Bottom"],
    ["left", "Left"],
    ["right", "Right"],
  ];

  // Re-clicking the toolbar action while the panel is open captures again.
  if (document.getElementById("__grimmealie_panel")) {
    if (typeof window.__grimmealieCapture === "function") {
      window.__grimmealieCapture();
    }
    return;
  }

  let mealieUrl = DEFAULT_MEALIE_URL;
  let mealieKey = "";
  let region = "full";
  let captures = [];
  let busy = false;
  let nextId = 1;

  const host = document.createElement("div");
  host.id = "__grimmealie_panel";
  host.style.cssText =
    "position:fixed;right:16px;bottom:16px;z-index:2147483647;";
  const root = host.attachShadow({ mode: "open" });

  function make(tag, attrs, text) {
    const el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((attr) => {
        if (attr === "style") el.style.cssText = attrs[attr];
        else el.setAttribute(attr, attrs[attr]);
      });
    }
    if (text != null) el.textContent = text;
    return el;
  }

  const GENERIC_TITLES = new Set([
    "grimmory",
    "booklore",
    "book lore",
    "reader",
    "library",
    "ebook reader",
    "e-book reader",
    "book reader",
  ]);
  const BRAND_SUFFIXES = [
    "grimmory",
    "booklore",
    "book lore",
    "reader",
    "ebook reader",
    "e-book reader",
    "library",
  ];

  function cleanBookName(raw) {
    if (!raw) return "";
    let text = String(raw).replace(/\s+/g, " ").trim();
    if (!text) return "";
    for (const separator of [" | ", " - ", " — ", " – ", " :: ", " · "]) {
      const index = text.indexOf(separator);
      if (index <= 0) continue;
      const head = text.slice(0, index).trim();
      const tail = text.slice(index + separator.length).trim().toLowerCase();
      if (head && BRAND_SUFFIXES.some((brand) => tail.includes(brand))) {
        text = head;
        break;
      }
    }
    if (!text || GENERIC_TITLES.has(text.toLowerCase())) return "";
    return text;
  }

  function detectBookName() {
    try {
      const metaSelectors = [
        'meta[property="og:title"]',
        'meta[name="book-title"]',
        'meta[property="book:title"]',
        'meta[name="title"]',
      ];
      for (const selector of metaSelectors) {
        const meta = document.querySelector(selector);
        const name = cleanBookName(meta && meta.getAttribute("content"));
        if (name) return name;
      }
      const selectors = [
        "[data-book-title]",
        '[data-testid*="book-title"]',
        ".book-title",
        '[class*="bookTitle"]',
        '[class*="book-title"]',
      ];
      for (const selector of selectors) {
        const el = document.querySelector(selector);
        if (!el) continue;
        const name = cleanBookName(
          el.getAttribute("data-book-title") || el.textContent
        );
        if (name) return name;
      }
      return cleanBookName(document.title);
    } catch {
      return cleanBookName(document.title);
    }
  }

  const style = make("style");
  style.textContent = `
    * { box-sizing: border-box; }
    section {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px; line-height: 1.4; color: #111; background: #fff;
      border: 1px solid #d4d4d4; border-radius: 10px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, .2); padding: 12px;
      width: 340px; max-width: calc(100vw - 32px); max-height: 75vh; overflow: auto;
    }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
    h2 { font-size: 15px; margin: 0; }
    p { margin: 0 0 8px; }
    .status { font-size: 13px; min-height: 1.4em; color: #065f46; word-break: break-word; }
    .status.error { color: #b91c1c; }
    fieldset { border: 1px solid #e5e5e5; border-radius: 6px; padding: 6px 8px; margin: 0 0 8px; }
    legend { font-size: 12px; color: #555; padding: 0 4px; }
    label { display: inline-flex; align-items: center; gap: 4px; margin: 2px 8px 2px 0; font-size: 13px; }
    ul { list-style: none; margin: 0 0 8px; padding: 0; }
    li { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 0; border-bottom: 1px solid #f0f0f0; }
    li:last-child { border-bottom: none; }
    .page-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .thumb { width: 44px; height: 60px; object-fit: cover; border-radius: 4px; border: 1px solid #ddd; background: #f3f3f3; flex: 0 0 auto; }
    .page-label { font-size: 13px; }
    button { font: inherit; font-size: 13px; padding: 5px 9px; border: 1px solid #bbb; border-radius: 6px; background: #f8f8f8; color: #111; cursor: pointer; }
    button:hover { background: #eee; }
    button:focus-visible, input:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
    button:disabled { opacity: .5; cursor: not-allowed; }
    .actions { display: flex; flex-wrap: wrap; gap: 6px; }
    .primary { background: #16a34a; border-color: #15803d; color: #fff; }
    .primary:hover { background: #15803d; }
    .linkish { border: none; background: transparent; color: #2563eb; text-decoration: underline; padding: 2px 4px; font-size: 12px; }
    .linkish:hover { background: #f0f6ff; }
    .muted { color: #555; font-size: 12px; }
    details { border: 1px solid #e5e5e5; border-radius: 6px; padding: 6px 8px; margin: 0 0 8px; }
    summary { cursor: pointer; font-size: 13px; font-weight: 600; }
    .field { margin-top: 8px; }
    .field label { display: block; font-weight: 500; margin-bottom: 2px; }
    .field input { width: 100%; padding: 5px 7px; border: 1px solid #ccc; border-radius: 6px; font-size: 13px; }
    .hint { color: #b45309; font-size: 12px; margin-top: 6px; }
    .hidden { display: none; }
  `;
  root.appendChild(style);

  const box = make("section", {
    role: "region",
    "aria-label": "Grimmealie captures",
  });
  root.appendChild(box);

  const head = make("div", { class: "head" });
  head.appendChild(make("h2", {}, "Grimmealie captures"));
  const closeBtn = make("button", { type: "button", class: "linkish", "aria-label": "Close Grimmealie panel" }, "Close");
  head.appendChild(closeBtn);
  box.appendChild(head);

  const status = make("p", {
    role: "status",
    "aria-live": "polite",
    "aria-atomic": "true",
    class: "status",
  }, "");
  box.appendChild(status);

  const settings = make("details");
  const settingsSummary = make("summary", {}, "Settings");
  settings.appendChild(settingsSummary);

  const urlField = make("div", { class: "field" });
  const urlLabel = make("label", { for: "__gm_mealie_url" }, "Mealie URL");
  const urlInput = make("input", {
    type: "url",
    id: "__gm_mealie_url",
    placeholder: "https://mealie.example.com",
    autocomplete: "off",
  });
  urlField.appendChild(urlLabel);
  urlField.appendChild(urlInput);
  settings.appendChild(urlField);

  const keyField = make("div", { class: "field" });
  const keyLabel = make("label", { for: "__gm_mealie_key" }, "Mealie API key");
  const keyInput = make("input", {
    type: "password",
    id: "__gm_mealie_key",
    placeholder: "Your Mealie API key",
    autocomplete: "off",
  });
  keyField.appendChild(keyLabel);
  keyField.appendChild(keyInput);
  settings.appendChild(keyField);

  const settingsActions = make("div", { class: "field actions" });
  const saveBtn = make("button", { type: "button", class: "primary" }, "Save settings");
  const optionsBtn = make("button", { type: "button" }, "Extension options");
  settingsActions.appendChild(saveBtn);
  settingsActions.appendChild(optionsBtn);
  settings.appendChild(settingsActions);

  settings.appendChild(
    make(
      "p",
      { class: "muted", style: "margin-top:6px" },
      "Stored in this browser's extension storage. Use Extension options to grant site access for a custom Mealie URL."
    )
  );
  box.appendChild(settings);

  const fs = make("fieldset");
  fs.appendChild(make("legend", {}, "Crop region for next capture"));
  REGIONS.forEach(([value, label]) => {
    const id = "__gm_region_" + value;
    const lab = make("label", { for: id });
    const input = make("input", {
      type: "radio",
      name: "__gm_region",
      id,
      value,
    });
    input.checked = region === value;
    input.addEventListener("change", () => {
      if (input.checked) {
        region = value;
        chrome.storage.local.set({ cropRegion: region });
      }
    });
    lab.appendChild(input);
    lab.appendChild(document.createTextNode(label));
    fs.appendChild(lab);
  });
  box.appendChild(fs);

  const list = make("ul", { "aria-label": "Captured pages" });
  box.appendChild(list);

  const actions = make("div", { class: "actions" });
  box.appendChild(actions);

  const capBtn = make("button", { type: "button" }, "Capture page");
  const upBtn = make("button", { type: "button", class: "primary" }, "Upload to Mealie");
  const clearBtn = make("button", { type: "button" }, "Remove all");
  actions.appendChild(capBtn);
  actions.appendChild(upBtn);
  actions.appendChild(clearBtn);

  function setStatus(text, isError) {
    status.textContent = text;
    if (isError) status.classList.add("error");
    else status.classList.remove("error");
  }

  function dataUrlSize(dataUrl) {
    const comma = dataUrl.indexOf(",");
    const payload = comma === -1 ? dataUrl : dataUrl.slice(comma + 1);
    return Math.max(1, Math.round((payload.length * 3) / 4 / 1024));
  }

  function renderList() {
    list.textContent = "";
    if (!captures.length) {
      list.appendChild(make("li", {}, "No pages captured yet."));
    } else {
      captures.forEach((cap, index) => {
        const li = make("li");
        const row = make("div", { class: "page-row" });
        row.appendChild(
          make("img", {
            class: "thumb",
            src: cap.dataUrl,
            alt: "Preview of captured page " + (index + 1),
          })
        );
        row.appendChild(
          make("span", { class: "page-label" }, "Page " + (index + 1) + " (" + dataUrlSize(cap.dataUrl) + " KB)")
        );
        li.appendChild(row);
        const rm = make(
          "button",
          { type: "button", "aria-label": "Remove page " + (index + 1) },
          "Remove"
        );
        rm.addEventListener("click", () => {
          if (busy) return;
          const removed = index + 1;
          captures.splice(index, 1);
          renderList();
          setStatus(
            captures.length
              ? "Removed page " + removed + ". " + captures.length + " page(s) captured."
              : "All captures removed."
          );
        });
        li.appendChild(rm);
        list.appendChild(li);
      });
    }
    capBtn.textContent = captures.length ? "Capture another page" : "Capture page";
    upBtn.textContent = captures.length
      ? "Upload " + captures.length + " page(s) to Mealie"
      : "Upload to Mealie";
    capBtn.disabled = busy;
    upBtn.disabled = busy || !captures.length;
    clearBtn.disabled = busy || !captures.length;
    saveBtn.disabled = busy;
  }

  function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not decode the captured image."));
      img.src = dataUrl;
    });
  }

  function cropDataUrl(img, regionName) {
    if (regionName === "full") return null;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    let x = 0;
    let y = 0;
    let cw = w;
    let ch = h;
    if (regionName === "top") {
      ch = Math.floor(h / 2);
    } else if (regionName === "bottom") {
      y = Math.floor(h / 2);
      ch = h - y;
    } else if (regionName === "left") {
      cw = Math.floor(w / 2);
    } else if (regionName === "right") {
      x = Math.floor(w / 2);
      cw = w - x;
    }
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not create a canvas.");
    ctx.drawImage(img, x, y, cw, ch, 0, 0, cw, ch);
    return canvas.toDataURL("image/png");
  }

  async function capture() {
    if (busy) return;
    busy = true;
    renderList();
    setStatus("Waiting for screen capture...");
    try {
      const result = await chrome.runtime.sendMessage({ type: "grimmealie.capture" });
      if (!result || !result.ok) {
        throw new Error((result && result.error) || "Capture failed.");
      }
      const img = await loadImage(result.dataUrl);
      const cropped = cropDataUrl(img, region);
      const dataUrl = cropped || result.dataUrl;
      captures.push({ dataUrl });
      setStatus(
        "Captured page " +
          captures.length +
          " (" +
          region +
          "). Remove any unwanted pages, add more, or upload."
      );
    } catch (err) {
      setStatus("Capture failed: " + (err && err.message ? err.message : String(err)), true);
    } finally {
      busy = false;
      renderList();
    }
  }

  async function upload() {
    if (busy || !captures.length) return;
    busy = true;
    renderList();
    setStatus("Uploading " + captures.length + " page(s) to Mealie...");
    try {
      const result = await chrome.runtime.sendMessage({
        type: "grimmealie.upload",
        images: captures.map((cap) => cap.dataUrl),
        mealieUrl,
        mealieKey,
        bookName: detectBookName(),
      });
      if (!result || !result.ok) {
        const error = new Error((result && result.error) || "Upload failed.");
        error.needsPermission = !!(result && result.needsPermission);
        throw error;
      }
      captures = [];
      setStatus("Recipe imported: " + result.url);
    } catch (err) {
      const message = err && err.message ? err.message : String(err);
      setStatus("Upload failed: " + message, true);
      if (err && err.needsPermission) settings.open = true;
    } finally {
      busy = false;
      renderList();
    }
  }

  function saveSettings() {
    const url = urlInput.value.trim().replace(/\/+$/, "");
    if (!url) {
      settings.open = true;
      setStatus("Enter a Mealie URL.", true);
      urlInput.focus();
      return;
    }
    mealieUrl = url;
    mealieKey = keyInput.value.trim();
    chrome.storage.local.set({ mealieUrl, mealieKey });
    setStatus("Settings saved.");
  }

  async function loadSettings() {
    try {
      const stored = await chrome.storage.local.get([
        "mealieUrl",
        "mealieKey",
        "cropRegion",
      ]);
      if (stored.mealieUrl) mealieUrl = String(stored.mealieUrl);
      if (stored.mealieKey) mealieKey = String(stored.mealieKey);
      if (stored.cropRegion && REGIONS.some(([value]) => value === stored.cropRegion)) {
        region = stored.cropRegion;
      }
    } catch {
      /* If storage is unavailable keep defaults. */
    }
    urlInput.value = mealieUrl;
    keyInput.value = mealieKey;
    settings.open = !mealieKey;
    fs.querySelectorAll("input[type=radio]").forEach((input) => {
      input.checked = input.value === region;
    });
  }

  capBtn.addEventListener("click", capture);
  upBtn.addEventListener("click", upload);
  clearBtn.addEventListener("click", () => {
    if (busy) return;
    captures = [];
    renderList();
    setStatus("All captures removed.");
  });
  saveBtn.addEventListener("click", saveSettings);
  optionsBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "grimmealie.openOptions" });
  });
  closeBtn.addEventListener("click", () => {
    delete window.__grimmealieCapture;
    if (host.parentNode) host.parentNode.removeChild(host);
  });

  document.documentElement.appendChild(host);
  window.__grimmealieCapture = capture;

  renderList();
  loadSettings().then(() => capture());
})();
