import { MODULE_ID, SOCKET, esc, t } from "./constants.js";
import { promptAccept, promptGiveCurrency, promptGiveItem } from "./dialogs.js";

/*
 * Trade flow. Every socket message names exactly one recipient user (`to`), so each step runs on exactly
 * one client. (The original module let every owner of an actor react, which meant the GM's client could
 * apply a trade a second time.)
 *
 *   giver                         recipient
 *   ─────                         ─────────
 *   "request"  ─────────────────▶ asks the player to accept or decline
 *              ◀───────────────── "response" { accepted }
 *   re-checks the offer, removes
 *   it from the giver's actor
 *   "deliver"  ─────────────────▶ adds it to the recipient's actor
 *
 * The giver removes the goods before delivering them, so a failed delivery can lose an item but can
 * never duplicate one. Every completed trade is whispered to the GM (configurable), which leaves a record
 * a GM can use to fix things up by hand.
 */

/** Offers this client has sent and is waiting on, keyed by trade id. */
const pending = new Map();

export function registerSocket() {
  game.socket.on(SOCKET, message => {
    if ( message?.to !== game.user.id ) return;
    const handler = { request: onRequest, response: onResponse, deliver: onDeliver }[message.type];
    handler?.(message).catch(err => {
      console.error(`${MODULE_ID} | Failed to handle "${message.type}"`, err);
      ui.notifications.error(`Give Item: ${err.message}`);
    });
  });
}

function emit(message) {
  game.socket.emit(SOCKET, { ...message, from: game.user.id });
}

/* -------------------------------------------- */
/*  Helpers                                     */
/* -------------------------------------------- */

/** Can this item be given away by the current user? */
export function isGiftableItem(item) {
  return !!item?.actor
    && !item.pack
    && item.isOwner
    && Number.isFinite(item.system?.quantity)
    && (item.system.quantity > 0);
}

/**
 * Characters that can receive a gift: every character assigned to a non-GM user, other than the giver.
 * `user` is the online player who will be asked to accept, or null if nobody who owns it is online.
 * @param {Actor} source
 * @returns {{actor: Actor, user: User|null}[]}
 */
export function getRecipients(source) {
  const actors = new Map();
  for ( const user of game.users ) {
    const actor = user.character;
    if ( user.isGM || !actor || (actor.id === source.id) ) continue;
    actors.set(actor.id, actor);
  }
  return Array.from(actors.values())
    .map(actor => ({ actor, user: findAnsweringUser(actor) }))
    .sort((a, b) => a.actor.name.localeCompare(b.actor.name, game.i18n.lang));
}

/** The online non-GM user who should answer for an actor: its assigned player first, then any other owner. */
function findAnsweringUser(actor) {
  const players = game.users.filter(u => u.active && !u.isGM);
  return players.find(u => u.character?.id === actor.id)
    ?? players.find(u => actor.testUserPermission(u, "OWNER"))
    ?? null;
}

/** A plain-text description of an offer, e.g. "2× Potion of Healing" or "5 gp, 3 sp". */
function describeOffer(offer) {
  if ( offer.kind === "item" ) return offer.quantity > 1 ? `${offer.quantity}× ${offer.name}` : offer.name;
  return Object.entries(offer.amounts)
    .filter(([, n]) => n > 0)
    .map(([key, n]) => {
      const abbr = CONFIG.DND5E.currencies[key]?.abbreviation;
      return `${n} ${abbr ? game.i18n.localize(abbr) : key}`;
    })
    .join(", ");
}

/** Offer an already-chosen gift to a recipient. */
function sendOffer(source, recipient, offer) {
  const request = {
    type: "request",
    tradeId: foundry.utils.randomID(),
    to: recipient.user.id,
    sourceActorUuid: source.uuid,
    targetActorUuid: recipient.actor.uuid,
    offer
  };
  pending.set(request.tradeId, request);
  emit(request);
  ui.notifications.info(t("Notify.Offered", { offer: describeOffer(offer), target: recipient.actor.name }));
}

