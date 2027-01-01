const DEFAULT_MEALIE_URL = "https://mealie.vandijke.xyz";

const urlInput = document.getElementById("mealieUrl");
const keyInput = document.getElementById("apiKey");
const msg = document.getElementById("msg");
const saveBtn = document.getElementById("saveBtn");

function show(text, ok) {
  if (!text) {
    msg.hidden = true;
    msg.textContent = "";
    return;
  }
  msg.hidden = false;
  msg.textContent = text;
  msg.className = ok ? "msg ok" : "msg";
}

async function load() {
  const stored = await chrome.storage.local.get(["mealieUrl", "mealieKey"]);
  urlInput.value = stored.mealieUrl || DEFAULT_MEALIE_URL;
  keyInput.value = stored.mealieKey || "";
}

saveBtn.addEventListener("click", async () => {
  const url = urlInput.value.trim().replace(/\/+$/, "");
  if (!url) {
    show("Enter the Mealie URL.", false);
    urlInput.focus();
    return;
  }
  let origin;
  try {
    origin = new URL(url).origin;
  } catch {
    show("Enter a valid Mealie URL (including http:// or https://).", false);
    urlInput.focus();
    return;
  }
  const pattern = origin + "/*";
  try {
    const has = await chrome.permissions.contains({ origins: [pattern] });
    if (!has) {
      const granted = await chrome.permissions.request({ origins: [pattern] });
      if (!granted) {
        show("Site access is required to upload to " + url + ".", false);
        return;
      }
    }
  } catch (err) {
    show("Could not request site access: " + (err.message || err), false);
    return;
  }
  await chrome.storage.local.set({
    mealieUrl: url,
    mealieKey: keyInput.value.trim(),
  });
  show("Settings saved.", true);
});

load();
