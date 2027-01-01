/* Grimmealie Chrome extension service worker. */

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || typeof tab.id !== "number") return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["panel.js"],
    });
  } catch (err) {
    console.error("Grimmealie: could not open capture panel", err);
  }
});

function defaultMealieUrl() {
  return "https://mealie.vandijke.xyz";
}

const IMPORT_TAG = "import";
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

function buildImportTags(bookName) {
  const tags = [IMPORT_TAG];
  const cleaned = cleanBookName(bookName);
  if (cleaned && cleaned.toLowerCase() !== IMPORT_TAG) tags.push(cleaned);
  return tags;
}

function mergeTagNames(existing, desired) {
  const merged = [];
  const seen = new Set();
  for (const name of [...existing, ...desired]) {
    const cleaned = String(name || "").replace(/\s+/g, " ").trim();
    const key = cleaned.toLowerCase();
    if (!cleaned || seen.has(key)) continue;
    seen.add(key);
    merged.push(cleaned);
  }
  return merged;
}

async function applyImportTags(mealieUrl, mealieKey, slug, bookName) {
  if (!slug) return;
  const desired = buildImportTags(bookName);
  let existing = [];
  try {
    const response = await fetch(
      mealieUrl + "/api/recipes/" + encodeURIComponent(slug),
      { headers: { Authorization: "Bearer " + mealieKey } }
    );
    if (response.ok) {
      const recipe = await response.json();
      if (recipe && Array.isArray(recipe.tags)) {
        existing = recipe.tags
          .map((tag) => (tag && typeof tag === "object" ? tag.name : tag))
          .filter(Boolean);
      }
    }
  } catch {
    /* Tagging is best-effort; keep the imported recipe successful. */
  }
  try {
    const response = await fetch(
      mealieUrl + "/api/recipes/" + encodeURIComponent(slug),
      {
        method: "PATCH",
        headers: {
          Authorization: "Bearer " + mealieKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ tags: mergeTagNames(existing, desired) }),
      }
    );
    if (!response.ok) {
      throw new Error((await response.text()) || "HTTP " + response.status);
    }
  } catch (err) {
    console.warn("Grimmealie: could not add import tags", err);
  }
}

function dataUrlToBlob(dataUrl) {
  const comma = dataUrl.indexOf(",");
  if (comma === -1) throw new Error("Invalid image data.");
  const head = dataUrl.slice(0, comma);
  const body = dataUrl.slice(comma + 1);
  const mimeMatch = /^data:([^;,]+)/.exec(head);
  const mime = mimeMatch ? mimeMatch[1] : "image/png";
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

async function hasOriginPermission(url) {
  try {
    const origin = new URL(url).origin + "/*";
    return await chrome.permissions.contains({ origins: [origin] });
  } catch {
    return false;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") return;

  if (message.type === "grimmealie.capture") {
    const windowId = sender.tab && typeof sender.tab.windowId === "number" ? sender.tab.windowId : null;
    chrome.tabs
      .captureVisibleTab(windowId, { format: "png" })
      .then((dataUrl) => sendResponse({ ok: true, dataUrl }))
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
    return true;
  }

  if (message.type === "grimmealie.upload") {
    (async () => {
      const mealieUrl = String(message.mealieUrl || defaultMealieUrl()).replace(/\/+$/, "");
      const mealieKey = String(message.mealieKey || "").trim();
      const images = Array.isArray(message.images) ? message.images : [];
      if (!mealieKey) {
        sendResponse({ ok: false, error: "Enter your Mealie API key in Settings first." });
        return;
      }
      if (!images.length) {
        sendResponse({ ok: false, error: "No pages captured." });
        return;
      }
      if (!(await hasOriginPermission(mealieUrl))) {
        sendResponse({
          ok: false,
          error:
            "No site access for " + mealieUrl + ". Open the extension options and save the Mealie URL to grant access.",
          needsPermission: true,
        });
        return;
      }

      try {
        const form = new FormData();
        images.forEach((dataUrl, index) => {
          form.append("images", dataUrlToBlob(dataUrl), "p" + (index + 1) + ".png");
        });
        const response = await fetch(mealieUrl + "/api/recipes/create/image", {
          method: "POST",
          headers: { Authorization: "Bearer " + mealieKey },
          body: form,
        });
        const text = await response.text();
        if (!response.ok) {
          throw new Error(text || "HTTP " + response.status);
        }
        let slug = text.trim();
        try {
          const parsed = JSON.parse(slug);
          if (typeof parsed === "string") slug = parsed;
        } catch {
          /* Mealie may return the slug as plain text. */
        }
        const bookName = cleanBookName(
          message.bookName || (sender.tab && sender.tab.title)
        );
        await applyImportTags(mealieUrl, mealieKey, slug, bookName);
        sendResponse({
          ok: true,
          slug,
          bookName: bookName || null,
          url: mealieUrl + "/g/home/r/" + encodeURIComponent(slug),
        });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err && err.message ? err.message : String(err),
        });
      }
    })();
    return true;
  }

  if (message.type === "grimmealie.openOptions") {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return false;
  }
});
