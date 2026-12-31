'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { X, ChevronDown, ChevronUp, AlertCircle, Plus, Minus, Sparkles } from 'lucide-react';
import { SuccessCheckmark } from '@/components/ui';
import { ConfirmModal } from './ConfirmModal';
import { aiApi, inventoryApi } from '@/lib/api';
import { shrinkImage } from '@/lib/image';
import { useStore } from '@/lib/store';
import type { InventoryCategory, InventoryItem, InventoryItemInput, PeriodicGroup, PeriodicPeriod } from '@/types';
import { findSameName } from '@/lib/inventoryDuplicates';
import { guessCategory } from '@/lib/periodicTable';
import { getPeriodicTags, PERIODIC_GROUPS, PERIODIC_PERIODS } from '@/lib/periodicTableV2';
import styles from './AddBottleModal.module.css';

interface AddBottleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (item: InventoryItemInput) => Promise<InventoryItem | void>;
  /** Starting values, e.g. from a periodic table element or a search */
  preFill?: {
    name: string;
    category?: InventoryCategory;
    type?: string;
    periodic_group?: PeriodicGroup;
    periodic_period?: PeriodicPeriod;
  } | null;
  /** A bottle photo to start from; its label is read right away */
  initialPhoto?: File | null;
  /**
   * When given, a name that is already in the bar adds to that item's stock
   * instead of making a second entry. Called after the stock is saved.
   */
  onStocked?: (item: InventoryItem, quantity: number) => void | Promise<void>;
}

type FormState = {
  name: string;
  type: string;
  abv: string;
  stock_number: number;
  spirit_classification: string;
  distillation_method: string;
  distillery_location: string;
  age_statement: string;
  additional_notes: string;
  profile_nose: string;
  palate: string;
  finish: string;
  tasting_notes: string;
  periodic_group: PeriodicGroup;
  periodic_period: PeriodicPeriod;
};

const createInitialFormState = (): FormState => ({
  name: '',
  type: '',
  abv: '',
  stock_number: 1,
  spirit_classification: '',
  distillation_method: '',
  distillery_location: '',
  age_statement: '',
  additional_notes: '',
  profile_nose: '',
  palate: '',
  finish: '',
  tasting_notes: '',
  periodic_group: 'Base',
  periodic_period: 'Grain',
});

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

