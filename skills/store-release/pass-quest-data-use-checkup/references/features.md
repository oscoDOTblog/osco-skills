# Which features to request

Checked against Meta's pages in December 2026. The dashboard wins if it differs.

| Feature on the form | Request it when the game |
| --- | --- |
| In-app purchases and/or downloadable content | Sells or gives away add-ons |
| User ID | Looks up who the player is, for accounts, cloud saves, leaderboards or your own server |
| User profile | Shows the player's Horizon name or picture |
| User age group | Is self-certified for **Mixed Ages**. Those games must check the age category at every launch |
| Subscriptions | Sells a subscription. Not supported in WebXR games |
| Avatars | Uses the Meta Avatars SDK |
| Deep linking | Sends players to a certain place in the game, such as from an invite |
| Friends, Blocked users, Invites, Parties | Has multiplayer that uses Meta's social features |
| Challenges | Uses Meta's Challenges |
| Device ban | Bans devices |

Each extra feature is one more thing to justify in the description and explain in the policy.

## Do add-ons need User ID?

Meta's [feature table](https://developers.meta.com/vr/resources/publish-data-use/) lists User ID, User Profile and In-App Purchase next to add-ons, and the dashboard recommends the first two. In a WebXR game, though:

- The [web purchase guide](https://developers.meta.com/horizon/documentation/web/ps-iap/) asks for the in-app purchases feature. It doesn't say product details, owned items or checkout need User ID.
- Gate Boss was approved in December 2026 after requesting in-app purchases alone.

**Request User ID when** the code calls `getLoggedInUserId()`, or a server checks or consumes purchases. Meta's [server calls](https://developers.meta.com/vr/documentation/web/ps-iap-s2s/) take a `user_id`. Consumables such as coin packs need this, because using one up is a server call.

Games made with Unity, Unreal or the native SDK weren't tested. Check that engine's own purchase guide.

## Children's games

A game self-certified as mainly for children under 13 can't complete a Data Use Checkup, so it can't use these features.
