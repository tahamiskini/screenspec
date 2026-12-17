---
name: Screen Builder
description: A drafting table with a little neo-brutalism; the screen on the sheet is the only thing in full colour.
colors:
  ink: "#1d1c19"
  paper: "#f3f0e8"
  panel: "#f8f6f0"
  desk: "#e8e3d6"
  dot-grid: "#c4bba7"
  highlighter: "#ffd84d"
  drafting-green: "#1f5c45"
  muted-ink: "#666153"
  region-dash: "#8c8573"
  region-dash-hover: "#5f5a4b"
  sheet-white: "#ffffff"
  issue-red: "#d42f2f"
  unsaved-amber: "#d97706"
  all-clear-green: "#16794c"
typography:
  title:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.25
  headline:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  body-sm:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.3
  caption:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.375
  tab:
    fontFamily: "IBM Plex Sans, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: "14px"
  mono-heading:
    fontFamily: "IBM Plex Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.2
  mono:
    fontFamily: "IBM Plex Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  segment: "1px"
  sm: "2px"
  node: "4px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  sheet: "20px"
  desk: "28px"
components:
  button-outline:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "34px"
  button-outline-hover:
    backgroundColor: "{colors.desk}"
  button-save:
    backgroundColor: "{colors.highlighter}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "34px"
  button-save-clean:
    backgroundColor: "{colors.desk}"
  button-ghost-hover:
    backgroundColor: "{colors.desk}"
    textColor: "{colors.ink}"
  button-icon:
    rounded: "{rounded.sm}"
    size: "34px"
  field:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "0 10px"
    height: "32px"
  chip:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  chip-selected:
    backgroundColor: "{colors.drafting-green}"
    textColor: "{colors.paper}"
  segment-selected:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.segment}"
  switch-on:
    backgroundColor: "{colors.drafting-green}"
    rounded: "{rounded.pill}"
    width: "32px"
    height: "18px"
  switch-off:
    backgroundColor: "{colors.desk}"
  menu-item-highlighted:
    backgroundColor: "{colors.desk}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "6px 8px"
  component-row-current:
    backgroundColor: "{colors.highlighter}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "6px 8px"
  name-tab:
    backgroundColor: "{colors.highlighter}"
    textColor: "{colors.ink}"
    typography: "{typography.tab}"
    rounded: "{rounded.sm}"
    padding: "1px 6px"
  tooltip:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    padding: "4px 8px"
  count-badge:
    backgroundColor: "{colors.desk}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 8px"
    height: "18px"
  count-badge-issues:
    backgroundColor: "{colors.issue-red}"
    textColor: "{colors.sheet-white}"
  canvas-sheet:
    backgroundColor: "{colors.sheet-white}"
    rounded: "{rounded.sm}"
    padding: "20px"
---

# Design System: Screen Builder

## Overview

**Creative North Star: "The Drafting Table"**

The builder is a drafting table. Warm paper panels, ink lines and a dot-grid desk frame a white sheet that lies flat on the desk like a drawing; the screen being built on that sheet, rendered by the real design system (Mantine in v1), is the only thing in full colour. Everything the builder draws itself is ink on paper: 1px ink outlines on panels, fields, buttons, chips and pills, small corners (2px), and no blur anywhere.

On top of the drafting table sits a measured dose of neo-brutalism: exactly two marks carry a hard, unblurred 1.5px ink offset shadow, and a highlighter yellow points at the one thing to look at. Attention is rationed. Drafting green carries state (on, selected, focused), red is only for issues, amber only for unsaved, and the yellow is never decoration.

The system has two stylesheets with a hard border between them. The panels are Tailwind v4 on shadcn-derived Radix primitives, styled through tokens in `src/ui/theme.css`. The canvas is an iframe (ADR 28) whose document receives Mantine's CSS, the Plex font faces and `src/canvas/canvas.css`, and nothing else. Tailwind never enters the frame; Mantine never styles the panels (ADR 29).

**Key Characteristics:**
- Paper, panel and desk tones in warm greys; ink for text and every outline.
- 1px ink outlines instead of fills or shadows to separate things.
- Highlighter yellow on exactly three things; hard shadows on exactly two.
- Drafting green for on-states and focus rings.
- IBM Plex Sans for the interface, IBM Plex Mono for small labels and ids, self-hosted.
- Dense, 13–14px interface type; a three-column workbench around a dot-grid desk.