/** Shared checks before showing the giving dialog. Returns the recipient list, or null if there is nobody. */
function recipientsOrWarn(source) {
  const recipients = getRecipients(source);
  if ( !recipients.length ) {
    ui.notifications.warn(t("Notify.NoRecipients"));
    return null;
  }
  if ( !recipients.some(r => r.user) ) {
    ui.notifications.warn(t("Notify.NoneOnline"));
    return null;
  }
  return recipients;
}

/* -------------------------------------------- */
/*  Giver: starting an offer                    */
/* -------------------------------------------- */

/** Start giving an item from its owner's inventory. */
export async function offerItem(item) {
  if ( !isGiftableItem(item) ) return;
  const source = item.actor;
  const recipients = recipientsOrWarn(source);
  if ( !recipients ) return;

  const choice = await promptGiveItem(item, recipients);
  if ( !choice ) return;
  const recipient = recipients.find(r => r.actor.id === choice.actorId);
  if ( !recipient?.user ) return ui.notifications.warn(t("Notify.RecipientOffline", { name: recipient?.actor.name ?? "?" }));

  const held = item.system.quantity;
  const quantity = choice.quantity;
  if ( !Number.isInteger(quantity) || (quantity < 1) || (quantity > held) ) {
    return ui.notifications.warn(t("Notify.InvalidQuantity", { max: held }));
  }

  sendOffer(source, recipient, { kind: "item", itemId: item.id, name: item.name, quantity });
}

/** Start giving coins from an actor's purse. */
export async function offerCurrency(source) {
  if ( !source?.isOwner ) return;
  const recipients = recipientsOrWarn(source);
  if ( !recipients ) return;

  const choice = await promptGiveCurrency(source, recipients);
  if ( !choice ) return;
  const recipient = recipients.find(r => r.actor.id === choice.actorId);
  if ( !recipient?.user ) return ui.notifications.warn(t("Notify.RecipientOffline", { name: recipient?.actor.name ?? "?" }));

  const purse = source.system.currency ?? {};
  const entries = Object.entries(choice.amounts);
  const valid = entries.every(([key, n]) => Number.isInteger(n) && (n >= 0) && (n <= (purse[key] ?? 0)))
    && entries.some(([, n]) => n > 0);
  if ( !valid ) return ui.notifications.warn(t("Notify.InvalidCurrency"));

  sendOffer(source, recipient, { kind: "currency", amounts: choice.amounts });
}

/* -------------------------------------------- */
/*  Recipient: answering an offer               */
/* -------------------------------------------- */

async function onRequest(message) {
  const [source, target] = await Promise.all([fromUuid(message.sourceActorUuid), fromUuid(message.targetActorUuid)]);
  const reply = (accepted, reason) => emit({ type: "response", tradeId: message.tradeId, to: message.from, accepted, reason });

  if ( !source || !target ) return reply(false, "ReasonActorGone");
  if ( !target.isOwner ) return reply(false, "ReasonNotOwner");

  const accepted = await promptAccept(source.name, target.name, esc(describeOffer(message.offer)));
  reply(accepted);
}

/* -------------------------------------------- */
/*  Giver: completing the trade                 */
/* -------------------------------------------- */

async function onResponse(message) {
  const request = pending.get(message.tradeId);
  if ( !request || (request.to !== message.from) ) return;
  pending.delete(message.tradeId);

  const [source, target] = await Promise.all([fromUuid(request.sourceActorUuid), fromUuid(request.targetActorUuid)]);
  const targetName = target?.name ?? "?";
  const offerText = describeOffer(request.offer);
  const fail = reason => ui.notifications.warn(t("Notify.Unavailable", { target: targetName, reason: t(`Notify.${reason}`) }));

  if ( !message.accepted ) {
    if ( message.reason ) return fail(message.reason);
    return ui.notifications.info(t("Notify.Declined", { target: targetName, offer: offerText }));
  }
  if ( !source || !target ) return fail("ReasonActorGone");

  const delivery = request.offer.kind === "item"
    ? await takeItem(source, request.offer)
    : await takeCurrency(source, request.offer);
  if ( delivery.error ) return fail(delivery.error);

  emit({
    type: "deliver",
    tradeId: request.tradeId,
    to: request.to,
    sourceActorUuid: request.sourceActorUuid,
    targetActorUuid: request.targetActorUuid,
    offer: request.offer,
    ...delivery
  });
  ui.notifications.info(t("Notify.Given", { target: targetName, offer: offerText }));
  await logToChat(source, target, offerText, request.to);
}

