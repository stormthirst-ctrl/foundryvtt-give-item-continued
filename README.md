# Give Item (Continued)

A [Foundry Virtual Tabletop](https://foundryvtt.com) module that lets a player offer an item or coins from their character to another player's character. The other player gets a pop-up and can accept or decline.

This is a maintained port of **[Give item to another player](https://github.com/Sepichat/FoundryVTT-GiveItem)** by **[Sepichat](https://github.com/Sepichat)**. That module was last updated in February 2024 for Foundry v11, and it no longer works on current Foundry or D&D 5e versions. All credit for the original idea and design goes to Sepichat. If you enjoy this module, consider [supporting the original author](https://paypal.me/sepichat).

| | |
|---|---|
| **Foundry VTT** | v14 (verified 14.371) |
| **Game system** | D&D 5th Edition (`dnd5e`) 6.0+ (verified 6.1.2) |
| **Original module** | [Sepichat/FoundryVTT-GiveItem](https://github.com/Sepichat/FoundryVTT-GiveItem) v2.1.1 |
| **License** | GNU GPL v3, same as the original |

## Installation

In Foundry, go to **Add-on Modules → Install Module** and paste this manifest URL:

```
https://github.com/stormthirst-ctrl/foundryvtt-give-item-continued/releases/latest/download/module.json
```

Then enable **Give Item (Continued)** in your world's module settings.

> You can have this module and the original installed together because they use different module ids. Only enable one of them in a world.

## How to use

**Before you start:** each player needs a character assigned in **User Configuration** (right-click their name in the Players list). Those assigned characters are who you can give things to.

- **Give an item:** on the character sheet's Inventory tab, right-click an item and choose **Give to…**. Pick a character and a quantity. Containers are given whole, with everything inside them.
- **Give coins:** click the hand-and-coin button next to the currency bar. Enter how many of each coin, then pick a character.
- **Receive:** the receiving player gets an *Incoming trade* pop-up and chooses **Accept** or **Decline**. When they accept, the items or coins move between the two characters. A note is whispered to the GM and both players. You can turn this off in the module settings.

The receiving character's player has to be online. If no owner of that character is logged in, it's listed as *offline* and can't be picked.

Items you give are unequipped and unattuned. A received item is added to a matching stack the recipient already has (same name, type and identifier). Otherwise it's added as a new item.

## What changed from the original

The original module's code didn't work on Foundry v14 or dnd5e 6, so this is a rewrite. Its behaviour follows the original.

- **Sheet integration.** dnd5e's character sheet now uses Foundry's ApplicationV2 window system. The old `renderActorSheet5eCharacter` hook no longer fires, and jQuery-style HTML handling no longer applies. Items are now given from dnd5e's own item right-click menu (`dnd5e.getItemContextOptions`). The coin button attaches to the `renderCharacterActorSheet` hook using plain DOM calls.
- **Dialogs.** These moved from the legacy `Dialog` class to `foundry.applications.api.DialogV2`.
- **Removed APIs.** Calls to the global `duplicate()`, which v14 removed, are gone. Data paths changed from the pre-v10 `data.*` style to `system.*`. In the original, that bug meant currency transfers updated nothing. Chat messages now use `author` instead of `user`.
- **Trade flow.** Every socket message now goes to one specific user. In the original, every owner of an actor reacted to messages, including the GM, so a trade could run twice. The giver also re-checks the offer when it's accepted, so you can't give away something you've already used or sold.
- **Containers.** Containers now come with their contents, using dnd5e's `createWithContents` helper.
- **Chat log whisper.** It now actually reaches the giving player. The original whispered to an actor id, not a user id.
- **Scope.** Support for Pathfinder 1e, Pathfinder 2e and WFRP 4e was dropped. They'd each need the same rework against their current sheets, and I can't test them. Pull requests are welcome.

See [CHANGELOG.md](CHANGELOG.md) for version history.

## Known limitations

- The giver's copy is removed *before* the recipient's copy is created. This way a connection drop can never duplicate an item. It could lose one, though, and the chat whisper gives the GM a record for putting it back by hand.
- Only characters assigned to players can receive gifts. NPCs and party/group actors can't.
- Coins move exactly as entered. They aren't converted between denominations.

## Releasing (for maintainers)

Releases are built by GitHub Actions (`.github/workflows/release.yml`). To publish a version:

1. Update `CHANGELOG.md`.
2. Create a GitHub release with a tag like `v1.0.1`.

The workflow sets `version`, `url`, `manifest` and `download` in `module.json` from the tag and repository name. It then attaches `module.json` and `module.zip` to the release. You don't need to edit those fields by hand.

## License

This module is a derivative work of [FoundryVTT-GiveItem](https://github.com/Sepichat/FoundryVTT-GiveItem) by Sepichat. Both are distributed under the [GNU General Public License v3.0](LICENSE).
