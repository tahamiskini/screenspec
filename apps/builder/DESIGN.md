---
name: Screen Builder
description: A quiet white workbench where the only colour on screen is the screen being built.
colors:
  graphite: "#0a0a0a"
  graphite-hover: "#262626"
  paper-white: "#ffffff"
  app-ground: "#fafafa"
  canvas-well: "#f2f2f2"
  hover-wash: "#f5f5f5"
  soft-fill: "#ececec"
  focus-halo: "#e0e0e0"
  hairline: "#eaeaea"
  control-border: "#d4d4d4"
  hover-outline: "#8a8a8a"
  muted-ink: "#5c5c5c"
  issue-red: "#d42f2f"
  unsaved-amber: "#d97706"
  clear-green: "#16794c"
typography:
  title:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.3
  headline:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.2
  body:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  body-sm:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.4
  annotation:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.2
  code:
    fontFamily: "var(--mantine-font-family-monospace)"
    fontSize: "12px"
    fontWeight: 400
rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "10px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  well: "28px"
components:
  button-primary:
    backgroundColor: "{colors.graphite}"
    textColor: "{colors.paper-white}"
    rounded: "{rounded.sm}"
    height: "34px"
  button-primary-hover:
    backgroundColor: "{colors.graphite-hover}"
  button-primary-disabled:
    backgroundColor: "{colors.soft-fill}"
    textColor: "{colors.hover-outline}"
  button-outline:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.graphite}"
    rounded: "{rounded.sm}"
    height: "34px"
  button-outline-hover:
    backgroundColor: "{colors.hover-wash}"
  icon-button:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.muted-ink}"
    rounded: "{rounded.sm}"
    size: "28px"
  input-field:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.graphite}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    height: "32px"
  chip:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.muted-ink}"
    rounded: "{rounded.pill}"
    padding: "3px 10px"
  chip-selected:
    backgroundColor: "{colors.graphite}"
    textColor: "{colors.paper-white}"
  list-row:
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "6px 8px"
  list-row-hover:
    backgroundColor: "{colors.hover-wash}"
  monogram:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.muted-ink}"
    rounded: "{rounded.sm}"
    size: "28px"
  name-tab:
    backgroundColor: "{colors.graphite}"
    textColor: "{colors.paper-white}"
    typography: "{typography.annotation}"
    padding: "2px 8px"
  count-stamp:
    backgroundColor: "{colors.issue-red}"
    textColor: "{colors.paper-white}"
    rounded: "{rounded.pill}"
    padding: "0 8px"
  count-stamp-zero:
    backgroundColor: "{colors.soft-fill}"
    textColor: "{colors.graphite}"
  canvas-sheet:
    backgroundColor: "{colors.paper-white}"
    rounded: "{rounded.lg}"
    padding: "20px"
---

# Design System: Screen Builder

## Overview

**Creative North Star: "Graphite"**

The builder is a quiet white workbench. Its chrome is black, white and grey, so the only hue on screen comes
from the design system's components on the canvas. White panels sit on a near-white ground around a grey
canvas well; a white sheet with a soft shadow holds the screen. Black is the accent and is spent on very
little: Save, the selected node's outline and name tab, selected chips and switches that are on.

Density is that of a desktop tool: 14px body, 13px controls, 12px meta, compact rows, 1px borders. Headings
are sentence case and semibold. Nothing uses caps, letter-spacing or a second typeface; code is the only
other face.

The canvas belongs to the design system. The builder's Mantine theme is empty, and chrome styles are scoped to
the toolbar, the panels and portal dropdowns, so a Mantine component on the canvas looks the way it does in
the real app.

**Key Characteristics:**

- Black, white and grey chrome; colour only on the canvas and in status signals.
- Black accent with white ink, used for selection and the one primary action.
- System sans throughout, five sizes between 11px and 17px, weights 400, 500 and 600.
- 6px radii, 1px hairlines and control borders, flat panels.
- A dashed outline means "editable target", a solid black one means "selected".

## Colors

A greyscale ramp from white to graphite, with three small status colours.

### Primary

- **Graphite** (`graphite`): text, focus outlines, the selected node's outline, the name tab, Save, selected
  chips, switches on, the logo square, text selection. On hover a filled graphite control lightens to
  **Graphite Hover** (`graphite-hover`).

### Neutral

- **Paper White** (`paper-white`): toolbar, side panels, inputs, outline buttons, the canvas sheet, ink on
  graphite.
- **App Ground** (`app-ground`): behind the panels, the Open field, the component search, the segmented
  control track, the "Adds to" note and the issues dock.
- **Canvas Well** (`canvas-well`): the centre area around the sheet. The only mid-tone surface.
- **Hover Wash** (`hover-wash`) and **Soft Fill** (`soft-fill`): row and button hover; menu hover, disabled
  Save and the zero issue count.
