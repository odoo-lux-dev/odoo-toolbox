import { t } from "@/utils/i18n-page";

import { FRAME_ATTRIBUTE, OVERLAY_ID } from "./highlight-overlay";
import { HIGHLIGHT_CLASSES } from "./highlighter";

const HIGHLIGHT_STYLE_ID = "x-odoo-technical-list-highlight-styles";
const HIGHLIGHT_PALETTE_STYLE_ID = "x-odoo-technical-list-highlight-palette";
const HIGHLIGHT_LABEL_STYLE_ID = "x-odoo-technical-list-highlight-label";

/**
 * Host page highlights. They live in the Odoo document (outside the shadow root), so
 * they can't read the theme tokens directly: `syncHighlightPalette()` copies the
 * active theme accent into the `--x-odoo-tl-*` variables below. The fallbacks only
 * apply before the palette is synced. The selected label is translated by
 * `setHighlightSelectedLabel()`.
 *
 * Card and hover highlights are dashed, the picked element is solid.
 */
const frame = `#${OVERLAY_ID} > [${FRAME_ATTRIBUTE}]`;
const selected = `#${OVERLAY_ID} > [${FRAME_ATTRIBUTE}="${HIGHLIGHT_CLASSES.selected}"]`;

// The z-index is above Odoo's dialogs and popovers, just below the sidebar (9999).
const highlightStyles = `
#${OVERLAY_ID} {
    position: fixed;
    inset: 0;
    z-index: 9998;
    pointer-events: none;
}
${frame} {
    position: absolute;
    box-sizing: border-box;
    border: 2px dashed var(--x-odoo-tl-accent, #017e84);
    border-radius: 8px;
    background: color-mix(in srgb, var(--x-odoo-tl-accent, #017e84) 12%, transparent);
}
${selected} {
    border-style: solid;
    background: color-mix(in srgb, var(--x-odoo-tl-accent, #017e84) 18%, transparent);
}
${selected}::after {
    content: var(--x-odoo-tl-selected-label, "✓");
    position: absolute;
    bottom: 100%;
    left: 0;
    background: var(--x-odoo-tl-accent, #017e84);
    color: var(--x-odoo-tl-accent-content, #ffffff);
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 500;
    white-space: nowrap;
}
`;

const upsertStyle = (id: string, css: string) => {
  let style = document.getElementById(id);
  if (!style) {
    style = document.createElement("style");
    style.id = id;
    document.head.appendChild(style);
  }
  style.textContent = css;
};

/**
 * Copies the accent of the theme applied on `themedElement` (must be connected) to the
 * host page, so that host highlights follow the active UI theme.
 */
export const syncHighlightPalette = (themedElement: HTMLElement) => {
  const computed = getComputedStyle(themedElement);
  const accent = computed.getPropertyValue("--color-accent").trim();
  const accentContent = computed.getPropertyValue("--color-accent-content").trim();
  if (!accent) return;
  upsertStyle(
    HIGHLIGHT_PALETTE_STYLE_ID,
    `:root { --x-odoo-tl-accent: ${accent}; --x-odoo-tl-accent-content: ${accentContent || "#ffffff"}; }`,
  );
};

/** Sets the label shown above the picked element, serialized as a CSS string. */
export const setHighlightSelectedLabel = (label: string) => {
  const cssString = `"${label.replace(/[\\"]/g, "\\$&").replace(/[\n\r]/g, " ")}"`;
  upsertStyle(HIGHLIGHT_LABEL_STYLE_ID, `:root { --x-odoo-tl-selected-label: ${cssString}; }`);
};

export const installHighlightStyles = (themedElement: HTMLElement) => {
  upsertStyle(HIGHLIGHT_STYLE_ID, highlightStyles);
  setHighlightSelectedLabel(t("technical_list.highlight.selected"));
  syncHighlightPalette(themedElement);
};