## Colors

A warm drafting palette: ink on paper, one green for state, one yellow for attention, and status colours used only for status.

### Primary
- **Drafting Green** (`drafting-green`): the state colour. Switches when on, selected chips, the logo square, and every focus ring (2px outline on buttons and switches; border plus a 3px ring at 30% on fields). Text on it is paper. It is `--primary` and `--ring` in the shadcn token set.

### Secondary
- **Highlighter Yellow** (`highlighter`): "your attention goes here". Also the text selection colour. See the Highlighter Rule for where it may appear.

### Neutral
- **Ink** (`ink`): all text, every border and outline in the panels (`--border` and `--input` are ink), the toolbar dividers, the tooltip fill, the selection outline and name-tab border on the canvas, the drop line while dragging.
- **Paper** (`paper`): the app ground: the top bar, the body, the issues dock and the "Adds to" footer, the component search field. Text on green is paper.
- **Panel** (`panel`): the side panels, buttons, fields, chips, menus, popovers and select lists. A touch lighter than paper so panels read as sheets laid on the ground.
- **Desk** (`desk`): the canvas column and well, the hover fill on outlined and ghost buttons, the highlighted item in menus, selects and the Open combobox, the off-state switch track, the well of segmented controls, inline code and read-only fields (at 60–70%).
- **Dot Grid** (`dot-grid`): 1px dots on a 16px pitch over the desk, scrolling with the well.
- **Muted Ink** (`muted-ink`): secondary text: notes, descriptions, counts, placeholders, ids and parent lines, region names, the status line. 4.5:1 on paper.
- **Region Dash** (`region-dash`) and **Region Dash Hover** (`region-dash-hover`): the dashed outlines of layout regions and empty hints on the canvas, and the quiet outline of a hovered node's ancestors.
- **Sheet White** (`sheet-white`): the canvas page inside the frame, the only pure white in the builder, so the design system's own whites read true.

### Status
- **Issue Red** (`issue-red`): issue icons, the issue count badge when non-zero, the issue stamp on canvas nodes, unknown-component outlines, invalid drop zones and their reason label, field errors, the delete button's hover, error alerts' border.
- **Unsaved Amber** (`unsaved-amber`): only the 7px dot after the screen name while there are unsaved changes.
- **All-Clear Green** (`all-clear-green`): only the "This screen matches the catalog" line in the issues dock.

### Named Rules
**The Highlighter Rule.** Highlighter yellow (with ink text) marks exactly three things: the Save button while there are unsaved changes, the selected node's name tab on the canvas (and its drag ghost), and the current or hovered row in the component list. Menus, selects, the Open combobox and every other hover use the desk tone. A fourth yellow thing means one of the three stops working. The one exception is a page of its own: the last step of the design-system wizard has a single yellow "Save design system" button, the page's only highlighted thing.

**The Ink Line Rule.** Separation is a 1px ink line: panel edges, the top bar's bottom edge, field and button borders, chip and pill outlines, menu and popover borders. Inside a panel, sections split with ink at 25% (props sections) or full ink (the docks at the bottom of each side panel).

**The Status Means Status Rule.** Red, amber and the all-clear green appear only for issues, unsaved changes and the all-clear line. Drafting green is state, not success.

## Typography

**Body Font:** IBM Plex Sans (with ui-sans-serif, system-ui)
**Label/Mono Font:** IBM Plex Mono (with ui-monospace, SFMono-Regular, Menlo)

**Character:** A technical sans with a drafting-room hand, paired with its own mono for the marginalia: category headings, ids, prop names, region names, keys. Both are self-hosted with `@fontsource` (Sans 400/500/600, Mono 400/500/600), imported by the panels' entry and also written into the canvas frame so the canvas chrome (name tab, region names, hints) letters in Plex. Inside the frame Plex is chrome only; the design system's components keep their own fonts.

