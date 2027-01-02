---
name: immria-uploads
description: Posts or schedules a finished video to YouTube Shorts, Instagram and Facebook Reels, Threads and TikTok through Immria, with a draft the user reviews first, a check for every platform limit and a log that stops the same video going out twice. Use when the user wants to upload, post, publish or schedule a short, asks what was posted or when something goes out, or wants to cancel a scheduled post. For making the video, use skate-history-shorts.
---

# Immria uploads

[Immria](https://immria.com) holds the user's connected accounts and does the posting. This skill prepares a video, shows the user exactly what will go out, and sends it once they agree.

`SKILL` means this skill's folder. It needs Node 22 or newer and nothing else. `FOLDER` is the folder of one video, with the draft in `upload.json`. In a series
from `skate-history-shorts`, run commands from the series folder and use the episode number. In a clone of the osco-skills repository, `./shorts SERIES upload check 011` is
`immria.mjs check 011` in that series.

## Connect once

The user puts the token in `.env.local`, in the project folder or one above it, and makes sure git ignores that file:

```
IMMRIA_API_TOKEN=…        # the value of APP_API_UPLOAD_TOKEN on the Immria server
IMMRIA_API_URL=…          # only if it is not https://immria.com
```

Ask them to do this themselves. Do not ask for the token in chat, print it or put it in a command.

```bash
node SKILL/scripts/immria.mjs accounts    # shows the connected accounts, so you know it works
```

## Post a video

1. **Draft.** `immria.mjs draft FOLDER` writes `upload.json`. For a skate short it fills in the title, the description from `package.md` and the sources. Edit the file:

   | Field | Notes |
   |---|---|
   | `video` | Path inside the folder. Starts as `renders/final.mp4` |
   | `accountIds` | From `accounts`. Starts as the ones used last in this series. Ask which ones if it is empty |
   | `youtube` | `title` up to 100 characters, `description` up to 5,000 bytes, `privacyStatus`, `madeForKids` |
   | `caption` | For Instagram, up to 2,200 characters, and Facebook |
   | `threads` | `text` up to 500 characters. Empty means the caption. If the caption is longer, `draft` fills in its first sentences |
   | `scheduledFor` | A time with an offset, such as `2027-01-03T17:02:00-08:00`. Empty means now |

2. **Check.** `immria.mjs check FOLDER` lists every problem and prints what would be posted. It sends nothing.
3. **Stop here.** Show the user the video, the accounts, the title, the text and the time, and ask. Posting is public and cannot be fully undone, so a yes to the script,
   the render or an earlier video does not count. In the osco-skills clone they can also review, edit and send it themselves: `./shorts ui`, then the episode's **Upload** tab.
4. **Send.** Only after that yes: `immria.mjs send FOLDER --yes`. It uploads the file, posts or schedules it, and waits up to 3 minutes for the result. Give it 10 minutes before timing out.
5. **Report** each account separately, with its link. `immria.mjs status FOLDER` asks again later, and shows how many accounts of each account set have
   the video. It only knows about uploads sent with this skill, not ones the user made on the Immria website.

## What to tell the user

- **TikTok is never fully posted from here.** The video arrives in their TikTok inbox without the caption. They finish it in the app.
- **Scheduled times** move up to the next :02, :17, :32 or :47, because Immria publishes then. The limit is 25 days ahead.
- **AI disclosure:** Immria does not answer YouTube's altered content question. If the answer for this video is yes, the user sets it in YouTube Studio. Post it as `private` first, then make it public there.
- **Facebook** posts a public Reel to the Page and takes 3 to 90 seconds. `check` measures the video.

## When something goes wrong

- **`unknown`** means the answer got lost, so the video may be live. Ask the user to look in Immria first. Use `--again` only if they confirm it is not there, or want it twice.
- **`partial`** means some accounts worked. Leave only the failed ones in `accountIds`, then check, ask and send again.
- **To change a scheduled post,** run `immria.mjs cancel FOLDER`, edit the draft and send it again. Once it has started, it cannot be cancelled.
- **Never edit or delete `upload-log.json`.** It is what stops a second post.

For a skate short, set the episode's `status` to `published` only when it is public on at least one account. A private video or a TikTok draft does not count.
