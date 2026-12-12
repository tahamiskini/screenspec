---

version: 1
slug: "src-main-tsx"
primary_target: "src/main.tsx"
related_targets: ["src/editor/Editor.tsx"]
---

## Scope

The builder app (`/`): toolbar, component list, canvas chrome, props panel, issues. Mode: Operate. The live view
(`/view/<name>`) shows only the user's screen and stays plain.

## Audience and task

PMs and UX designers building a screen from real design-system components: select a region or component, add,
edit generated props, fix issues, save. Priority: instant clarity for a first-time user.

## Constraints

Mantine stays the builder's UI library. The canvas must render the design system's components untouched; the
chrome never tints or restyles what is inside a region, and the builder theme never changes Mantine defaults
(the canvas shares the provider). Layout, behaviour, keyboard support and accessible names stay as they are.
The user rejected the previous "Job Case" look wholesale (colours, dark toolbar, fonts, caps labels, cramped
spacing).

## Direction contract

THESIS: The builder is a quiet white workbench where the only colour on screen is the screen being built. It
refuses both the dark IDE toolbar and the blue-accent SaaS template: chrome is black, white and grey, so
Mantine's own blue on the canvas is the only hue.

OWN-WORLD: White panels (#fff) on near-white app ground (#fafafa), canvas well #f2f2f2, hairline rules #eaeaea,
control borders #d4d4d4. Text #0a0a0a, secondary #5c5c5c (4.5:1+). Accent is black (#0a0a0a) with white ink:
Save, selected chips, switches on, the selection outline and its name tab. Red #d42f2f only for issues; amber
dot for unsaved; green #16794c for all-clear. System sans (system-ui stack), 14px body, 13px secondary,
sentence-case section headings at 12-13px semibold, page-level names at 15-17px semibold. 6px radii, 1px
borders, no gradients, soft offset shadow only on the canvas sheet. Icons from Tabler (already in the app),
one stroke weight.

STORY: The user sees what they can add, where it goes, what is selected and what is wrong, and acts on each in
seconds, with the chrome receding so the screen reads as the product.

FIRST VIEWPORT: 56px white top bar with a bottom hairline: small black square logo + "Screen Builder", a
divider, then a breadcrumb "screens /" over the screen name with an amber unsaved dot; right side: Open
search field, layout segmented control, divider, undo/redo icon buttons, Export, Live view, black Save.
Left 300px white panel: "Components" heading with "mantine 9.9.0 · N" count, a search-looking filter field,
then a compact list grouped by category (sentence-case headings with counts): each row a 28px outlined
monogram chip, the name, and a quiet "+" at the right; unavailable rows dimmed with their reason; an
"Adds to" note at the bottom. Centre: #f2f2f2 well, white sheet with a soft shadow, regions as dashed light
outlines with small lowercase names top-right. Right 320px: component name (17px semibold), id and parent
line, move/delete outline icon buttons, then "Content" and "Props" sections split by hairlines; enums as
pill chips, booleans as black switches with descriptions; issues docked at the bottom on #fafafa.
Signature: the selected node gets a 2px black outline with a black name tab; nothing else on screen is that
dark except Save.

FORM: Graphite (option 3 of the four-look mock), seed: none (pinned) "3. Graphite" for the world; the first surface is pinned by the brief "keep layout, behaviour, keyboard support and accessible names"

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
