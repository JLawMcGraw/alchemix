'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Trash2 } from 'lucide-react';

import { RecipeDetailModal } from '@/components/modals';
import { Spinner, useToast } from '@/components/ui';
import { useAuthGuard } from '@/hooks/useAuthGuard';
import { useReadiness } from '@/hooks/useReadiness';
import { notebookApi } from '@/lib/api';
import { isOwnDrink } from '@/lib/drinkVersions';
import { useStore } from '@/lib/store';
import type { DrinkLogEntry, DrinkRating, Experiment, Recipe } from '@/types';
import { Comparison } from './Comparison';
import { drinkKey, findVersions, versionKey } from './compare';
import styles from './notebook.module.css';

const VERDICTS: Record<DrinkRating, string> = { 3: 'Loved it', 2: 'Good', 1: 'Not for me' };
const MAX_CHOICES = 12;

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export default function NotebookPage() {
  const { isValidating, isAuthenticated } = useAuthGuard();
  const {
    recipes, collections, favorites, fetchRecipes, fetchCollections, fetchFavorites, fetchShoppingList, addFavorite, removeFavorite,
  } = useStore();
  const { showToast } = useToast();
  const readinessById = useReadiness();
  const [log, setLog] = useState<DrinkLogEntry[] | null>(null);
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [hasFailed, setHasFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [comparing, setComparing] = useState<Recipe[] | null>(null);
  const [openRecipe, setOpenRecipe] = useState<Recipe | null>(null);

  useEffect(() => {
    if (!isAuthenticated || isValidating) return;
    fetchRecipes().catch(console.error);
    fetchCollections().catch(console.error);
    fetchFavorites().catch(console.error);
    fetchShoppingList().catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, isValidating]);

  // Making a drink from the open recipe adds to the log, so read it again on closing
  useEffect(() => {
    if (!isAuthenticated || isValidating || openRecipe) return;
    notebookApi
      .get()
      .then((notebook) => {
        setLog(notebook.log);
        setExperiments(notebook.experiments);
        setHasFailed(false);
      })
      .catch(() => setHasFailed(true));
  }, [isAuthenticated, isValidating, openRecipe]);

  const allRecipes = useMemo(() => (Array.isArray(recipes) ? recipes : []), [recipes]);
  const versions = useMemo(() => findVersions(allRecipes), [allRecipes]);

  // Without a search: drinks with several versions, starting with those that can be made now
  const choices = useMemo(() => {
    const isReady = (recipe: Recipe) => readinessById.get(recipe.id ?? -1)?.readiness === 'ready';
    const search = drinkKey(query);
    if (!search) {
      const readyCount = (group: { recipes: Recipe[] }) => group.recipes.filter(isReady).length;
      return [...versions].sort((a, b) => readyCount(b) - readyCount(a));
    }
    const seen = new Set<string>();
    return allRecipes
      // Leaves out syrups and the like, once it's known which those are
      .filter(({ id, name }) => drinkKey(name).includes(search) && (readinessById.size === 0 || readinessById.has(id ?? -1)))
      .filter(({ name }) => !seen.has(versionKey(name)) && Boolean(seen.add(versionKey(name))))
      .map((recipe) => versions.find(({ name }) => versionKey(name) === versionKey(recipe.name)) ?? { name: recipe.name, recipes: [recipe] });
  }, [allRecipes, versions, query, readinessById]);

  // Drinks marked as made before there was a notebook have no entry of their own
  const entries = useMemo(() => {
    if (!log) return null;
    const logged = new Set(log.map(({ recipe_id }) => recipe_id));
    const earlier = allRecipes
      .filter(({ id, times_made, last_made_at }) => id !== undefined && times_made && last_made_at && !logged.has(id))
      .map((recipe): DrinkLogEntry => ({
        id: -recipe.id!, recipe_id: recipe.id!, recipe_name: recipe.name, rating: null, note: null, bottles: [], made_at: recipe.last_made_at!,
      }));
    return [...log, ...earlier].sort((a, b) => new Date(b.made_at).getTime() - new Date(a.made_at).getTime());
  }, [log, allRecipes]);

  if (isValidating || !isAuthenticated) return null;

  const findRecipe = (id: number | null) => allRecipes.find((recipe) => recipe.id === id);
  const favorite = favorites.find((item) => openRecipe && item.recipe_id === openRecipe.id);

  const handleDelete = async (id: number) => {
    try {
      await notebookApi.deleteExperiment(id);
      setExperiments((current) => current.filter((experiment) => experiment.id !== id));
    } catch {
      showToast('error', 'Failed to delete the result');
    }
  };

  const renderName = (name: string, recipeId: number | null) => {
    const recipe = findRecipe(recipeId);
    return recipe
      ? <button type="button" className={styles.name} onClick={() => setOpenRecipe(recipe)}>{name}</button>
      : <span className={styles.name}>{name}</span>;
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Lab Notebook</h1>
        <p>What you thought of the drinks you made. The bartender reads it to learn your taste.</p>
      </header>

      {comparing ? (
        <Comparison
          key={comparing.map(({ id }) => id).join('-')}
          versions={comparing}
          collections={Array.isArray(collections) ? collections : []}
          onOpenRecipe={setOpenRecipe}
          onSaved={(experiment) => {
            setExperiments((current) => [experiment, ...current]);
            setComparing(null);
          }}
          onCancel={() => setComparing(null)}
        />
      ) : (
        <section className={styles.picker} aria-labelledby="picker-title">
          <h2 id="picker-title">Taste two side by side</h2>
          <p className={styles.hint}>
            {versions.length > 0
              ? `${versions.length} of your drinks have more than one recipe. For any other drink, compare two of your bottles in it.`
              : 'Pick a drink, then compare two of your bottles in it.'}
          </p>
          <div className={styles.search}>
            <Search size={16} aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a drink…" aria-label="Find a drink" />
          </div>
          <div className={styles.choices}>
            {choices.slice(0, MAX_CHOICES).map((choice) => (
              <button key={choice.recipes[0].id} type="button" onClick={() => setComparing(choice.recipes)}>
                {choice.name}
                <span>{choice.recipes.length > 1 ? `${choice.recipes.length} versions` : 'two bottles'}</span>
              </button>
            ))}
          </div>
          {query && choices.length === 0 && <p className={styles.hint}>No drink with that name.</p>}
          {choices.length > MAX_CHOICES && <p className={styles.hint}>{choices.length - MAX_CHOICES} more. Search to find them.</p>}
        </section>
      )}

      {experiments.length > 0 && (
        <section aria-labelledby="results-title">
          <h2 id="results-title">Results</h2>
          <ul className={styles.entries}>
            {experiments.map((experiment) => (
              <li key={experiment.id}>
                <div className={styles.entryHead}>
                  {renderName(experiment.title, experiment.winner === 'b' ? experiment.recipe_b_id : experiment.recipe_a_id)}
                  <time dateTime={experiment.created_at}>{formatDate(experiment.created_at)}</time>
                  <button type="button" className={styles.delete} onClick={() => handleDelete(experiment.id)} aria-label={`Delete the ${experiment.title} result`}>
                    <Trash2 size={16} />
                  </button>
                </div>
                <p>
                  {experiment.winner === 'tie' ? (
                    <>{experiment.label_a} and {experiment.label_b} came out even</>
                  ) : (
                    <>
                      <strong>{experiment.winner === 'a' ? experiment.label_a : experiment.label_b}</strong> beat{' '}
                      {experiment.winner === 'a' ? experiment.label_b : experiment.label_a}
                    </>
                  )}
                </p>
                {experiment.note && <p className={styles.note}>{experiment.note}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="log-title">
        <h2 id="log-title">Drinks you&apos;ve made</h2>
        {entries === null && !hasFailed && <Spinner />}
        {hasFailed && <p className={styles.hint}>Your notebook didn&apos;t load. Refresh to try again.</p>}
        {entries?.length === 0 && (
          <p className={styles.hint}>Nothing yet. Open a recipe and choose “Make it”, and what you thought of it will show up here.</p>
        )}
        {entries && entries.length > 0 && (
          <ul className={styles.entries}>
            {entries.map((entry) => {
              const recipe = findRecipe(entry.recipe_id);
              return (
              <li key={entry.id}>
                <div className={styles.entryHead}>
                  {renderName(entry.recipe_name, entry.recipe_id)}
                  {entry.rating && <span className={styles.rating} data-rating={entry.rating}>{VERDICTS[entry.rating]}</span>}
                  <time dateTime={entry.made_at}>{formatDate(entry.made_at)}</time>
                </div>
                {entry.note && <p className={styles.note}>{entry.note}</p>}
                {entry.bottles.length > 0 && <p className={styles.bottles}>{entry.bottles.join(', ')}</p>}
                {recipe && isOwnDrink(recipe, collections) && (
                  <Link href={`/recipes/new?version=${recipe.id}`} className={styles.link}>Make a new version</Link>
                )}
              </li>
              );
            })}
          </ul>
        )}
      </section>

      <RecipeDetailModal
        isOpen={openRecipe !== null}
        onClose={() => setOpenRecipe(null)}
        recipe={openRecipe}
        isFavorited={favorite !== undefined}
        onToggleFavorite={() => {
          if (!openRecipe) return;
          const change = favorite?.id ? removeFavorite(favorite.id) : addFavorite(openRecipe.name, openRecipe.id);
          change.catch(() => showToast('error', 'Failed to update favorites'));
        }}
        onRecipeUpdated={setOpenRecipe}
      />
    </div>
  );
}
