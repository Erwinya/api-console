const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  parseHeaders,
  formatBody,
  normalizeRequestUrl,
  buildFetchInit,
  isAbortError,
  createHistoryStore,
} = require("../js/request-helpers.js");

describe("parseHeaders", () => {
  it("parses name/value lines and skips blanks", () => {
    assert.deepEqual(
      parseHeaders("Accept: application/json\n\nX-Test: 1"),
      { Accept: "application/json", "X-Test": "1" },
    );
  });

  it("rejects malformed header lines", () => {
    assert.throws(() => parseHeaders(": no-name"), /Invalid header line/);
    assert.throws(() => parseHeaders("NoColon"), /Invalid header line/);
  });
});

describe("formatBody", () => {
  it("pretty-prints JSON responses", () => {
    assert.equal(
      formatBody("application/json; charset=utf-8", '{"a":1}'),
      '{\n  "a": 1\n}',
    );
  });

  it("returns empty-body placeholder and raw text fallbacks", () => {
    assert.equal(formatBody("text/plain", ""), "(empty body)");
    assert.equal(formatBody("application/json", "{bad"), "{bad");
    assert.equal(formatBody("text/plain", "hello"), "hello");
  });
});

describe("normalizeRequestUrl", () => {
  it("accepts absolute http(s) URLs and trims whitespace", () => {
    const ok = normalizeRequestUrl("  https://example.com/path  ");
    assert.equal(ok.ok, true);
    assert.equal(ok.url, "https://example.com/path");
  });

  it("rejects empty, relative, and non-http schemes", () => {
    assert.equal(normalizeRequestUrl("").ok, false);
    assert.equal(normalizeRequestUrl("/relative").ok, false);
    assert.equal(normalizeRequestUrl("ftp://example.com").ok, false);
    assert.match(normalizeRequestUrl("ftp://example.com").error, /http or https/);
  });
});

describe("buildFetchInit", () => {
  it("omits body for GET and attaches signal", () => {
    const signal = { aborted: false };
    const init = buildFetchInit("GET", { Accept: "application/json" }, '{"a":1}', signal);
    assert.equal(init.method, "GET");
    assert.equal(init.signal, signal);
    assert.equal(init.body, undefined);
    assert.equal(init.headers.Accept, "application/json");
  });

  it("adds JSON content-type for POST bodies when missing", () => {
    const init = buildFetchInit("POST", {}, '{"a":1}', null);
    assert.equal(init.body, '{"a":1}');
    assert.equal(init.headers["Content-Type"], "application/json");
  });

  it("preserves an existing content-type header", () => {
    const init = buildFetchInit(
      "PUT",
      { "content-type": "text/plain" },
      "raw",
      null,
    );
    assert.equal(init.headers["content-type"], "text/plain");
    assert.equal(init.headers["Content-Type"], undefined);
  });
});

describe("isAbortError", () => {
  it("detects AbortError by name or DOMException code", () => {
    assert.equal(isAbortError({ name: "AbortError" }), true);
    assert.equal(isAbortError({ code: 20 }), true);
    assert.equal(isAbortError({ name: "TypeError" }), false);
    assert.equal(isAbortError(null), false);
  });
});

describe("createHistoryStore", () => {
  function memoryStorage() {
    const map = new Map();
    return {
      getItem(key) {
        return map.has(key) ? map.get(key) : null;
      },
      setItem(key, value) {
        map.set(key, String(value));
      },
      removeItem(key) {
        map.delete(key);
      },
    };
  }

  it("dedupes identical requests and keeps newest first", () => {
    const store = createHistoryStore({ storage: memoryStorage(), max: 3 });
    store.push({ method: "get", url: "https://a.test", headersText: "", bodyText: "" });
    store.push({ method: "POST", url: "https://b.test", headersText: "A: 1", bodyText: "{}" });
    store.push({ method: "GET", url: "https://a.test", headersText: "", bodyText: "" });
    const entries = store.load();
    assert.equal(entries.length, 2);
    assert.equal(entries[0].method, "GET");
    assert.equal(entries[0].url, "https://a.test");
    assert.equal(entries[1].url, "https://b.test");
  });

  it("respects max length and clear()", () => {
    const store = createHistoryStore({ storage: memoryStorage(), max: 2 });
    store.push({ method: "GET", url: "https://1.test" });
    store.push({ method: "GET", url: "https://2.test" });
    store.push({ method: "GET", url: "https://3.test" });
    assert.deepEqual(
      store.load().map((e) => e.url),
      ["https://3.test", "https://2.test"],
    );
    store.clear();
    assert.deepEqual(store.load(), []);
  });

  it("tolerates missing or broken storage", () => {
    const store = createHistoryStore({ storage: null });
    assert.deepEqual(store.load(), []);
    const pushed = store.push({ method: "GET", url: "https://x.test" });
    assert.equal(pushed.length, 1);
    assert.equal(pushed[0].url, "https://x.test");
    assert.deepEqual(store.load(), []);

    const bad = {
      getItem() {
        throw new Error("denied");
      },
      setItem() {
        throw new Error("denied");
      },
      removeItem() {
        throw new Error("denied");
      },
    };
    const resilient = createHistoryStore({ storage: bad });
    assert.deepEqual(resilient.load(), []);
    resilient.clear();
  });
});