export function AddBottleModal({ isOpen, onClose, onAdd, preFill, initialPhoto, onStocked }: AddBottleModalProps) {
  const { fetchItems, fetchAllItems, adjustStock, inventoryItems } = useStore();
  const [formData, setFormData] = useState<FormState>(createInitialFormState());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [addAnother, setAddAnother] = useState(false);
  const [showConfirmClose, setShowConfirmClose] = useState(false);
  // The category is guessed from the name and type until the user picks one
  const [pickedCategory, setPickedCategory] = useState<InventoryCategory | null>(null);
  const [showKind, setShowKind] = useState(false);
  const [addSeparately, setAddSeparately] = useState(false);
  const [isReadingLabel, setIsReadingLabel] = useState(false);
  const [pendingImage, setPendingImage] = useState<{ file: File; previewUrl: string } | null>(null);

  const modalRef = useRef<HTMLDivElement>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingImageUrlRef = useRef<string | null>(null);

  const category = pickedCategory ?? guessCategory(formData.name, formData.type);
  const sameNameItem = onStocked && !addSeparately ? findSameName(formData.name, inventoryItems) : undefined;

  // Keep ref in sync with pending image preview URL for cleanup in doClose
  useEffect(() => {
    pendingImageUrlRef.current = pendingImage?.previewUrl ?? null;
  }, [pendingImage]);

  /** Empty the form, or start it from preFill */
  const resetForm = useCallback((start: AddBottleModalProps['preFill'] = null) => {
    setFormData({ ...createInitialFormState(), ...start });
    setPickedCategory(start?.category ?? null);
    setShowKind(Boolean(start?.type));
    setAddSeparately(false);
    setShowDetails(false);
    setError(null);
    setIsDirty(false);
  }, []);

  // Actually close the modal and reset state
  const doClose = useCallback(() => {
    if (pendingImageUrlRef.current) {
      URL.revokeObjectURL(pendingImageUrlRef.current);
    }
    resetForm();
    setLoading(false);
    setShowSuccess(false);
    setAddAnother(false);
    setShowConfirmClose(false);
    setPendingImage(null);
    onClose();
  }, [onClose, resetForm]);

  // Handle close with dirty check - defined before effects that use it
  const handleClose = useCallback(() => {
    if (isDirty && !loading) {
      setShowConfirmClose(true);
      return;
    }
    doClose();
  }, [isDirty, loading, doClose]);

  // Apply pre-fill data when modal opens, or start empty if there is none
  useEffect(() => {
    if (isOpen) resetForm(preFill);
  }, [isOpen, preFill, resetForm]);

  // Spotting a name that is already in the bar needs the whole bar
  const checksForSameName = Boolean(onStocked);
  useEffect(() => {
    if (isOpen && checksForSameName && !useStore.getState().inventoryComplete) {
      fetchAllItems().catch(() => undefined); // Without it, adding still works
    }
  }, [isOpen, checksForSameName, fetchAllItems]);

  // Start from a photo
  useEffect(() => {
    if (isOpen && initialPhoto) {
      setPendingImage({ file: initialPhoto, previewUrl: URL.createObjectURL(initialPhoto) });
      setIsDirty(true);
      void readLabel(initialPhoto);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per photo
  }, [isOpen, initialPhoto]);

  // Auto-detect periodic tags when name or category changes (but not if pre-filled)
  useEffect(() => {
    // Skip auto-detection if we just applied preFill (preFill already has correct tags)
    if (preFill?.periodic_group && formData.name === preFill.name) {
      return;
    }
    if (formData.name.trim()) {
      const tags = getPeriodicTags({
        name: formData.name,
        category: category ?? undefined,
        type: formData.type || undefined,
      });
      setFormData(prev => ({
        ...prev,
        periodic_group: tags.group,
        periodic_period: tags.period,
      }));
    }
  }, [formData.name, category, formData.type, preFill]);

  // Auto-focus first input, only when the modal opens
  useEffect(() => {
    if (!isOpen) return;
    setShowSuccess(false);
    const timer = setTimeout(() => firstInputRef.current?.focus(), 100);
    return () => clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      // Handle keyboard events
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          handleClose();
          return;
        }

        // Tab key focus trapping
        if (e.key === 'Tab' && modalRef.current) {
          const focusableElements = modalRef.current.querySelectorAll<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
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
  }, [isOpen, handleClose]);

  /** Fill in the form from the label. The user reviews it before adding. */
  async function readLabel(file: File): Promise<void> {
    setIsReadingLabel(true);
    setError(null);
    try {
      const bottle = await aiApi.identifyBottle(await shrinkImage(file));
      setFormData((prev) => ({
        ...prev,
        name: bottle.name,
        type: bottle.type || prev.type,
        abv: bottle.abv || prev.abv,
        distillery_location: bottle.origin || prev.distillery_location,
      }));
      setPickedCategory(bottle.category);
      setShowKind(true);
      setShowDetails(Boolean(bottle.abv || bottle.origin));
      setIsDirty(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read that photo.");
    } finally {
      setIsReadingLabel(false);
    }
  }

  if (!isOpen) return null;

  const handleChange = <K extends keyof FormState>(field: K, value: FormState[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setIsDirty(true);
  };

  const handleQuantityChange = (delta: number) => {
    const newValue = Math.max(1, formData.stock_number + delta);
    handleChange('stock_number', newValue);
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (pendingImage?.previewUrl) {
      URL.revokeObjectURL(pendingImage.previewUrl);
    }
    setPendingImage({ file, previewUrl: URL.createObjectURL(file) });
    setIsDirty(true);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemoveImage = () => {
    if (pendingImage?.previewUrl) {
      URL.revokeObjectURL(pendingImage.previewUrl);
    }
    setPendingImage(null);
  };

  const finishAdding = () => {
    if (!addAnother) {
      // Success toast is shown by parent component
      doClose();
      return;
    }
    handleRemoveImage();
    resetForm();
    setTimeout(() => firstInputRef.current?.focus(), 100);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      setError('Name is required');
      return;
    }
    if (!sameNameItem && !category) {
      setShowKind(true);
      setError('Pick a category');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      if (sameNameItem) {
        await adjustStock(sameNameItem.id, formData.stock_number);
        await onStocked?.(sameNameItem, formData.stock_number);
        finishAdding();
        return;
      }

      const item: InventoryItemInput = {
        name: formData.name.trim(),
        category: category!,
        type: formData.type || undefined,
        abv: formData.abv || undefined,
        stock_number: formData.stock_number,
        spirit_classification: formData.spirit_classification || undefined,
        distillation_method: formData.distillation_method || undefined,
        distillery_location: formData.distillery_location || undefined,
        age_statement: formData.age_statement || undefined,
        additional_notes: formData.additional_notes || undefined,
        profile_nose: formData.profile_nose || undefined,
        palate: formData.palate || undefined,
        finish: formData.finish || undefined,
        tasting_notes: formData.tasting_notes || undefined,
        periodic_group: formData.periodic_group,
        periodic_period: formData.periodic_period,
      };

      const createdItem = await onAdd(item);

      // Upload photo if one was selected and item was created on server
      if (pendingImage && createdItem?.id) {
        try {
          await inventoryApi.uploadItemImage(createdItem.id, pendingImage.file);
          // Refresh items so the store has the updated image_path
          await fetchItems();
        } catch {
          // Item was created successfully, photo upload failed — not critical
          console.warn('Photo upload failed for item', createdItem.id);
        }
      }

      finishAdding();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message || 'Failed to add item');
      } else {
        setError('Failed to add item');
      }
    } finally {
      setLoading(false);
    }
  };

  // A few letters are too few to say the name isn't recognized
  const kindOpen = showKind || (!category && formData.name.trim().length >= 3);

  if (showSuccess) {
    return (
      <SuccessCheckmark
        message="Item added successfully!"
        onComplete={doClose}
      />
    );
  }

  return (
    <>
      <div className={styles.overlay} onClick={handleClose}>
        <div
          className={styles.modal}
          onClick={(e) => e.stopPropagation()}
          ref={modalRef}
          role="dialog"
          aria-labelledby="add-bottle-title"
          aria-modal="true"
        >
          {/* Header */}
          <div className={styles.header}>
            <h2 className={styles.title} id="add-bottle-title">Add to Bar</h2>
            <button
              className={styles.closeBtn}
              onClick={handleClose}
              aria-label="Close modal"
              type="button"
            >
              <X size={20} />
            </button>
          </div>

          {/* Content */}
          <form onSubmit={handleSubmit} className={styles.form}>
            <div className={styles.content}>
              {/* Name Input */}
              <div className={styles.fieldGroup}>
                <label className={styles.label}>Name</label>
                <input
                  ref={firstInputRef}
                  type="text"
                  className={styles.input}
                  value={formData.name}
                  onChange={(e) => handleChange('name', e.target.value)}
                  aria-label="Name"
                  placeholder="e.g., Hendrick's Gin"
                />
              </div>

              {/* Already in the bar: add to it instead */}
              {sameNameItem && (
                <div className={styles.sameName} role="status">
                  <span>
                    You already have {sameNameItem.name} ({sameNameItem.stock_number ?? 0} in stock).
                    This will add to it.
                  </span>
                  <button type="button" className={styles.linkBtn} onClick={() => setAddSeparately(true)}>
                    Make a separate entry
                  </button>
                </div>
              )}

              {!sameNameItem && category && !kindOpen && (
                <div className={styles.guessedCategory}>
                  <span>{CATEGORIES.find((c) => c.value === category)?.label}</span>
                  <button type="button" className={styles.linkBtn} onClick={() => setShowKind(true)}>
                    Change
                  </button>
                </div>
              )}

              {/* What it is: only asked when the name doesn't say */}
              {!sameNameItem && kindOpen && (<>
              {/* Category Buttons */}
              <div className={styles.fieldGroup}>
                <label className={styles.label}>Category</label>
                <div className={styles.categoryGrid}>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.value}
                      type="button"
                      className={`${styles.categoryBtn} ${category === cat.value ? styles.categoryBtnActive : ''}`}
                      aria-pressed={category === cat.value}
                      onClick={() => {
                        setPickedCategory(cat.value);
                        setShowKind(true);
                        setIsDirty(true);
                      }}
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
                  value={formData.type}
                  onChange={(e) => {
                    handleChange('type', e.target.value);
                    setShowKind(true);
                  }}
                  aria-label="Type"
                  placeholder="e.g., Bourbon, London Dry, Reposado"
                />
              </div>
              </>)}

              {/* Quantity Stepper */}
              <div className={styles.fieldGroup}>
                <label className={styles.label}>Quantity</label>
                <div className={styles.quantityStepper}>
                  <button
                    type="button"
                    className={styles.stepperBtn}
                    onClick={() => handleQuantityChange(-1)}
                    disabled={formData.stock_number <= 1}
                    aria-label="Decrease quantity"
                  >
                    <Minus size={16} />
                  </button>
                  <span className={styles.quantityValue}>{formData.stock_number}</span>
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

              {/* Bottle Photo */}
              {!sameNameItem && (pendingImage || showDetails) && (
              <div className={styles.fieldGroup}>
                <label className={styles.label}>Photo</label>
                {pendingImage ? (
                  <div className={styles.photoPreview}>
                    <img
                      src={pendingImage.previewUrl}
                      alt="Bottle preview"
                      className={styles.photoImage}
                    />
                    <div className={styles.photoActions}>
                      <button
                        type="button"
                        className={styles.photoBtn}
                        onClick={() => void readLabel(pendingImage.file)}
                        disabled={isReadingLabel}
                      >
                        <Sparkles size={12} aria-hidden="true" />
                        {isReadingLabel ? 'Reading label...' : 'Fill In From Photo'}
                      </button>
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
                  </div>
                ) : (
                  <button
                    type="button"
                    className={styles.uploadBtn}
                    onClick={() => fileInputRef.current?.click()}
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

              {/* Expandable Details Section */}
              {!sameNameItem && <button
                type="button"
                className={styles.detailsToggle}
                onClick={() => setShowDetails(!showDetails)}
                aria-expanded={showDetails}
              >
                <span>Photo and more details</span>
                {showDetails ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>}

              {!sameNameItem && showDetails && (
                <div className={styles.detailsSection}>
                  {/* ABV */}
                  <div className={styles.fieldGroup}>
                    <label className={styles.label}>ABV (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      className={styles.input}
                      value={formData.abv}
                      onChange={(e) => handleChange('abv', e.target.value)}
                      placeholder="e.g., 40"
                    />
                  </div>

                  {/* Origin */}
                  <div className={styles.fieldGroup}>
                    <label className={styles.label}>Origin</label>
                    <input
                      type="text"
                      className={styles.input}
                      value={formData.distillery_location}
                      onChange={(e) => handleChange('distillery_location', e.target.value)}
                      placeholder="e.g., Scotland"
                    />
                  </div>

                  {/* Notes */}
                  <div className={styles.fieldGroup}>
                    <label className={styles.label}>Notes</label>
                    <textarea
                      className={styles.textarea}
                      value={formData.tasting_notes}
                      onChange={(e) => handleChange('tasting_notes', e.target.value)}
                      placeholder="Personal tasting notes..."
                      rows={3}
                    />
                  </div>

                  {/* Periodic Table Classification */}
                  <div className={styles.fieldGroup}>
                    <label className={styles.label}>Periodic Table Classification</label>
                    <p className={styles.fieldHint}>Auto-detected based on name. Override if needed.</p>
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
              )}

              {/* Error Message */}
              {error && (
                <div className={styles.error}>
                  <AlertCircle size={14} />
                  <span>{error}</span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className={styles.footer}>
              <label className={styles.addAnotherLabel}>
                <input
                  type="checkbox"
                  className={styles.checkbox}
                  checked={addAnother}
                  onChange={(e) => setAddAnother(e.target.checked)}
                />
                <span>Add Another</span>
              </label>

              <div className={styles.footerActions}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={handleClose}
                  disabled={loading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.submitBtn}
                  disabled={loading || !formData.name.trim()}
                >
                  {loading ? 'Adding...' : sameNameItem ? `Add ${formData.stock_number} to stock` : 'Add to Bar'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <ConfirmModal
        isOpen={showConfirmClose}
        onClose={() => setShowConfirmClose(false)}
        onConfirm={doClose}
        title="Discard changes?"
        message="You have unsaved changes. Are you sure you want to close this form?"
        confirmText="Discard"
        cancelText="Keep Editing"
        variant="warning"
      />
    </>
  );
}
