---
name: check-quest-requirements
description: "Go through Meta's store requirements (VRCs) for a Quest game and keep proof for each: pausing, offline notice, loading sign, saves, permissions, frame rate, play modes and listing. Use when a game is meant for the Meta Horizon Store, before a submission, after a rejection that names a VRC, or early on to find out what has to be built in. Covers web games packaged as an app. Not for the privacy form, trailers or screenshots, which have their own skills."
---

# Check the Quest Requirements

Some of Meta's rules are about the listing. Others need code, such as pausing correctly or saying something useful without internet. Finding those in the last week is expensive, so go through them twice: **once when the user decides to keep the game, and again on the installed build.**

- [requirements.mjs](scripts/requirements.mjs) keeps the list, looks for leads in the code and writes the report
- [requirements.json](assets/requirements.json) is a short version of Meta's list, with a way to test each

Needs Node 20+ and git. Set `SKILL` to this directory and work from the game's root.

## 1. Start the list

```sh
node "$SKILL/scripts/requirements.mjs" init online hands
```

Name what the game has. `online` is for every game that loads from a web address, which includes IWSDK games packaged for the store.

**Then open [Meta's page](https://developers.meta.com/vr/resources/publish-quest-req)** and compare. The list says when it was last read. Meta adds, changes and retires rules, and its page and dashboard decide. Correct `store/requirements.json` where they differ.

**Decide which headsets the listing names.** We aim for Quest 2 as well. Meta accepts new Quest 2 games [until December 2027](https://developers.meta.com/vr/resources/quest-2-quest-pro-legacy-support/), and doesn't say whether one that launched only on Quest 3 can add it later. The signed APK lists them as `com.oculus.supportedDevices`: `quest2|quest3|quest3s`. Check it, because packaging tools fill it in. Leave out a headset nobody has tried.

## 2. Early: what has to be built

`scan` reads the code and the production build and prints leads. `next build` lists what to do while the game is still being made. These cost the most when they come late:

| Requirement | What goes wrong |
| --- | --- |
| **Pause** | Drawing stops, but timers, movement or music go on. Test it in the middle of the action, also while holding something |
| **No internet** | An app that starts in VR never shows an ordinary web page. The notice has to open its own VR session, both at the start and when the connection drops later |
| **Loading** | The player has to see something in VR within 4 seconds. Time it after restarting the headset, because a warm start is much faster |
| **Permissions** | Packaging tools can add hand tracking by themselves. Look at the permissions of the signed APK, not at the code |
| **Saves** | They belong to the web address. Decide on the final address before players have progress to lose |
| **Play modes** | Only claim sitting if everything, also what is behind the player, can be reached from a chair |
| **Menus** | Grabbing has to work after Pause, Main Menu and Continue, with both hands |

Put what is missing into the next round of run-playtest-round. In IWSDK projects, the skills `iwsdk-offline` and `iwsdk-pwa-packaging` cover the code for offline use and packaging.

## 3. Late: on the installed app

Install the signed build that will be submitted and go through `next release`. An emulator or a page in the headset's browser isn't proof.

```sh
node "$SKILL/scripts/requirements.mjs" pass Functional.1 "Quest 3, build 7: cold start, 20 minutes, sleep, quit, started again"
```

- Most of these need a person wearing the headset. Give the user a short list with one action and one question each, and record their answers in their words.
- Never pass something from reading the code.
- After changes to the game, the script asks again for everything a new build can break.
- **Try it on every headset you list.** Name each one in the proof for `Functional.1` and `Performance.1`. The slowest decides, so start with Quest 2.
- **Frame rate:** play the whole game or 45 minutes, whichever is shorter, and read the log in Meta's OVR Metrics Tool.

## 4. The listing

`next listing` covers pages, pictures and texts. Use pass-quest-data-use-checkup for privacy, take-quest-screenshots, make-quest-trailer and, for add-ons, make-quest-dlc-art. Read the listing beside the running game: each claim has to be true for this build.

## 5. Hand over

`report` writes `store/REQUIREMENTS.md`. Tell the user what is still open, what was skipped and why, and what nobody could test. Submitting is their step.

**After a rejection:** get Meta's exact words, `fail` the requirement they name, fix that first, and test its neighbors too.

## Limits

- The list was shortened from a copy of Meta's page from October 2026, which Meta had last updated in August. It's a working list, not legal or official advice.
- `scan` was tried on two IWSDK games. It finds missing pieces, not wrong behavior.
- No game has gone through a store review with this skill yet. The traps come from Gate Boss's submission.