### Hierarchy
- **Title** (600, 17px, 1.25): the selected component's name at the top of the props panel.
- **Headline** (600, 15px): the product name, the screen name in the top bar, the "Components" panel heading.
- **Body** (400, 14px, 1.45): the base size of the panels.
- **Body small** (400, 13px): buttons and menu items (buttons at 500), field text, field labels (500), notes; component rows at 13.5px.
- **Label** (600, 13px): section headings inside panels: Content, Props, Issues.
- **Caption** (400, 12px): field descriptions, counts, the status line, the footer note, the "Adds to" heading (600), tooltip text, unavailability reasons.
- **Tab** (600, 11px, 14px line): the selection name tab and the drag ghost.
- **Mono heading** (Plex Mono 600, 11px): component category headings, with the count in muted mono 400.
- **Mono** (Plex Mono 400, 12px): ids and parent lines, issue paths, prop names, inline code, code-valued fields; region names on the canvas at 11px/500 (600 when the region is selected); keys in `Kbd` at 11px.

### Named Rules
**The Mono Margin Rule.** Mono is for things that are names in the spec (ids, prop names, region names, paths, categories), never for running text or buttons.

## Layout

A full-height three-column workbench under a 56px top bar: components panel 300px, canvas column fluid, properties panel 320px. At 1100px and below the side panels narrow to 248px and 288px. At 1200px and below the toolbar's gaps tighten and Export and Live view collapse to 34px icon buttons with tooltips; at 1180px the product name hides behind the logo square.

The canvas column holds a centred canvas bar (Fit, Phone, Tablet, Desktop, with the width readout beside it) above the desk well, which has 28px padding, a stable scrollbar gutter on both edges, and the dot grid. The sheet is centred in the well, as wide as the chosen device and as tall as its content; a device wider than the well is scaled down to fit. Inside the frame the page has 20px padding; regions are a grid with 12px gaps, each region 16px padded with 12px between nodes (34px top padding while editing, to clear the region name).

Panel rhythm is 4px-based: 16px side padding in panels, 16px between top-bar groups (12px when narrow), 8–12px inside lists and fields, 4px inside popovers and menus. Each side panel ends in a docked footer on paper with a full ink top line: "Adds to" on the left, Issues on the right (the issue list scrolls at 200px).

## Elevation & Depth

Flat. Depth is drawn, not lit: ink outlines, a paper/panel/desk tonal step, and the white sheet framed by a 1.5px ink outline with no shadow, lying on the desk. Menus, popovers and select lists are ink-bordered panel boxes with no shadow; the tooltip is a solid ink box.

### Shadow Vocabulary
- **Hard ink offset** (`box-shadow: 1.5px 1.5px 0 #1d1c19`, `--hard-shadow` in the panels, `--sb-hard-shadow` in the frame): the Save button while dirty and the selection name tab. Nothing else.
- **Selected region ring** (`box-shadow: 0 0 0 1px #1d1c19` over a solid ink border): doubles a selected region's outline to 2px.
- **Issue inset** (`box-shadow: inset 0 0 0 1px rgb(212 47 47 / 0.7)`): table parts with issues, which have no wrapper to stamp.

### Named Rules
**The Two Shadows Rule.** Hard offset shadows sit only on Save (dirty) and the selection name tab, 1.5px, no blur, ink; on the wizard's last step, its Save design system button is the Save and takes the same shadow. When Save is clean it drops to the desk tone and loses its shadow.

## Shapes

Small, nearly square corners: 2px on buttons, fields, menus, popovers, alerts, the sheet, regions, the name tab and drop zones; 1px on the selected segment inside a segmented control; 4px on canvas node wrappers, whose dashed outline sits 2px outside the component. Pills (999px) for chips, switches, count badges and the issue stamp. Outlines are 1px ink; selection is 2px solid ink; hover on the canvas is 1px dashed. Icons are Tabler only: 16px in toolbar icon buttons and on alerts and issues, 14px inside text buttons, fields and rows, stroke 1.75 (2 on small marks).

## Components

