import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import { isNodeAttached, isRootNodeAlive } from "./comfy_host.js";
import { Data } from "./data.js";
import { logWarn } from "./logger.js";
import { applyStyle, getNodeSlotState, replaceArtistSlots, setCurrentArtistSlot } from "./utils.js";
import {
    loadFavoriteTagSet,
    queueModeNeedsFavoriteTags,
    readAutoQueue,
    readPinFavorites,
    readQueueMode,
    resolveQueueAdvance,
} from "./queue_settings.js";

function cycleBtn() {
    return document.getElementById("anima-cycle-btn");
}

function cycleStatus() {
    return document.getElementById("anima-cycle-status");
}

export const AutoCycle = (() => {
    let _running = false;
    let _handler = null;
    let _node = null;
    let _count = 0;
    let _queueWasActive = false;
    let _generation = 0;
    let _advancing = false;
    let _advanceWhenReady = false;
    const _listeners = new Set();

    function _notify(event, payload = {}) {
        for (const listener of _listeners) {
            try {
                listener({ event, running: _running, node: _node, count: _count, ...payload });
            } catch (error) {
                logWarn("AutoCycle listener raised an error", error);
            }
        }
    }

    function _setStatus(text, active = false) {
        const status = cycleStatus();
        if (!status) return;
        status.textContent = text;
        status.classList.toggle("active", !!active);
    }

    function _modeLabel(mode) {
        if (mode === "fixed") return "Fixed";
        if (mode === "next_artist") return "Next Artist";
        if (mode === "random_artist") return "Random Artist";
        if (mode === "favorite_random") return "Favorite Random";
        return "Fixed";
    }

    function sameSelection(left, right) {
        return left.currentSlot === right.currentSlot
            && left.tags.every((tag, index) => tag === right.tags[index]);
    }

    async function _advance() {
        if (!_running || !_node) return;
        if (_advancing) {
            _advanceWhenReady = true;
            return;
        }
        const node = _node;
        const generation = _generation;
        const currentRun = () => _running && _generation === generation;
        if (!isRootNodeAlive(node)) {
            stop();
            return;
        }
        _advancing = true;
        let changedState = null;
        let previousState = null;
        try {
            const mode = readQueueMode(node);
            const autoQueue = readAutoQueue(node);
            let update = { primaryArtist: null, changedArtists: [], changes: [] };
            if (mode !== "fixed") {
                const pinFavorites = readPinFavorites(node);
                const [artists, favoriteTags] = await Promise.all([
                    Data.all(),
                    queueModeNeedsFavoriteTags(mode, pinFavorites) ? loadFavoriteTagSet() : new Set(),
                ]);
                if (!currentRun()) return;
                if (!isRootNodeAlive(node)) { stop(); return; }
                if (mode !== readQueueMode(node) || autoQueue !== readAutoQueue(node)
                    || pinFavorites !== readPinFavorites(node)) return;
                previousState = getNodeSlotState(node);
                update = resolveQueueAdvance({ state: previousState, artists, mode, pinFavorites, favoriteTags });
                if (!update.changes.length) {
                    stop();
                    _setStatus(artists.length ? "no eligible slots to advance" : "no artists available");
                    return;
                }
                changedState = replaceArtistSlots(node, update.nextState.tags, update.nextState.currentSlot);
            }

            if (autoQueue) {
                if (await app.queuePrompt(0, 1) === false) throw new Error("Queue rejected");
                if (!currentRun()) return;
            }
            _count += 1;
            const { primaryArtist, changedArtists, changes } = update;
            const slots = changes.map(entry => `S${entry.slotIndex + 1}`).join(", ") || "fixed artists";
            _setStatus(autoQueue ? `queued #${_count} ${slots}` : `${slots} ready - queue manually`, true);
            _notify("applied", { artist: primaryArtist, artists: changedArtists, changes, mode, autoQueue });
        } catch (error) {
            if (!currentRun()) return;
            if (changedState && isRootNodeAlive(node)
                && sameSelection(changedState, getNodeSlotState(node))) {
                replaceArtistSlots(node, previousState.tags, previousState.currentSlot);
            }
            logWarn("AutoCycle could not queue", error);
            stop();
            _setStatus("Queue failed; loop stopped");
        } finally {
            if (_generation === generation) {
                _advancing = false;
                if (_advanceWhenReady) {
                    _advanceWhenReady = false;
                    void _advance();
                }
            }
        }
    }

    function start(node) {
        if (_running) return true;
        if (!node) {
            _setStatus("open from a node first", false);
            _notify("missing-node");
            return false;
        }
        const mode = readQueueMode(node);

        _running = true;
        _node = node;
        _count = 0;
        _queueWasActive = false;

        if (!_handler) {
            _handler = (e) => {
                if (!_running || !_node) return;
                const queueRemaining = Number(e.detail?.exec_info?.queue_remaining);
                if (Number.isFinite(queueRemaining) && queueRemaining > 0) {
                    _queueWasActive = true;
                    return;
                }
                if (queueRemaining === 0 && _queueWasActive) {
                    _queueWasActive = false;
                    _setStatus(readQueueMode(_node) === "fixed" ? "queue finished, requeueing fixed artists..." : "queue finished, applying next artists...", true);
                    _notify("queue-empty", { mode: readQueueMode(_node), autoQueue: readAutoQueue(_node) });
                    _advance();
                }
            };
            api.addEventListener("status", _handler);
        }

        const btn = cycleBtn();
        if (btn) {
            btn.classList.add("running");
            btn.querySelector(".btn-icon").innerHTML = "&#9646;&#9646;";
            btn.querySelector(".btn-lbl").textContent = "Stop";
        }

        const autoQueue = readAutoQueue(node);
        if (autoQueue) {
            _setStatus(`starting ${_modeLabel(mode)}...`, true);
            _notify("start", { mode, autoQueue });
            _advance();
        } else {
            _setStatus(`${_modeLabel(mode)} armed - queue manually`, true);
            _notify("start", { mode, autoQueue });
        }
        return true;
    }

    function stop() {
        if (!_running) return;
        _running = false;
        _generation += 1;
        _advancing = false;
        _advanceWhenReady = false;
        if (_handler) {
            api.removeEventListener("status", _handler);
            _handler = null;
        }
        const btn = cycleBtn();
        if (btn) {
            btn.classList.remove("running");
            btn.querySelector(".btn-icon").innerHTML = "&#9654;";
            btn.querySelector(".btn-lbl").textContent = "Play";
        }
        _setStatus(`stopped after ${_count}`, false);
        _notify("stop");
    }

    function toggle(node) {
        _running ? stop() : start(node);
        return _running;
    }

    async function inject(node, artist, options = {}) {
        if (!isNodeAttached(node)) return { ok: false, error: "This artist node is no longer active." };
        if (Number.isInteger(options?.slotIndex)) {
            setCurrentArtistSlot(node, options.slotIndex);
        }

        const result = applyStyle(node, artist, options);
        if (!result?.ok) {
            return result;
        }

        const autoQueue = readAutoQueue(node);
        _notify("applied", { artist, node, manual: true, autoQueue });

        if (autoQueue) {
            if ((app.ui?.lastQueueSize || 0) !== 0) return result;
            try {
                if (await app.queuePrompt(0, 1) === false) throw new Error("Queue rejected");
                _setStatus(`queued manual @${String(artist?.tag || "").replace(/_/g, " ")}`, true);
            } catch (error) {
                logWarn("Auto Queue could not submit the selected artist", error);
                _setStatus("Queue failed; selected artist kept");
            }
            return result;
        }

        _setStatus(`manual @${String(artist?.tag || "").replace(/_/g, " ")} ready`, true);
        return result;
    }

    function subscribe(listener) {
        if (typeof listener !== "function") return () => { };
        _listeners.add(listener);
        return () => {
            _listeners.delete(listener);
        };
    }

    function isActiveFor(node) {
        return _running && !!node && node === _node;
    }

    return { toggle, stop, inject, subscribe, isActiveFor, get running() { return _running; } };
})();
