import { registerHooks } from "node:module";

export const app = { rootGraph: null };
export const api = new EventTarget();
api.fetchApi = (...args) => fetch("/proxy/8188/api" + args[0], ...args.slice(1));
api.fileURL = (path) => "/proxy/8188" + path;

const self = import.meta.url;
registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "../../scripts/app.js" || specifier === "../../scripts/api.js") {
            return { url: self, shortCircuit: true };
        }
        return nextResolve(specifier, context);
    },
});
