---

version: 1
slug: "src-main-tsx"
primary_target: "src/main.tsx"
related_targets: ["src/editor/Editor.tsx"]
---

## Scope

The builder app (`/`): toolbar, component case, canvas, props panel, issues. Mode: Operate. The live view
(`/view/<name>`) shows only the user's screen and stays plain.

## Audience and task

PMs and UX designers building a screen from real design-system components: select a region or component, add,
edit generated props, fix issues, save. Priority: instant clarity for a first-time user.

## Constraints

Mantine stays the builder's UI library. The canvas must render the design system's components untouched; the
world never tints or restyles what is inside a region.

## Direction contract

THESIS: The builder is a composing room: the component list is a type case, the canvas is the forme, and the
component being edited is locked up. It refuses the grey Figma clone with a blue selection box.

OWN-WORLD: Ink-black toolbar (#1d2329), galley-steel panels (#e4e7ea ground, #c9cfd5 rules), white forme,
press vermilion (#d2401f) only for lock-up, primary action and issue stamps, slate blue (#2f6f8f) for
quiet info. One workhorse sans; small tracked caps only for region and section names. Thin rules, 3-4px
radii, dense but aligned.

STORY: The user sees what they can add, where it will go, what is selected and what is wrong, and can act
on each within seconds.

FIRST VIEWPORT: 48px ink toolbar (name, Save in vermilion, Open, New, undo/redo, layout segmented control,
status). Left 248px: a two-column grid of compartments with live miniatures of each component, then an
"Adds to" line naming the target. Centre: white forme on steel, regions as dashed chases with caps labels.
Right 320px: props with a header (name, id, parent, move/delete), then issues docked at the bottom.
Signature: vermilion quoin corners plus a name tab lock up the selected node; other regions quiet one step;
issue counts stamp onto nodes. Raises: line form carries state (solid selected, dashed hover, dotted
unknown); 120ms stepped state changes.

FORM: Job Case, position 7 of 7 on my resonance list, seed:4efc84bd7d7f0643.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
