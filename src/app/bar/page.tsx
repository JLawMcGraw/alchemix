'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Camera, CheckSquare, Eye, EyeOff, Grid3X3, Martini, Merge, MoreHorizontal, Plus, Trash2, Upload, X,
} from 'lucide-react';
import { BottleCard } from '@/components/BottleCard';
import { ElementStockModal } from '@/components/bar/ElementStockModal';
import { MergeDuplicatesModal } from '@/components/bar/MergeDuplicatesModal';
import { AddBottleModal, CSVUploadModal, DeleteConfirmModal, ItemDetailModal } from '@/components/modals';
import { PeriodicTable } from '@/components/PeriodicTable';
import { Button, LoadingSpinner, useToast } from '@/components/ui';
import { Card } from '@/components/ui/Card';
import { useAuthGuard } from '@/hooks/useAuthGuard';
import { useUndoableDelete } from '@/hooks/useUndoableDelete';
import { inventoryApi } from '@/lib/api';
import { findDuplicateGroups, findSameName, normalizeName, type DuplicateGroup } from '@/lib/inventoryDuplicates';
import {
  elementToAddModalPreFill, itemMatchesElement, type AddModalPreFill, type PeriodicElement,
} from '@/lib/periodicTable';
import { categorizeSpirit, type SpiritCategory } from '@/lib/spirits';
import { useStore } from '@/lib/store';
import type { InventoryCategory, InventoryItem, InventoryItemInput } from '@/types';
import styles from './bar.module.css';

const SHOW_OUT_OF_STOCK_KEY = 'alchemix-bar-show-out-of-stock';
const HIDE_TABLE_KEY = 'alchemix-bar-hide-table';
const KEPT_SEPARATE_KEY = 'alchemix-bar-kept-separate';

/** In display order: bottles first, then the supporting cast */
const CATEGORIES: { id: InventoryCategory; label: string }[] = [
  { id: 'spirit', label: 'Spirits' },
  { id: 'liqueur', label: 'Liqueurs' },
  { id: 'wine', label: 'Wine' },
  { id: 'beer', label: 'Beer & Cider' },
  { id: 'bitters', label: 'Bitters' },
  { id: 'syrup', label: 'Syrups' },
  { id: 'mixer', label: 'Mixers' },
  { id: 'pantry', label: 'Pantry' },
  { id: 'garnish', label: 'Garnishes' },
];

const SPIRIT_TYPES: SpiritCategory[] = ['Whiskey', 'Rum', 'Gin', 'Vodka', 'Tequila', 'Brandy', 'Other Spirits'];

type AddModalState = { preFill: { name: string } | AddModalPreFill | null; photo: File | null };

const isInStock = (item: InventoryItem): boolean => (item.stock_number ?? 0) > 0;
const countLabel = (count: number): string => `${count} item${count === 1 ? '' : 's'}`;

function readKeptSeparate(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEPT_SEPARATE_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.map(String) : [];
  } catch {
    return [];
  }
}

