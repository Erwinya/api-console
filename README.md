# api-console

Browser HTTP console: method, URL, headers, body, timed response viewer, abort support, and recent request history.

Uses the Fetch API only (no backend, no framework).

## Usage

Open `index.html` in a browser (or serve the folder with any static file server).

```bash
python -m http.server 8080
# then open http://127.0.0.1:8080/
```

Windows PowerShell:

```powershell
python -m http.server 8080
# then open http://127.0.0.1:8080/
```

1. Pick method and URL (default: `https://httpbingo.org/get`)
2. Optional headers — one per line: `Name: Value`
3. Optional JSON body for POST/PUT/PATCH/DELETE
4. **Send** — response status, timing, headers, and body appear on the right (or press `Ctrl+Enter` / `Cmd+Enter`)
5. **Abort** cancels an in-flight request (or press `Escape` while a request is running). Starting a new request also aborts the previous one.
6. **Recent** restores a prior method/URL/headers/body from local history (Clear removes it)
7. **Dark / Light** toggles the UI theme (preference is saved in the browser)
8. **Copy** copies the latest response (headers + body) to the clipboard

URL input must be an absolute `http://` or `https://` address. Invalid header lines are rejected before the request is sent.

If the response panel stays empty, check the URL, CORS errors in the browser console, and whether the target API is reachable.

Cross-origin calls depend on the target API's CORS policy.

## Development

Shared request helpers live in `js/request-helpers.js` and are covered by Node's built-in test runner:

```bash
node --check js/request-helpers.js
node --check js/app.js
node --test test/*.test.js
```

## CI

GitHub Actions runs syntax checks on the JS sources, `node --test` for the helper suite, and verifies required static files on every push and pull request.

## License

MIT
