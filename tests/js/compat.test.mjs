import assert from "node:assert/strict";
import test from "node:test";
import { api, app } from "./host.mjs";
const { Data } = await import("../../js/data.js");
const { thumbUrl } = await import("../../js/utils.js");
const { ensureQueuePromptHook } = await import("../../js/queue_behavior.js");
const { loadFavoriteTagSet } = await import("../../js/queue_settings.js");

globalThis.localStorage = {
    getItem: () => null,
    setItem() {},
    removeItem() {},
};
const calls = [];
globalThis.fetch = async (url) => {
    calls.push(url);
    if (url.endsWith("/anima/artists")) {
        return Response.json([{tag: "first"}, {tag: "second"}]);
    }
    return Response.json({items: [{kind: "style", tag: "first"}]});
};

test("artist list, favorites and local preview use the ComfyUI mount prefix", async () => {
    const list = await Data.all();
    assert.equal(list[0].tag, "first");
    assert.deepEqual(await loadFavoriteTagSet(), new Set(["first"]));
    assert.deepEqual(calls, ["/proxy/8188/api/anima/artists", "/proxy/8188/api/anima/favorites"]);
    assert.equal(thumbUrl({id: "44", p: 2}), "/proxy/8188/anima/images/2/44.webp");
    assert.equal(thumbUrl({id: "44"}, true), "/proxy/8188/anima/images/custom/44.webp");
});

function node() {
    return {
        id: 1,
        type: "AnimaArtistBrowser",
        properties: {},
        widgets: [
            { name: "After Queue", value: "Next Artist" },
            { name: "artist_1", value: "@first" },
            { name: "artist_2", value: "" },
            { name: "artist_3", value: "" },
        ],
    };
}

function emit(type, requestId) {
    api.dispatchEvent(new CustomEvent(type, { detail: { requestId, batchCount: 1 } }));
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test("only accepted submissions advance, once; deleted nodes stay unchanged", async () => {
    const n = node();
    app.rootGraph = { nodes: [n], getNodeById: id => app.rootGraph.nodes.find(x => x.id === id) };
    app.graph = { _nodes: [n] };
    app.queuePrompt = async () => false;
    ensureQueuePromptHook({ isAnimaNode: x => x.type === "AnimaArtistBrowser" });
    emit("promptQueueing", 11);
    assert.equal(await app.queuePrompt(), false);
    await settle();
    assert.equal(n.widgets[1].value, "@first", "rejected queue must not advance");

    emit("promptQueueing", 12);
    emit("promptQueued", 12);
    emit("promptQueued", 12);
    await settle();
    assert.equal(n.widgets[1].value, "@second", "accepted queue advances once");

    n.widgets[1].value = "@first";
    emit("promptQueueing", 13);
    app.rootGraph.nodes = [node()];
    emit("promptQueued", 13);
    await settle();
    assert.equal(n.widgets[1].value, "@first");
    assert.equal(app.rootGraph.nodes[0].widgets[1].value, "@first");
});

test("stopping a loop while favorites load prevents a late advance or submission", async () => {
    const { AutoCycle } = await import("../../js/autocycle.js");
    globalThis.document = { getElementById: () => null };
    const n = node();
    n.widgets.push({name: "Auto Queue", value: "On"}, {name: "Pin Favorites", value: "On"});
    app.rootGraph.nodes = [n];
    app.graph._nodes = [n];
    let submitted = 0;
    app.queuePrompt = async () => { submitted++; return true; };
    let resolveFetch;
    globalThis.fetch = () => new Promise(resolve => { resolveFetch = resolve; });
    AutoCycle.toggle(n);
    await settle();
    assert.ok(resolveFetch, "favorites request began");
    AutoCycle.stop();
    resolveFetch(Response.json({items: []}));
    await settle();
    assert.equal(submitted, 0);
    assert.equal(n.widgets[1].value, "@first");
});

test("a rejected automatic queue restores the slots and stops the loop", async () => {
    const { AutoCycle } = await import("../../js/autocycle.js");
    const n = node();
    n.widgets.push({name: "Auto Queue", value: "On"});
    app.rootGraph.nodes = [n];
    app.graph._nodes = [n];
    let queuedArtist;
    app.queuePrompt = async () => { queuedArtist = n.widgets[1].value; return false; };
    AutoCycle.toggle(n);
    await settle();
    assert.equal(queuedArtist, "@second");
    assert.equal(n.widgets[1].value, "@first");
    assert.equal(AutoCycle.running, false);
    AutoCycle.stop();
});