function BarPageContent() {
  const searchParams = useSearchParams();
  const { isValidating, isAuthenticated } = useAuthGuard();
  const { inventoryItems, inventoryComplete, fetchAllItems, addItem, deleteItem, adjustStock, mergeItems } = useStore();
  const { showToast } = useToast();
  const { pendingIds, removeItem } = useUndoableDelete();

  const [loadFailed, setLoadFailed] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<InventoryCategory | 'all'>('all');
  const [spiritType, setSpiritType] = useState<SpiritCategory | null>(null);
  const [selectedElement, setSelectedElement] = useState<PeriodicElement | null>(null);

  // View choices, remembered between visits
  const [showOutOfStock, setShowOutOfStock] = useState(false);
  const [hideTable, setHideTable] = useState(false);
  const [keptSeparate, setKeptSeparate] = useState<string[]>([]);
  useEffect(() => {
    setShowOutOfStock(localStorage.getItem(SHOW_OUT_OF_STOCK_KEY) === 'true');
    setHideTable(localStorage.getItem(HIDE_TABLE_KEY) === 'true');
    setKeptSeparate(readKeptSeparate());
  }, []);

  // Items whose stock was changed here, with whether they were in stock before.
  // They keep their place, so a card doesn't jump or vanish while it is being tapped.
  const [touched, setTouched] = useState<ReadonlyMap<number, boolean>>(new Map());

  // Selecting several items to delete
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<number>>(new Set());
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  // Menu and modals
  const [menuOpen, setMenuOpen] = useState(false);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [addModal, setAddModal] = useState<AddModalState | null>(null);
  const [stockElement, setStockElement] = useState<PeriodicElement | null>(null);
  const [detail, setDetail] = useState<{ item: InventoryItem; edit: boolean } | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const quickAdding = useRef(new Set<string>());

  const loadItems = useCallback(async () => {
    setLoadFailed(false);
    try {
      await fetchAllItems();
    } catch {
      setLoadFailed(true);
    }
  }, [fetchAllItems]);

  useEffect(() => {
    if (isAuthenticated && !isValidating) void loadItems();
  }, [isAuthenticated, isValidating, loadItems]);

  // Links such as /bar?category=spirit
  useEffect(() => {
    const category = CATEGORIES.find((c) => c.id === searchParams.get('category'));
    if (category) setActiveCategory(category.id);
  }, [searchParams]);

  const items = useMemo(
    () => (Array.isArray(inventoryItems) ? inventoryItems : []).filter((item) => !pendingIds.has(item.id)),
    [inventoryItems, pendingIds]
  );

  const query = normalizeName(searchQuery);

  /** Everything the filters match, in stock or not */
  const matchingItems = useMemo(() => {
    // Search covers the whole bar, whatever else is selected
    if (query) {
      return items.filter((item) => normalizeName(`${item.name} ${item.type ?? ''}`).includes(query));
    }
    return items.filter(
      (item) =>
        (activeCategory === 'all' || item.category === activeCategory) &&
        (!spiritType || categorizeSpirit(item.type, item.name) === spiritType) &&
        (!selectedElement || itemMatchesElement(item, selectedElement))
    );
  }, [items, query, activeCategory, spiritType, selectedElement]);

  const visibleItems = useMemo(() => {
    const wasInStock = (item: InventoryItem) => touched.get(item.id) ?? isInStock(item);
    // Search always shows out-of-stock items, so they get restocked and not added again
    return matchingItems
      .filter((item) => query || showOutOfStock || isInStock(item) || touched.has(item.id))
      .sort((a, b) => Number(wasInStock(b)) - Number(wasInStock(a)) || a.name.localeCompare(b.name) || a.id - b.id);
  }, [matchingItems, query, showOutOfStock, touched]);

  const groupedItems = useMemo(
    () =>
      CATEGORIES.map((category) => ({
        ...category,
        items: visibleItems.filter((item) => item.category === category.id),
      })).filter((group) => group.items.length > 0),
    [visibleItems]
  );

  const countedItems = useMemo(
    () => (showOutOfStock ? items : items.filter(isInStock)),
    [items, showOutOfStock]
  );
  const outOfStockCount = items.length - items.filter(isInStock).length;
  const spiritTypes = SPIRIT_TYPES.map((type) => ({
    type,
    count: countedItems.filter((item) => item.category === 'spirit' && categorizeSpirit(item.type, item.name) === type)
      .length,
  })).filter(({ type, count }) => count > 0 || type === spiritType);

  const duplicateGroups = useMemo(
    () => findDuplicateGroups(items).filter((group) => !keptSeparate.includes(group.key)),
    [items, keptSeparate]
  );

  if (isValidating || !isAuthenticated) {
    return null;
  }

  // ----- Filters -----

  const forgetTouched = () => setTouched(new Map());

  const selectCategory = (category: InventoryCategory | 'all') => {
    setActiveCategory(category);
    setSpiritType(null);
    setSelectedElement(null);
    forgetTouched();
  };

  const selectElement = (element: PeriodicElement | null) => {
    selectCategory('all');
    setSelectedElement(element);
  };

  /** From the pill in an item's details: show what else there is of that element */
  const showElement = (element: PeriodicElement) => {
    setSearchQuery('');
    selectElement(element);
    window.scrollTo({ top: 0 });
  };

  const toggleOutOfStock = () => {
    localStorage.setItem(SHOW_OUT_OF_STOCK_KEY, String(!showOutOfStock));
    setShowOutOfStock(!showOutOfStock);
    forgetTouched();
  };

  const toggleTable = () => {
    localStorage.setItem(HIDE_TABLE_KEY, String(!hideTable));
    setHideTable(!hideTable);
    setSelectedElement(null);
  };

  // ----- Adding -----

  const handleAdjustStock = (item: InventoryItem, delta: number) => {
    setTouched((prev) => (prev.has(item.id) ? prev : new Map(prev).set(item.id, isInStock(item))));
    adjustStock(item.id, delta).catch(() => showToast('error', `Couldn't update ${item.name}`));
  };

  const handleAddItem = async (input: InventoryItemInput): Promise<InventoryItem> => {
    const added = await addItem(input);
    setSearchQuery('');
    showToast('success', `${added.name} added`);
    return added;
  };

  /** The + on a periodic table element: restock what is there, or add it in one tap */
  const handleElementAdd = async (element: PeriodicElement) => {
    if (!inventoryComplete || quickAdding.current.has(element.name)) return;

    if (items.some((item) => itemMatchesElement(item, element))) {
      setStockElement(element);
      return;
    }

    quickAdding.current.add(element.name);
    try {
      const added = await addItem({ ...elementToAddModalPreFill(element), stock_number: 1 });
      showToast('success', `${added.name} added`, {
        duration: 6000,
        actions: [
          { label: 'Add details', onClick: () => setDetail({ item: added, edit: true }) },
          {
            label: 'Undo',
            onClick: () => {
              deleteItem(added.id).catch(() => showToast('error', `Couldn't remove ${added.name}`));
            },
          },
        ],
      });
    } catch {
      showToast('error', `Couldn't add ${element.name}`);
    } finally {
      quickAdding.current.delete(element.name);
    }
  };

  const handleAddDifferent = (element: PeriodicElement) => {
    setStockElement(null);
    // The element becomes the type, so "Tanqueray" still counts as gin
    setAddModal({ preFill: { ...elementToAddModalPreFill(element), name: '' }, photo: null });
  };

  const newName = searchQuery.trim();
  const openAddModal = () => setAddModal({ preFill: newName ? { name: newName } : null, photo: null });
  const canAddQuery = Boolean(query) && !findSameName(newName, items);

  const handleCSVUpload = async (file: File) => {
    try {
      const { imported, failed } = await inventoryApi.importCSV(file);
      await fetchAllItems();
      if (imported === 0) {
        showToast('error', 'Nothing was imported. Check the CSV format.');
      } else {
        showToast('success', `Imported ${countLabel(imported)}${failed > 0 ? `, ${failed} failed` : ''}`);
      }
    } catch {
      showToast('error', 'Failed to import CSV');
    }
  };

  // ----- Removing and merging -----

  const stopSelecting = () => {
    setIsSelecting(false);
    setSelectedIds(new Set());
  };

  const toggleSelected = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  // Only what can be seen gets deleted, even if a filter changed after selecting
  const selectedVisibleIds = visibleItems.map((item) => item.id).filter((id) => selectedIds.has(id));
  const allSelected = visibleItems.length > 0 && selectedVisibleIds.length === visibleItems.length;

  const handleBulkDelete = async () => {
    try {
      let deleted = 0;
      for (let i = 0; i < selectedVisibleIds.length; i += 500) {
        deleted += (await inventoryApi.deleteBulk(selectedVisibleIds.slice(i, i + 500))).deleted;
      }
      showToast('success', `Deleted ${countLabel(deleted)}`);
      stopSelecting();
    } catch {
      showToast('error', 'Failed to delete items');
    }
    await fetchAllItems().catch(() => undefined);
  };

  const handleMerge = async (keep: InventoryItem, remove: InventoryItem[]) => {
    try {
      const merged = await mergeItems(keep.id, remove.map((item) => item.id));
      showToast('success', `Merged into ${merged.name} (${merged.stock_number ?? 0} in stock)`);
    } catch {
      showToast('error', `Couldn't merge ${keep.name}`);
    }
  };

  const handleKeepSeparate = (group: DuplicateGroup) => {
    const next = [...keptSeparate, group.key];
    localStorage.setItem(KEPT_SEPARATE_KEY, JSON.stringify(next));
    setKeptSeparate(next);
  };

  const menuItems = [
    { label: 'Add from photo', icon: Camera, onClick: () => photoInputRef.current?.click() },
    { label: 'Import CSV', icon: Upload, onClick: () => setCsvModalOpen(true) },
    { label: 'Select items', icon: CheckSquare, onClick: () => setIsSelecting(true) },
    { label: 'Find duplicates', icon: Merge, onClick: () => setMergeModalOpen(true) },
    { label: hideTable ? 'Show periodic table' : 'Hide periodic table', icon: Grid3X3, onClick: toggleTable },
  ];

  const hiddenMatches = matchingItems.length - visibleItems.length;
  const isFiltered = activeCategory !== 'all' || selectedElement !== null;

  return (
    <div className={styles.barPage}>
      <div className={styles.container}>
        {/* Header: one box to find or add */}
        <div className={styles.header}>
          <div>
            <h1 className={styles.title}>My Bar</h1>
            <p className={styles.subtitle}>{countLabel(items.length - outOfStockCount)} in stock</p>
          </div>
          <form
            className={styles.actions}
            onSubmit={(e) => {
              e.preventDefault();
              if (canAddQuery && matchingItems.length === 0 && inventoryComplete) openAddModal();
            }}
          >
            <input
              type="search"
              className={styles.barSearch}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find or add a bottle..."
              aria-label="Find or add a bottle"
            />
            <Button type="button" variant="primary" size="md" onClick={openAddModal}>
              <Plus size={16} />
              Add
            </Button>
            <div
              className={styles.menuWrapper}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setMenuOpen(false);
              }}
            >
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-label="More options"
                aria-expanded={menuOpen}
              >
                <MoreHorizontal size={16} />
              </Button>
              {menuOpen && (
                <>
                  <div className={styles.menuBackdrop} onClick={() => setMenuOpen(false)} />
                  <div className={styles.menu}>
                    {menuItems.map(({ label, icon: Icon, onClick }) => (
                      <button
                        key={label}
                        type="button"
                        className={styles.menuItem}
                        onClick={() => {
                          setMenuOpen(false);
                          onClick();
                        }}
                      >
                        <Icon size={16} aria-hidden="true" />
                        {label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(e) => {
                const photo = e.target.files?.[0];
                e.target.value = '';
                if (photo) setAddModal({ preFill: null, photo });
              }}
            />
          </form>
        </div>

        {duplicateGroups.length > 0 && (
          <button type="button" className={styles.notice} onClick={() => setMergeModalOpen(true)}>
            {duplicateGroups.length} possible duplicate{duplicateGroups.length === 1 ? '' : 's'}
            <span className={styles.noticeAction}>Review</span>
          </button>
        )}

        {!hideTable && !query && inventoryComplete && (
          <PeriodicTable
            inventoryItems={items}
            filteredItems={isFiltered ? matchingItems : undefined}
            selectedElement={selectedElement}
            onElementClick={selectElement}
            onElementAdd={handleElementAdd}
            onClearSelection={() => selectElement(null)}
          />
        )}

        {/* Filters */}
        {!query && items.length > 0 && (
          <div className={styles.chips} role="group" aria-label="Filter by category">
            <Chip label="All" count={countedItems.length} active={!isFiltered} onClick={() => selectCategory('all')} />
            {CATEGORIES.map(({ id, label }) => {
              const count = countedItems.filter((item) => item.category === id).length;
              if (count === 0 && activeCategory !== id) return null;
              return (
                <Chip
                  key={id}
                  label={label}
                  count={count}
                  active={activeCategory === id}
                  onClick={() => selectCategory(activeCategory === id ? 'all' : id)}
                />
              );
            })}
            {outOfStockCount > 0 && (
              <button
                type="button"
                className={`${styles.chip} ${styles.stockChip} ${showOutOfStock ? styles.chipActive : ''}`}
                onClick={toggleOutOfStock}
                aria-pressed={showOutOfStock}
              >
                {showOutOfStock ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
                Out of stock <span className={styles.chipCount}>{outOfStockCount}</span>
              </button>
            )}
          </div>
        )}
        {!query && activeCategory === 'spirit' && spiritTypes.length > 1 && (
          <div className={styles.chips} role="group" aria-label="Filter by spirit">
            {spiritTypes.map(({ type, count }) => (
              <Chip
                key={type}
                label={type}
                count={count}
                active={spiritType === type}
                onClick={() => {
                  setSpiritType(spiritType === type ? null : type);
                  forgetTouched();
                }}
              />
            ))}
          </div>
        )}

        {isSelecting && (
          <div className={styles.selectBar}>
            <label className={styles.selectAllLabel}>
              <input
                type="checkbox"
                className={styles.checkbox}
                checked={allSelected}
                onChange={() => setSelectedIds(new Set(allSelected ? [] : visibleItems.map((item) => item.id)))}
              />
              Select all
            </label>
            <Button
              variant="danger"
              size="sm"
              disabled={selectedVisibleIds.length === 0}
              onClick={() => setShowBulkDeleteConfirm(true)}
            >
              <Trash2 size={16} />
              Delete ({selectedVisibleIds.length})
            </Button>
            <Button variant="ghost" size="sm" onClick={stopSelecting}>
              <X size={16} />
              Cancel
            </Button>
          </div>
        )}

        {canAddQuery && inventoryComplete && (
          <button type="button" className={styles.addQuery} onClick={openAddModal}>
            <Plus size={16} aria-hidden="true" />
            Add &ldquo;{newName}&rdquo; to your bar
          </button>
        )}

        {/* Items */}
        {!inventoryComplete ? (
          <Card padding="lg">
            <div className={styles.emptyState}>
              {loadFailed ? (
                <>
                  <h3 className={styles.emptyTitle}>Couldn&apos;t load your bar</h3>
                  <Button variant="primary" size="md" onClick={() => void loadItems()}>
                    Try again
                  </Button>
                </>
              ) : (
                <>
                  <div className={styles.loadingSpinner} />
                  <h3 className={styles.emptyTitle}>Loading your bar...</h3>
                </>
              )}
            </div>
          </Card>
        ) : visibleItems.length > 0 ? (
          groupedItems.map((group) => (
            <section key={group.id} aria-label={group.label}>
              <h2 className={styles.groupTitle}>
                {group.label} <span className={styles.chipCount}>{group.items.length}</span>
              </h2>
              <div className={styles.itemsGrid}>
                {group.items.map((item) => (
                  <BottleCard
                    key={item.id}
                    item={item}
                    isSelected={selectedIds.has(item.id)}
                    onSelect={isSelecting ? toggleSelected : undefined}
                    onClick={() => (isSelecting ? toggleSelected(item.id) : setDetail({ item, edit: false }))}
                    onAdjustStock={isSelecting ? undefined : handleAdjustStock}
                    onDelete={isSelecting ? undefined : removeItem}
                  />
                ))}
              </div>
            </section>
          ))
        ) : query ? null : items.length === 0 ? (
          <Card padding="lg">
            <div className={styles.emptyState}>
              <Martini size={64} className={styles.emptyIcon} strokeWidth={1.5} />
              <h3 className={styles.emptyTitle}>Your bar is empty</h3>
              <p className={styles.emptyText}>
                Tap + on an ingredient above, or type a bottle&apos;s name in the box at the top.
              </p>
            </div>
          </Card>
        ) : (
          <Card padding="lg">
            <div className={styles.emptyState}>
              <h3 className={styles.emptyTitle}>
                {hiddenMatches > 0 ? `${countLabel(hiddenMatches)} out of stock` : 'Nothing here yet'}
              </h3>
              {hiddenMatches > 0 && (
                <Button variant="outline" size="md" onClick={toggleOutOfStock}>
                  Show out of stock
                </Button>
              )}
            </div>
          </Card>
        )}

        {/* Modals */}
        <CSVUploadModal
          isOpen={csvModalOpen}
          onClose={() => setCsvModalOpen(false)}
          type="items"
          onUpload={handleCSVUpload}
        />

        <AddBottleModal
          isOpen={addModal !== null}
          onClose={() => setAddModal(null)}
          onAdd={handleAddItem}
          onStocked={(item, quantity) => {
            setSearchQuery('');
            showToast('success', `Added ${quantity} to ${item.name}`);
          }}
          preFill={addModal?.preFill}
          initialPhoto={addModal?.photo}
        />

        <ElementStockModal
          element={stockElement}
          items={stockElement ? items.filter((item) => itemMatchesElement(item, stockElement)) : []}
          onClose={() => setStockElement(null)}
          onAdjustStock={handleAdjustStock}
          onAddDifferent={handleAddDifferent}
        />

        <MergeDuplicatesModal
          isOpen={mergeModalOpen}
          onClose={() => setMergeModalOpen(false)}
          groups={duplicateGroups}
          onMerge={handleMerge}
          onKeepSeparate={handleKeepSeparate}
        />

        <ItemDetailModal
          isOpen={detail !== null}
          onClose={() => setDetail(null)}
          item={detail?.item ?? null}
          startInEditMode={detail?.edit}
          onElementClick={showElement}
          onDelete={removeItem}
        />

        <DeleteConfirmModal
          isOpen={showBulkDeleteConfirm}
          onClose={() => setShowBulkDeleteConfirm(false)}
          onConfirm={handleBulkDelete}
          title={`Delete ${countLabel(selectedVisibleIds.length)}`}
          message={`Are you sure you want to delete ${countLabel(selectedVisibleIds.length)}?`}
          warningMessage="This action cannot be undone."
        />
      </div>
    </div>
  );
}

interface ChipProps {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}

function Chip({ label, count, active, onClick }: ChipProps) {
  return (
    <button
      type="button"
      className={`${styles.chip} ${active ? styles.chipActive : ''}`}
      onClick={onClick}
      aria-pressed={active}
    >
      {label} <span className={styles.chipCount}>{count}</span>
    </button>
  );
}

export default function BarPage() {
  return (
    <Suspense fallback={<LoadingSpinner message="Loading your bar..." />}>
      <BarPageContent />
    </Suspense>
  );
}
