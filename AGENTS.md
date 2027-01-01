# Working in this repository

The repository holds agent skills. `README.md` says where a new one goes, and `npm test` checks the catalog and workflows.

## Making skate shorts here

When the user wants a skate short, load the `skate-history-shorts` skill (`skills/ai-workflows/skate-history-shorts/SKILL.md`) and follow
its steps, with these differences:

- Run everything from the repository root with `./shorts`. It replaces `python3 SKILL/scripts/skate.py` and `film.py`, and picks the right
  folder and Python. `./shorts my-series check 001` is `skate.py check 001` in that series, and `./shorts my-series flow` is
  `clips.py` from the `google-flow-clips` skill. `./shorts help` lists the commands.
- Run `./shorts list` first. Continue an existing series if the request fits it. If a command says that something is missing, run `./shorts setup`.
- Keep everything you make in `stories/<series>/`. Git ignores that folder. Never commit it, force-add it or run `git clean -x`, because there is no
  other copy.
- Do not change the skill's own files to make one episode. Hosts, styles and scenes belong in the series.
- `voice` and `render` can take several minutes. Give those commands a timeout of 30 minutes (`1800000` ms), or run them in the background.
- Look at the picture files that `frames` and `sheet` write. If you cannot see images, say so and have the user check them.
- Draw every shot in code unless the user asks for Google Flow. Never add `--spend` before they agree to the price.
- `approved` and `script_approved` are the user's decisions. Set them only after the user says yes in this conversation.
