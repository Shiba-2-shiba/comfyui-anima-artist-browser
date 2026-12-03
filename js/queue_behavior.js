import { api } from "../../scripts/api.js";
import { isRootNodeAlive, rootNodes } from "./comfy_host.js";
import { Data } from "./data.js";
import { AutoCycle } from "./autocycle.js";
import { logWarn } from "./logger.js";
import { getNodeSlotState, replaceArtistSlots } from "./utils.js";
import {
    loadFavoriteTagSet,
    queueModeNeedsFavoriteTags,
    readAutoQueue,
    readPinFavorites,
    readQueueMode,
    resolveQueueAdvance,
} from "./queue_settings.js";

let installed = false;
let config = {};
const pending = new Map();
let advances = Promise.resolve();
const MAX_PENDING = 64;

function canAdvance(node) {
    return (config.isNodeAlive || isRootNodeAlive)(node)
        && !AutoCycle.isActiveFor(node)
        && !readAutoQueue(node)
        && readQueueMode(node) !== "fixed";
}

export async function advanceNodeAfterQueue(node, options = {}) {
    const { isNodeAlive = isRootNodeAlive, refreshNodeCanvas } = options;
    if (!node || !isNodeAlive(node)) return false;

    const mode = readQueueMode(node);
    if (mode === "fixed") return false;
    const pinFavorites = readPinFavorites(node);
    const before = getNodeSlotState(node);
    const [artists, favoriteTags] = await Promise.all([
        Data.all(),
        queueModeNeedsFavoriteTags(mode, pinFavorites) ? loadFavoriteTagSet() : new Set(),
    ]);
    if (!artists.length || !isNodeAlive(node)) return false;
    const current = getNodeSlotState(node);
    if (mode !== readQueueMode(node) || pinFavorites !== readPinFavorites(node)
        || before.currentSlot !== current.currentSlot
        || before.tags.some((tag, index) => tag !== current.tags[index])) return false;

    const { nextState, changes } = resolveQueueAdvance({
        state: current, artists, mode, pinFavorites, favoriteTags,
    });
    if (!changes.length) return false;

    replaceArtistSlots(node, nextState.tags, nextState.currentSlot);
    refreshNodeCanvas?.(node);
    return true;
}

export function ensureQueuePromptHook(options = {}) {
    config = { ...config, ...options };
    if (installed) return;
    installed = true;

    // queuePrompt() can return false for a still-pending request, or return
    // after a failed request. The paired frontend events identify acceptance.
    api.addEventListener("promptQueueing", ({ detail }) => {
        if (!Number.isInteger(detail?.requestId)) return;
        const nodes = rootNodes().filter(node => config.isAnimaNode?.(node) && canAdvance(node));
        if (!nodes.length) return;
        if (pending.size >= MAX_PENDING) pending.delete(pending.keys().next().value);
        pending.set(detail.requestId, nodes);
    });
    api.addEventListener("promptQueued", ({ detail }) => {
        const nodes = pending.get(detail?.requestId);
        if (!nodes || !(detail.batchCount > 0)) return;
        pending.delete(detail.requestId);
        advances = advances.then(() => Promise.all(nodes.map(async node => {
            try {
                await advanceNodeAfterQueue(node, { ...config, isNodeAlive: canAdvance });
            } catch (error) {
                logWarn("Failed to advance node after queue submission", error);
            }
        })));
    });
    api.addEventListener("graphCleared", () => pending.clear());
}
