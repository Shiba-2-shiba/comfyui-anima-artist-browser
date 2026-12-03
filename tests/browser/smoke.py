"""Run against a real, isolated ComfyUI server. See tests/browser/README.md."""
import argparse
import re
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("url")
parser.add_argument("--chromium")
parser.add_argument("--modern", action="store_true")
parser.add_argument("--diagnose", action="store_true", help="print baseline evidence before asserting")
args = parser.parse_args()
url = args.url.rstrip("/") + "/"
prefix = urlsplit(url).path
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=args.chromium, args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: requests.append(urlsplit(request.url).path))
    assert page.request.post(
        url + "api/settings", data={"Comfy.VueNodes.Enabled": args.modern}
    ).ok
    page.add_init_script("localStorage.setItem('anima_online', 'false')")
    page.goto(url)
    page.wait_for_function("""() => !!window.comfyAPI?.app?.app?.rootGraph?.nodes?.length
        && !!window.LiteGraph?.registered_node_types?.AnimaArtistBrowser""", timeout=30000)
    assert "AnimaArtistBrowser" in page.request.get(url+"api/object_info/AnimaArtistBrowser").json()
    page.evaluate("""() => {
      const app = window.comfyAPI.app.app;
      const node = window.LiteGraph.createNode('AnimaArtistBrowser');
      app.rootGraph.clear();
      node.pos = [280, 280];
      app.rootGraph.add(node);
      window.audit = {app, id: node.id};
    }""")
    if args.modern:
        page.get_by_role("button", name="Artist Browser", exact=True).click()
    else:
        page.evaluate("""() => audit.app.rootGraph.getNodeById(audit.id).widgets
          .find(w => w.name === 'Artist Browser').callback()""")
    card = page.locator(".anima-card").first
    try:
        expect(card).to_be_visible(timeout=10000)
    finally:
        print("Artist requests:", [p for p in requests if "/anima/" in p])
    card.hover()
    if prefix != "/":
        image = card.locator("img")
        expect(image).to_have_attribute("src", re.compile("^" + prefix + "anima/images/"))
        page.wait_for_function("""() => Array.from(document.images).some(img =>
            img.src.includes('/anima/images/1/87540.webp') && img.naturalWidth > 0)""")
        favorite = card.get_by_role("button", name="Favorite", exact=True)
        with page.expect_response(lambda response: response.url.endswith("/api/anima/favorites")
                                  and response.request.method == "POST") as write:
            favorite.click(force=True)
        assert write.value.ok, write.value.status
        with page.expect_response(lambda response: response.url.endswith("/api/anima/favorites")
                                  and response.request.method == "POST") as remove:
            card.get_by_role("button", name="Unfavorite", exact=True).click(force=True)
        assert remove.value.ok, remove.value.status
    card.locator("button[data-slot-index='1']").click(force=True)
    page.wait_for_function("""() => audit.app.rootGraph.getNodeById(audit.id).widgets
        .find(w => w.name === 'artist_2').value.startsWith('@')""")
    page.get_by_title("Close", exact=True).last.click(timeout=5000)
    restored = page.evaluate("""async () => {
      const {app, id} = audit;
      const get = () => app.rootGraph.getNodeById(id);
      const artist = () => get().widgets.find(w => w.name === 'artist_2').value;
      get().widgets.find(w => w.name === 'weight_2').value = 1.5;
      get().widgets.find(w => w.name === 'output_format').value = 'Mixer newline';
      const original = artist();
      const graph = app.rootGraph.serialize();
      // Document the historical positional layout, including UI controls.
      const saved = graph.nodes.find(n => n.type === 'AnimaArtistBrowser');
      const expected = ['Mixer newline', 1, 1.5, 1, null, 'Fixed', 'Off',
        null, 'Off', null, '', original, ''];
      if (JSON.stringify(saved.widgets_values) !== JSON.stringify(expected)) {
        throw new Error('Legacy widget order changed: ' + JSON.stringify(saved.widgets_values));
      }
      saved.widgets_values = expected;
      delete saved.widgets_values_named;
      await app.loadGraphData(graph);
      const inputs = (await app.graphToPrompt()).output[id].inputs;
      return {original, restored: artist(), inputs};
    }""")
    assert restored["restored"] == restored["original"]
    assert restored["inputs"]["artist_2"] == restored["original"]
    assert restored["inputs"]["weight_2"] == 1.5
    assert restored["inputs"]["output_format"] == "Mixer newline"

    result = page.evaluate("""async () => {
      const {app, id} = audit;
      const node = app.rootGraph.getNodeById(id);
      const artist = () => node.widgets.find(w => w.name === 'artist_2').value;
      node.widgets.find(w => w.name === 'After Queue').callback('Next Artist');
      const before = artist();
      const queued = await app.queuePrompt(0, 1);  // No output node: backend rejects.
      return {queued, before, after: artist()};
    }""")
    print("Rejected Queue:", result)
    if args.diagnose:
        print("Visible slot summary:", page.locator(".anima-node-slot-summary:visible").count())
    assert result["queued"] is False and result["after"] == result["before"]

    expect(page.locator(".anima-node-slot-summary:visible")).to_contain_text(restored["original"])
    accepted = page.evaluate("""async () => {
      const {app, id} = audit;
      const artist = app.rootGraph.getNodeById(id);
      const output = window.LiteGraph.createNode('ArtistBrowserTestOutput');
      app.rootGraph.add(output);
      artist.connect(0, output, 0);
      const before = artist.widgets.find(w => w.name === 'artist_2').value;
      const queued = await app.queuePrompt(0, 1);
      return {before, queued};
    }""")
    assert accepted["queued"] is True, accepted
    page.wait_for_function("""before => audit.app.rootGraph.getNodeById(audit.id).widgets
      .find(w => w.name === 'artist_2').value !== before""", arg=accepted["before"])
    print("Accepted Queue advanced the artist")
    if prefix != "/":
        assert any(path.startswith(prefix + "anima/images/") for path in requests), requests
        assert not any(path.startswith(("/anima/", "/api/anima/")) for path in requests)
    assert not errors, errors
    print("PASS", "Nodes 2.0" if args.modern else "Classic", prefix)
