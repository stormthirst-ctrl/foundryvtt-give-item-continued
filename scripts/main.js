/**
 * Give Item (Continued)
 * A Foundry VTT v14 / D&D 5e port of "Give item to another player" by Sepichat
 * (https://github.com/Sepichat/FoundryVTT-GiveItem), released under the GNU GPL v3.
 */
import { MODULE_ID, t } from "./constants.js";
import { isGiftableItem, offerCurrency, offerItem, registerSocket } from "./trade.js";

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "chatLog", {
    name: "GIVEITEM.Settings.ChatLog.Name",
    hint: "GIVEITEM.Settings.ChatLog.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
});

Hooks.once("ready", () => {
  if ( game.system.id !== "dnd5e" ) {
    console.warn(`${MODULE_ID} | This module only supports the D&D 5e system; it will do nothing in "${game.system.id}".`);
    return;
  }
  registerSocket();
});

/* Items: add "Give to…" to the right-click menu of physical items in the inventory. */
Hooks.on("dnd5e.getItemContextOptions", (item, options) => {
  if ( !isGiftableItem(item) || (item.actor.type !== "character") ) return;
  options.push({
    label: t("Give"),
    icon: "fa-solid fa-hands-holding",
    group: "action",
    onClick: () => offerItem(item)
  });
});

/* Coins: add a button beside the currency bar on character sheets. */
Hooks.on("renderCharacterActorSheet", (app, element) => {
  const actor = app.actor ?? app.document;
  if ( !actor?.isOwner || !(element instanceof HTMLElement) ) return;
  const label = t("GiveCurrency");
  for ( const section of element.querySelectorAll("section.currency") ) {
    if ( section.querySelector(".give-item-continued-currency") ) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "item-action unbutton always-interactive give-item-continued-currency";
    button.dataset.tooltip = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = '<i class="fa-solid fa-hand-holding-dollar" inert></i>';
    button.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      offerCurrency(actor);
    });
    const manage = section.querySelector('[data-action="currency"]');
    if ( manage ) manage.after(button);
    else section.prepend(button);
  }
});
