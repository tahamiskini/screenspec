# Demo video

Records the demo video and the README's GIF from the real app, so both can be made again after a UI change.
Everything happens in a temporary folder, in two throwaway copies of the last commit. Nothing in this repository
is changed.

You need `ffmpeg`, `python3`, and Playwright's Chromium
(`pnpm --filter @screen-builder/screenshot exec playwright install chromium`).

```bash
DEMO_WORK=$(mktemp -d) ./record.sh
```

The first run stops and prints one command: the two agent runs, which call a model and cost money. After them, run
`record.sh` again with the same `DEMO_WORK`. The files are in `$DEMO_WORK/out`.

## Voice-over (optional)

`DEMO_WORK=<the same folder> node voice.ts` makes the voice with ElevenLabs and writes `demo-voice.mp4`. It asks for
your API key, doesn't show it and doesn't save it. The words are in `config.ts`. ElevenLabs' free plan needs their
name in the video's title and allows no commercial use.

## What is real, sped up or left out

| Scene        | Real                                                          | Changed                                                                       |
| ------------ | ------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 2 Screenshot | The page an agent built from a screenshot, and its 3 mistakes | More differences exist; three are shown                                       |
| 3 Design     | The builder, its check and the save                           | The wrong badge value was put in the file beforehand                          |
| 4 Agent      | The agent's own log, code and page                            | Drawn from the log at 1.5x; one command the test rules blocked is left out    |
| 5 Match      | The output of `compare` and the two pictures it measured      | The result for the screenshot page comes from a second run of the command     |
| 6 Library    | The wizard, its checks and the save                           | Waiting is cut, the spacing step is skipped, the screen shown was made before |

The browser is recorded one picture at a time, so waiting never shows. The cursor is drawn on.
