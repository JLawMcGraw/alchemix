# Periodic Table of Mixology

The table on My Bar shows ingredients as elements, with the stock of each. Tap an element to see its bottles, or its + to restock or add one.

| File | What it does |
|------|--------------|
| `src/lib/periodicTable.ts` | The elements, and which one an item belongs to |
| `src/components/PeriodicTable.tsx` | The table |
| `src/components/ui/ElementCard.tsx` | One element in the table |
| `src/components/ui/ElementPill.tsx` | An item's element, shown in its details. On My Bar, tapping it filters the table |
| `src/components/bar/ElementStockModal.tsx` | What the + opens when the user already has the ingredient |

## Elements

| Section | Elements |
|---------|----------|
| Base Spirits | 22 |
| Liqueurs | 25 |
| Citrus & Acids | 12 |
| Sweeteners | 15 |
| Bitters & Botanicals | 21 |
| Mixers & Other | 16 |
| Garnishes | 20 |
| Fruit & Pantry | 18 |

- 83 of the 149 elements are marked `hidden` and appear only when the user has a matching item.
- Symbols must be unique, as the table keeps its counts by symbol. Where the recipe formulas (`packages/recipe-molecule/src/core/formula.ts`) have a symbol for the same ingredient, use that one.
- An element's `group` sets its color, from the `--bond-*` variables in `globals.css`.

## Which Element an Item Belongs To

`elementForItem` gives every item one element, or none if nothing is recognized. It looks for whole-word keywords, ignoring case, accents and hyphens:

1. **The last ingredient named is what it is.** "Strawberry Rum" is rum.
2. **Of two that end together, the longer one wins.** "Ginger ale" is not ale.
3. **A more specific kind wins** (`KINDS_OF`). "Bourbon whiskey" is bourbon.
4. **Something made from an ingredient isn't the ingredient.** "Rosemary Syrup" is not rosemary.
5. **The type decides, unless the name is a more specific kind of it.** "Angostura 1919" with the type Rum is rum, and "Montenegro" with the type Amaro is Amaro Montenegro.

`guessCategory` uses the same rules to fill in the category in the add form.

## What the Table Shows

- Once the bar has something in it, the table starts with just the user's elements. "Show all ingredients" shows the rest.
- Elements with none in stock are folded away behind "Show N out of stock", unless everything is out or one of them is selected.
- Both choices are remembered in the browser.

## Function and Origin Tags

The API still saves two tags with each item, `periodic_group` (such as Base) and `periodic_period` (such as Cane). The app doesn't show or use them. `InventoryService.autoClassifyPeriodicTags` sets them, and the export and CSV import carry them. See [DEV_NOTES.md](DEV_NOTES.md) for why they were dropped.
