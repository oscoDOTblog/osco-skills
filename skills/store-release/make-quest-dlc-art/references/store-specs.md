# Quest store specs

Sizes come from the Developer Dashboard upload form in December 2026, compared with [Meta's asset guidelines](https://developers.meta.com/vr/resources/asset-guidelines/). The form wins if they disagree.

## Where the sources differ

- **Logo format.** The form says 24-bit PNG. The guidelines say 32-bit with transparency, and a transparent logo is [required](https://developers.meta.com/horizon/resources/vrc-quest-asset-1/). Export 32-bit.
- **Logo minimum.** Only the form gives one: 360 x 360. A wide logo that is shorter than 360px gets transparent space above and below.
- **Add-ons.** Meta's guidelines describe app art and don't mention add-on art separately. The [add-on setup page](https://developers.meta.com/vr/resources/add-ons-setup/) sends store add-ons through the same content and asset rules. So this skill applies the app rules to add-ons.

## Text on covers

From [Asset.2](https://developers.meta.com/vr/resources/vrc-quest-asset-2/), which is required for the landscape, square, portrait and hero covers:

- Each cover needs clear branding: the title, a known emblem or the main character.
- If the title appears, it must be spelled exactly like the listing.
- Other text must be useful information and smaller than the title. A specific update name is fine.
- No prices, discounts, praise, unattributed quotes, taglines, or vague lines such as "New content".

**Pack names are a judgment call.** The app title large with the pack name smaller fits these rules, but Meta doesn't spell it out for add-ons. The safest listing name contains both, such as "Lantern Drift: Frozen Harbor", so the art and the listing match.

Also avoid badges, corner text, and other companies' headsets or platform logos.

## Safe areas

Text should stay out of the edges, because the store can crop them or cover them ([Asset.3](https://developers.meta.com/vr/resources/vrc-quest-asset-3/), recommended). The hero title should be centered both ways ([Asset.4](https://developers.meta.com/vr/resources/vrc-quest-asset-4/), recommended).

Meta gives the exact areas only as [Photoshop templates](https://metaque.st/storetemplates), not as numbers. The script's guide keeps 20% clear at the top and bottom and 10% at the sides. Those figures come from Meta's [older logo guidance](https://developer.oculus.com/resources/vrc-quest-asset-1), so check against the templates before submitting.

## Icon

Solid, with square corners and no transparency. It is the one image that doesn't need the title.

## Not made by this skill

| Item | Requirement |
| --- | --- |
| Trailer video | MP4 with H.264 and AAC, 1080p to 2K, 30 seconds to 2 minutes. Mostly real gameplay, with logos only at the start and end |
| Screenshots | Five different 2560 x 1440 PNGs of real, unedited gameplay with no added text or logos. The covers can't be reused here |
| Spatialized icon | Optional 512 x 512 pair: a solid background, and a transparent foreground with its art inside the middle 392 x 392 |

These are app requirements. Make them for an add-on only if its form asks for them. `make-quest-trailer` makes the trailer and `take-quest-screenshots` takes the screenshots.

## Timing

Meta suggests allowing at least seven days for add-on review. An approved add-on still has to be released from the add-ons table.
