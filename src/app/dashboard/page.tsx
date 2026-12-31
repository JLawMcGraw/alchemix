'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';

import { useStore } from '@/lib/store';
import { useAuthGuard } from '@/hooks/useAuthGuard';
import { InsightSkeleton } from '@/components/ui/Skeleton';
import { CSVUploadModal } from '@/components/modals/CSVUploadModal';
import { RecipeDetailModal } from '@/components/modals';
import type { Readiness, Recipe } from '@/types';
import { useToast } from '@/components/ui/Toast';
import { inventoryApi, recipeApi } from '@/lib/api';
import { Folder, Plus } from 'lucide-react';
import { RecipeCard } from '@/components/RecipeCard';
import { RecipeText } from '@/components/RecipeText';
import { useReadiness } from '@/hooks/useReadiness';
import { READINESS_TIERS, countReadiness } from '@/lib/readiness';
import { pickTonight } from './tonightPicks';
import styles from './dashboard.module.css';

/**
 * Get time and season-aware greeting with bartender personality
 */
const getTimeGreeting = (): string => {
  const now = new Date();
  const hour = now.getHours();
  const month = now.getMonth();

  // Time of day base
  const timeBase = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  // Evening gets special treatment - it's cocktail hour
  if (hour >= 17) {
    const eveningGreetings = [
      'Good evening',
      'Evening',
      "It's cocktail hour",
    ];
    return eveningGreetings[Math.floor(Math.random() * eveningGreetings.length)];
  }

  // Seasonal variations for morning/afternoon
  if (month === 11 || month === 0 || month === 1) {
    // Winter (Dec, Jan, Feb)
    const winterGreetings = [
      timeBase,
      `${timeBase}, mixologist`,
    ];
    return winterGreetings[Math.floor(Math.random() * winterGreetings.length)];
  } else if (month >= 5 && month <= 7) {
    // Summer (Jun, Jul, Aug)
    const summerGreetings = [
      timeBase,
      `${timeBase}, mixologist`,
    ];
    return summerGreetings[Math.floor(Math.random() * summerGreetings.length)];
  }

  return timeBase;
};

// Category configuration with colors - 3x3 grid layout
// Labels are sentence case - CSS handles uppercase
const CATEGORIES = [
  // Row 1
  { key: 'spirit', label: 'Spirits', color: '#D97706' },     // Amber
  { key: 'liqueur', label: 'Liqueurs', color: '#EC4899' },   // Pink
  { key: 'wine', label: 'Wine', color: '#8B5CF6' },          // Violet
  // Row 2
  { key: 'beer', label: 'Beer & Cider', color: '#F59E0B' },  // Yellow
  { key: 'bitters', label: 'Bitters', color: '#EF4444' },    // Red
  { key: 'mixer', label: 'Mixers', color: '#0EA5E9' },       // Sky blue
  // Row 3
  { key: 'syrup', label: 'Syrups', color: '#6366F1' },       // Indigo
  { key: 'garnish', label: 'Garnishes', color: '#65A30D' },  // Green
  { key: 'pantry', label: 'Pantry', color: '#78716C' },      // Stone
];