- **Hairline** (`hairline`): panel edges, section rules, the toolbar divider.
- **Control Border** (`control-border`): borders of inputs, buttons, chips, monograms, the empty-region hint.
- **Hover Outline** (`hover-outline`): dashed hover outline on canvas nodes and regions, chip border on hover.
  Also the disabled Save label.
- **Muted Ink** (`muted-ink`): secondary text, counts, descriptions, placeholders, region names (4.5:1 or
  better on every chrome surface).
- **Focus Halo** (`focus-halo`): the 3px ring outside a focused field.

### Status

- **Issue Red** (`issue-red`): issue icons and counts, the issue stamp on a node, invalid drop zones, field
  errors, unknown nodes, panel error borders, delete hover.
- **Unsaved Amber** (`unsaved-amber`): only the 7px unsaved dot next to the screen name.
- **Clear Green** (`clear-green`): only the "matches the catalog" line when there are no issues.

### Named Rules

**The Only Hue Rule.** The chrome has no hue of its own. Any colour other than the three status colours comes
from the design system on the canvas.

**The One Dark Thing Rule.** Graphite fills appear only on Save, the selected node's name tab, selected chips,
switches that are on and the logo. If two graphite fills compete for attention outside those, one is wrong.

**The Status Is Small Rule.** Red, amber and green mark state at small sizes (icons, dots, counts, borders,
one line of text). They never fill a panel or a button.

## Typography

**Body Font:** system-ui, -apple-system, Segoe UI, Roboto, sans-serif
**Mono Font:** Mantine's monospace stack (`--mantine-font-family-monospace`)

**Character:** One plain system face at tool sizes, so the chrome reads like the OS and the canvas type reads
as the product.

### Hierarchy

- **Title** (600, 17px, 1.3): the selected component's name at the top of the props panel.
- **Headline** (600, 15px, 1.2): the brand name, the screen name in the breadcrumb, panel titles.
- **Body** (400, 14px, 1.45): base size in the toolbar and panels; component names in the list at 13.5px.
- **Body small** (400 or 500, 13px): controls, field labels (500), section titles (600), notes, issue
  messages, menu options.
- **Label** (12px): group headings in the list (600), counts, descriptions, the status line, issue paths
  (400). The segmented control uses 12.5px.
- **Annotation** (11px, 500): region names, the name tab, monograms (600), the issue stamp (700). Only on or
  next to the canvas.
- **Code** (12px mono): backtick spans in prop descriptions, JSON fields, part names in drag previews.

### Named Rules

**The Sentence Case Rule.** Headings, group names and labels are sentence case at their natural tracking. No
uppercase labels, no letter-spacing.

**The Tabular Count Rule.** Counts, ids and issue numbers use `tabular-nums`.

**The Backtick Rule.** Text from the catalog that contains backtick spans renders them as inline `<code>`
(light grey fill, 4px radius), never as raw backticks.

## Layout

A three-column grid under a 56px toolbar: left panel 300px, flexible canvas, right panel 320px, filling the
viewport height. Each panel scrolls on its own. Below 1100px the side panels narrow to 248px and 288px.

The toolbar runs left to right: logo and name, a divider, breadcrumb (`screens /` then the editable name and
unsaved dot), then a right group: Open field, layout segmented control, divider, undo and redo, Export, Live
view, Save, and a one-line status that truncates at 160px. Below 1200px Export, Live view and new-screen
buttons collapse to 34px icon squares (their `aria-label` keeps the name), gaps tighten to 12px and 6px, and
the name field narrows to 150px. Below 1180px the brand name hides, leaving the logo.

Spacing steps are 4, 8, 12 and 16px. Panel content sits 16px from the panel edge; sections in the props panel
are 18px apart with a hairline and 14px above their title. The canvas well has 28px padding, the sheet 20px,
and regions 16px with 12px between children. Docks (Adds to, Issues) sit at the bottom of their panel on app
ground with a hairline above.

## Elevation & Depth

Flat by default. Depth comes from tone (white panel, near-white ground, grey well) and 1px lines. A few
shadows lift things that float or that hold the user's work.

### Shadow Vocabulary

- **Sheet** (`box-shadow: 0 0 0 1px rgb(10 10 10 / 0.08), 0 6px 20px rgb(10 10 10 / 0.08)`): the canvas
  sheet. The largest resting shadow.
- **Menu** (`box-shadow: 0 8px 24px rgb(10 10 10 / 0.1)`): dropdowns and menus, which open in a portal.
- **Drag ghost** (`box-shadow: 0 8px 20px rgb(10 10 10 / 0.18)`): what follows the pointer while dragging.
- **Segment thumb** (`box-shadow: 0 1px 2px rgb(10 10 10 / 0.14)`): the white thumb in the layout control.
- **Focus halo** (`box-shadow: 0 0 0 3px` Focus Halo): fields and the search box, with a graphite border.

### Named Rules

**The Resting Flat Rule.** Panels, rows, buttons and chips have no shadow. A shadow means the thing floats
(menu, drag) or is the work (sheet).

