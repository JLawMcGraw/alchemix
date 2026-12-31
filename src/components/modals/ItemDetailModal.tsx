'use client';

import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { inventoryApi } from '@/lib/api';
import { X, Pencil, Plus, Minus } from 'lucide-react';
import { useStore } from '@/lib/store';
import { useToast } from '@/components/ui';
import type { InventoryCategory, InventoryItem, InventoryItemInput, PeriodicGroup, PeriodicPeriod } from '@/types';
import { getPeriodicTags, PERIODIC_GROUPS, PERIODIC_PERIODS, GROUP_COLORS, PERIOD_COLORS } from '@/lib/periodicTableV2';
import { CATEGORY_COLORS } from '@/lib/colors';
import styles from './ItemDetailModal.module.css';

interface ItemDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: InventoryItem | null;
  onItemUpdated?: (updatedItem: InventoryItem) => void;
  /** Handles deleting instead of the modal, e.g. to offer Undo. Skips the confirmation. */
  onDelete?: (item: InventoryItem) => void;
  /** Open ready to edit */
  startInEditMode?: boolean;
}

type FormState = {
  name: string;
  category: InventoryCategory;
  type: string;
  quantity: number;
  abv: string;
  origin: string;
  tasting_notes: string; // Combined nose/palate/finish for AI recommendations
  periodic_group: PeriodicGroup;
  periodic_period: PeriodicPeriod;
};

const CATEGORIES: { value: InventoryCategory; label: string }[] = [
  { value: 'spirit', label: 'Spirit' },
  { value: 'liqueur', label: 'Liqueur' },
  { value: 'wine', label: 'Wine' },
  { value: 'beer', label: 'Beer & Cider' },
  { value: 'bitters', label: 'Bitters' },
  { value: 'mixer', label: 'Mixer' },
  { value: 'syrup', label: 'Syrup' },
  { value: 'garnish', label: 'Garnish' },
  { value: 'pantry', label: 'Pantry' },
];

