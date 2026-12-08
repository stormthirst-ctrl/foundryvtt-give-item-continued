export const MODULE_ID = "give-item-continued";
export const SOCKET = `module.${MODULE_ID}`;

/**
 * Localize a key under the GIVEITEM namespace, optionally formatting it with data.
 * @param {string} key
 * @param {object} [data]
 * @returns {string}
 */
export function t(key, data) {
  const full = `GIVEITEM.${key}`;
  return data ? game.i18n.format(full, data) : game.i18n.localize(full);
}

/** Escape a string for safe insertion into HTML. */
export function esc(value) {
  return foundry.utils.escapeHTML(String(value ?? ""));
}
