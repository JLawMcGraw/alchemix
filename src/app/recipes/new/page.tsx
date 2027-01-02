'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Search, X } from 'lucide-react';

import { BalanceBars } from '@/components/BalanceBars';
import { GlassSelector } from '@/components/GlassSelector';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { PeriodicTable } from '@/components/PeriodicTable';
import { RecipeMolecule } from '@/components/RecipeMolecule';
import { Button, Spinner, useToast } from '@/components/ui';
import { useAuthGuard } from '@/hooks/useAuthGuard';
import { useComparableRecipes } from '@/hooks/useComparableRecipes';
import { bottlesFor, designedLines, draftFromRecipe, EMPTY_DRAFT, isInStock, isSameDrink, lineToText, numbered, servingOf, type DraftLine, type DrinkDraft } from '@/lib/drinkDraft';
import { aiApi, notebookApi } from '@/lib/api';
import { findOwnCollection, nextVersionName, OWN_COLLECTION } from '@/lib/drinkVersions';
import { joinInstructions, MAX_INSTRUCTIONS } from '@/lib/homemade';
import { ALL_ELEMENTS, elementForItem, type PeriodicElement } from '@/lib/periodicTable';
import { compareDrink, describePosition, toComparable } from '@/lib/similarDrinks';
import { useStore } from '@/lib/store';
import type { HomemadeIngredient } from '@/types';
import { AskBartender } from './AskBartender';
import { DraftLineRow } from './DraftLineRow';
import styles from './new.module.css';

const DRAFT_KEY = 'alchemix-drink-draft';
const MAX_RESULTS = 8;

function readDraft(): DrinkDraft {
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
    return Array.isArray(saved?.lines) ? { ...EMPTY_DRAFT, ...saved } : EMPTY_DRAFT;
  } catch {
    return EMPTY_DRAFT;
  }
}

/** The newest note about a recipe. The drink opens without it if the notebook can't be reached. */
async function findTastingNote(recipeId: number): Promise<string | undefined> {
  try {
    const { log } = await notebookApi.get();
    return log
      .filter(({ recipe_id, note }) => recipe_id === recipeId && note)
      .sort((a, b) => new Date(b.made_at).getTime() - new Date(a.made_at).getTime())[0]?.note ?? undefined;
  } catch {
    return undefined;
  }
}

