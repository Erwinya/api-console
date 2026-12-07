/**
 * Pure helpers for API Console request building, validation, and history.
 * Works in the browser (window.ApiConsoleHelpers) and in Node (module.exports).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (typeof root === "object" && root !== null) {
    root.ApiConsoleHelpers = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const HISTORY_KEY = "api-console-history";
  const HISTORY_MAX = 12;

  function parseHeaders(text) {
    const headers = {};
    for (const raw of String(text || "").split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      const idx = line.indexOf(":");
      if (idx <= 0) throw new Error(`Invalid header line: ${line}`);
      const name = line.slice(0, idx).trim();
      const value = line.slice(idx + 1).trim();
      if (!name) throw new Error(`Invalid header line: ${line}`);
      headers[name] = value;
    }
    return headers;
  }

  function formatBody(contentType, text) {
    if (!text) return "(empty body)";
    if ((contentType || "").includes("application/json")) {
      try {
        return JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        return text;
      }
    }
    return text;
  }

  function normalizeRequestUrl(raw) {
    const url = String(raw || "").trim();
    if (!url) {
      return { ok: false, error: "URL is required." };
    }
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return { ok: false, error: "URL must be absolute (include https://)." };
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, error: "URL must use http or https." };
    }
    return { ok: true, url: parsed.href };
  }

  function buildFetchInit(method, headers, bodyText, signal) {
    const init = { method, headers: { ...headers }, signal };
    const upper = String(method || "GET").toUpperCase();
    if (upper !== "GET" && upper !== "HEAD" && String(bodyText || "").trim()) {
      init.body = bodyText;
      const hasContentType = Object.keys(init.headers).some(
        (k) => k.toLowerCase() === "content-type",
      );
      if (!hasContentType) {
        init.headers["Content-Type"] = "application/json";
      }
    }
    return init;
  }

  function isAbortError(err) {
    return Boolean(err && (err.name === "AbortError" || err.code === 20));
  }

  function createHistoryStore(options) {
    const storage = options && options.storage;
    const key = (options && options.key) || HISTORY_KEY;
    const max = (options && options.max) || HISTORY_MAX;

    function load() {
      if (!storage) return [];
      try {
        const raw = storage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }

    function save(entries) {
      if (!storage) return;
      try {
        storage.setItem(key, JSON.stringify(entries.slice(0, max)));
      } catch {
        // Ignore quota / private-mode failures.
      }
    }

    function push(entry) {
      if (!entry || !entry.url) return load();
      const nextEntry = {
        method: String(entry.method || "GET").toUpperCase(),
        url: String(entry.url),
        headersText: String(entry.headersText || ""),
        bodyText: String(entry.bodyText || ""),
        at: entry.at || Date.now(),
      };
      const prev = load().filter(
        (item) =>
          !(
            item.method === nextEntry.method &&
            item.url === nextEntry.url &&
            item.headersText === nextEntry.headersText &&
            item.bodyText === nextEntry.bodyText
          ),
      );
      const next = [nextEntry, ...prev].slice(0, max);
      save(next);
      return next;
    }

    function clear() {
      if (!storage) return;
      try {
        storage.removeItem(key);
      } catch {
        // Ignore storage failures.
      }
    }

    return { load, push, clear, key, max };
  }

  return {
    HISTORY_KEY,
    HISTORY_MAX,
    parseHeaders,
    formatBody,
    normalizeRequestUrl,
    buildFetchInit,
    isAbortError,
    createHistoryStore,
  };
});
