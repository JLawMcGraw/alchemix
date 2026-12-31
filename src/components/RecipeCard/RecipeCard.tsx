'use client';

import React, { memo, useMemo } from 'react';
import { useNearViewport } from '@/hooks/useNearViewport';
import { Star, Check, Wine } from 'lucide-react';
import type { MissingItem, Recipe } from '@/types';
import { GlassIcon } from '@/components/GlassIcon';
import { RecipeMolecule } from '@/components/RecipeMolecule';
import { SPIRIT_COLORS, detectSpiritTypes } from '@/lib/colors';
import { readGlass } from '@/lib/glass';
import { groupMissing } from '@/lib/readiness';
import { parseIngredients } from '@/lib/utils';
import styles from './RecipeCard.module.css';

const NOTHING_MISSING: MissingItem[] = [];

interface RecipeCardProps {
  recipe: Recipe;
  isFavorited?: boolean;
  isSelected?: boolean;
  isCraftable?: boolean;
  /** What the drink still needs, and how to get it */
  missing?: MissingItem[];
  timesMade?: number;
  onSelect?: () => void;
  onToggleSelection?: () => void;
  onToggleFavorite?: () => void;
  /** Records one more time made. Undo lives in the recipe detail modal. */
  onLogMade?: () => void;
}

const missingKey = (missing: MissingItem[] = NOTHING_MISSING): string =>
  missing.map(({ kind, name }) => `${kind}:${name}`).join('|');

function RecipeCardComponent({
  recipe,
  isFavorited = false,
  isSelected = false,
  isCraftable = false,
  missing = NOTHING_MISSING,
  timesMade = 0,
  onSelect,
  onToggleSelection,
  onToggleFavorite,
  onLogMade,
}: RecipeCardProps) {
  const isMade = timesMade > 0;
  const [thumbnailRef, isNearViewport] = useNearViewport<HTMLDivElement>();
  // Memoize expensive parsing/detection operations
  const ingredients = useMemo(() => parseIngredients(recipe.ingredients), [recipe.ingredients]);
  const spiritTypes = useMemo(() =>
    recipe.spirit_type
      ? [recipe.spirit_type.toLowerCase()]
      : detectSpiritTypes(ingredients),
    [recipe.spirit_type, ingredients]
  );
  const glass = useMemo(() => readGlass(recipe), [recipe]);

  return (
    <div
      className={`${styles.card} ${isSelected ? styles.cardSelected : ''}`}
      onClick={onSelect}
    >
      {/* Molecular Visualization */}
      <div className={styles.thumbnail} ref={thumbnailRef}>
        {isNearViewport && <RecipeMolecule recipe={recipe} size="thumbnail" showLegend={false} />}
        {glass && <GlassIcon glass={glass} className={styles.glass} />}
      </div>

      {/* Card Content */}
      <div className={styles.content}>
        {/* Top Row: Checkbox, Name, Favorite */}
        <div className={styles.topRow}>
          {/* Checkbox */}
          {onToggleSelection && (
            <button
              className={`${styles.checkbox} ${isSelected ? styles.checkboxChecked : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelection();
              }}
              aria-label={isSelected ? 'Deselect recipe' : 'Select recipe'}
            >
              {isSelected && <Check size={12} strokeWidth={3} />}
            </button>
          )}

          {/* Name + Formula */}
          <div className={styles.nameSection}>
            <div className={styles.nameRow}>
              {isCraftable && (
                <div className={styles.craftableDot} title="Craftable with your bar" />
              )}
              <h3 className={styles.name}>{recipe.name}</h3>
            </div>
            {recipe.formula && (
              <p className={styles.formula}>{recipe.formula}</p>
            )}
          </div>

          {/* Mark as made */}
          {onLogMade && (
            <button
              className={`${styles.madeBtn} ${isMade ? styles.madeBtnActive : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onLogMade();
              }}
              aria-label={isMade ? `Made ${timesMade} times. Log another` : 'Mark as made'}
              title={isMade ? 'Log another' : 'Mark as made'}
            >
              <Wine size={16} fill={isMade ? 'currentColor' : 'none'} strokeWidth={2} />
              {timesMade > 1 && <span className={styles.madeCount}>{timesMade}</span>}
            </button>
          )}

          {/* Favorite */}
          {onToggleFavorite && (
            <button
              className={`${styles.favoriteBtn} ${isFavorited ? styles.favoriteBtnActive : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite();
              }}
              aria-label={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
            >
              <Star size={16} fill={isFavorited ? 'currentColor' : 'none'} strokeWidth={2} />
            </button>
          )}
        </div>

        {/* Spirit Badges */}
        <div className={styles.badgesRow}>
          {spiritTypes.slice(0, 3).map((spirit) => {
            const color = SPIRIT_COLORS[spirit] || '#64748B';
            return (
              <span
                key={spirit}
                className={styles.spiritBadge}
                style={{
                  color: color,
                  backgroundColor: `${color}12`,
                }}
              >
                {spirit}
              </span>
            );
          })}
        </div>

        {/* Ingredients Preview */}
        <p className={styles.ingredients}>
          {ingredients.slice(0, 3).join(' · ')}
          {ingredients.length > 3 && ' …'}
        </p>

        {/* Missing Ingredients */}
        {!isCraftable && missing.length > 0 && (
          <div className={styles.missingSection}>
            {groupMissing(missing).map(({ kind, label, names }) => (
              <span key={kind} className={`${styles.missingText} ${kind === 'bottle' ? styles.missingBottle : ''}`}>
                {label}: {names.join(', ')}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Memoized RecipeCard component to prevent unnecessary re-renders.
 * Only re-renders when recipe data or interaction state changes.
 */
export const RecipeCard = memo(RecipeCardComponent, (prevProps, nextProps) => {
  // Custom comparison for performance optimization
  return (
    prevProps.recipe.id === nextProps.recipe.id &&
    prevProps.recipe.name === nextProps.recipe.name &&
    prevProps.recipe.ingredients === nextProps.recipe.ingredients &&
    prevProps.recipe.formula === nextProps.recipe.formula &&
    prevProps.recipe.glass === nextProps.recipe.glass &&
    prevProps.recipe.instructions === nextProps.recipe.instructions &&
    prevProps.isFavorited === nextProps.isFavorited &&
    prevProps.timesMade === nextProps.timesMade &&
    prevProps.isSelected === nextProps.isSelected &&
    prevProps.isCraftable === nextProps.isCraftable &&
    (prevProps.missing === nextProps.missing || missingKey(prevProps.missing) === missingKey(nextProps.missing))
  );
});
