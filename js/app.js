const {
  parseHeaders,
  formatBody,
  normalizeRequestUrl,
  buildFetchInit,
  isAbortError,
  createHistoryStore,
} = window.ApiConsoleHelpers;

const THEME_KEY = "api-console-theme";
const themeToggle = document.getElementById("theme-toggle");

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
  if (themeToggle) {
    themeToggle.textContent = theme === "dark" ? "Light" : "Dark";
    themeToggle.setAttribute(
      "aria-label",
      theme === "dark" ? "Switch to light theme" : "Switch to dark theme",
    );
  }
}

const savedTheme = localStorage.getItem(THEME_KEY);
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
applyTheme(savedTheme || (prefersDark ? "dark" : "light"));

themeToggle?.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next);
});

const form = document.getElementById("request-form");
const meta = document.getElementById("meta");
const responseEl = document.getElementById("response");
const abortBtn = document.getElementById("abort-btn");
const copyBtn = document.getElementById("copy-btn");
const historyList = document.getElementById("history-list");
const clearHistoryBtn = document.getElementById("clear-history");
const methodEl = document.getElementById("method");
const urlEl = document.getElementById("url");
const headersEl = document.getElementById("headers");
const bodyEl = document.getElementById("body");

const historyStore = createHistoryStore({ storage: window.localStorage });
let controller = null;

function abortInFlight() {
  if (controller) {
    controller.abort();
    controller = null;
  }
}

function fillFormFromHistory(entry) {
  if (!entry) return;
  methodEl.value = entry.method || "GET";
  urlEl.value = entry.url || "";
  headersEl.value = entry.headersText || "";
  bodyEl.value = entry.bodyText || "";
}

function renderHistory() {
  if (!historyList) return;
  const entries = historyStore.load();
  historyList.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement("li");
    empty.className = "history-empty";
    empty.textContent = "No recent requests yet.";
    historyList.appendChild(empty);
    if (clearHistoryBtn) clearHistoryBtn.disabled = true;
    return;
  }
  if (clearHistoryBtn) clearHistoryBtn.disabled = false;
  for (const entry of entries) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "history-item";
    btn.title = entry.url;
    const methodSpan = document.createElement("span");
    methodSpan.className = "history-method";
    methodSpan.textContent = entry.method;
    const urlSpan = document.createElement("span");
    urlSpan.className = "history-url";
    urlSpan.textContent = entry.url;
    btn.append(methodSpan, document.createTextNode(" "), urlSpan);
    btn.addEventListener("click", () => fillFormFromHistory(entry));
    li.appendChild(btn);
    historyList.appendChild(li);
  }
}

abortBtn.addEventListener("click", () => {
  abortInFlight();
});

clearHistoryBtn?.addEventListener("click", () => {
  historyStore.clear();
  renderHistory();
});

copyBtn?.addEventListener("click", async () => {
  const text = responseEl.textContent || "";
  if (!text || text === "No response yet.") return;
  try {
    await navigator.clipboard.writeText(text);
    const previous = copyBtn.textContent;
    copyBtn.textContent = "Copied";
    setTimeout(() => {
      copyBtn.textContent = previous;
    }, 1200);
  } catch (err) {
    meta.textContent = `Copy failed: ${err.message || String(err)}`;
  }
});

// Ctrl/Cmd+Enter submits the request form from any field.
form.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    form.requestSubmit();
  }
});

// Escape aborts an in-flight request.
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && controller) {
    event.preventDefault();
    abortInFlight();
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const method = methodEl.value;
  const urlCheck = normalizeRequestUrl(urlEl.value);
  if (!urlCheck.ok) {
    meta.textContent = urlCheck.error;
    return;
  }
  const url = urlCheck.url;
  urlEl.value = url;
  const headersText = headersEl.value;
  const bodyText = bodyEl.value;

  let headers;
  try {
    headers = parseHeaders(headersText);
  } catch (err) {
    meta.textContent = err.message;
    return;
  }

  // Abort any previous in-flight request before starting a new one.
  abortInFlight();
  controller = new AbortController();
  abortBtn.disabled = false;
  if (copyBtn) copyBtn.disabled = true;
  meta.textContent = "Sending…";
  responseEl.textContent = "";

  const init = buildFetchInit(method, headers, bodyText, controller.signal);
  historyStore.push({ method, url, headersText, bodyText });
  renderHistory();

  const started = performance.now();
  try {
    const res = await fetch(url, init);
    const text = await res.text();
    const elapsed = Math.round(performance.now() - started);
    const headerDump = [...res.headers.entries()]
      .map(([k, v]) => `${k}: ${v}`)
      .join("\n");
    meta.textContent = `${res.status} ${res.statusText} · ${elapsed} ms`;
    responseEl.textContent = `${headerDump}\n\n${formatBody(res.headers.get("content-type"), text)}`;
    if (copyBtn) copyBtn.disabled = false;
  } catch (err) {
    const elapsed = Math.round(performance.now() - started);
    meta.textContent = isAbortError(err) ? `Aborted · ${elapsed} ms` : `Error · ${elapsed} ms`;
    responseEl.textContent = err.message || String(err);
    if (copyBtn) copyBtn.disabled = false;
  } finally {
    abortBtn.disabled = true;
    controller = null;
  }
});

renderHistory();
