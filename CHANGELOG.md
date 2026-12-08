# Changelog

## 1.0.0 — Foundry v14 port

First release of **Give Item (Continued)**. It's a port of [Give item to another player](https://github.com/Sepichat/FoundryVTT-GiveItem) v2.1.1 by Sepichat, which was last updated in February 2024 for Foundry v11.

- Requires Foundry VTT v14 and dnd5e 6.0 or newer.
- New module id `give-item-continued`, so it doesn't clash with the original package.
- Items are given from the dnd5e item right-click menu. Coins are given from a button beside the currency bar.
- Rewritten for ApplicationV2 and DialogV2. Removed jQuery usage and the deprecated globals.
- Fixed currency transfers. The original wrote to pre-v10 `data.*` paths, so coins never actually moved.
- Fixed trades running twice when a GM was online.
- Fixed the chat whisper never reaching the giving player.
- The offer is re-checked when it's accepted.
- Containers transfer along with their contents.
- Given items are unequipped and unattuned.
- New world setting to turn off the chat log of completed trades.
- Dropped Pathfinder 1e, Pathfinder 2e and WFRP 4e support.

## Earlier versions

For versions up to 2.1.1, see the original repository: https://github.com/Sepichat/FoundryVTT-GiveItem
