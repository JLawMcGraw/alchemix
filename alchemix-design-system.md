# Molecular Mixology (AlcheMix) — Design System

**Version**: v1.37.0
**Last Updated**: December 31, 2026

The values in `src/styles/globals.css` are the ones the app uses. If this document disagrees with them, it is out of date.

---

## Overview

AlcheMix is a cocktail inventory and recipe management application with a "Molecular Mixology" design system. The interface treats cocktails as chemical formulas rendered on high-quality laboratory paper.

### Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js 15, TypeScript, CSS Modules |
| State | Zustand 4.5 |
| Icons | Lucide React |
| Molecule Viz | @alchemix/recipe-molecule (custom SVG) |

### Core Metaphor

The UI mimics a high-end laboratory interface:
- **Ingredients** → Elements (Periodic Table)
- **Recipes** → Molecules (node-link diagrams)
- **Inventory** → Mass/Volume
- **User** → The chemist

---

## 1. Design Philosophy

**Core Principles**: Clarity, Purity, Structure, Precision.

The aesthetic is derived from high-end chemistry textbooks, Swiss graphic design (Müller-Brockmann, Helvetica documentary), molecular modeling software, and laboratory equipment interfaces. It rejects the chaos of the real world in favor of the perfect order of the atomic world. This is the UI equivalent of a pristine research lab at 6am—everything in its place, every measurement exact, every surface clean.

**The Vibe**: Clinical, intellectual, quietly confident. It's the design equivalent of a well-made Old Fashioned—no unnecessary ingredients, perfect proportions, served with precision. The interface should feel like it was designed by scientists who happen to have impeccable taste. Not cold, but *controlled*. Not boring, but *intentional*.

**The Tactile Experience**:

| Concept | Description |
|---------|-------------|
| **The Laboratory** | The background is not a void but a clean slate—Paper White (#F8F9FA) or Matte Slate (#0F172A). Every element exists on this "lab bench." |
| **The Periodic Table** | Navigation and selection are grid-based. Every ingredient has an "Atomic Number" (inventory ID), a "Symbol" (2-letter abbreviation), and a "Group" (spirit family). |
| **The Molecule** | Recipes are not lists; they are node-link diagrams. The base spirit is the nucleus; modifiers orbit it. Bond thickness represents volume. |
| **The Instrument** | Inputs feel like precision instruments—pipettes, graduated cylinders, analytical balances. Not sliders, but steppers. Not toggles, but switches. |

**Visual Signatures That Make This Unforgettable**:

1. **Hairline Borders**: 1px lines everywhere. They're structural, not decorative—like the lines on graph paper or the markings on a beaker.

2. **Color-Coded Top Borders**: Elements have a 3px colored top border indicating their "chemical group" (Agave=Teal, Grain=Amber, etc.). The rest of the border is neutral.

3. **Monospace Data**: All measurements, quantities, and formulas use monospace with leading zeros (01.50 oz, not 1.5 oz). Decimal points align.

4. **Chemical Notation**: Recipes displayed as formulas: `Ry₂ · Sv₁ · Cp₁` using proper subscript. Not "2 oz Rye" but "Ry₂".

5. **Node-Link Diagrams**: Recipes rendered as 2D molecular structures. Base spirit = large central node. Modifiers = smaller orbiting nodes. Lines = bonds (thickness = volume).

6. **Brownian Motion**: Idle animations should feel like molecules drifting in solution—slow, random, physics-based. Not bouncy or playful.

7. **The Grid**: Everything aligns. The periodic table is a perfect grid. Cards are squares. Spacing follows an 8px base unit.

---

## 2. Design Token System (The DNA)

### Colors (The "Reagent" Palette)

Colors are desaturated and matte—like diagrams printed on high-quality paper or labels on laboratory bottles. No neon. No gradients unless representing liquid density.

```css
:root {
  /* === BASE THEMES === */
  
  /* Light Mode (Paper) - DEFAULT */
  --bg-paper:          #FAFBFD;  /* Clinical off-white, like quality paper stock */
  --bg-elevated:       #FFFFFF;  /* Pure white for cards/elevated surfaces */
  --card-header-bg:    #F8FAFC;  /* Slightly gray for card headers */
  --fg-primary:        #1E293B;  /* Ink black, high contrast */
  --fg-secondary:      #64748B;  /* Graphite, for secondary text */
  --color-label-muted: #737891;  /* Muted labels and list items in cards */
  --fg-tertiary:       #94A3B8;  /* Light graphite, for hints/placeholders */
  --border-hairline:   #E0E8F3;  /* Structural lines, like graph paper */
  --border-emphasis:   #CBD5E1;  /* Slightly darker for emphasis */
  
  /* Dark Mode (Slate Lab Countertop) */
  --bg-slate:          #0F172A;  /* Deep blue-black, like a lab bench */
  --bg-elevated-dark:  #1E293B;  /* Elevated surfaces in dark mode */
  --fg-primary-dark:   #F1F5F9;  /* Off-white text */
  --fg-secondary-dark: #94A3B8;  /* Muted text */
  --border-dark:       #334155;  /* Dark mode borders */
  
  /* === ELEMENT GROUPS (Chemical Categories) === */
  /* These are the "periodic table" color coding */
  
  --bond-agave:        #0D9488;  /* Teal — Tequila, Mezcal */
  --bond-grain:        #D97706;  /* Amber — Whiskey, Bourbon, Rye */
  --bond-cane:         #65A30D;  /* Leaf Green — Rum, Cachaça */
  --bond-juniper:      #0EA5E9;  /* Sky Blue — Gin */
  --bond-grape:        #7C3AED;  /* Violet — Brandy, Cognac, Pisco */
  --bond-neutral:      #64748B;  /* Slate — Vodka */
  --bond-botanical:    #EC4899;  /* Pink — Amaro, Vermouth, Bitters */
  --bond-acid:         #F59E0B;  /* Yellow — Citrus (Lemon, Lime, Orange) */
  --bond-sugar:        #6366F1;  /* Indigo — Syrups, Liqueurs */
  --bond-sweet:        #0EA5E9;  /* Sky Blue — Sweet in the balance bars */
  --bond-dairy:        #E5E5E5;  /* Light gray — Cream */
  --bond-egg:          #FDE68A;  /* Warm yellow — Eggs */
  --bond-carbonation:  #A1A1AA;  /* Silver — Soda, Tonic, Sparkling */
  --bond-salt:         #EF4444;  /* Red — Salt, Spices, Heat */
  --bond-garnish:      #10B981;  /* Emerald — Herbs, Garnishes */

  /* === FUNCTIONAL COLORS === */
  --status-optimal:    #10B981;  /* Emerald — In stock, balanced */
  --status-warning:    #F59E0B;  /* Amber — Low stock, attention */
  --status-critical:   #EF4444;  /* Red — Out of stock, error */
  --status-info:       #0EA5E9;  /* Blue — Informational */

  /* === INTERACTION STATES === */
  --focus-ring:        #0D9488;  /* Teal focus ring (matches agave, feels "primary") */
  --hover-overlay:     rgba(0, 0, 0, 0.04);  /* Light mode hover */
  --hover-overlay-dark: rgba(255, 255, 255, 0.06);  /* Dark mode hover */
  --selected-bg:       rgba(30, 41, 59, 0.08);  /* Slate tint for selected */
}
```

In dark mode the same variables get other values under `[data-theme="dark"]`. The `--bond-*` and `--status-*` colors get brighter.

**Colors set in TypeScript**, not as CSS variables:

| What | Where |
|------|-------|
| Group and period tags, light and dark | `src/lib/periodicTable/constants.ts` |
| How close a recipe is | `src/lib/readiness.ts` |

| Readiness | Color |
|-----------|-------|
| Ready | `#0EBB84` |
| After a Store Run | `#0EA5E9` |
| Make a Syrup First | `#6366F1` |
| One Bottle Away | `#EDA600` |
| Further Off | `#7F99BC` |

| Period | Light | Dark |
|--------|-------|------|
| Agave | `#0D9488` | `#14B8A6` |
| Cane | `#65A30D` | `#84CC16` |
| Grain | `#D97706` | `#FBBF24` |
| Grape | `#8B5CF6` | `#A78BFA` |
| Fruit | `#F43F5E` | `#FB7185` |
| Botanic | `#0EA5E9` | `#38BDF8` |

The group colors are listed in [Dark Mode Color Handling](#1-the-periodic-table-of-mixology).

### Typography

**Font Stack**:

| Usage | Font | Rationale |
|-------|------|-----------|
| Headings & UI | `"Inter", "Helvetica Neue", -apple-system, sans-serif` | Objective, neutral, Swiss-inspired, highly legible |
| Logo Wordmark | `"Inria Sans", "Inter", sans-serif` | Distinctive serif-inspired sans for brand identity |
| Data & Formulas | `"Inter", sans-serif` | Clean, consistent with UI for measurements |
| Element Symbols | `"Inter", sans-serif` at `font-weight: 600` | Bold for the 2-letter element abbreviations |

**Type Scale & Styling**:

```css
/* === HEADINGS === */
.h1-display {
  font-family: var(--font-sans);
  font-size: 2.25rem;        /* 36px */
  font-weight: 600;
  letter-spacing: -0.025em;  /* Tight tracking */
  line-height: 1.2;
}

.h2-section {
  font-family: var(--font-sans);
  font-size: 1.5rem;         /* 24px */
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.3;
}

.h3-card {
  font-family: var(--font-sans);
  font-size: 1.125rem;       /* 18px */
  font-weight: 500;
  letter-spacing: -0.01em;
  line-height: 1.4;
}

/* === BODY === */
.body-default {
  font-family: var(--font-sans);
  font-size: 0.9375rem;      /* 15px */
  font-weight: 400;
  line-height: 1.6;
  color: var(--fg-secondary);
}

/* === LABELS (Scientific/Technical) === */
.label-section {
  font-family: var(--font-sans);
  font-size: 0.625rem;       /* 10px */
  font-weight: 500;
  letter-spacing: 0.2em;     /* VERY wide */
  text-transform: uppercase;
  color: var(--fg-secondary);
}

.label-element-number {
  font-family: var(--font-mono);
  font-size: 0.5625rem;      /* 9px */
  color: var(--fg-secondary);
}

/* === DATA/MEASUREMENTS === */
.data-symbol {
  font-family: var(--font-mono);
  font-size: 1.5rem;         /* 24px */
  font-weight: 600;
  letter-spacing: -0.05em;
}

.data-measurement {
  font-family: var(--font-mono);
  font-size: 0.75rem;        /* 12px */
  font-weight: 400;
  font-variant-numeric: tabular-nums;  /* Aligns numbers in columns */
}

.data-formula {
  font-family: var(--font-mono);
  font-size: 0.75rem;
}
.data-formula sub {
  font-size: 0.625rem;       /* Subscripts for chemical notation */
}

/* === ELEMENT NAME (in periodic table cards) === */
.element-name {
  font-family: var(--font-sans);
  font-size: 0.5rem;         /* 8px */
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--fg-secondary);
}
```

### Radius & Structure

```css
:root {
  --radius-none:    0px;      /* Sharp corners */
  --radius-atom:    9999px;   /* Perfect circles for molecular nodes */
  --radius-card:    8px;      /* Rounded corners for cards */
  --radius-input:   6px;      /* Softened inputs */
  --radius-button:  6px;      /* Buttons match inputs */
  --radius-full:    9999px;   /* Full round for tags/badges */
  --radius:         8px;      /* Default */
  --radius-sm:      6px;      /* Small elements */
  --radius-lg:      12px;     /* Large panels */
}
```

**Border Philosophy**: 1px hairline borders are the primary structural element. They define space like the lines on graph paper. Use `--border-hairline` by default, `--border-emphasis` for focus/hover states.

### Shadows & Depth

This is a FLAT design system. Depth is communicated through borders and subtle background color shifts, NOT shadows. Use shadows extremely sparingly.

```css
:root {
  /* Almost no shadows - very subtle elevation */
  --shadow-sm:  0 1px 2px rgba(0, 0, 0, 0.04);
  --shadow-md:  0 2px 4px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.02);
  
  /* Hover lift - barely perceptible */
  --shadow-hover: 0 4px 12px rgba(0, 0, 0, 0.06);
  
  /* Focus ring - NOT a shadow, a proper outline/ring */
  --ring-focus: 0 0 0 2px var(--color-ui-bg-base), 0 0 0 4px var(--focus-ring);
}
```

### Spacing System (8px Base Grid)

```css
:root {
  --space-0:   4px;    /* Half unit */
  --space-1:   8px;    /* Base unit */
  --space-2:   16px;
  --space-3:   24px;
  --space-4:   32px;
  --space-5:   40px;
  --space-6:   48px;
  --space-8:   64px;
  --space-10:  80px;
  --space-12:  96px;
}
```

---

## 3. Component Specifications

### The "Element" (Ingredient Card)

The atomic building block of the Periodic Table view. Slightly taller than wide.

```
┌─────────────────────┐  ← 3px top border in group color
│ 01              (3) │  ← Atomic number (12px) and stock count
│                     │
│        Ry           │  ← Symbol (center, bold, 24px)
│                     │
│    RYE WHISKEY      │  ← Full name (up to 2 lines, 11px uppercase)
└─────────────────────┘
```

**Specifications**:

| Property | Value |
|----------|-------|
| Size | 96×104px; 76×84 small, 108×116 large, 72×80 on phones |
| Background | `--bg-elevated` (white in light mode) |
| Border | `1px solid --border-hairline` |
| Top Border | 3px bar in the group color |
| Add Button | Round `+`, bottom-right |
| Border Radius | `--radius-card` (8px) |
| Padding | `--space-2` (16px) at the sides |

**States**:

| State | Behavior |
|-------|----------|
| Default | As specified above |
| Hover | `transform: scale(1.05)`, `box-shadow: --shadow-hover`, border in the group color |
| Selected | `border-color: [group-color]`, `box-shadow: 0 0 0 2px [group-color]` |
| None in Stock | `opacity: 0.5` (0.4 in dark mode) |

### The "Molecule" (Recipe Visualization)

Recipes drawn like a structural formula from organic chemistry: monochrome, with no colored circles.

- **Spirits** are benzene rings (22px radius) with the name inside, such as RUM or GIN.
- **Other ingredients** are short text labels on the corners of a hexagon grid, joined by bonds.
- **Positions are calculated, not simulated**, so a recipe always looks the same.
- **Hovering** a node shows the full ingredient. The legend explains the labels.

Labels, bond types and layout rules are in `Documentation/MOLECULE_VISUALIZATION.md`.

### The Balance Meter (Stoichiometry)

Shows recipe balance across key dimensions. Horizontal bar chart.

```
SPIRIT   █████████████████████  2.0
BITTER   ░░░░░░░░░░░░░░░░░░░░░    0
SWEET    ███████░░░░░░░░░░░░░░  0.75
ACID     ███████░░░░░░░░░░░░░░  0.75
```

Values are ounces, and the longest bar is the largest of the four. Wine and liqueurs count as part spirit, part sweet (`core/balance.ts`).

**Specifications**:

| Property | Value |
|----------|-------|
| Track Height | 6px |
| Track Background | `--border-hairline` |
| Fill Border Radius | 3px (slightly rounded) |
| Fill Colors | Use relevant `--bond-*` color for each category |
| Label | `--font-mono`, 10px, uppercase |
| Value | `--font-mono`, 11px, right-aligned |

### Buttons

All buttons are utilitarian and technical. Slightly rounded (6px). No gradients.

**Base Styles (All Variants)**:

```css
.btn-base {
  font-family: var(--font-mono);
  font-size: 0.75rem;          /* 12px */
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  padding: 10px 16px;
  border-radius: var(--radius-button);
  transition: all 150ms ease;
  cursor: pointer;
}
```

**Variants**:

| Variant | Background | Border | Text | Hover |
|---------|------------|--------|------|-------|
| Primary | `--color-primary` (ink) | none | white | `--color-primary-hover` |
| Secondary | transparent | `1px solid --border-hairline` | `--fg-primary` | `border-color: --fg-primary` |
| Ghost | transparent | none | `--fg-secondary` | `background: --hover-overlay` |
| Danger | transparent | `1px solid --status-critical` | `--status-critical` | `background: --status-critical`, text white |

**Focus State**: `box-shadow: var(--ring-focus)` using the focus ring variable.

### Inputs

Inputs should feel like laboratory instruments—precise, clinical, with clear affordances.

**Text Input**:

```
┌──────────────────────────────┐
│ > Enter ingredient name...   │  ← ">" prefix in accent color
└──────────────────────────────┘
```

| Property | Value |
|----------|-------|
| Background | `--bg-elevated` |
| Border | `1px solid --border-hairline` |
| Border Radius | `--radius-input` |
| Padding | `10px 12px 10px 28px` (left padding for prefix) |
| Font | `--font-mono`, 13px |
| Prefix | `>` character, absolute positioned, `--color-primary` |
| Placeholder | `--fg-tertiary`, italic |
| Focus | `border-color: --focus-ring`, `box-shadow: var(--ring-focus)` |

**Stepper Input** (for quantities):

```
┌───┬─────────┬───┐
│ - │  01.50  │ + │
└───┴─────────┴───┘
```

Mechanical, clicky feel. Use `font-variant-numeric: tabular-nums` for the number. Buttons are `--border-hairline` bordered squares.

### Cards

**Default Card**:

```css
.card {
  background: var(--bg-elevated);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-card);
  padding: var(--space-3);   /* 24px */
}
```

**Card with Hover Effect**:

```css
.card-interactive {
  transition: transform 150ms ease, box-shadow 150ms ease, border-color 150ms ease;
}
.card-interactive:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-hover);
  border-color: var(--border-emphasis);
}
```

**Terminal Card** (for code/formula displays):

```
┌─────────────────────────────┐
│ ● ● ●  FORMULA              │  ← Header bar with traffic lights
├─────────────────────────────┤
│                             │
│  Ry₂ · Sv₁ · Cp₁            │  ← Monospace content
│                             │
└─────────────────────────────┘
```

Background: `--bg-paper` (slightly darker than card). Traffic lights: red/yellow/green small circles. Header uses `--label-section` styling.

### Category Tabs (My Bar)

Horizontal tab navigation for filtering inventory by category.

```
┌─────────┬─────────┬─────────┬─────────┬─────────┐
│  ALL    │ SPIRITS │ LIQUEUR │ MIXERS  │  ...    │
└─────────┴─────────┴─────────┴─────────┴─────────┘
```

| Property | Value |
|----------|-------|
| Border | `1px solid --border-hairline` |
| Border Radius | `--radius-card` |
| Button Padding | `8px 16px` |
| Font | `--font-sans`, 12px, `font-weight: 500` |
| Active State | `background: --fg-primary`, `color: white` |
| Inactive State | `background: transparent`, `color: --fg-secondary` |
| Hover (inactive) | `background: --hover-overlay` |

**Categories**: Spirit, Liqueur, Wine, Beer, Bitters, Mixer, Syrup, Garnish, Pantry

### BottleCard (Inventory Item Card)

Card component for displaying inventory items in the My Bar grid view.

**Component**: `src/components/BottleCard/BottleCard.tsx`

```
┌─────────────────────────────────────┐  ← 8px border radius
│ □  Angostura Orange Bitters (2)     │  ← Gray header (#F8FAFC)
├─────────────────────────────────────┤  ← 1px border divider
│  GRAIN      BOTANIC                 │  ← Periodic badges (no border)
│                                     │
│  Type:     Orange Bitters           │  ← Details section
│  ABV:      28%                      │
│  Location: Port of Spain, Trinidad  │
└─────────────────────────────────────┘
```

**Specifications**:

| Property | Value |
|----------|-------|
| Background | `--bg-elevated` (white) |
| Border | `1px solid #E0E8F3` |
| Border Radius | `8px` (var(--radius-card)) |
| Header Background | `#F8FAFC` (var(--card-header-bg)) |
| Header Padding | `12px 16px` |
| Header Border | `1px solid #E0E8F3` bottom |
| Details Padding | `12px 16px 16px` |
| Cursor | `pointer` (entire card clickable) |

**Header Layout**:
- Checkbox (16×16) on left for bulk selection
- Item name. The stock is in the - / + buttons, or in parentheses after the name on cards without them
- Font: var(--font-sans), 16px, weight 600

**Periodic Badges**:

```css
.periodicBadge {
  padding: 3px 8px;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-radius: 4px;
  /* NO border - just background tint and colored text */
  background: {color}15;  /* 15% opacity of badge color */
  color: {color};
}
```

**States**:

| State | Behavior |
|-------|----------|
| Default | As specified above |
| Hover | `transform: scale(1.02)`, border darkens |
| Selected | `border-color: var(--bond-agave)` |
| Out of Stock | `opacity: 0.6` |

**Dark Mode**:
- Card background: `var(--bg-elevated, #1E293B)`
- Header background: `var(--bg-paper, #0F172A)`
- Borders: `var(--border-hairline, #334155)`

---

## 4. Layout Strategy

### Application Structure

**Pages** (Next.js App Router):
- `/login` - Authentication
- `/onboarding` - First-time setup
- `/dashboard` - Tonight's drinks and lab overview
- `/bar` - Inventory (My Bar) with Periodic Table
- `/recipes` - Recipe management with collections
- `/ai` - AI Bartender chat and previous chats
- `/notebook` - Drinks made and side-by-side tastings
- `/favorites` - Redirects to the favorites tab of `/recipes`
- `/shopping-list` - Smart shopping recommendations
- `/account` - Account, theme, export/import
- `/settings` - Redirects to `/account`

### Grid System

**Container**: centered, `max-width` 1400px (1024px on the dashboard, 840px in the notebook)

**Periodic Table**: 7 titled sections of element cards that wrap to the width available

**Main Layout**:
```
┌─────────────────────────────────────────────────────┐
│  TopNav (Logo + Nav Links + User Dropdown)          │
├─────────────────────────────────────────────────────┤
│                                                     │
│  Page Content (full width)                          │
│                                                     │
│                                                     │
└─────────────────────────────────────────────────────┘
```

**TopNav Navigation**: Dashboard, My Bar, Ask the Bartender (with green indicator dot), Recipes, Notebook, Shopping List

**Availability Strip** (recipe detail, above the molecule): "Ready to make with your bar" in green (`#0EBB84`), or what it lacks grouped as Needs (bottles), Make (syrups) and Buy (groceries). Tapping an ingredient adds it to the shopping list

**Bartender Actions**: things the bartender did appear under its message as a check mark and one line, 12px in the same green

**Active Nav Indicator**: 2px underline, positioned 6px from bottom of text (close to the word)

### Section Spacing

- Between major sections: `--space-8` to `--space-12` (64-96px)
- Section internal padding: `--space-6` (48px)
- Card internal padding: `--space-3` (24px)
- Tight element spacing: `--space-1` (8px)

### Alignment Philosophy

EVERYTHING ALIGNS. Use the 8px grid religiously. Numbers should use `tabular-nums` so decimal points align in columns. The UI should feel like it was laid out with a ruler.

---

## 5. Non-Genericness (THE PRECISION FACTOR)

**MANDATORY DESIGN CHOICES** — These are non-negotiable to maintain the scientific aesthetic:

### 1. The Periodic Table of Mixology
My Bar shows ingredient elements in sections, such as Base Spirits and Liqueurs, with the user's stock counted on each. Separately, every bottle has two tags: its function (group) and origin (period).

**Groups (Columns)** - Functional role in cocktails:
| Group | Function | Examples |
|-------|----------|----------|
| Base | Primary spirit | Gin, Rum, Whiskey, Tequila |
| Bridge | Secondary spirit/modifier | Vermouth, Sherry, Amaro |
| Modifier | Flavor enhancer | Chartreuse, Bénédictine, Maraschino |
| Sweetener | Sugar/sweetness | Syrups, Liqueurs, Honey |
| Reagent | Acid/balance | Citrus, Vinegar |
| Catalyst | Enhancers | Bitters, Soda, Egg White |

**Periods (Rows)** - Spirit origin/base:
| Period | Origin | Examples |
|--------|--------|----------|
| Agave | Agave plant | Tequila, Mezcal |
| Cane | Sugarcane | Rum, Cachaça |
| Grain | Grain-based | Whiskey, Vodka, Gin |
| Grape | Grape/fruit | Brandy, Cognac, Pisco |
| Fruit | Fresh fruit | Citrus, Berries, Tropical |
| Botanic | Herbs/botanicals | Bitters, Vermouth, Amaro |

**Dark Mode Color Handling**:

The group and period tags use theme-aware colors to ensure visibility in both light and dark modes. Each group and period has a `color` and `colorDark` variant defined in `src/lib/periodicTable/constants.ts`.

| Group | Light Mode | Dark Mode | Issue Solved |
|-------|------------|-----------|--------------|
| Base | `#1E293B` | `#94A3B8` | Dark slate invisible on dark bg |
| Bridge | `#7C3AED` | `#A78BFA` | Slightly brighter violet |
| Modifier | `#EC4899` | `#F472B6` | Slightly brighter pink |
| Sweetener | `#6366F1` | `#818CF8` | Slightly brighter indigo |
| Reagent | `#F59E0B` | `#FBBF24` | Slightly brighter amber |
| Catalyst | `#EF4444` | `#F87171` | Slightly brighter red |

Components detect theme via `MutationObserver` watching `data-theme` attribute on `<html>` and select the appropriate color variant.

### 2. Leading Zeros on All Measurements
Never `1.5 oz`. Always `01.50 oz`. This is a laboratory. Precision matters. Use `font-variant-numeric: tabular-nums` so columns align.

### 3. Chemical Formula Notation
Display recipes as formulas: `Ry₂ · Sv₁ · Cp₁` (with proper subscripts). The interpunct (·) separates components. This appears in card headers, not just the molecule view.

### 4. Recipes Are Molecular Diagrams
Never display a recipe as just a list. Show the molecule with it: on recipe cards, and beside the ingredients in the recipe view (above them on narrow screens).

### 5. Color Coding by Chemical Group
Every ingredient belongs to a "group" with a specific color. This color appears as:
- Top border on Element cards
- Labelled pip next to ingredient names in the recipe view

### 6. The Balance Check
Every recipe view includes a "Stoichiometric Balance"—the ounces of Spirit/Bitter/Sweet/Acid. This isn't decorative; it's functional.

### 7. Predictable Layout
Molecules are placed on a hexagon grid by fixed rules, so the same recipe always gives the same drawing.

### 8. Hairline Everything
1px borders define all structural elements. The UI should feel drawn with a technical pen.

### 9. Monospace for Data
Data (numbers, measurements, element symbols, formulas) uses `--font-mono`, which is currently Inter like everything else. Use `tabular-nums` where numbers should line up.

### 10. Terminal Prefix
Text inputs have a `>` prefix character. This creates the "command line" feel of interacting with laboratory software.

---

## 6. Effects & Animation

**Motion Feel**: "Magnetic" and "Viscous." Elements should feel like they have mass and are suspended in liquid. Not bouncy, not snappy—*deliberate*.

**Transition Defaults**:

```css
/* Standard transition */
transition: all 150ms ease;

/* For hover transforms */
transition: transform 150ms ease, box-shadow 150ms ease;

/* For color/opacity changes */
transition: color 100ms ease, opacity 100ms ease;
```

**Hover Behaviors**:

| Element | Hover Effect |
|---------|--------------|
| Element Card | `scale(1.05)`, lift shadow, z-index bump |
| Card | `translateY(-2px)`, subtle shadow |
| Button | Color shift, no transform |
| Molecule Node | Tooltip with the full ingredient |
| Table Row | Background highlight (`--hover-overlay`) |

**Keyframe Animations**:

```css
/* Pulse for low stock warning */
@keyframes pulse-warning {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

/* Smooth number counting (for inventory updates) */
@keyframes count-up {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}

/* Spinner rotation */
@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
```

**Reduced Motion**:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

---

## 7. Iconography

**Library**: Lucide React (or Heroicons as fallback)

**Configuration**:

| Property | Value |
|----------|-------|
| Stroke Width | `1.5px` (thin, technical feel) |
| Default Size | `20px × 20px` |
| Color | `currentColor` (inherits from text) |

**Icon Usage Guidelines**:

- Icons are FUNCTIONAL, not decorative
- Always pair with text labels in buttons (icon-only buttons need aria-label)
- Use icons sparingly—this is a text-heavy, data-dense interface
- No icon backgrounds or containers unless absolutely necessary

**Suggested Icons**:

| Concept | Icon |
|---------|------|
| Search | `Search` |
| Add/Create | `Plus` |
| Remove | `Minus` or `X` |
| Settings/Tune | `SlidersHorizontal` |
| Filter | `Filter` |
| Stock/Inventory | `Package` |
| Recipe/Formula | `FlaskConical` |
| Favorites | `Star` |
| Navigation | `ChevronRight`, `ChevronDown` |

---

## 8. Responsive Strategy

### Breakpoints

```css
/* Standard breakpoints */
sm: 640px
md: 768px
lg: 1024px
xl: 1280px
```

### Mobile Adaptations

**Typography Scaling**: Minimal changes. The type scale is already compact. Hero titles may drop one size.

**Periodic Table**:
- Element cards wrap at every width, and shrink to 72×80px at ≤640px

**Main Layout**:
- Full-width content with TopNav
- Modals become full-screen on mobile

**Molecule Diagram**:
- Scales with container via viewBox
- Maintains proportions at all sizes

**TopNav**:
- Desktop: Full horizontal navigation
- Mobile (≤768px): Fixed bottom tab bar, 56px, icon over 11px label: Home, Bar, Ask, Recipes, Notes, Shop

**Recipe Detail Footer** (≤640px):
- One row: Make It, Favorite, Made, Undo, and a "more" menu holding To Phone and Export
- No text Close button at any size; the header X, backdrop and Esc close the modal

**Touch Targets**:
- All interactive elements: minimum 44px touch target
- Element cards: naturally large enough
- Stepper buttons: ensure adequate size

### Maintained Elements Across All Sizes

- Hairline borders (1px)
- Monospace data formatting
- Color-coded group indicators
- Chemical notation
- Leading zeros on measurements

---

## 9. Accessibility

### Color Contrast

All color combinations meet WCAG AA (4.5:1 for normal text, 3:1 for large text):

| Combination | Ratio | Status |
|-------------|-------|--------|
| `--fg-primary` on `--bg-paper` | 13.5:1 | ✓ AAA |
| `--fg-secondary` on `--bg-paper` | 5.2:1 | ✓ AA |
| `--bond-agave` on `--bg-elevated` | 4.6:1 | ✓ AA |
| White on `--bond-agave` | 4.6:1 | ✓ AA |

### Focus States

```css
.focusable:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--bg-paper), 0 0 0 4px var(--focus-ring);
}
```

Focus ring is ALWAYS visible on keyboard navigation. Never remove outlines without providing alternative.

### Screen Reader Considerations

- Element cards: buttons with `aria-pressed` for the selected one
- Molecule diagram: `role="img"`, `aria-label` describing the recipe structure

### Reduced Motion

Respect `prefers-reduced-motion`:
- Disable the logo's Brownian motion
- Keep transforms but make them instant
- Maintain all functionality

### Keyboard Navigation

- Periodic Table: Tab between elements, Enter or Space to select
- Tab order: Logical flow through interactive elements
- Escape: Close modals/panels
- Enter/Space: Activate buttons and cards

---

## 10. Page-Specific Behaviors

### Dashboard

**Focus**: What to make tonight, then an overview of the bar and recipes

**Layout**: Three drinks to make tonight, then a two-column grid
- **Left Column**: Bartender's Notes + My Bar (stacked)
- **Right Column**: Recipes + Collections (stacked)

**Components**:

**Header**:
- Greeting: "Good evening {username},"
- Headline: "What will you make?"
- Craftable count link (green, navigates to craftable recipes)
- Stats line: "{n} ingredients in stock | {n} saved recipes"

**Bartender's Notes Card**:
- Header: Gray background (#F8FAFC) with arrow button
- Content: Italic text with AI-generated insight
- Links rendered as underlined text

**My Bar Card**:
- Header: Gray background with count and + button
- Composition bar: Horizontal colored segments by category
- Category grid: 3×2 grid with dashed dividers
- Category counts: Thin weight (400), colored by category
- Vertical dashed lines between columns
- Horizontal dashed line between rows (inset)
- Bottom margin: 16px (matches top spacing)

**Recipes Card**:
- List items with colored status dots
- The five readiness levels and their colors, listed under Colors
- Dashed dividers between items (inset from edges)
- Text color: #737891

**Collections Card**:
- Folder icon (Lucide) with collection name
- Recipe count on right
- Dashed dividers between items

### My Bar (Inventory)

**Focus**: Inventory management with Periodic Table visualization

**Components**:
- Periodic Table, then category tabs (9 categories) and BottleCard grid
- - / + stock buttons and undo after deleting
- Merging of duplicate bottles
- ItemDetailModal (view/edit modes)
- CSV import modal

### Recipes

**Focus**: Recipe management with collections

**Components**:
- Collection folders
- RecipeCard grid with molecule visualization
- Bulk operations (select/delete)
- CSV import
- RecipeDetailModal

### AI Bartender

**Focus**: AI-powered cocktail recommendations

**Components**:
- Chat interface
- Clickable recipe links
- Previous Chats and New Chat in the chat header. The list of chats replaces the messages while it's open
- Editable taste notes ("What I Remember")

### Notebook

**Focus**: What the user learned from drinks they made

**Components**:
- Log of drinks with rating, note and bottles
- Side-by-side tastings of two versions

### Shopping List

**Focus**: Smart shopping recommendations

**Components**:
- Persistent items CRUD
- Recipe buckets (6 slots)
- Near-miss algorithm suggestions
- Ranked recommendations

---

## 11. Data Structures

Types shared by the app and API are in `packages/types/src/domain.ts`. Molecule types are in `packages/recipe-molecule/src/core/types.ts`.

---

## 12. Implementation Notes

### Technical Considerations

1. **CSS Modules**: All styling uses CSS Modules (`.module.css` files) with design system variables from `globals.css`.

2. **SVG for Molecules**: The `@alchemix/recipe-molecule` package uses SVG for molecular diagrams. Easier to style, and better accessibility.

3. **Molecule Layout**: Nodes are placed on a hexagon grid by `core/layout.ts`. No physics library is used.

4. **Font Loading**: Inter and Inria Sans loaded via Google Fonts in `globals.css`. Uses `font-display: swap`.

5. **Dark Mode**: Implemented via `ThemeProvider` component that wraps the root layout.
   - Theme settings stored in localStorage (`alchemix-settings`)
   - Supports three modes: `light`, `dark`, `system` (browser preference)
   - Applied globally via `data-theme` attribute on `<html>` element
   - CSS modules use `:global([data-theme="dark"])` selectors
   - Periodic table colors use `colorDark` variants for visibility (especially "Base" group)

6. **State Management**: Zustand with slices (auth, inventory, recipes, chat). LocalStorage persistence for user data.

7. **Performance**:
   - Molecule rendering: SVG with viewBox scaling
   - Large grids: Consider virtualization for >100 items
   - Molecules on recipe cards are drawn only when scrolled near

### File Structure

See [`Documentation/ARCHITECTURE.md`](Documentation/ARCHITECTURE.md#project-structure).

### Testing Checklist

- [ ] All interactive elements have visible focus states
- [ ] Contrast ratios verified with browser devtools
- [ ] Reduced motion preference respected
- [ ] Keyboard navigation works throughout
- [ ] Touch targets are adequate on mobile
- [ ] Numbers align properly in columns
- [ ] Chemical formulas render subscripts correctly
- [ ] Dark mode colors all work
- [ ] Molecule diagrams scale responsively

---

## 13. Logo & Branding

### AlcheMix Logo

The AlcheMix logo is an inverted Y-shaped molecular structure representing the fusion of chemistry and mixology.

**Component**: `src/components/ui/AlcheMixLogo.tsx`

### Logo Geometry (Inverted Y)

```
              [Blue]         ← Top node (50, 15)
              (50,15)
                 |
                 |
               [Pink]        ← Center Junction (50, 50)
              (50,50)
              /      \
             /        \
            /          \
       [Green]       [Orange]
       (22,80)        (78,80)
```

**SVG ViewBox**: `0 0 100 100`

**Node Positions**:
| Node | Position | Radius | Color |
|------|----------|--------|-------|
| Top | (50, 15) | 10px | Blue #4A90D9 |
| Bottom-Left | (22, 80) | 10px | Green #65A30D |
| Bottom-Right | (78, 80) | 10px | Orange #F5A623 |
| Center | (50, 50) | 7px | Pink #EC4899 |

**Bonds**: 3 lines connecting center to each terminal node
- Stroke: `#3D3D3D` (light mode), `#94A3B8` (dark mode)
- Stroke width: 4px (md size)

### Logo Size Variants

| Size | Icon | Gap | Wordmark | Use Case |
|------|------|-----|----------|----------|
| `sm` | 28×28 | 8px | 19px | TopNav (default) |
| `md` | 48×48 | 10px | 1.75rem | Default navigation |
| `lg` | 80×80 | 12px | 2.25rem | Login page, hero |

### Wordmark Typography

```
ALCHEMIX
   ↑
Inria Sans Light
19px, 8% letter-spacing
5% vertical stretch
```

| Property | Value |
|----------|-------|
| Font | Inria Sans |
| Weight | 300 (Light) |
| Size | 19px |
| Line Height | 20px |
| Letter Spacing | 0.08em (8%) |
| Vertical Stretch | scaleY(1.05) |
| Transform Origin | bottom |
| Color | var(--fg-primary) |
| Vertical Alignment | 6px margin-top (aligns with icon nodes) |

**Tagline**: "MOLECULAR OS V1.0"
- Font: Inter
- Size: 0.875rem (lg), 0.6875rem (md), 0.5625rem (sm)
- Color: #6B6B6B
- Letter spacing: 0.2em
- Text transform: uppercase

### Logo Animation

On hover, terminal nodes exhibit subtle Brownian motion:

```css
@keyframes drift1 {
  0%, 100% { transform: translate3d(0, 0, 0); }
  25% { transform: translate3d(1.5px, -1px, 0); }
  50% { transform: translate3d(2px, -2px, 0); }
  75% { transform: translate3d(-0.5px, 1px, 0); }
}
```

- **Green node**: `drift1` at 8s
- **Orange node**: `drift2` at 9s
- **Blue node**: `drift3` at 7s
- **Easing**: `cubic-bezier(0.4, 0, 0.2, 1)`

Disabled when `prefers-reduced-motion: reduce`.

### Logo Props

```typescript
interface AlcheMixLogoProps {
  size?: 'sm' | 'md' | 'lg';      // Default: 'md'
  showText?: boolean;             // Default: true
  showTagline?: boolean;          // Default: false
  className?: string;
}
```

### Logo Files

**Location**: `public/`

| File | Content | Use Case |
|------|---------|----------|
| `icon.svg` | Inverted Y-molecule only (no text) | Favicon, app icon |
| `logo.svg` | Full logo with wordmark | Headers, about pages |
| `logo-text.svg` | Wordmark only (no icon) | Footer, text-only contexts |

### Color Meaning in Logo

The logo nodes represent the molecular/chemistry theme:

| Node | Color | Position |
|------|-------|----------|
| Blue | #4A90D9 | Top (stem) |
| Green | #65A30D | Bottom-left |
| Orange | #F5A623 | Bottom-right |
| Pink | #EC4899 | Center junction |