### Buttons
Ink-outlined, quiet, and the same height as the toolbar's controls.
- **Shape:** 2px corners, 1px ink border, 34px tall, 12px side padding; icon buttons 34px square, small icon buttons 28px.
- **Outline (default):** panel fill, ink text, 13px medium; hover fills desk. Used for Export, Live view, undo/redo, move and delete.
- **Save (highlight variant):** yellow fill, ink border, ink text, hard ink shadow; hover darkens to 95% brightness. Disabled (clean or saving) it turns desk with a 30% ink border, 40% ink text and no shadow. There is one highlight button in the app.
- **Ghost:** no border until it needs one; hover fills desk.
- **Focus:** 2px drafting-green outline, 2px offset. Delete turns red on hover.

### Chips and segmented controls
- **Segmented control:** a desk well with a 1px ink border and 2px inner padding; items are muted 13px text, the chosen one on a panel fill, semibold ink, 1px corners. Used for screen layout and device width.
- **Chips:** pill, 1px ink border, panel fill, 12px; hover desk; selected chip drafting green with paper text. Used for enum props.

### Inputs / Fields
- **Style:** panel fill, 1px ink border, 2px corners, 32px tall, 10px side padding, 13px ink text, muted placeholder.
- **Focus:** border turns drafting green with a 3px green ring at 30%.
- **Error / Disabled / Read-only:** `aria-invalid` turns the border red (ring red at 30%); disabled at 30% ink border and 50% text; read-only on desk at 60%.
- **Select:** the field look as a button with a chevron; the list is an ink-bordered panel box, highlighted item on desk, chosen item with a check.
- **Switch:** 32×18 pill with an ink border, desk track and paper thumb when off; green track when on.
- **Field stack:** label (13px medium), optional muted 12px description, the control, optional red 12px error.

### Navigation (top bar)
Paper, 56px, a 1px ink bottom line. Left: green logo square and product name, an ink divider, then "screens /" in muted text and the screen name as an inline field (transparent until hovered or focused) with the amber unsaved dot. Right: the Open combobox, a new-screen icon button, a design-systems icon button (stacked layers, 34px, a real link to `/design-systems`, tooltip "Design systems"), the layout segmented control, an ink divider, undo/redo, Export, Live view (shown only when the saved screen is clean), Save, and the status line in muted 12px (red on error).

### Design systems pages (signature)
`/design-systems` and `/design-systems/new` share the top bar (brand, a ghost way back, the page title, a mono hint at the right). The list is a ink-outlined table on the panel tone: a paper header row with mono column names (NAME, SOURCE, COMPONENTS, STATUS), 1px ink-at-25% row lines, desk wash on hover. Built-in rows carry an outline "Built in" badge and the line "Read-only", and have no actions; a changed folder row says "Folder changed: <version> available" with small Refresh and Edit buttons. Status is text with a quiet check; only an error turns red.

`/design-systems/<name>` is a 760px column: a facts list (source, library, installed and catalog versions, hand-written `frame.tsx` and `adapter.ts` with a note that the frame overrides the theme), then "Refresh the catalog". Refresh shows the diff report first, in the issues dock's manner: a quiet list, red only for what breaks (removed components, removed props, saved screens that would no longer match), and the highlight "Write new catalog" button appears under it with a line saying the old catalog stays. A built-in design system shows "Built in, read-only" and nothing else.

The wizard has a **step rail** (248px, panel tone, an ink right edge): a numbered list of buttons where the current step is `aria-current="step"` with a 3px green left bar, a paper wash, a green number disc and bold text, finished steps show an ink disc with a check, and steps that cannot be opened yet dim. The body is a single column (max 960px) on paper under a 17px title and a muted one-line lede; the footer is a 60px paper strip with an ink top line: Back, "Step n of 6" (or what saving will mark) in muted 12px, and Next.

**State badges** show a component's four checks (found, types read, import resolves, renders) in the pick step: a met one is an ink-outlined pill with a check; one that is not met or not known yet is a dashed muted pill with the reason in its title, never red, because a component that does not draw yet stays selectable. Cards of picked components get the 2px green inset outline; each holds a live preview in a white sheet with a 35% ink hairline, and the library's CSS never reaches the panels (the preview is an iframe).

Choice cards (source, spacing) are radio inputs in ink-outlined panels that get the green inset outline when checked. Native checkboxes and radios are drawn with `ui/checkbox.tsx`: a 16px ink square (circle for radios), green when checked. Code the wizard shows (the `frame.tsx` template, the TSX a spacing choice writes) sits in an ink block with paper mono text, the only dark fill in the panels.

