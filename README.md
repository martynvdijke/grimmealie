# Grimmealie — Import cookbook recipes into Mealie

Capture recipe pages from your [Grimmory](https://grimmory.org) / BookLore ebook reader and import them into [Mealie](https://mealie.io) using OpenAI image-to-recipe parsing.

## How it works

1. You open a cookbook page in Grimmory's reader
2. You capture it — either via bookmarklet (in-browser) or CLI (Playwright)
3. The screenshot is sent to Mealie's `POST /api/recipes/create/image` endpoint
4. Mealie uses OpenAI to OCR and parse the recipe, then saves it

For recipes spanning multiple pages, you capture each page and they're uploaded together in one request so OpenAI sees the full recipe.

---

## Option 1: Bookmarklet (recommended for occasional use)

The bookmarklet uses your browser's built-in screen capture API — no install needed.

### Setup

1. Open `bookmarklet.html` in any browser:

   ```
   open bookmarklet.html
   ```

2. Enter your Mealie details:
   - **Mealie URL**: `https://mealie.vandijke.xyz`
   - **Mealie API Key**: your long-lived API token

3. Read the API-key warning, tick the confirmation checkbox, and click **Generate Bookmarklet**

4. One bookmarklet appears. Drag **📷 Capture** to your bookmarks bar.

### Usage

**Single page recipe** (or two-page spread visible at once):
1. Navigate to the recipe page in Grimmory
2. Click **📷 Capture** → in the screen-picker choose **this tab**
3. A floating **Grimmealie captures** panel appears on the page showing the captured page(s)
4. Click **Upload to Mealie** → the panel status shows the new recipe URL

**Recipe spanning 2 pages** (need to flip):
1. Navigate to **page 1** → click **📷 Capture** → choose tab
2. Flip to **page 2** → click **Capture another page** in the panel (or click the bookmarklet again)
3. The panel lists both pages; use **Remove** on any page you don't want, or **Remove all** to start over
4. Click **Upload to Mealie** → both pages sent together → recipe created

**Crop region:** choose Full, Top, Bottom, Left, or Right in the panel; the selection applies to the next capture. Nothing is sent until you click **Upload to Mealie**.

### Limitations

- The screen-picker dialog appears for **every** capture (this is a browser security requirement)
- Only works on **HTTPS** sites (Grimmory uses HTTPS, so this is fine)
- Your Mealie URL and API key are stored in the bookmarklet code itself
- Captured pages are kept in the current page's memory until uploaded or removed; reloading or navigating away discards them

---

## Option 2: Chrome extension

The unpacked Chrome extension mirrors the bookmarklet flow with a persistent
floating panel, but captures the current tab directly with
`chrome.tabs.captureVisibleTab` — no screen-picker dialog.

### Install

1. Download the packaged `grimmealie-extension.zip` from the latest GitHub
   release and extract it, or use the unpacked `extension/` folder.
2. Open `chrome://extensions` in Chrome (or Chromium) and enable **Developer mode**.
   Click **Load unpacked** and select the extracted folder or `extension/`, or
   start Chromium with `--load-extension=/path/to/grimmealie/extension`.
3. Open the extension's **Options** page and enter your Mealie URL and API key
   (click **Save settings** to grant site access if using a custom URL).

### Usage

1. Open a recipe page in Grimmory / BookLore.
2. Click the **Grimmealie** toolbar icon — a floating **Grimmealie captures**
   panel opens and captures the visible page.
3. Choose the crop region for the next capture, flip the page, and click
   **Capture another page** (or click the toolbar icon again).
4. Remove unwanted pages, then click **Upload to Mealie** to send all captured
   pages together. The panel status shows the new recipe URL.

Settings are stored in Chrome's extension storage rather than embedded in a
bookmark, and the panel lets you review or remove captures before uploading.
Every imported recipe is tagged **import**, plus the original book name when it
can be detected from the reader page; the bookmarklet and CLI do the same.

---

## Option 3: CLI (`grimmealie`, recommended for bulk imports)

Uses Playwright to open a real browser. You navigate manually, the tool captures and uploads.

### Setup

```bash
cd grimmealie
uv sync
```

One-time Playwright browser install (already done):

```bash
uv run python -m playwright install chromium
```

### Usage

Start the interactive CLI (default command, no subcommand):

```bash
uv run grimmealie
```

On first run it prompts for and saves:
- Grimmory URL (default: `https://booklore.vandijke.xyz`)
- Mealie URL and Mealie API key
- Whether Grimmory login is required (and username/password if so)

After that it opens the browser and prompts for a **Book ID** (from the URL, e.g. `27944` in `/ebook-reader/book/27944`).

**Workflow inside the CLI:**

| You type | What happens |
|---|---|
| *(just press Enter)* | Captures the current browser viewport (then prompts for crop `f`/`t`/`b`/`l`/`r`) |
| `u` | Uploads all captured screenshots to Mealie |
| `r` | Removes the last capture |
| `q` | Quits to the book menu |

1. A browser opens to your book
2. Navigate to the first recipe page using the **browser** (click, swipe, use arrow keys)
3. Press **Enter** in the terminal to capture it
4. Flip to the next recipe page in the browser, press **Enter** again
5. Repeat for all pages of the recipe
6. Type **`u`** and press Enter — all pages are uploaded together
7. Navigate to the next recipe in the book, repeat

### Other CLI options

| Flag | Purpose |
|---|---|
| `--website URL` | Capture from any website URL instead of Grimmory |
| `--bulk-upload` | Upload existing screenshots in `screenshots/` (choose `all`, `1`, `1-3`, `1,3,5`) |
| `--no-preview` | Disable terminal image previews after capture |
| `--debug`, `-d` | Enable debug logging |

---

## Requirements

| | Bookmarklet | CLI |
|---|---|---|
| Browser | Chrome/Firefox/Edge (any modern) | Chromium (installed by Playwright) |
| Dependencies | None | Python 3.10+, uv |
| Mealie | API key, OpenAI enabled | API key, OpenAI enabled |
| Installation | Open one HTML file | `uv sync` |

### Mealie prerequisites

Mealie must have:
- `OPENAI_ENABLED=true` in its config
- `OPENAI_ENABLE_IMAGE_SERVICES=true` in its config
- A valid OpenAI API key configured

The endpoint used: `POST /api/recipes/create/image`

---

## Architecture

```
Grimmory reader ──► Screenshot ──► Mealie API ──► OpenAI ──► Recipe saved
                                  POST /api/recipes/create/image
                                  (multipart, one or more images)
```

- **Bookmarklet**: uses `navigator.mediaDevices.getDisplayMedia()` — captures pixels, no CSP issues
- **CLI**: uses Playwright `page.screenshot()` — renders the Angular SPA in a headful browser