export function ItemDetailModal({ isOpen, onClose, item, onItemUpdated, onDelete, startInEditMode = false }: ItemDetailModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingImage, setPendingImage] = useState<{ file: File; previewUrl: string } | null>(null);
  const [pendingImageRemove, setPendingImageRemove] = useState(false);

  const { updateItem, deleteItem, fetchItems, fetchShoppingList } = useStore();
  const { showToast } = useToast();

  // Form state
  const [formData, setFormData] = useState<FormState>({
    name: '',
    category: 'spirit',
    type: '',
    quantity: 0,
    abv: '',
    origin: '',
    tasting_notes: '',
    periodic_group: 'Base',
    periodic_period: 'Grain',
  });

  // Original data for comparison
  const [originalData, setOriginalData] = useState<FormState | null>(null);

  // Initialize form when item changes
  useEffect(() => {
    if (item && isOpen) {
      // Combine existing flavor profile fields into tasting_notes if present
      let combinedNotes = item.tasting_notes || '';
      if (!combinedNotes && (item.profile_nose || item.palate || item.finish)) {
        const parts: string[] = [];
        if (item.profile_nose) parts.push(`Nose: ${item.profile_nose}`);
        if (item.palate) parts.push(`Palate: ${item.palate}`);
        if (item.finish) parts.push(`Finish: ${item.finish}`);
        combinedNotes = parts.join('\n');
      }

      // Use saved periodic tags if available, otherwise auto-detect
      const tags = getPeriodicTags(item);

      const data: FormState = {
        name: item.name || '',
        category: item.category || 'spirit',
        type: item.type || '',
        quantity: item.stock_number ?? 0,
        abv: item.abv?.toString() || '',
        origin: item.distillery_location || '',
        tasting_notes: combinedNotes,
        periodic_group: item.periodic_group || tags.group,
        periodic_period: item.periodic_period || tags.period,
      };
      setFormData(data);
      setOriginalData(data);
      setIsEditMode(startInEditMode);
      setShowDeleteConfirm(false);
      // Clean up any pending image preview URL
      if (pendingImage?.previewUrl) {
        URL.revokeObjectURL(pendingImage.previewUrl);
      }
      setPendingImage(null);
      setPendingImageRemove(false);

      if (contentRef.current) {
        contentRef.current.scrollTop = 0;
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, isOpen]);

  // Track unsaved changes
  const hasUnsavedChanges = useMemo(() => {
    if (pendingImage || pendingImageRemove) return true;
    if (!originalData) return false;
    return JSON.stringify(formData) !== JSON.stringify(originalData);
  }, [formData, originalData, pendingImage, pendingImageRemove]);

  const handleCancel = useCallback(() => {
    if (hasUnsavedChanges) {
      if (!confirm('Discard unsaved changes?')) return;
    }
    if (originalData) {
      setFormData(originalData);
    }
    // Clear pending image changes
    if (pendingImage?.previewUrl) {
      URL.revokeObjectURL(pendingImage.previewUrl);
    }
    setPendingImage(null);
    setPendingImageRemove(false);
    setIsEditMode(false);
  }, [hasUnsavedChanges, originalData, pendingImage]);

  const handleClose = useCallback(() => {
    if (hasUnsavedChanges) {
      if (!confirm('Discard unsaved changes?')) return;
    }
    onClose();
  }, [hasUnsavedChanges, onClose]);

  // Keyboard handling
  useEffect(() => {
    if (isOpen) {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (isEditMode) {
            handleCancel();
          } else {
            handleClose();
          }
          return;
        }

        if (e.key === 'Tab' && modalRef.current) {
          const focusableElements = modalRef.current.querySelectorAll<HTMLElement>(
            'button, input, textarea, [tabindex]:not([tabindex="-1"])'
          );
          const firstElement = focusableElements[0];
          const lastElement = focusableElements[focusableElements.length - 1];

          if (e.shiftKey && document.activeElement === firstElement) {
            e.preventDefault();
            lastElement?.focus();
          } else if (!e.shiftKey && document.activeElement === lastElement) {
            e.preventDefault();
            firstElement?.focus();
          }
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, isEditMode, handleCancel, handleClose]);

  if (!isOpen || !item) return null;

  const handleChange = <K extends keyof FormState>(field: K, value: FormState[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleQuantityChange = (delta: number) => {
    const newValue = Math.max(0, formData.quantity + delta);
    handleChange('quantity', newValue);
  };

  /** Only what was changed; an empty string clears a field */
  const getChanges = (): Partial<InventoryItemInput> => {
    const changed = (field: keyof FormState) => formData[field] !== originalData?.[field];
    const changes: Partial<InventoryItemInput> = {};
    if (changed('name')) changes.name = formData.name;
    if (changed('category')) changes.category = formData.category;
    if (changed('type')) changes.type = formData.type;
    if (changed('quantity')) changes.stock_number = formData.quantity;
    if (changed('abv')) changes.abv = formData.abv;
    if (changed('origin')) changes.distillery_location = formData.origin;
    if (changed('tasting_notes')) {
      changes.tasting_notes = formData.tasting_notes;
      if (!formData.tasting_notes.trim()) {
        // Empty notes are rebuilt from these, so clear them too
        changes.profile_nose = '';
        changes.palate = '';
        changes.finish = '';
      }
    }
    if (changed('periodic_group')) changes.periodic_group = formData.periodic_group;
    if (changed('periodic_period')) changes.periodic_period = formData.periodic_period;
    return changes;
  };

  const handleSave = async () => {
    if (!item?.id || !hasUnsavedChanges) return;

    setIsSaving(true);
    try {
      const updatedItem = await updateItem(item.id, getChanges());

      // Handle pending image changes
      if (pendingImageRemove) {
        await inventoryApi.deleteItemImage(item.id);
      } else if (pendingImage) {
        await inventoryApi.uploadItemImage(item.id, pendingImage.file);
      }

      // Clean up preview URL
      if (pendingImage?.previewUrl) {
        URL.revokeObjectURL(pendingImage.previewUrl);
      }
      setPendingImage(null);
      setPendingImageRemove(false);

      await fetchItems();
      // Refresh shopping list stats so craftable counts update
      fetchShoppingList().catch(() => showToast('info', 'Shopping list may need a refresh'));
      // Notify parent to update the selected item reference
      if (updatedItem && onItemUpdated) {
        onItemUpdated(updatedItem);
      }
      showToast('success', 'Item updated successfully');
      onClose();
    } catch (error) {
      showToast('error', 'Failed to update item');
      console.error('Failed to update item:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!item?.id) return;

    try {
      await deleteItem(item.id);
      await fetchItems();
      // Refresh shopping list stats so craftable counts update
      fetchShoppingList().catch(() => showToast('info', 'Shopping list may need a refresh'));
      showToast('success', 'Item deleted successfully');
      onClose();
    } catch (error) {
      showToast('error', 'Failed to delete item');
      console.error('Failed to delete item:', error);
    }
  };

  // Determine which image to show: pending preview > existing > none
  const imageUrl = pendingImageRemove
    ? null
    : pendingImage
      ? pendingImage.previewUrl
      : item?.image_path
        ? `/${item.image_path}`
        : null;

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Clean up old preview URL
    if (pendingImage?.previewUrl) {
      URL.revokeObjectURL(pendingImage.previewUrl);
    }

    setPendingImage({ file, previewUrl: URL.createObjectURL(file) });
    setPendingImageRemove(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemoveImage = () => {
    if (pendingImage?.previewUrl) {
      URL.revokeObjectURL(pendingImage.previewUrl);
    }
    setPendingImage(null);
    // Only mark for server deletion if there's an existing image
    if (item?.image_path) {
      setPendingImageRemove(true);
    }
  };

  const categoryColor = CATEGORY_COLORS[formData.category] || '#94A3B8';

  return (
    <div className={styles.overlay} onClick={handleClose}>
      <div
        className={styles.modal}
        onClick={(e) => e.stopPropagation()}
        ref={modalRef}
        role="dialog"
        aria-labelledby="item-detail-title"
        aria-modal="true"
      >
        {/* Header with category color stripe */}
        <div
          className={styles.header}
          style={{ borderTopColor: categoryColor }}
        >
          <div className={styles.headerContent}>
            {/* Edit Label (edit mode only) */}
            {isEditMode && (
              <span className={styles.editingLabel}>Editing</span>
            )}

            {/* Name */}
            {isEditMode ? (
              <input
                type="text"
                className={styles.nameInput}
                value={formData.name}
                onChange={(e) => handleChange('name', e.target.value)}
                placeholder="Item name"
              />
            ) : (
              <h2 className={styles.title} id="item-detail-title">
                {formData.name}
              </h2>
            )}

            {/* Category and Periodic Badges - colored tags below name */}
            {!isEditMode && (
              <div className={styles.tagRow}>
                <span
                  className={styles.categoryBadge}
                  style={{
                    backgroundColor: `${categoryColor}15`,
                    color: categoryColor,
                  }}
                >
                  {formData.category}
                </span>
                {formData.periodic_group && (
                  <span
                    className={styles.periodicBadge}
                    style={{
                      color: GROUP_COLORS[formData.periodic_group],
                      borderColor: GROUP_COLORS[formData.periodic_group],
                      backgroundColor: `${GROUP_COLORS[formData.periodic_group]}15`,
                    }}
                  >
                    {formData.periodic_group}
                  </span>
                )}
                {formData.periodic_period && (
                  <span
                    className={styles.periodicBadge}
                    style={{
                      color: PERIOD_COLORS[formData.periodic_period],
                      borderColor: PERIOD_COLORS[formData.periodic_period],
                      backgroundColor: `${PERIOD_COLORS[formData.periodic_period]}15`,
                    }}
                  >
                    {formData.periodic_period}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Header Actions */}
          <div className={styles.headerActions}>
            {!isEditMode && (
              <button
                className={styles.editBtn}
                onClick={() => setIsEditMode(true)}
                title="Edit item"
                type="button"
              >
                <Pencil size={16} />
              </button>
            )}
            <button
              className={styles.closeBtn}
              onClick={handleClose}
              aria-label="Close"
              type="button"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Quantity Section - Always interactive, no background */}
        <div className={styles.quantitySection}>
          <div className={styles.quantityInfo}>
            <div className={styles.quantityLabel}>In Stock</div>
            <div className={styles.quantityHint}>
              {formData.quantity === 0
                ? 'Out of stock'
                : `${formData.quantity} bottle${formData.quantity !== 1 ? 's' : ''}`}
            </div>
          </div>
          <div className={styles.quantityStepper}>
            <button
              type="button"
              className={styles.stepperBtn}
              onClick={() => handleQuantityChange(-1)}
              disabled={formData.quantity <= 0}
              aria-label="Decrease quantity"
            >
              <Minus size={16} />
            </button>
            <span className={styles.quantityValue}>{formData.quantity}</span>
            <button
              type="button"
              className={styles.stepperBtn}
              onClick={() => handleQuantityChange(1)}
              aria-label="Increase quantity"
            >
              <Plus size={16} />
            </button>
          </div>
        </div>

        {/* Photo Section - only show if there's an image or we're in edit mode */}
        {(imageUrl || isEditMode) && (
          <div className={styles.photoSection}>
            <div className={styles.sectionLabel}>Photo</div>
            {imageUrl ? (
              <div className={styles.photoPreview}>
                <img
                  src={imageUrl}
                  alt={item?.name || 'Bottle'}
                  className={styles.photoImage}
                />
                {isEditMode && (
                  <div className={styles.photoActions}>
                    <button
                      type="button"
                      className={styles.photoBtn}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Change
                    </button>
                    <button
                      type="button"
                      className={styles.photoBtnDanger}
                      onClick={handleRemoveImage}
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                className={styles.uploadBtn}
                onClick={() => fileInputRef.current?.click()}
                disabled={!item?.id}
              >
                Add Photo
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              style={{ display: 'none' }}
              onChange={handleImageSelect}
            />
          </div>
        )}

        {/* Content */}
        <div className={styles.content} ref={contentRef}>
          {isEditMode ? (
            /* ===== EDIT MODE ===== */
            <div className={styles.editContent}>
              {/* Category */}
              <div className={styles.fieldGroup}>
                <label className={styles.label}>Category</label>
                <div className={styles.categoryGrid}>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.value}
                      type="button"
                      className={`${styles.categoryBtn} ${formData.category === cat.value ? styles.categoryBtnActive : ''}`}
                      onClick={() => handleChange('category', cat.value)}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Type */}
              <div className={styles.fieldGroup}>
                <label className={styles.label}>Type</label>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="e.g., Bourbon, London Dry"
                  value={formData.type}
                  onChange={(e) => handleChange('type', e.target.value)}
                />
              </div>

              {/* ABV */}
              <div className={styles.fieldGroup}>
                <label className={styles.label}>ABV %</label>
                <input
                  type="text"
                  className={`${styles.input} ${styles.inputSmall}`}
                  placeholder="40"
                  value={formData.abv}
                  onChange={(e) => handleChange('abv', e.target.value.replace(/[^0-9.]/g, ''))}
                />
              </div>

              {/* Origin */}
              <div className={styles.fieldGroup}>
                <label className={styles.label}>Origin / Distillery</label>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="e.g., Kentucky, Islay"
                  value={formData.origin}
                  onChange={(e) => handleChange('origin', e.target.value)}
                />
              </div>

              {/* Tasting Notes */}
              <div className={styles.fieldGroup}>
                <div className={styles.labelRow}>
                  <label className={styles.label}>Tasting Notes</label>
                  <span className={styles.labelHint}>Helps AI recommend cocktails</span>
                </div>
                <textarea
                  className={styles.textarea}
                  rows={4}
                  placeholder="Nose: Vanilla, caramel, oak&#10;Palate: Rich, spicy, honey&#10;Finish: Long, warm, oaky"
                  value={formData.tasting_notes}
                  onChange={(e) => handleChange('tasting_notes', e.target.value)}
                />
              </div>

              {/* Periodic Table Classification */}
              <div className={styles.fieldGroup}>
                <div className={styles.labelRow}>
                  <label className={styles.label}>Periodic Classification</label>
                  <span className={styles.labelHint}>Position in Periodic Table</span>
                </div>
                <div className={styles.periodicRow}>
                  <div className={styles.periodicField}>
                    <span className={styles.periodicLabel}>Function</span>
                    <select
                      className={styles.select}
                      value={formData.periodic_group}
                      onChange={(e) => handleChange('periodic_group', e.target.value as PeriodicGroup)}
                    >
                      {PERIODIC_GROUPS.map((g) => (
                        <option key={g.value} value={g.value}>
                          {g.label} ({g.desc})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className={styles.periodicField}>
                    <span className={styles.periodicLabel}>Origin</span>
                    <select
                      className={styles.select}
                      value={formData.periodic_period}
                      onChange={(e) => handleChange('periodic_period', e.target.value as PeriodicPeriod)}
                    >
                      {PERIODIC_PERIODS.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label} ({p.desc})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* ===== VIEW MODE ===== */
            <div className={styles.viewContent}>
              {/* Details rows - Type, ABV, Origin */}
              {(formData.type || formData.abv || formData.origin) && (
                <div className={styles.detailsList}>
                  {formData.type && (
                    <div className={styles.detailRow}>
                      <span className={styles.detailLabel}>Type</span>
                      <span className={styles.detailValue}>{formData.type}</span>
                    </div>
                  )}
                  {formData.abv && (
                    <div className={styles.detailRow}>
                      <span className={styles.detailLabel}>ABV</span>
                      <span className={styles.detailValueMono}>{formData.abv.replace(/%/g, '')}%</span>
                    </div>
                  )}
                  {formData.origin && (
                    <div className={styles.detailRow}>
                      <span className={styles.detailLabel}>Origin</span>
                      <span className={styles.detailValue}>{formData.origin}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Tasting Notes */}
              {formData.tasting_notes && (
                <div className={styles.notesSection}>
                  <div className={styles.notesLabel}>Tasting Notes</div>
                  <p className={styles.notesText}>{formData.tasting_notes}</p>
                </div>
              )}

              {/* Empty state */}
              {!formData.type && !formData.abv && !formData.origin && !formData.tasting_notes && (
                <div className={styles.emptyState}>
                  <p className={styles.emptyText}>No additional details</p>
                  <button
                    className={styles.addDetailsBtn}
                    onClick={() => setIsEditMode(true)}
                    type="button"
                  >
                    Add Details
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Delete Confirmation */}
          {showDeleteConfirm && (
            <div className={styles.deleteConfirm}>
              <p className={styles.deleteConfirmText}>
                Delete &ldquo;{formData.name}&rdquo; from your bar?
              </p>
              <div className={styles.deleteConfirmActions}>
                <button
                  type="button"
                  className={styles.deleteConfirmCancel}
                  onClick={() => setShowDeleteConfirm(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.deleteConfirmBtn}
                  onClick={handleDelete}
                >
                  Delete
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={styles.footer}>
          {!showDeleteConfirm && (
            <>
              <button
                type="button"
                className={styles.deleteBtn}
                onClick={() => {
                  if (onDelete) {
                    onDelete(item);
                    onClose();
                  } else {
                    setShowDeleteConfirm(true);
                  }
                }}
              >
                Delete
              </button>
              <div className={styles.footerActions}>
                {isEditMode && (
                  <button
                    type="button"
                    className={styles.cancelBtn}
                    onClick={handleCancel}
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  className={`${styles.saveBtn} ${hasUnsavedChanges ? styles.saveBtnActive : ''}`}
                  onClick={handleSave}
                  disabled={!hasUnsavedChanges || isSaving}
                >
                  {isSaving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