### Component list (signature)
Grouped by category under mono headings with counts. Rows are names only with a quiet "+" that darkens on hover; the current, hovered or focused row is yellow. Unavailable rows dim to 50% with a not-allowed cursor and show their reason on hover and focus; they stay focusable. A row being dragged goes transparent at 35% opacity.

### Selection on the canvas (signature)
The selected node gets a 2px solid ink outline, offset 2px, and a yellow, ink-bordered, hard-shadowed name tab ("Button · n8" with a drag handle) sitting on the top-right of the outline. Hover draws a 1px dashed outline: region-dash on every hovered ancestor, ink on the innermost. Regions are dashed region-dash boxes with their name in small mono at the top right; a selected region turns solid ink, doubled. Issues show as a red pill stamp with a white rim at the node's top-right corner. While dragging, the ghost is the name tab over a faint white box the size of the source, the drop line is solid ink, a target container gets a 2px dashed ink zone on a 6% ink wash, and a denied drop is red with its reason in a red label.

### Issues dock
A paper footer with an ink top line: "Issues" with a pill count badge (desk with an ink outline at zero, solid red with white text when there are issues), then either the all-clear line in green or a list of issue buttons (red icon, message, mono path) that hover to desk and focus with the green outline.

### Composition conventions
- **Primitives in `src/ui/` extend native elements:** props typed as `ComponentPropsWithRef<'button'>` (or the matching element or Radix part), the rest spread onto the element, safe defaults set (`type="button"`), `className` merged through `cn`, variants through `cva`, `asChild` where a link or custom child needs the look. Controls use `value`/`onChange` or Radix's `checked`/`onCheckedChange`. Primitives never import the store or app code.
- **Each panel is a container, a domain hook and presentational views:** `ComponentCase.tsx` + `use-component-case.ts` + `case-view.tsx`; `PropsPanel.tsx` + `use-node-panel.ts` + `props-view.tsx`; `IssuesDock.tsx` + `use-issues-dock.ts` + `issues-view.tsx`; `Toolbar.tsx` + `use-toolbar.ts` + `toolbar-parts.tsx`. Views are small slot-taking pieces styled with Tailwind utilities on the theme tokens.
- **Canvas chrome is plain CSS** in `canvas.css` with its own `--sb-*` variables mirroring the panel tokens, because the frame has no Tailwind and no `theme.css`. `builder.css` holds only the drag layer, which Tailwind classes can't express.

## Do's and Don'ts

### Do:
- **Do** take colours from the tokens in `src/ui/theme.css` (`ink`, `paper`, `panel`, `desk`, `highlight`, `primary`, `muted-foreground`, `danger`) and keep the frame's `--sb-*` copies in `canvas.css` equal to them.
- **Do** separate with 1px ink lines and step tone between paper, panel and desk instead of adding shadows.
- **Do** use drafting green for on-states, selected chips and every focus ring.
- **Do** use the desk tone for hover and for the highlighted item in menus, selects and comboboxes.
- **Do** put new building blocks in `src/ui/` as native-extending primitives, and give a new panel a domain hook plus presentational views.
- **Do** keep motion to 120ms ease-out colour and outline transitions on the canvas, and zero under `prefers-reduced-motion`.

### Don't:
- **Don't** add a fourth yellow thing: no yellow menu items, badges, banners or hovers beyond the component list.
- **Don't** add hard offset shadows anywhere but Save (dirty) and the selection name tab, and don't blur any shadow.
- **Don't** let Tailwind classes or `theme.css` into the canvas frame, and don't import Mantine's CSS or provider into the panels; Mantine renders only inside the frame and on the live view page.
- **Don't** style the design system's components with the builder's fonts or tokens; Plex in the frame is for chrome only.
- **Don't** use red, amber or the all-clear green for anything but issues, unsaved changes and the all-clear line.
- **Don't** add monogram badges or icons to component rows; rows are names with a quiet "+".
- **Don't** give the canvas sheet a shadow; it is framed by a 1.5px ink outline and lies flat on the desk.