/** Remove the offered item from the giver and return the data the recipient should create. */
async function takeItem(source, offer) {
  const item = source.items.get(offer.itemId);
  if ( !item ) return { error: "ReasonGone" };
  if ( item.system.quantity < offer.quantity ) return { error: "ReasonNotEnough" };

  // Use the system's helper so that containers bring their contents along with fresh ids.
  const ItemClass = CONFIG.Item.documentClass;
  const itemData = await ItemClass.createWithContents([item]);
  const first = itemData[0];
  first.system.quantity = offer.quantity;
  first.system.container = null;
  if ( "equipped" in first.system ) first.system.equipped = false;
  if ( "attuned" in first.system ) first.system.attuned = false;

  const wholeStack = (offer.quantity >= item.system.quantity) || (item.type === "container");
  if ( wholeStack ) await item.delete({ deleteContents: true });
  else await item.update({ "system.quantity": item.system.quantity - offer.quantity });

  return { items: itemData };
}

/** Remove the offered coins from the giver. */
async function takeCurrency(source, offer) {
  const purse = source.system.currency ?? {};
  const update = {};
  for ( const [key, n] of Object.entries(offer.amounts) ) {
    if ( !n ) continue;
    if ( (purse[key] ?? 0) < n ) return { error: "ReasonNotEnough" };
    update[`system.currency.${key}`] = purse[key] - n;
  }
  await source.update(update);
  return {};
}

async function logToChat(source, target, offerText, recipientUserId) {
  if ( !game.settings.get(MODULE_ID, "chatLog") ) return;
  const whisper = new Set(game.users.filter(u => u.isGM).map(u => u.id));
  whisper.add(game.user.id);
  whisper.add(recipientUserId);
  await ChatMessage.implementation.create({
    author: game.user.id,
    speaker: ChatMessage.implementation.getSpeaker({ actor: source }),
    content: `<p>${t("Notify.ChatLog", { source: esc(source.name), target: esc(target.name), offer: esc(offerText) })}</p>`,
    whisper: Array.from(whisper)
  });
}

/* -------------------------------------------- */
/*  Recipient: receiving the goods              */
/* -------------------------------------------- */

async function onDeliver(message) {
  const [source, target] = await Promise.all([fromUuid(message.sourceActorUuid), fromUuid(message.targetActorUuid)]);
  if ( !target?.isOwner ) throw new Error(`Could not add the gift to ${target?.name ?? "the target character"}; ask the GM to add it by hand.`);

  if ( message.offer.kind === "item" ) await addItems(target, message.items);
  else await addCurrency(target, message.offer.amounts);

  ui.notifications.info(t("Notify.Received", {
    target: target.name,
    offer: describeOffer(message.offer),
    source: source?.name ?? "?"
  }));
}

/** Add received items, stacking onto an identical existing item when that makes sense. */
async function addItems(target, items) {
  if ( !items?.length ) return;
  const [first] = items;
  if ( (items.length === 1) && (first.type !== "container") ) {
    const existing = target.items.find(i => (i.type === first.type)
      && (i.name === first.name)
      && !i.system.container
      && Number.isFinite(i.system.quantity)
      && ((i.system.identifier ?? null) === (first.system?.identifier ?? null)));
    if ( existing ) return existing.update({ "system.quantity": existing.system.quantity + first.system.quantity });
  }
  return CONFIG.Item.documentClass.createDocuments(items, { parent: target, keepId: true });
}

async function addCurrency(target, amounts) {
  const purse = target.system.currency ?? {};
  const update = {};
  for ( const [key, n] of Object.entries(amounts) ) {
    if ( n ) update[`system.currency.${key}`] = (purse[key] ?? 0) + n;
  }
  return target.update(update);
}
