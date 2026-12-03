import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

export function rootGraph() {
    return app.rootGraph ?? app.graph;
}

export function rootNodes() {
    const graph = rootGraph();
    return graph?.nodes ?? graph?._nodes ?? [];
}

export function isRootNodeAlive(node) {
    if (!node) return false;
    const graph = rootGraph();
    return typeof graph?.getNodeById === "function"
        ? graph.getNodeById(node.id) === node
        : rootNodes().includes(node);
}

export function fetchComfyApi(route, options) {
    return api.fetchApi(route, options);
}

export function localAssetUrl(route) {
    return api.fileURL(route);
}

export function isNodeAttached(node) {
    if (isRootNodeAlive(node)) return true;
    const graph = node?.graph;
    return !!graph && rootGraph()?.subgraphs?.get?.(graph.id) === graph
        && graph.getNodeById?.(node.id) === node;
}
