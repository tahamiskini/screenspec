---

name: Screen Builder
description: A composing room for building screens from a real design system's components.
colors:
press-vermilion: "#d2401f"
vermilion-soft: "#fbb9a8"
vermilion-deep: "#9a2c14"
vermilion-wash: "#fff0ec"
slate: "#2f6f8f"
press-ink: "#1d2329"
ink-raised: "#2b333b"
ink-rule: "#3b4652"
galley-steel: "#e4e7ea"
steel-light: "#f2f4f6"
steel-rule: "#c9cfd5"
steel-mute: "#5b6672"
ink-mute: "#aab3bc"
forme-paper: "#ffffff"
typography:
title:
fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif"
fontSize: "16px"
fontWeight: 700
lineHeight: 1.3
brand:
fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif"
fontSize: "14px"
fontWeight: 700
body:
fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif"
fontSize: "13px"
fontWeight: 400
lineHeight: 1.5
control:
fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif"
fontSize: "12px"
fontWeight: 400
caps:
fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif"
fontSize: "11px"
fontWeight: 600
letterSpacing: "0.08em"
stamp:
fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif"
fontSize: "11px"
fontWeight: 700
fontFeature: "tnum"
rounded:
tab: "2px"
case: "3px"
sheet: "4px"
spacing:
xs: "4px"
sm: "8px"
md: "12px"
lg: "16px"
xl: "24px"
components:
button-save:
backgroundColor: "{colors.press-vermilion}"
textColor: "{colors.forme-paper}"
rounded: "{rounded.sheet}"
height: "30px"
button-save-disabled:
backgroundColor: "{colors.ink-raised}"
textColor: "#8c97a3"
toolbar-input:
backgroundColor: "{colors.ink-raised}"
textColor: "{colors.steel-light}"
rounded: "{rounded.sheet}"
height: "30px"
toolbar-icon:
textColor: "{colors.steel-rule}"
size: "30px"
compartment:
backgroundColor: "{colors.forme-paper}"
rounded: "{rounded.case}"
height: "104px"
lockup-tab:
backgroundColor: "{colors.press-vermilion}"
textColor: "{colors.forme-paper}"
typography: "{typography.caps}"
rounded: "{rounded.tab}"
padding: "1px 6px"
issue-stamp:
backgroundColor: "{colors.press-vermilion}"
textColor: "{colors.forme-paper}"
typography: "{typography.stamp}"
rounded: "{rounded.case}"
size: "18px"
count-stamp-clear:
backgroundColor: "{colors.slate}"
textColor: "{colors.forme-paper}"
rounded: "{rounded.case}"
---

# Design System: Screen Builder

## Overview

**Creative North Star: "The Job Case"**

The builder is a composing room. The component list is a type case of compartments, the canvas is the forme (a white sheet on galley steel), and the component being edited is locked up with vermilion quoins and a name tab. An ink-black toolbar heads the room; everything else is steel, white and thin rules. It is dense and aligned, an Operate-mode desktop tool, and it recedes so the screen being built stays the hero.

The canvas is the truth: the builder frames, labels and stamps the design system's components but never tints or restyles them. Mantine stays the builder's UI kit, with two colours added (vermilion, ink) and no default changed. State is carried by line form and by one rare accent, not by fills or glows.

**Key Characteristics:**

- Ink toolbar (48px), steel case (248px), white forme on steel, white props panel (320px).
- One accent, press vermilion, reserved for lock-up, Save, issues and the insertion target.
- Line form carries state: solid selected, dashed hover or region chase, dotted unknown.
- Small tracked caps only for region and section names.
- 120ms stepped transitions; none under reduced motion.

## Colors

A cool steel-and-ink neutral range with one warm press accent and one quiet slate.

### Primary

- **Press Vermilion** (press-vermilion): the selected node's quoins and name tab, the selected region's label, the Save button, issue stamps and the issue count, issue icons, the unsaved dot, the unknown-component dotted outline, and the "Adds to" arrow. Mantine scale `vermilion`, shade 6.
- **Vermilion Soft / Deep / Wash**: soft is the toolbar error text and the node-error border; deep on wash is the node-error message. Error surfaces only.

### Secondary

- **Slate** (slate): focus rings everywhere, the zero-issue count and the "matches the catalog" line. Quiet information, never alarm.

### Neutral

- **Press Ink** (press-ink): toolbar ground, body text, selected-region border, compartment hover border. Ink Raised and Ink Rule are the toolbar's inputs, segmented control, hover fills and group dividers.
- **Galley Steel** (galley-steel): case panel and forme ground; soft dividers inside white panels. Steel Light is the issues dock.
- **Steel Rule** (steel-rule): panel borders, compartment borders, the sheet's ring.
- **Steel Mute** (steel-mute): secondary text, captions, caps labels, placeholders on light grounds (5.9:1 on white, 4.7:1 on steel).
- **Ink Mute** (ink-mute): status text, placeholders and input icons on the ink toolbar (7.5:1 on ink).
- **Forme Paper** (forme-paper): the sheet, compartments, the props panel.

### Named Rules

**The Lock-Up Rule.** Vermilion marks only what is locked up, what must be saved, what is wrong, and where an add will land. Never use it for decoration, hover, focus or ordinary links.

**The Untouched Forme Rule.** Nothing the builder paints may change a component inside a region: no tint, no filter, no opacity, no theme override. Builder marks sit outside the component's box (outline offset, absolutely placed quoins, tabs and stamps).

