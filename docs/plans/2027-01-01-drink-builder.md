# Plan: Drink Builder

**Date:** January 1, 2027
**Status:** Step 1 done

## Goal

Create your own drinks and have the app help keep them in balance. Pick ingredients, set amounts, and see how the drink compares with similar recipes in your collection, while you can still change it.

The numbers can say that a drink is in proportion. They can't say that it's good, so making it and writing down what you thought is part of the feature.

## What exists

| Piece | Where |
|-------|-------|
| Balance in ounces of spirit, bitter, sweet and acid | `packages/recipe-molecule/src/core/balance.ts`, shown in the recipe details |
| One element for every item in the bar | `elementForItem` in `src/lib/periodicTable.ts` |
| Saving recipes, collections, formulas and molecules | Recipes page |
| Rating and notes for each drink made, and side-by-side tastings | Lab Notebook (`drink_log`, `experiments`) |
| 962 recipes to compare with | The collection |

So the new parts are better numbers, the comparison and the builder page.

## What the numbers look like today

Measured on the real collection:

- 629 of the 962 recipes are sours (0.4 oz or more of acid and 1 oz or more of spirit). 239 are spirit-forward.
- Sours vary widely: the middle half has 0.40 to 1.00 oz of sweet for each ounce of acid. **One range for all sours would say little**, so the builder has to compare with the closest recipes.

The current calculator is too rough to give advice:

| Problem | Example | Recipes affected |
|---------|---------|------------------|
| Every juice counts as equally sour | The pineapple in a Jungle Bird counts like lime: 2.0 oz of acid | 278 |
| Campari, Aperol and amari count only as bitter | A Negroni gets no sugar or alcohol from its Campari | 92 |
| Bitters without an amount count as 0.5 oz | "Angostura bitters for garnish" on a Whiskey Sour | 12 |
| Ranges are misread | "2-3 dashes Angostura" counts as 1 oz | 4 |
| Every syrup and spirit counts as equally strong | Rich syrup like 1:1, and 151 rum like 80 proof | Not counted |

These errors are in the recipe details now, so step 1 is useful even without the builder.

## Step 1: Numbers that can be trusted

Work out four things for a drink, from its ingredients:

- **Sugar** and **acid** in grams
- **Alcohol** by volume, before dilution
- **Bitterness** as a rough level from 0 to 3, since there is no common measure for it

Each ingredient gets a profile: sugar and acid per ounce, ABV and bitterness. Keep them in one file in `packages/recipe-molecule`, next to the calculator. Start with the ingredients the collection uses most. Lime, lemon and simple syrup alone cover a large share of the lines.

- Take the values from published references, and note the source of each.
- An ingredient without a profile uses the typical value for its kind, and the app says it's an estimate.
- The calculator accepts the ABV of the bottle used. The builder will pass it in; the recipe details use typical values.
- Fix reading ranges ("2-3 dashes" is 2.5) and bitters without an amount.

The recipe details keep their four bars, drawn from the new numbers.

**Done when** these checks pass on the real collection:

1. The classics come out right: Daiquiri, Margarita, Negroni, Manhattan, Whiskey Sour, Jungle Bird, Old Fashioned.
2. At least 95% of the lines that matter for balance have a profile rather than an estimate.

## Step 2: Compare with similar drinks

Find the 20 or so closest recipes: the same style (sour, spirit-forward, long, creamy), then the same base spirit and the most ingredients in common. Show where the draft sits against the middle half of them, and name a few, so the advice can be checked:

> **More sour than most.** Similar drinks have about 0.75 oz of syrup for this much lime. Closest: Daiquiri, Hemingway Daiquiri.

- At most one or two remarks at a time, each with an amount to try.
- With fewer than 8 similar recipes, show the numbers and give no advice.
- It's a comparison, not a score. Unusual drinks can be good.

**Test it before building the page**, on the real collection:

1. Compare each recipe with the others. Most should get no remark: aim for under 20%.
2. Break good recipes, by leaving out the syrup or doubling the lime. At least 90% should get the right remark.

If it misses these, fix it or show only the numbers. Advice that is often wrong is worse than none.

## Step 3: The builder page

A page at `/recipes/new`, opened with **Create a drink** on the Recipes page. "Add recipe" stays for copying one from a book.

1. **Ingredients:** the periodic table, starting with what's in stock. Tapping an element adds it with a usual amount for that kind of drink. Search covers everything else.
2. **Amounts:** - and + in steps of ¼ oz, or dashes for bitters.
3. **Live view:** the four bars with the range of similar drinks marked on each, the remarks, and the molecule.
4. **Save:** name, glass and instructions. It's an ordinary recipe in a collection called "My Creations", made on the first save, so Make It, the shopping list, the notebook and the bartender all work with it. No database change.

**Start from a recipe** opens the builder with a copy of it, which is how many drinks are invented. An unfinished draft is kept in the browser.

## Step 4: Improve it after tasting

- After a rating on one of your own drinks, offer **Make a new version**. It opens the builder with the recipe and your note, and saves as "Name v2".
- The notebook can already compare two versions side by side.

## Later, if the first steps prove useful

- **Suggest an ingredient:** what the collection often pairs with what's already in the draft, in stock first.
- **Ask the bartender:** send the draft with its numbers for a second opinion. This is the only part that costs money per use.

## Not included

- The old function and origin tags. Profiles replace them.
- Predicting flavor, or a score out of 100.
- Dilution and temperature. They depend on technique, and the comparison is between recipes before ice.

## Order

Each step is useful by itself and can be committed separately. Steps 1 and 2 decide whether the advice is good enough, so the page comes after them.

Before each commit: tests, type check and lint, and the collection checks above, because the tests can't cover the names real recipes use.