function DrinkBuilder() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // A new version keeps the name and the tasting note, and any other copy is a drink of its own
  const versionOf = Number(searchParams.get('version')) || null;
  const fromId = versionOf ?? (Number(searchParams.get('from')) || null);
  const { isValidating, isAuthenticated } = useAuthGuard();
  const { recipes, collections, inventoryItems, inventoryComplete, fetchRecipes, fetchCollections, fetchAllItems, fetchShoppingList, addRecipe, addCollection } = useStore();
  const { showToast } = useToast();
  const [draft, setDraft] = useState<DrinkDraft | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [query, setQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const handledFrom = useRef<number | null>(null);
  const [replacement, setReplacement] = useState<DrinkDraft | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [reply, setReply] = useState('');
  /** The bartender's last change, and the drink before it */
  const [suggestion, setSuggestion] = useState<{ before: DrinkDraft; after: DrinkDraft } | null>(null);
  const latestDraft = useRef<DrinkDraft | null>(null);
  latestDraft.current = draft;

  useEffect(() => setDraft(readDraft()), []);
  useEffect(() => {
    if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [draft]);

  useEffect(() => {
    if (!isAuthenticated || isValidating) return;
    Promise.all([fetchRecipes().catch(console.error), fetchAllItems().catch(console.error)]).finally(() => setHasLoaded(true));
    fetchCollections().catch(console.error);
  }, [isAuthenticated, isValidating, fetchRecipes, fetchCollections, fetchAllItems]);

  const allRecipes = useMemo(() => (Array.isArray(recipes) ? recipes : []), [recipes]);
  const items = useMemo(() => (Array.isArray(inventoryItems) ? inventoryItems : []), [inventoryItems]);

  // Start from a recipe, but never throw away an unfinished drink without asking
  useEffect(() => {
    if (!fromId || !draft || !hasLoaded || handledFrom.current === fromId) return;
    handledFrom.current = fromId;
    router.replace('/recipes/new');
    const recipe = allRecipes.find(({ id }) => id === fromId);
    if (!recipe) {
      showToast('error', 'That recipe could not be found');
      return;
    }
    const open = (copy: DrinkDraft) => {
      if (latestDraft.current?.lines.length) setReplacement(copy);
      else setDraft(copy);
    };
    if (versionOf) {
      const copy = draftFromRecipe(recipe, nextVersionName(recipe.name, allRecipes.map(({ name }) => name)), items, true);
      findTastingNote(versionOf).then((tastingNote) => open({ ...copy, tastingNote }));
    } else {
      open(draftFromRecipe(recipe, '', items));
    }
  }, [fromId, versionOf, draft, hasLoaded, allRecipes, items, router, showToast]);

  const lines = useMemo(() => (draft?.lines ?? []).filter(({ name }) => name.trim()), [draft?.lines]);
  const texts = useMemo(() => lines.map(lineToText), [lines]);
  const drink = useMemo(() => toComparable('', texts, lines.map(({ bottle }) => bottle?.abv)), [texts, lines]);
  // The molecule refuses a recipe without a name
  const molecule = useMemo(() => ({ name: 'New drink', ingredients: texts }), [texts]);
  const collection = useComparableRecipes(allRecipes);
  const comparison = useMemo(
    () => (collection && lines.length > 1 ? compareDrink(drink, collection) : null),
    [collection, drink, lines.length]
  );
  const symbols = useMemo(
    () => new Set(lines.map(({ name }) => elementForItem({ name })?.symbol).filter((symbol): symbol is string => Boolean(symbol))),
    [lines]
  );

  const search = query.trim().toLowerCase();
  const results = search
    ? ALL_ELEMENTS.filter(({ name, keywords }) => [name, ...(keywords ?? [])].some((word) => word.toLowerCase().includes(search))).slice(0, MAX_RESULTS)
    : [];

  if (isValidating || !isAuthenticated || !draft) return null;

  const change = (changes: Partial<DrinkDraft>) => setDraft((current) => ({ ...(current ?? EMPTY_DRAFT), ...changes }));
  const changeHomemade = (index: number, changes: Partial<HomemadeIngredient>) =>
    change({ homemade: draft.homemade.map((other, i) => (i === index ? { ...other, ...changes } : other)) });
  const addLine = (line: Omit<DraftLine, 'id'>) => {
    setDraft((current) => {
      const before = current ?? EMPTY_DRAFT;
      return { ...before, lines: [...before.lines, ...numbered([line], before.lines)] };
    });
    setQuery('');
  };
  const addElement = (element: PeriodicElement) => {
    const hasSpirit = drink.base !== null;
    const serving = servingOf(element, hasSpirit);
    // With a single bottle there is nothing to choose
    const bottles = bottlesFor(serving.name, items);
    addLine({ ...serving, ...(bottles.length === 1 && { bottle: bottles[0] }) });
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving || !draft.name.trim() || lines.length === 0) return;
    const instructions = joinInstructions(draft.homemade, draft.instructions);
    if (instructions.length > MAX_INSTRUCTIONS) {
      showToast('error', `The instructions are ${instructions.length - MAX_INSTRUCTIONS} characters too long. Shorten them or the homemade part.`);
      return;
    }
    setIsSaving(true);
    try {
      const own = findOwnCollection(collections)
        ?? (await addCollection({ name: OWN_COLLECTION, description: 'Drinks made in the drink builder' }));
      await addRecipe({
        name: draft.name.trim(),
        ingredients: texts,
        instructions: instructions || undefined,
        glass: draft.glass || undefined,
        collection_id: own.id,
      });
      setDraft(EMPTY_DRAFT);
      localStorage.removeItem(DRAFT_KEY);
      fetchShoppingList().catch(console.error);
      showToast('success', `Saved ${draft.name.trim()} to ${OWN_COLLECTION}`);
      router.push(`/recipes?collection=${own.id}`);
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : 'Failed to save the drink');
      setIsSaving(false);
    }
  };

  const { volume, abv, balance, estimated } = drink.profile;
  const positions = comparison
    ? [
        comparison.sourness
          ? describePosition(comparison.sourness, ['More sour', 'Less sour', 'As sour'])
          : describePosition(comparison.sweetness, ['Sweeter', 'Less sweet', 'As sweet']),
        describePosition(comparison.strength, ['Stronger', 'Weaker', 'As strong']),
      ]
    : [];

  const handleAsk = async (request: string, onlyOwnBottles: boolean): Promise<boolean> => {
    setIsAsking(true);
    try {
      const numbers = Object.entries(balance).map(([part, ounces]) => `${part} ${ounces.toFixed(2)}`).join(', ');
      const designed = await aiApi.designDrink(request, {
        name: draft.name,
        glass: draft.glass,
        instructions: joinInstructions(draft.homemade, draft.instructions),
        ingredients: texts,
        balance: [`${numbers}; ${Math.round(abv)}% alcohol before ice`, ...positions.map((text) => `${text} similar drinks`)].join('. '),
      }, onlyOwnBottles);
      const before = latestDraft.current ?? EMPTY_DRAFT;
      const after: DrinkDraft = { name: designed.name, glass: designed.glass, homemade: designed.homemade, instructions: designed.instructions, lines: designedLines(designed.ingredients, items, before.lines) };
      setReply(designed.reply);
      // An answer to a question leaves the drink as it is
      if (after.lines.length > 0 && !isSameDrink(before, after)) {
        setDraft(after);
        setSuggestion({ before, after });
      }
      return true;
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : "Couldn't reach the bartender. Please try again.");
      return false;
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href="/recipes" className={styles.back}><ArrowLeft size={16} /> Recipes</Link>
        <h1>Create a Drink</h1>
      </header>

      <AskBartender
        hasDrink={lines.length > 0}
        tastingNote={draft.tastingNote}
        isAsking={isAsking}
        reply={reply}
        onUndo={
          suggestion && suggestion.after === draft
            ? () => {
                setDraft(suggestion.before);
                setReply('');
              }
            : undefined
        }
        onAsk={handleAsk}
      />

      <form className={styles.drink} onSubmit={handleSave} aria-label="Your drink">
        <section>
          <div className={styles.sectionHead}>
            <h2>Your drink</h2>
            {draft.lines.length > 0 && (
              <button type="button" className={styles.textButton} onClick={() => setReplacement(EMPTY_DRAFT)}>Start over</button>
            )}
          </div>
          {draft.lines.length === 0 ? (
            <p className={styles.hint}>Tap an ingredient in the table to add it. Most drinks start with a spirit.</p>
          ) : (
            <ul className={styles.lines}>
              {draft.lines.map((line) => (
                <DraftLineRow
                  key={line.id}
                  line={line}
                  bottles={bottlesFor(line.name, items)}
                  isMissing={inventoryComplete && line.bottle !== undefined && !isInStock(line.bottle.name, items)}
                  onChange={(changes) => change({ lines: draft.lines.map((other) => (other.id === line.id ? { ...other, ...changes } : other)) })}
                  onRemove={() => change({ lines: draft.lines.filter(({ id }) => id !== line.id) })}
                />
              ))}
            </ul>
          )}
        </section>

        {lines.length > 0 && (
          <>
            <section>
              <h2>Balance</h2>
              <BalanceBars balance={balance} ranges={comparison?.ranges} estimated={estimated} />
              <p className={styles.hint}>
                {volume.toFixed(volume < 10 ? 1 : 0)} oz, {Math.round(abv)}% alcohol before ice
              </p>
              {comparison ? (
                <div className={styles.comparison} aria-live="polite">
                  <ul>
                    {positions.map((text) => <li key={text}>{text}</li>)}
                  </ul>
                  <p className={styles.hint}>
                    Compared with {comparison.similar.length} similar drinks, outlined on the bars. Closest:{' '}
                    {comparison.similar.slice(0, 3).map(({ name }) => name).join(', ')}.
                  </p>
                </div>
              ) : (
                lines.length > 1 && (
                  <p className={styles.hint}>
                    {(hasLoaded && collection) ? 'Too few similar recipes to compare with.' : 'Comparing with your recipes…'}
                  </p>
                )
              )}
            </section>

            <div className={styles.molecule}>
              <RecipeMolecule recipe={molecule} showLegend={false} displayWidth={300} displayHeight={200} />
            </div>

            <section className={styles.details}>
              <label htmlFor="drink-name">Name</label>
              <input id="drink-name" type="text" maxLength={255} value={draft.name} onChange={(event) => change({ name: event.target.value })} />
              {draft.homemade.length > 0 && (
                <>
                  <span className={styles.fieldLabel} id="make-ahead">Make ahead</span>
                  <ul className={styles.homemade} aria-labelledby="make-ahead">
                    {draft.homemade.map(({ name, instructions }, index) => (
                      <li key={index}>
                        <div className={styles.lineMain}>
                          <input
                            type="text"
                            className={styles.lineName}
                            aria-label="Homemade ingredient"
                            placeholder="Syrup, infusion…"
                            value={name}
                            onChange={(event) => changeHomemade(index, { name: event.target.value })}
                          />
                          <button
                            type="button"
                            className={styles.iconButton}
                            aria-label={`Remove how to make ${name || 'it'}`}
                            onClick={() => change({ homemade: draft.homemade.filter((_, i) => i !== index) })}
                          >
                            <X size={16} />
                          </button>
                        </div>
                        <textarea
                          rows={3}
                          aria-label={`How to make ${name || 'it'}`}
                          value={instructions}
                          onChange={(event) => changeHomemade(index, { instructions: event.target.value })}
                        />
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <button
                type="button"
                className={`${styles.textButton} ${styles.addHomemade}`}
                onClick={() => change({ homemade: [...draft.homemade, { name: '', instructions: '' }] })}
              >
                Add a homemade ingredient
              </button>
              <label htmlFor="drink-instructions">Instructions</label>
              <textarea
                id="drink-instructions"
                rows={3}
                maxLength={2000}
                value={draft.instructions}
                onChange={(event) => change({ instructions: event.target.value })}
              />
              <span className={styles.fieldLabel}>Glass</span>
              <GlassSelector value={draft.glass} onChange={(glass) => change({ glass })} />
              <Button type="submit" fullWidth loading={isSaving} disabled={!draft.name.trim()}>
                Save to {OWN_COLLECTION}
              </Button>
            </section>
          </>
        )}
      </form>

      <section className={styles.picker} aria-label="Ingredients">
        <div className={styles.search}>
          <Search size={16} />
          <input
            type="search"
            placeholder="Search for anything else"
            aria-label="Search ingredients"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {search && (
          <ul className={styles.results}>
            {results.map((element) => (
              <li key={element.symbol}>
                <button type="button" onClick={() => addElement(element)}>{element.name}</button>
              </li>
            ))}
            <li>
              <button type="button" onClick={() => addLine({ name: query.trim(), amount: 0.5, unit: 'oz' })}>
                Add “{query.trim()}”
              </button>
            </li>
          </ul>
        )}
        <PeriodicTable inventoryItems={items} markedElements={symbols} onElementClick={addElement} showLegend={false} />
      </section>

      <ConfirmModal
        isOpen={replacement !== null}
        onClose={() => setReplacement(null)}
        onConfirm={() => {
          if (replacement) setDraft(replacement);
          setReply('');
          setReplacement(null);
        }}
        title={replacement?.lines.length ? 'Replace your unfinished drink?' : 'Start over?'}
        message="The drink you were making will be lost."
        confirmText={replacement?.lines.length ? 'Replace' : 'Start over'}
        cancelText="Keep it"
      />
    </div>
  );
}

export default function NewDrinkPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <DrinkBuilder />
    </Suspense>
  );
}