**The Contrast Floor Rule.** Text holds 4.5:1 on its ground, placeholders included: steel-mute on light grounds, ink-mute on ink.

## Typography

**Body Font:** Mantine's default system sans stack (one workhorse face, no display face).

**Character:** One sans throughout; hierarchy comes from weight, size and tracked caps, not from a second family.

### Hierarchy

- **Title** (700, 16px, 1.3): the props panel heading (component, region or "Screen").
- **Brand** (700, 14px): the toolbar name beside the vermilion case mark.
- **Body** (400, 13px, 1.45-1.55): notes, steps, issue messages, "Adds to" target (500).
- **Control** (12px): Mantine `xs` controls, status, compartment names (600), captions.
- **Caps** (600, 11px, 0.08em, uppercase, steel-mute): section names (Components, Adds to, Content, Props, Issues) and region labels.
- **Stamp** (700, 11px, tabular numerals): issue stamps and counts.

### Named Rules

**The Caps-For-Names Rule.** Tracked caps name a region or a panel section, and nothing else.

## Layout

A fixed three-column grid under a 48px toolbar: 248px case, flexible forme, 320px props (216px / 288px below 1100px). The forme has 24px padding around a sheet with 20px padding; regions stack with 12px gaps and 16px padding (34px top in edit mode to clear the caps label). The case is a two-column grid of 104px compartments with 8px gaps. Panel heads and sections use 16px padding with soft-rule dividers. Issues dock at the bottom of the right panel, capped at 200px. Spacing runs on 4 / 8 / 12 / 16 / 24.

## Elevation & Depth

Flat by default; depth is tonal (white on steel) and drawn with 1px rules. Two shadows only.

### Shadow Vocabulary

- **Sheet** (`box-shadow: 0 0 0 1px #c9cfd5, 0 2px 6px rgb(29 35 41 / 0.08)`): the forme sheet resting on steel.
- **Compartment lip** (`box-shadow: 0 1px 0 rgb(29 35 41 / 0.06)`): a hairline under each case compartment.

### Named Rules

**The Quiet Overlay Rule.** Unselected regions quiet one step with a white overlay (`rgb(255 255 255 / 0.45)`) above the content, never with opacity, so stamps and quoins stay at full strength.

## Shapes

Square-shouldered: 2px name tabs, 3px compartments, regions, stamps and hints, 4px sheet and Mantine controls. The unsaved dot is a 6px square. Quoins are 10px L-shaped corners of 2px vermilion line set 5px outside the node.

## Components

### Buttons

- **Save (primary):** vermilion filled Mantine `xs` button with a floppy icon; disabled when clean, then ink-raised with #8c97a3 text. The only filled accent button.
- **Toolbar icons:** transparent 30px action icons in steel-rule; hover fills ink-raised and turns white; disabled #6e7a87.
- **Panel actions (move, delete):** Mantine `default` action icons; delete hover turns ink, not red.

### Inputs / Fields

- **Toolbar:** ink-raised fields with ink-rule borders and steel-light text; focus border #8cb9d0.
- **Props panel:** stock Mantine `xs` controls on white, dimmed and placeholder colours remapped to steel-mute.
- **Focus:** a 2px slate outline, 2px offset, on every focusable element.

### Navigation

- **Layout switch:** a segmented control on ink-raised; the active segment is a steel indicator with ink text.
- **Status:** 12px ink-mute text at the toolbar's right; a vermilion square precedes it when unsaved; errors in vermilion-soft. "Live view" link in steel-light.

### Type Case Compartment (signature)

A white 104px cell with a live, inert miniature of the real component above a 12px/600 name row and a plus. The whole cell is the button; hover or focus darkens the border to ink, press nudges it down 1px. Below the grid, "Adds to" names the insertion target behind a vermilion arrow.

### Forme Regions and Lock-Up (signature)

Regions in edit mode are 1px dashed chases (#b4bcc4, #8c97a3 on hover) with a caps label at top right. The selected region goes solid ink and its label turns vermilion; others take the quiet overlay. Nodes show a dashed #8c97a3 outline on hover; the selected node shows four vermilion quoins and a vermilion name tab above its top-right corner; unknown components get a dotted vermilion outline. Issue stamps sit on the node's top-right corner: an 18px vermilion square with a white 2px border.

### Issues Dock

Steel-light dock with a caps heading and a count stamp (vermilion with issues, slate at zero). Each issue is a row with a vermilion warning icon, 13px message, 600 suggestion and an 11px mute path; hover fills steel.

## Do's and Don'ts

### Do:

- **Do** reserve press vermilion (#d2401f) for lock-up, Save, issue stamps and counts, the unsaved dot and the "Adds to" marker.
- **Do** use slate (#2f6f8f) for focus rings and calm, all-clear information.
- **Do** carry state in line form: solid for selected, dashed for hover and region chases, dotted for unknown.
- **Do** quiet unselected regions with the white overlay, not opacity.
- **Do** run state changes on the 120ms two-step transition (`120ms steps(2, end)`), and zero it under reduced motion.
- **Do** keep text, placeholders included, at 4.5:1 or better (#5b6672 on light grounds, #aab3bc on ink).

### Don't:

- **Don't** tint, filter, fade or theme-override anything rendered inside a region.
- **Don't** change Mantine's defaults in the builder theme; add colours beside them.
- **Don't** use a blue selection box, a glow or a fill to show selection.
- **Don't** use vermilion for hover, focus or decoration.
- **Don't** use tracked caps for anything but region and section names.
