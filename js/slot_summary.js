// ComfyUI renders DOM widgets in both Classic and Nodes 2.0.
export function refreshSlotSummary(node) {
    const summary = node.widgets?.find(widget => widget?.name === "_tag_display")?.element;
    if (!summary) return;
    Array.from(summary.children).forEach((row, index) => {
        const tag = node._currentTags?.[index]?.replace(/_/g, " ");
        const label = tag ? `@${tag}` : "(empty)";
        const value = row.lastElementChild;
        if (value.textContent !== label) value.textContent = label;
        row.classList.toggle("active", index === node._currentSlot);
    });
}