export default function DashboardPage() {
  const router = useRouter();
  const { isValidating, isAuthenticated } = useAuthGuard();
  const {
    user,
    recipes,
    collections,
    favorites,
    dashboardInsight,
    isDashboardInsightLoading,
    shoppingListStats,
    hasShoppingListError,
    inventoryVersion,
    fetchRecipes,
    fetchFavorites,
    fetchCollections,
    fetchDashboardInsight,
    fetchShoppingList,
    addFavorite,
    removeFavorite,
  } = useStore();
  const { showToast } = useToast();
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvModalType, setCsvModalType] = useState<'items' | 'recipes'>('items');
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number> | null>(null);
  const [hasLoadedCollections, setHasLoadedCollections] = useState(false);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);

  // Memoized arrays
  const { recipesArray, collectionsArray } = useMemo(() => ({
    recipesArray: Array.isArray(recipes) ? recipes : [],
    collectionsArray: Array.isArray(collections) ? collections : [],
  }), [recipes, collections]);

  // Memoized time greeting (computed once on mount)
  const timeGreeting = useMemo(() => getTimeGreeting(), []);

  // Memoized favorites array
  const favoritesArray = useMemo(() =>
    Array.isArray(favorites) ? favorites : [],
    [favorites]
  );

  // Tonight's drinks: ready ones, or ones a store run away when nothing is ready
  const readinessById = useReadiness();
  const { picks, picksAreCraftable } = useMemo(() => {
    const idsWith = (wanted: Readiness) =>
      new Set([...readinessById.values()].filter(({ readiness }) => readiness === wanted).map(({ id }) => id));
    const craftable = pickTonight(recipesArray, idsWith('ready'));
    return craftable.length > 0
      ? { picks: craftable, picksAreCraftable: true }
      : { picks: pickTonight(recipesArray, idsWith('store')), picksAreCraftable: false };
  }, [recipesArray, readinessById]);
  const readinessCounts = useMemo(
    () => (shoppingListStats ? countReadiness([...readinessById.values()]) : null),
    [shoppingListStats, readinessById]
  );

  // Helper to find the favorite record for a recipe. Names are only a fallback,
  // because different books can have a recipe with the same name.
  const findFavoriteForRecipe = useCallback((recipe: Recipe) => {
    return favoritesArray.find(f => (f.recipe_id ? f.recipe_id === recipe.id : f.recipe_name === recipe.name));
  }, [favoritesArray]);

  // Helper to check if a recipe is favorited
  const isRecipeFavorited = useCallback((recipe: Recipe) => {
    return findFavoriteForRecipe(recipe) !== undefined;
  }, [findFavoriteForRecipe]);

  // CSV Import handlers
  const handleCSVUpload = useCallback(async (file: File, collectionId?: number) => {
    try {
      if (csvModalType === 'items') {
        const result = await inventoryApi.importCSV(file);
        showToast('success', `Successfully imported ${result.imported} items!`);
        const counts = await inventoryApi.getCategoryCounts();
        setCategoryCounts(counts);
      } else {
        const result = await recipeApi.importCSV(file, collectionId);
        if (result.imported > 0) {
          if (result.failed > 0) {
            showToast('success', `Imported ${result.imported} recipes. ${result.failed} failed.`);
          } else {
            showToast('success', `Successfully imported ${result.imported} recipes!`);
          }
        } else {
          showToast('error', 'No recipes were imported. Check your CSV format.');
        }
        await fetchRecipes();
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to import CSV';
      showToast('error', errorMessage);
      throw error;
    }
  }, [csvModalType, showToast, fetchRecipes]);

  // Redirect to onboarding for first-time users
  useEffect(() => {
    if (!isAuthenticated || isValidating || !user) return;

    if (!user.has_seeded_classics) {
      router.push('/onboarding');
    }
  }, [isAuthenticated, isValidating, user, router]);

  // Fetch data when authenticated
  useEffect(() => {
    if (!isAuthenticated || isValidating) return;

    // Tag any items that have no periodic tags yet, then get counts.
    // Categories and tags that are already set may be the user's own choice, so leave them alone.
    const loadCategoryCounts = async () => {
      try {
        await inventoryApi.backfillPeriodicTags();
      } catch {
        // Backfill failed, continue to get counts anyway
      }
      try {
        const counts = await inventoryApi.getCategoryCounts();
        setCategoryCounts(counts);
      } catch (err) {
        console.error(err);
      }
    };
    loadCategoryCounts();
    fetchRecipes().catch(console.error);
    fetchFavorites().catch(console.error);
    fetchCollections().catch(console.error).finally(() => setHasLoadedCollections(true));
    fetchDashboardInsight().catch(console.error);
    fetchShoppingList().catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, isValidating]);

  // Re-fetch shopping list and category counts when inventory changes
  useEffect(() => {
    if (!isAuthenticated || isValidating) return;
    // Skip on initial mount (handled by effect above)
    if (inventoryVersion === 0) return;

    fetchShoppingList().catch(() => showToast('info', 'Shopping list may need a refresh'));
    // Also refresh category counts
    inventoryApi.getCategoryCounts()
      .then(setCategoryCounts)
      .catch(() => showToast('info', 'Shopping list may need a refresh'));
  }, [inventoryVersion, isAuthenticated, isValidating, fetchShoppingList, showToast]);

  // Calculate total items
  const totalItems = useMemo(() => {
    if (!categoryCounts) return 0;
    return Object.entries(categoryCounts)
      .filter(([key]) => key !== 'all')
      .reduce((sum, [, count]) => sum + count, 0);
  }, [categoryCounts]);


  if (isValidating) {
    return (
      <div className={styles.dashboard}>
        <div className={styles.container}>
          <div style={{ padding: '2rem', textAlign: 'center' }}>
            Loading...
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className={styles.dashboard}>
      <div className={styles.container}>
        {/* ===== HEADER / GREETING ===== */}
        <header className={styles.header}>
          <div className={styles.headerLeft}>
            <p className={styles.greeting}>{timeGreeting} {user?.email?.split('@')[0] || 'there'},</p>
            <h1 className={styles.headline}>What will you make?</h1>
          </div>
          <div className={styles.headerRight}>
            <button
              className={styles.craftableLink}
              onClick={() => router.push('/recipes?filter=craftable')}
            >
              {readinessCounts ? `${readinessCounts.ready} drinks ready to make →` : hasShoppingListError ? "Couldn't check your bar" : 'Checking your bar…'}
            </button>
            <p className={styles.statsLine}>
              {shoppingListStats ? `${shoppingListStats.inventoryItems} ingredients in stock` : '…'}
              {recipesArray.length > 0 && ` | ${recipesArray.length} saved recipes`}
            </p>
          </div>
        </header>

        {/* ===== TONIGHT ===== */}
        {picks.length > 0 && (
          <section className={styles.tonight} aria-labelledby="tonight-title">
            <h2 id="tonight-title" className={styles.tonightTitle}>
              {picksAreCraftable ? 'Ready to make tonight' : 'Ready after a store run'}
            </h2>
            <div className={styles.tonightGrid}>
              {picks.map((recipe) => (
                <RecipeCard
                  key={recipe.id}
                  recipe={recipe}
                  isCraftable={picksAreCraftable}
                  missing={readinessById.get(recipe.id!)?.missing}
                  onSelect={() => setSelectedRecipe(recipe)}
                />
              ))}
            </div>
          </section>
        )}

        {/* ===== MAIN GRID: TWO COLUMNS ===== */}
        <div className={styles.mainGrid}>
          {/* LEFT COLUMN: Bartender's Notes + My Bar */}
          <div className={styles.leftColumn}>
            {/* Bartender's Notes */}
            <div className={styles.notesCard}>
              <div className={styles.notesHeader}>
                <h2 className={styles.notesTitle}>Bartender&apos;s Notes</h2>
                <button
                  className={styles.notesArrow}
                  onClick={() => router.push('/ai')}
                  aria-label="Go to AI Bartender"
                >
                  →
                </button>
              </div>
              <div className={styles.notesContent}>
                {isDashboardInsightLoading ? (
                  <InsightSkeleton />
                ) : dashboardInsight ? (
                  <p className={styles.insightText}>
                    <RecipeText text={dashboardInsight} recipes={recipesArray} collections={collectionsArray} onRecipeClick={setSelectedRecipe} />
                  </p>
                ) : (
                  <p className={styles.emptyState}>
                    {categoryCounts && totalItems === 0
                      ? "Welcome! Add some bottles to your bar and I'll help you discover what you can make."
                      : 'No notes right now. Your bar and recipes are still up to date.'}
                  </p>
                )}
              </div>
            </div>

            {/* My Bar */}
            <div className={styles.card}>
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>My Bar{shoppingListStats && categoryCounts ? ` (${shoppingListStats.inventoryItems} of ${totalItems} in stock)` : ''}</h2>
                <button
                  className={styles.addBtn}
                  onClick={() => router.push('/bar')}
                  aria-label="Go to My Bar"
                >
                  <Plus size={14} />
                </button>
              </div>

              {/* Composition Bar */}
              <div className={styles.compositionBar}>
                <div className={styles.barTrack}>
                  {CATEGORIES.map((cat) => {
                    const count = categoryCounts?.[cat.key] || 0;
                    if (count === 0) return null;
                    const widthPercent = (count / totalItems) * 100;
                    return (
                      <div
                        key={cat.key}
                        className={styles.barSegment}
                        style={{
                          width: `${widthPercent}%`,
                          backgroundColor: cat.color,
                        }}
                        title={`${cat.label}: ${count}`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Category Grid */}
              <div className={styles.categoryGrid}>
                {CATEGORIES.map((cat) => {
                  const count = categoryCounts?.[cat.key] || 0;
                  return (
                    <div
                      key={cat.key}
                      className={styles.categoryCell}
                      onClick={() => router.push(`/bar?category=${cat.key}`)}
                      role="button"
                      tabIndex={0}
                      aria-label={`View ${cat.label}: ${count} items`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          router.push(`/bar?category=${cat.key}`);
                        }
                      }}
                    >
                      <div
                        className={styles.categoryCount}
                        style={{ color: cat.color }}
                      >
                        {categoryCounts ? String(count).padStart(2, '0') : '–'}
                      </div>
                      <div className={styles.categoryLabel}>{cat.label}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Recipes + Collections */}
          <div className={styles.rightColumn}>
            {/* Recipes */}
            <div className={styles.card}>
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>Recipes{recipesArray.length > 0 ? ` (${recipesArray.length})` : ''}</h2>
                <button
                  className={styles.addBtn}
                  onClick={() => router.push('/recipes')}
                  aria-label="Go to Recipes"
                >
                  <Plus size={14} />
                </button>
              </div>
              <div className={styles.listContent}>
                {READINESS_TIERS.map((tier) => {
                  const count = readinessCounts ? readinessCounts[tier.readiness] : '–';
                  return (
                  <div
                    key={tier.readiness}
                    className={styles.listItem}
                    onClick={() => router.push(`/recipes?filter=${tier.filter}`)}
                    role="button"
                    tabIndex={0}
                    aria-label={`View ${tier.label} recipes: ${count} recipes`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        router.push(`/recipes?filter=${tier.filter}`);
                      }
                    }}
                  >
                    <div className={styles.listItemLeft}>
                      <div
                        className={styles.statusDot}
                        style={{ backgroundColor: tier.color }}
                      />
                      <span className={styles.listItemLabel}>{tier.label}</span>
                    </div>
                    <span
                      className={styles.listItemCount}
                      style={{ color: tier.color }}
                    >
                      {count}
                    </span>
                  </div>
                  );
                })}
              </div>
            </div>

            {/* Collections */}
            <div className={styles.card}>
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>Collections{collectionsArray.length > 0 ? ` (${collectionsArray.length})` : ''}</h2>
                <button
                  className={styles.addBtn}
                  onClick={() => router.push('/recipes?tab=collections')}
                  aria-label="Add Collection"
                >
                  <Plus size={14} />
                </button>
              </div>
              <div className={styles.listContent}>
                {collectionsArray.length === 0 ? (
                  <p className={styles.emptyState}>{hasLoadedCollections ? 'No collections yet.' : 'Loading…'}</p>
                ) : (
                  collectionsArray
                    .sort((a, b) => (b.recipe_count || 0) - (a.recipe_count || 0))
                    .slice(0, 4)
                    .map((collection) => (
                      <div
                        key={collection.id}
                        className={styles.listItem}
                        onClick={() => router.push(`/recipes?collection=${collection.id}`)}
                        role="button"
                        tabIndex={0}
                        aria-label={`View collection ${collection.name}: ${collection.recipe_count || 0} recipes`}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            router.push(`/recipes?collection=${collection.id}`);
                          }
                        }}
                      >
                        <div className={styles.listItemLeft}>
                          <Folder size={16} className={styles.folderIcon} />
                          <span className={styles.listItemLabel}>{collection.name}</span>
                        </div>
                        <span className={styles.listItemCount}>
                          {collection.recipe_count || 0}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* CSV Upload Modal */}
        <CSVUploadModal
          isOpen={csvModalOpen}
          onClose={() => setCsvModalOpen(false)}
          type={csvModalType}
          onUpload={handleCSVUpload}
        />

        {/* Recipe Detail Modal */}
        {selectedRecipe && (
          <RecipeDetailModal
            recipe={selectedRecipe}
            isOpen={!!selectedRecipe}
            onClose={() => setSelectedRecipe(null)}
            isFavorited={isRecipeFavorited(selectedRecipe)}
            onToggleFavorite={async () => {
              const favorite = findFavoriteForRecipe(selectedRecipe);
              if (favorite && favorite.id) {
                await removeFavorite(favorite.id);
              } else if (selectedRecipe) {
                await addFavorite(selectedRecipe.name, selectedRecipe.id);
              }
              await fetchFavorites();
            }}
          />
        )}
      </div>
    </div>
  );
}
