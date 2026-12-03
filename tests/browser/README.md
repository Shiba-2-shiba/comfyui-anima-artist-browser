# Compatibility smoke test

Use a disposable ComfyUI checkout and user directory, not your daily ComfyUI.
Install the repository as a custom node and link/copy `mock_output.py` into
that checkout's `custom_nodes` directory. Start ComfyUI in CPU mode
(`--cpu --port 18766 --disable-auto-launch`); no models or GPU are required.
In a separate Python environment install Playwright and Chromium
(`pip install playwright`; `python -m playwright install chromium`).

From this repository root:

```sh
python -m unittest discover -s tests
node --test tests/js/*.test.mjs  # Node.js 24
python tests/browser/smoke.py http://127.0.0.1:18766/
python tests/browser/smoke.py http://127.0.0.1:18766/ --modern
```

For the proxy test, create any small test WebP at
`js/images/1/87540.webp` in the disposable extension (the first artist in
the bundled main snapshot), and confirm that the disposable favorites file
does not already contain that artist. Run the loopback proxy with
`python tests/browser/prefix_proxy.py` (requires aiohttp). Then run:

```sh
python tests/browser/smoke.py http://127.0.0.1:18767/proxy/8188/ --modern
```

The tests change the selected frontend renderer in the disposable server's
settings. The proxy test adds and removes one test favorite. Neither test
downloads artwork or updates the artist dataset. The proxy is only a local
test fixture, not a deployment configuration.
