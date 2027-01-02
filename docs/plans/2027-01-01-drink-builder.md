# Plan: Drink Builder

**Date:** January 1, 2027
**Status:** Done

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

Find the 20 closest recipes: the same style (sour, long sour, spirit-forward, long, fruity, creamy), then the most ingredients in common and the same main spirit. Show where the draft sits among them, and name a few, so the comparison can be checked:

> **More sour than 20 of 20 similar drinks.** Closest: Daiquiri, Brian's Daiquiri, Dave's Daiquiri.

It's a comparison, not a score. Unusual drinks can be good.

**Result: it shows the position, and gives no advice.** The plan was to add remarks such as "try 0.75 oz of syrup" if they flagged under 20% of the real recipes and caught 90% of the ones broken on purpose. They didn't. Tuned on half of the sours and scored on the other half, flagging under 20% caught at most 77% of drinks with double the lime, and 88% of those without syrup, and no one setting reached both.

More tuning won't fix it, because good recipes vary that much. A Sidecar or a Corpse Reviver #2 is as tart as a daiquiri with double the lime. The position is always true, and still shows a slip: the typical sour is more sour than 45% of its similar drinks, and with double the lime 95%.

`src/lib/similarDrinks.ts` does the comparison.

## Step 3: The builder page

A page at `/recipes/new`, opened with **Create a drink** on the Recipes page. "Add recipe" stays for copying one from a book.

1. **Ingredients:** the periodic table, starting with what's in stock. Tapping an element adds it with a usual amount for that kind of drink. Search covers everything else.
2. **Amounts:** - and + in steps of ¼ oz, or dashes for bitters. Choosing one of your bottles uses its strength.
3. **Live view:** the four bars with the range of similar drinks marked on each, where the drink sits among them, and the molecule.
4. **Save:** name, glass and instructions. It's an ordinary recipe in a collection called "My Creations", made on the first save, so Make It, the shopping list, the notebook and the bartender all work with it. No database change.

Working out the numbers for the whole collection takes about 3 seconds, and a comparison about a millisecond. Do the first once, without holding up the page.

**Start from a recipe** opens the builder with a copy of it, which is how many drinks are invented. An unfinished draft is kept in the browser.

**Ask the bartender** is part of the page. Say what you're in the mood for and it invents the whole drink. It can use any bottle or homemade syrup, and the page marks bottles you don't have as **Not in your bar**. Tick **Only my bottles** to stay within the bar. Each amount comes with a range that would still work. With a drink there, ask for a change ("less sweet") or an opinion ("is this balanced?"). It gets the page's balance numbers and comparison, and its changes can be undone. This is the only part that costs money per use.

It invents drinks the way professional bartenders describe it: one flavor in several forms (fresh, roasted, bitter), a family whose structure carries it, a base that stays recognizable, modifiers that bridge flavors, then removing what isn't missed and correcting the balance. The numbers in its instructions were measured on the Death & Co. collection with the balance from step 1. What made the difference when comparing batches of 12 drinks: the sweetness and sourness of common ingredients as a table, high effort so that it adds them up, random flavors to start from, and leaving out the list of bottles, because drinks kept bending towards what was on it. Compared with real menu drinks, it was missing infused and washed spirits, texture and light builds, and it took the first association with a place or a dish, so the instructions cover those.

## Step 4: Improve it after tasting

- After a rating or a note on one of your own drinks (those in "My Creations"), **Make a new version** is offered. It's also in the notebook and the recipe details. It opens the builder with the recipe named "Name v2" and your newest note as the request to the bartender, which you send or change.
- Both versions are kept, and the notebook compares them side by side.

Syrups and infusions have their own **Make ahead** part in the builder, the recipe details and Make It.

## Later, if the first steps prove useful

- **Suggest an ingredient:** what the collection often pairs with what's already in the draft, in stock first.

## Not included

- The old function and origin tags. Profiles replace them.
- Predicting flavor, or a score out of 100.
- Dilution and temperature. They depend on technique, and the comparison is between recipes before ice.

## Order

Each step is useful by itself and can be committed separately. Steps 1 and 2 showed what the numbers can and can't say, so the page comes after them.

Before each commit: tests, type check and lint, and the collection checks above, because the tests can't cover the names real recipes use.