## Shapes

Gently rounded rectangles (6px) for every control, row, monogram and panel error box. Inner pieces step down
to 4px: the segment thumb, menu options, inline code, the drop reason and the name tab's top corners.
Containers on the canvas step up: dashed regions 8px, the sheet 10px. Chips, counts and the issue stamp are
full pills. Borders are 1px; the selected node and focus outlines are 2px.

Dashed lines mean an editable target: regions at rest, nodes on hover, the empty-region hint, a valid drop
zone. Solid graphite means selected.

## Components

### Buttons

- **Shape:** 6px radius, 34px tall in the toolbar, 13px medium label, 16px Tabler icon.
- **Primary (Save):** graphite fill, white label. Hover lightens to graphite hover. Disabled is soft fill with
  a grey label. One per screen.
- **Outline:** white with a control border and graphite label; hover wash on hover; disabled drops to a
  hairline border and grey label. Used for every other action, including error fallbacks.
- **Icon button:** 28px outlined square with a muted icon; hover darkens the icon. The delete button turns red
  on hover.
- **Focus:** 2px graphite outline, 2px offset, on every chrome control.

### Segmented control

- **Style:** app-ground track with a hairline border and 2px inset; the active option is a white thumb with
  the segment shadow, its label 600 graphite. Inactive labels are 400 muted and darken on hover.

### Chips

- **Style:** pill, 12px label, white with a control border and muted text; hover darkens text and border.
- **Selected:** graphite fill, white text. Used for enum props.

### Inputs / Fields

- **Style:** 32px, white, control border, 6px radius, 13px text; muted placeholder at full opacity. JSON
  fields switch to 12px mono. The Open field and component search use app ground instead of white.
- **Focus:** graphite border plus a 3px focus halo; the browser outline is suppressed inside inputs.
- **Error:** red border and a 12px red message below; the text stays graphite.
- **Labels:** 13px medium label, 12px muted description. Descriptions render backtick spans as inline code.
- **Switches:** off track is grey (#8a8a8a), on track is graphite.
- **Screen name:** borderless 15px semibold input in the breadcrumb that shows a control border on hover and
  the field focus on focus; red text and border when the name is invalid.

### Component list

- **Row:** full-width button, 6px radius, 28px outlined monogram (two letters, distinct across the catalog),
  the name, and a muted plus that darkens on hover. Hover wash on hover; focus draws a 2px graphite outline
  inside the row.
- **Unavailable:** the row dims to 50% with a not-allowed cursor; the reason appears below the name on hover
  and focus, linked with `aria-describedby`.
- **Groups:** 12px semibold sentence-case heading with a muted tabular count on the right.

### Canvas chrome

- **Region:** dashed light-grey border, 8px radius, its name at 11px muted in the top-right. Hover darkens the
  dash; selected turns solid graphite with a 1px graphite halo and a 600 graphite name.
- **Node:** a 1px dashed outline 3px outside on hover; selected is a 2px solid graphite outline.
- **Name tab:** graphite tab with 11px white text, top corners rounded, sitting on the top-right of the
  selected node's outline, with a drag handle.
- **Issue stamp:** red pill with white 11px bold count and a white ring, at the node's top-right corner.
- **Drag and drop:** sources fade to 35%; a graphite line or dashed graphite zone shows the drop target; an
  invalid zone turns red with a small red reason label.

### Issues dock

- **Style:** app ground at the bottom of the props panel. "Issues" title with a red pill count (soft fill
  when zero). Each issue is a button with a red warning icon, the message, a bold suggestion and a muted
  path. With no issues, one green line with a check icon.

### Error fallback

- **Style:** white box with a red 1px border and 6px radius, a red warning icon and semibold title, the
  message in muted text, and an outline button to retry. The whole-app fallback centres at 480px.

### Motion

State changes (background, border, outline, colour) use 120ms ease-out. Reduced motion sets it to 0ms. There
are no entrance animations.

## Do's and Don'ts

### Do:

- **Do** keep `createTheme({})` empty and style chrome only through builder.css and `classNames` scoped to
  the toolbar, panels and portal dropdowns.
- **Do** use graphite for selection and the single primary action, and white ink on it.
- **Do** use Tabler icons, 14px inside inputs and small marks, 16px in buttons and lists.
- **Do** keep status colours small: icons, dots, counts, borders, one line of text.
- **Do** give new controls the 2px graphite focus outline (or graphite border plus focus halo for inputs).
- **Do** show why something is unavailable in visible text, linked to the control.

### Don't:

- **Don't** change Mantine theme defaults or style anything inside a region; the canvas must match the real
  app.
- **Don't** add a hue to the chrome: no blue accent, no tinted panels, no gradients.
- **Don't** use a dark toolbar or dark panels.
- **Don't** use uppercase labels, letter-spacing, or a second sans or display face.
- **Don't** add shadows to panels, rows, buttons or chips.
