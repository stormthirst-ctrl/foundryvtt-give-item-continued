import { esc, t } from "./constants.js";

const { DialogV2 } = foundry.applications.api;

/**
 * Build the <select> of possible recipients. Characters whose player is offline are listed but disabled.
 * @param {{actor: Actor, user: User|null}[]} recipients
 */
function recipientSelect(recipients) {
  const firstOnline = recipients.find(r => r.user);
  const options = recipients.map(r => {
    const label = r.user ? esc(r.actor.name) : `${esc(r.actor.name)} (${esc(t("Offline"))})`;
    const selected = r === firstOnline ? " selected" : "";
    const disabled = r.user ? "" : " disabled";
    return `<option value="${esc(r.actor.id)}"${selected}${disabled}>${label}</option>`;
  }).join("");
  return `
    <div class="form-group">
      <label>${esc(t("Dialog.Recipient"))}</label>
      <div class="form-fields"><select name="actorId">${options}</select></div>
    </div>`;
}

/**
 * Ask the giver who should receive an item, and how many.
 * @param {Item} item
 * @param {{actor: Actor, user: User|null}[]} recipients
 * @returns {Promise<{actorId: string, quantity: number}|null>}
 */
export async function promptGiveItem(item, recipients) {
  const held = item.system.quantity;
  const isContainer = item.type === "container";
  const quantityField = isContainer
    ? `<p class="hint">${esc(t("Dialog.ContainerHint"))}</p>`
    : `
    <div class="form-group">
      <label>${esc(t("Dialog.Quantity"))}</label>
      <div class="form-fields">
        <input type="number" name="quantity" value="1" min="1" max="${held}" step="1" ${held === 1 ? "readonly" : ""}>
      </div>
      <p class="hint">${esc(t("Dialog.QuantityHint", { quantity: held }))}</p>
    </div>`;

  const result = await DialogV2.input({
    window: { title: t("Dialog.GiveItemTitle", { name: item.name }), icon: "fa-solid fa-hands-holding" },
    classes: ["give-item-continued-dialog"],
    content: recipientSelect(recipients) + quantityField,
    ok: { label: t("Dialog.Offer"), icon: "fa-solid fa-check" },
    rejectClose: false
  });
  if ( !result?.actorId ) return null;
  return {
    actorId: result.actorId,
    quantity: isContainer ? held : Number(result.quantity)
  };
}

/**
 * Ask the giver who should receive coins, and how many of each denomination.
 * @param {Actor} actor
 * @param {{actor: Actor, user: User|null}[]} recipients
 * @returns {Promise<{actorId: string, amounts: Record<string, number>}|null>}
 */
export async function promptGiveCurrency(actor, recipients) {
  const denominations = Object.entries(CONFIG.DND5E.currencies);
  const inputs = denominations.map(([key, config]) => {
    const held = actor.system.currency?.[key] ?? 0;
    return `
      <label>
        <span>${esc(game.i18n.localize(config.label))}</span>
        <input type="number" name="${esc(key)}" value="0" min="0" max="${held}" step="1" placeholder="0">
        <span class="hint">${esc(t("Dialog.QuantityHint", { quantity: held }))}</span>
      </label>`;
  }).join("");

  const result = await DialogV2.input({
    window: { title: t("Dialog.GiveCurrencyTitle"), icon: "fa-solid fa-hand-holding-dollar" },
    classes: ["give-item-continued-dialog"],
    content: `${recipientSelect(recipients)}<div class="currency-grid">${inputs}</div>`,
    ok: { label: t("Dialog.Offer"), icon: "fa-solid fa-check" },
    rejectClose: false
  });
  if ( !result?.actorId ) return null;
  const amounts = {};
  for ( const [key] of denominations ) amounts[key] = Number(result[key] || 0);
  return { actorId: result.actorId, amounts };
}

/**
 * Ask the recipient whether to accept an incoming trade.
 * @param {string} giverName
 * @param {string} targetName
 * @param {string} offerText  Already-escaped HTML describing the offer.
 * @returns {Promise<boolean>}
 */
export async function promptAccept(giverName, targetName, offerText) {
  const accepted = await DialogV2.confirm({
    window: { title: t("Dialog.IncomingTitle"), icon: "fa-solid fa-hands-holding" },
    content: `<p>${t("Dialog.IncomingBody", { giver: esc(giverName), target: esc(targetName), offer: offerText })}</p>`,
    yes: { label: t("Dialog.Accept"), icon: "fa-solid fa-check" },
    no: { label: t("Dialog.Decline"), icon: "fa-solid fa-xmark", default: true },
    rejectClose: false
  });
  return accepted === true;
}
