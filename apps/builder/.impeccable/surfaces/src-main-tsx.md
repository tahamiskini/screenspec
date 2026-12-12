---

version: 2
slug: "src-main-tsx"
primary_target: "src/main.tsx"
related_targets: ["src/editor/Editor.tsx"]
---

## Scope

The builder app (`/`): toolbar, component list, canvas bar and canvas chrome, props panel, issues. Mode:
Operate. The live view (`/view/<name>`) shows only the user's screen and stays plain.

## Audience and task

PMs and UX designers building a screen from real design-system components: select a region or component, add,
edit generated props, fix issues, save. Priority: instant clarity for a first-time user.

## Constraints

V2 step 2 (ADR 29): the panels move from Mantine to shadcn/ui on Tailwind. The canvas renders in its own iframe
(ADR 28) with the design system untouched; nothing of the panel theme reaches the frame except the canvas
chrome drawn over nodes (outline, name tab, region outlines). Layout, behaviour, keyboard support and
accessible names stay as they are. Light mode only; a dark "blueprint" mode is a later step. The user rejected
every tweakcn preset as not unique, and Graphite before it; this look was chosen and tuned by the user over
three rounds of A/B/C screens.

## Direction contract

THESIS: The builder is a drafting table. Warm paper, ink lines and a dot-grid desk, with a measured dose of
neo-brutalism: crisp 1px ink outlines and two hard-shadowed marks of attention. The white canvas page lies flat
on the desk like a drawing; the screen on it is the only thing in full colour.

OWN-WORLD: Paper app ground #f3f0e8, panels #f8f6f0, desk (canvas well) #e8e3d6 with a dot grid (1px dots,
#c4bba7-ish, 16px pitch). Ink #1d1c19 for text and for all outlines (1px on panels, fields, buttons, chips,
pills). Muted text #666153 (4.5:1 on paper). Drafting green #1f5c45 with paper text: switches on, selected
chips, focus rings. Highlighter yellow #ffd84d with ink text means "your attention goes here" and is used for
exactly three things: the Save button (1px ink border), the selection name tab (ink border), and the
current or hovered component row. Hard offset shadows (1.5px, no blur, ink) only on Save and the selection
tag. Red stays for issues, amber dot for unsaved, green #16794c for all-clear. IBM Plex Sans for UI and
headings (14px body, 13px secondary, 12-13px semibold section headings, 15-17px names), IBM Plex Mono for
small labels (category headings, ids, region names), self-hosted. Corners about 2px. Icons from Tabler.

STORY: The user sees what they can add, where it goes, what is selected and what is wrong, and acts on each in
seconds; yellow always points at the one thing to look at.

FIRST VIEWPORT: 56px paper top bar with a bottom ink hairline: green square logo + "Screen Builder", a
divider, "screens / name" on one line with an amber unsaved dot; right side: Open search field, layout
segmented control, undo/redo icon buttons, Export, Live view (outlined ink), yellow Save with a hard shadow.
Left 280-300px paper panel: "Components" heading with "mantine 9.9.0 · N", a search field, then a list
grouped by category (mono headings with counts): rows are names only (no monogram badges) with a quiet "+";
the current row is yellow; unavailable rows dimmed with their reason on hover and focus; "Adds to" note at the
bottom. Centre: canvas bar (Fit / Phone / Tablet / Desktop) above the dot-grid desk; the white page with a thin
1.5px ink frame and no shadow; regions as dashed grey outlines with small names top-right. Right 320px paper
panel: component name (17px semibold), mono id and parent line, move/delete outlined icon buttons, "Content"
and "Props" split by hairlines; enums as pill chips (selected green), booleans as green switches with
descriptions, inline code on a paper fill; issues docked at the bottom.
Signature: the selected node gets an ink outline with a yellow, ink-bordered, hard-shadowed name tab.

FORM: Drafting table + a little neo-brutalism, seed: none (pinned) — the user's picks: base "Drafting table";
1px ink outlines; hard shadows on Save and the selection tag only, 1.5px; yellow on hovered/current row; canvas
page thin ink frame, no shadow; selection ink outline + yellow tab; IBM Plex Sans headings; Save yellow with
ink border; no badges; paper top bar; 14px; dashed grey regions; light paper panels. Reference capture:
.impeccable/review/drafting-brutal-direction.png (from the HTML mock).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
