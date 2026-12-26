---
name: pass-quest-data-use-checkup
description: Get a Meta Quest game through Meta's Data Use Checkup so it can use in-app purchases or other platform features. Works out which features to request, writes the privacy policy section Meta looks for, checks it, and drafts the form answers. Use when adding DLC or in-app purchases, when Meta rejects a privacy policy or Data Use Checkup, for VRC.Quest.Privacy checks, or for the yearly recertification. Not for writing billing code, store art, or general legal advice.
---

# Pass the Quest Data Use Checkup

Meta reviews two things together: the **Data Use Checkup** form in the Developer Dashboard, and the game's **public privacy policy**. Both must match what the game really does.

The usual mistake is a policy that explains how data is used but never says the game **collects** it. Gate Boss was rejected for that in December 2026. It was approved after the policy said so plainly and the request was resubmitted.

The script needs Node 20+. Set SKILL to this directory.

## 1. Check the timing

- **Before the game's first store submission**, requests are approved automatically. Ask for the features early. Meta still reviews them, and the policy, when the game is submitted.
- **After that**, each request waits for review, and nothing else can be submitted until it's decided. Get everything right first.
- **Every year**, the checkup must be recertified. Meta removes apps that miss it.

If Meta sent a rejection, get its exact words. Fix what it names first.

## 2. List what the game collects

Read the code. Don't rely on memory or an older policy. Search for:

| Look for | Search terms |
| --- | --- |
| Purchases | `getDigitalGoodsService`, `listPurchases`, `PaymentRequest`, `purchaseToken` |
| Player identity | `getLoggedInUserId`, `getUserAccountAgeCategory`, Platform SDK user calls |
| Saved data | `localStorage`, `indexedDB`, cookies, save files |
| Data sent out | `fetch`, `WebSocket`, `sendBeacon`, analytics, crash reporting, multiplayer |
| Sensors | headset, controller and hand tracking, eye or face tracking, microphone, camera |
| Hosting | where the game's files load from, and whether access logs are kept |

For each one, write down what it is, why it's needed, where it's kept, for how long, and who receives it. Data held only in memory counts too.

Ask the user about anything the code can't show, such as a separate server or how support email is handled.

## 3. Choose the features to request

Request only what the code uses. Read [features.md](references/features.md) for what each one is for.

For a WebXR game that sells one-time add-ons, that's **In-app purchases and/or downloadable content** and nothing else. The dashboard recommends adding User ID and User Profile. Skip them unless the game looks up the player.

## 4. Update the privacy policy

Start from [privacy-section.html](assets/privacy-section.html). Fill in the `{{...}}` parts, delete what doesn't apply, and add anything from step 2 that's missing. If one policy covers several games, add a section for the new game and leave the others' wording alone.

The policy must:

- Name the game, and say near the top that it **collects** user data, including data from Meta
- List each kind of data with the reason for it
- Say where it's kept and who receives it
- Name the person or company responsible, spelled the same as on the form
- Give all users, in any region, a free way to ask for deletion. Use an email address or web form that needs no login. Discord links often fail
- Cover the game itself. A policy about the website alone isn't accepted

Write only what is true. Never copy a claim such as "not sent to our servers" without checking it in the code. If the policy tells players how to clear data on the headset, ask the user to try those steps on a real one.

## 5. Check it

```sh
node "$SKILL/scripts/check-policy.mjs" privacy.html --app "Game Name" --iap
```

Leave out `--iap` if the game has no purchases. Fix every `FAIL` and read every `CHECK`. The script can only see wording. It can't tell whether the policy is true.

Show the user the finished text and ask them to read it before it's published, because it's a legal statement in their name. After it's live, check the real address:

```sh
node "$SKILL/scripts/check-policy.mjs" https://example.com/privacy --app "Game Name" --iap
```

If the address changed, the user also has to update it in the dashboard **and publish that change**. Meta checks the published one.

## 6. Draft the form answers

Read [form-answers.md](references/form-answers.md). It has a description to adapt and guidance for each data handling question.

Give the user finished text to paste. Mark the answers only they can confirm: the legal name, the country, government requests, and any outside service that isn't in the code.

Then have them check, in this order:

1. The live policy shows the new date.
2. The dashboard links to that page, and the support and terms links work.
3. The add-on's SKU, type and price match the code and the description.
4. The review page lists only the features chosen in step 3.

An admin on the developer team has to submit it. Ticking the certification boxes and pressing submit is up to the user.

## 7. Afterwards

- **Approved:** test a purchase from a store-installed build, on a release channel. Approval doesn't prove the purchase code works. Note the approval date and the yearly deadline in the project.
- **Rejected:** compare Meta's words with the live page, not the draft. Change what they name, run step 5 again and resubmit.
- **Later changes:** update the policy before shipping anything that collects new data. Accounts, leaderboards, multiplayer, analytics and consumables usually do.
- **The link:** keep the policy at the same address. Meta rechecks it, and an app can be removed if it keeps failing.

## For atos.to games

The studio policy is `privacy.html` in [atos-to-web](https://github.com/oscoDOTblog/atos-to-web), live at https://www.atos.to/privacy. Merging to `main` publishes it. Use `/support` and `/terms-of-service` for the other two links. The Gate Boss section there is the approved example.
