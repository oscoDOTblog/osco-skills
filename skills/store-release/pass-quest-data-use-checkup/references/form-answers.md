# Form answers

Adapt these to what step 2 found. The user certifies them to Meta, so remove anything that isn't true.

## Usage

Tick every use that applies. For purchases, that's **Use Add-ons: Downloadable Content and In-App Purchases Commerce (IAP)**.

## Description

Meta asks how the game uses the feature, what it adds for the player and why it's needed. Answer all three, then cover the data.

```text
How we use it: {{GAME}} is a {{single-player VR game built as a WebXR app}}. It offers {{optional cosmetic add-ons, currently one: NAME, a free durable add-on (SKU ...) that does ...}}. At launch, the game uses the Digital Goods API to read the add-on's store details and the product IDs and purchase tokens of the add-ons the player owns. When the player chooses an add-on in {{MENU}}, the game opens Meta's checkout through the Payment Request API and receives the checkout result.

Value to the player: {{What the add-on gives them.}} Add-ons they own are restored automatically after a reinstall or on a new headset{{, and keep working offline}}.

Why it is necessary: Without this feature, the game cannot open checkout, confirm that it succeeded, or tell which add-ons a player owns, so it could not deliver or restore them. {{Add-ons are optional and are not needed to play the game.}}

Data collected and how it is handled: {{GAME}} collects add-on product IDs, purchase tokens and checkout results. Product IDs are used only to unlock and restore add-ons{{, and are stored on the headset for offline use}}. Purchase tokens and checkout results are used only to confirm checkout{{, are held temporarily in memory and are not saved}}. {{None of this data is sent to our servers.}} {{We do not request the player's Meta User ID or profile.}}

Privacy policy and deletion: {{POLICY_URL}} explains what we collect, how we use it, and how any user can request deletion, by emailing {{EMAIL}}{{ or clearing the data on their headset}}.
```

Screenshots are optional but help the reviewer: the add-on in the menu, Meta's checkout, and the add-on in use.

## Data handling questions

Meta's guide: [Data handling questions](https://developers.meta.com/horizon/resources/data-handling-questions/).

**Do you have data processors or service providers with access to this data?**

This means outside companies that handle data from Meta or the headset for you.

- **Yes** if a cloud server, analytics, crash reporting or multiplayer service receives purchase, identity or tracking data. List each one, what it does and every country where it handles the data.
- **No** if nobody else receives any. Meta's [data use policy](https://developers.meta.com/vr/policy/data-use/) says Device User Data doesn't include IP addresses. So a host that only serves the game's files doesn't seem to count on that basis alone.

Hosts also receive browser details with each request, and Meta doesn't mention those. "No" is therefore a judgment call for a hosted game. Tell the user, and let them choose. Listing the host is the cautious answer.

**Who is responsible for the data?** The legal name of the person or company that decides how it's used. A trade name may not be the legal name, so ask. It must match the policy.

**Requests from public authorities in the past 12 months, and your policies for them.** Only the user knows. "No" and "None of the above" are honest answers for a small studio that has had no requests and has no written process. Meta may restrict access if the answer is that you're prohibited from saying.

**Country.** Where the business is registered or based, as on a licence, bank statement or utility bill.
