'use client';

import { Trash2 } from 'lucide-react';
import { StockStepper } from '@/components/ui/StockStepper';
import type { InventoryItem } from '@/types';
import styles from './BottleCard.module.css';

interface BottleCardProps {
  item: InventoryItem;
  isSelected?: boolean;
  /** Shows a checkbox when given */
  onSelect?: (id: number) => void;
  onClick?: (item: InventoryItem) => void;
  /** Shows - / + stock buttons when given */
  onAdjustStock?: (item: InventoryItem, delta: number) => void;
  /** Shows a remove button when given */
  onDelete?: (item: InventoryItem) => void;
}

export function BottleCard({
  item,
  isSelected = false,
  onSelect,
  onClick,
  onAdjustStock,
  onDelete,
}: BottleCardProps) {
  const isOutOfStock = (item.stock_number ?? 0) === 0;
  const stockCount = item.stock_number ?? 0;

  const handleCheckboxClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onSelect && item.id) {
      onSelect(item.id);
    }
  };

  const handleCheckboxKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (onSelect && item.id) {
        onSelect(item.id);
      }
    }
  };

  const handleCardClick = () => {
    if (onClick) {
      onClick(item);
    }
  };

  const handleCardKeyDown = (e: React.KeyboardEvent) => {
    // Keys pressed on a button inside the card belong to that button
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleCardClick();
    }
  };

  return (
    <div
      className={`${styles.card} ${isOutOfStock ? styles.outOfStock : ''} ${isSelected ? styles.selected : ''}`}
      onClick={handleCardClick}
      onKeyDown={handleCardKeyDown}
      role="button"
      tabIndex={0}
      aria-label={`${item.name}${item.type ? `, ${item.type}` : ''}, ${stockCount} in stock`}
    >
      {/* Header */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          {onSelect && (
            <div
              className={`${styles.checkbox} ${isSelected ? styles.checkboxChecked : ''}`}
              onClick={handleCheckboxClick}
              onKeyDown={handleCheckboxKeyDown}
              role="checkbox"
              aria-checked={isSelected}
              aria-label={`Select ${item.name}`}
              tabIndex={0}
            >
              {isSelected && (
                <svg className={styles.checkIcon} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              )}
            </div>
          )}
          <div className={styles.nameBlock}>
            <h3 className={styles.name}>
              {onAdjustStock ? item.name : `${item.name} (${stockCount})`}
            </h3>
            {item.distillery_location && (
              <span className={styles.location}>{item.distillery_location}</span>
            )}
          </div>
        </div>
      </div>

      {/* Body - Two column layout */}
      <div className={styles.body}>
        <div className={styles.details}>
          {item.type && (
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>Type:</span>
              <span className={styles.detailValue}>{item.type}</span>
            </div>
          )}

          {item.abv && (
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>ABV:</span>
              <span className={styles.detailValue}>
                {String(item.abv).replace(/%/g, '')}%
              </span>
            </div>
          )}
        </div>

        {item.image_path && (
          <div className={styles.imageColumn}>
            <img
              src={`/${item.image_path}`}
              alt={item.name}
              className={styles.bottleImage}
            />
          </div>
        )}
      </div>

      {(onAdjustStock || onDelete) && (
        <div className={styles.footer} onClick={(e) => e.stopPropagation()}>
          {onAdjustStock && (
            <StockStepper
              name={item.name}
              count={stockCount}
              onAdjust={(delta) => onAdjustStock(item, delta)}
            />
          )}
          {onDelete && (
            <button
              type="button"
              className={styles.deleteBtn}
              onClick={() => onDelete(item)}
              aria-label={`Remove ${item.name} from your bar`}
              title="Remove from your bar"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
