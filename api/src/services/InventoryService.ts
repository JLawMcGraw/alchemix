/**
 * Inventory Service
 *
 * Business logic for user's inventory items (spirits, mixers, garnishes, etc.).
 * Extracted from routes/inventoryItems.ts for testability and reusability.
 *
 * @version 1.1.0 - Added dependency injection for testability
 * @date December 2025
 */

import { queryOne, queryAll, execute, transaction } from '../database/db';
import { InventoryItem, PeriodicGroup, PeriodicPeriod } from '../types';
import { logger } from '../utils/logger';

/**
 * Valid inventory categories
 */
export const VALID_CATEGORIES = ['spirit', 'liqueur', 'wine', 'beer', 'bitters', 'mixer', 'syrup', 'garnish', 'pantry'] as const;
export type InventoryCategory = typeof VALID_CATEGORIES[number];

/** Display order on the My Bar page: bottles first, then the supporting cast */
export const CATEGORY_DISPLAY_ORDER: InventoryCategory[] = [
  'spirit', 'liqueur', 'wine', 'beer', 'bitters', 'syrup', 'mixer', 'pantry', 'garnish',
];
const CATEGORY_ORDER_SQL = `CASE category ${CATEGORY_DISPLAY_ORDER.map((c, i) => `WHEN '${c}' THEN ${i}`).join(' ')} ELSE ${CATEGORY_DISPLAY_ORDER.length} END`;

/**
 * Check if keyword matches at word boundary (prevents "gin" matching "ginger")
 */
function isWordMatch(text: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${escaped}\\b`, 'i');
  return regex.test(text);
}

/**
 * Valid periodic table groups (columns) - What the ingredient DOES
 */
export const VALID_GROUPS = ['Base', 'Bridge', 'Modifier', 'Sweetener', 'Reagent', 'Catalyst'] as const;

/**
 * Valid periodic table periods (rows) - Where the ingredient COMES FROM
 */
export const VALID_PERIODS = ['Agave', 'Cane', 'Grain', 'Grape', 'Fruit', 'Botanic'] as const;

/**
 * Pagination options
 */
export interface PaginationOptions {
  page: number;
  limit: number;
}

/**
 * Pagination metadata
 */
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/**
 * Paginated result
 */
export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

/**
 * Category counts
 */
export interface CategoryCounts {
  all: number;
  spirit: number;
  liqueur: number;
  wine: number;
  beer: number;
  bitters: number;
  mixer: number;
  syrup: number;
  garnish: number;
  pantry: number;
}

/**
 * Sanitized inventory item data
 */
export interface SanitizedInventoryItem {
  name: string;
  category: InventoryCategory;
  type: string | null;
  abv: string | null;
  stock_number: number | null;
  spirit_classification: string | null;
  distillation_method: string | null;
  distillery_location: string | null;
  age_statement: string | null;
  additional_notes: string | null;
  profile_nose: string | null;
  palate: string | null;
  finish: string | null;
  tasting_notes: string | null;
  periodic_group: PeriodicGroup | null;
  periodic_period: PeriodicPeriod | null;
}

/**
 * Validation result
 */
export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  sanitized?: SanitizedInventoryItem;
}

/**
 * CSV import result
 */
export interface ImportResult {
  imported: number;
  failed: number;
  errors: Array<{ row: number; error: string }>;
}

/**
 * Inventory Service
 *
 * Handles all inventory business logic independent of HTTP layer.
 */
const STOCK_COLUMNS = ['stock_number', 'Stock Number', 'stock number', 'Stock', 'stock', 'Number', '#'];

/** Details a merge copies onto the kept item when it has none of its own */
const MERGED_DETAIL_COLUMNS = [
  'type', 'abv', 'spirit_classification', 'distillation_method', 'distillery_location',
  'age_statement', 'additional_notes', 'profile_nose', 'palate', 'finish', 'tasting_notes',
  'image_path',
] as const;

export class InventoryService {
  /**
   * Get paginated inventory items with optional category filter
   */
  async getAll(
    userId: number,
    options: PaginationOptions,
    category?: string,
    inStockOnly = false
  ): Promise<PaginatedResult<InventoryItem>> {
    const { page, limit } = options;
    const offset = (page - 1) * limit;

    const conditions = ['user_id = $1'];
    const params: unknown[] = [userId];
    if (category) {
      params.push(category);
      conditions.push(`category = $${params.length}`);
    }
    if (inStockOnly) {
      conditions.push('stock_number > 0');
    }
    const where = conditions.join(' AND ');

    const countResult = await queryOne<{ total: string }>(
      `SELECT COUNT(*) as total FROM inventory_items WHERE ${where}`,
      params
    );
    const total = parseInt(countResult?.total ?? '0', 10);

    // In-stock items come first, bottles before syrups, mixers, pantry and garnishes,
    // so page 1 shows the bottles actually in the bar
    const items = await queryAll<InventoryItem>(`
      SELECT * FROM inventory_items
      WHERE ${where}
      ORDER BY (COALESCE(stock_number, 0) > 0) DESC, ${CATEGORY_ORDER_SQL}, created_at DESC, id DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `, [...params, limit, offset]);

    // Calculate pagination metadata
    const totalPages = Math.ceil(total / limit);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1
      }
    };
  }

  /**
   * Get category counts for a user
   */
  async getCategoryCounts(userId: number, inStockOnly = false): Promise<CategoryCounts> {
    const where = inStockOnly ? 'user_id = $1 AND stock_number > 0' : 'user_id = $1';

    // Get total count
    const totalResult = await queryOne<{ total: string }>(
      `SELECT COUNT(*) as total FROM inventory_items WHERE ${where}`,
      [userId]
    );

    // Get category breakdown
    const categoryResults = await queryAll<{ category: string; count: string }>(`
      SELECT category, COUNT(*) as count
      FROM inventory_items
      WHERE ${where}
      GROUP BY category
    `, [userId]);

    // Build complete response with all categories
    const counts: CategoryCounts = {
      all: parseInt(totalResult?.total ?? '0', 10),
      spirit: 0,
      liqueur: 0,
      wine: 0,
      beer: 0,
      bitters: 0,
      mixer: 0,
      syrup: 0,
      garnish: 0,
      pantry: 0
    };

    // Fill in actual counts
    categoryResults.forEach(({ category, count }) => {
      if (category in counts) {
        counts[category as keyof CategoryCounts] = parseInt(count, 10);
      }
    });

    return counts;
  }

  /**
   * Get a single item by ID (with ownership check)
   */
  async getById(itemId: number, userId: number): Promise<InventoryItem | null> {
    return queryOne<InventoryItem>(
      'SELECT * FROM inventory_items WHERE id = $1 AND user_id = $2',
      [itemId, userId]
    );
  }

  /**
   * Check if an item exists and belongs to user
   */
  async exists(itemId: number, userId: number): Promise<boolean> {
    const result = await queryOne<{ id: number }>(
      'SELECT id FROM inventory_items WHERE id = $1 AND user_id = $2',
      [itemId, userId]
    );

    return !!result;
  }

  /**
   * Create a new inventory item
   */
  async create(userId: number, data: SanitizedInventoryItem): Promise<InventoryItem> {
    // Normalize zero/negative stock to null
    const stockNumber = data.stock_number !== null && data.stock_number <= 0
      ? null
      : data.stock_number;

    // Auto-classify periodic tags if not provided
    let periodicGroup = data.periodic_group;
    let periodicPeriod = data.periodic_period;

    if (!periodicGroup || !periodicPeriod) {
      // Create a temporary item-like object for classification
      const tempItem = {
        name: data.name,
        type: data.type,
        spirit_classification: data.spirit_classification,
        category: data.category,
      } as InventoryItem;

      const autoTags = this.autoClassifyPeriodicTags(tempItem);
      periodicGroup = periodicGroup || autoTags.group;
      periodicPeriod = periodicPeriod || autoTags.period;
    }

    const result = await execute(`
      INSERT INTO inventory_items (
        user_id, name, category, type, abv,
        stock_number, spirit_classification, distillation_method,
        distillery_location, age_statement, additional_notes,
        profile_nose, palate, finish, tasting_notes,
        periodic_group, periodic_period
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      RETURNING *
    `, [
      userId,
      data.name,
      data.category,
      data.type || null,
      data.abv || null,
      stockNumber,
      data.spirit_classification || null,
      data.distillation_method || null,
      data.distillery_location || null,
      data.age_statement || null,
      data.additional_notes || null,
      data.profile_nose || null,
      data.palate || null,
      data.finish || null,
      data.tasting_notes || null,
      periodicGroup,
      periodicPeriod
    ]);

    return result.rows[0] as InventoryItem;
  }

  /**
   * Update an existing inventory item
   *
   * Returns null if item doesn't exist or doesn't belong to user
   */
  async update(itemId: number, userId: number, data: SanitizedInventoryItem): Promise<InventoryItem | null> {
    if (!await this.exists(itemId, userId)) {
      return null;
    }

    // Normalize zero/negative stock to null
    const stockNumber = data.stock_number !== null && data.stock_number <= 0
      ? null
      : data.stock_number;

    const result = await execute(`
      UPDATE inventory_items SET
        name = $1,
        category = $2,
        type = $3,
        abv = $4,
        stock_number = $5,
        spirit_classification = $6,
        distillation_method = $7,
        distillery_location = $8,
        age_statement = $9,
        additional_notes = $10,
        profile_nose = $11,
        palate = $12,
        finish = $13,
        tasting_notes = $14,
        periodic_group = $15,
        periodic_period = $16
      WHERE id = $17 AND user_id = $18
      RETURNING *
    `, [
      data.name,
      data.category,
      data.type || null,
      data.abv || null,
      stockNumber,
      data.spirit_classification || null,
      data.distillation_method || null,
      data.distillery_location || null,
      data.age_statement || null,
      data.additional_notes || null,
      data.profile_nose || null,
      data.palate || null,
      data.finish || null,
      data.tasting_notes || null,
      data.periodic_group || null,
      data.periodic_period || null,
      itemId,
      userId
    ]);

    return result.rows[0] as InventoryItem;
  }

  /**
   * Add to (or take from) an item's stock without touching any other field.
   *
   * The change is applied in SQL so quick taps can't overwrite each other.
   * Stock never goes below zero; zero is stored as NULL, like create/update.
   * Returns null if the item doesn't exist or doesn't belong to the user.
   */
  async adjustStock(itemId: number, userId: number, delta: number): Promise<InventoryItem | null> {
    const result = await execute(`
      UPDATE inventory_items
      SET stock_number = NULLIF(GREATEST(COALESCE(stock_number, 0) + $1::int, 0), 0)
      WHERE id = $2 AND user_id = $3
      RETURNING *
    `, [delta, itemId, userId]);

    return (result.rows[0] as InventoryItem) ?? null;
  }

  /**
   * Merge duplicate items into one.
   *
   * Stock is added together, details missing on the kept item are filled in from
   * the others, and the others are deleted. All or nothing.
   * Returns null if any of the items doesn't exist or doesn't belong to the user.
   */
  async merge(userId: number, keepId: number, removeIds: number[]): Promise<InventoryItem | null> {
    const ids = [keepId, ...removeIds];

    return transaction(async (client) => {
      const { rows } = await client.query(
        'SELECT * FROM inventory_items WHERE user_id = $1 AND id = ANY($2::int[]) ORDER BY id FOR UPDATE',
        [userId, ids]
      );
      const items = rows as InventoryItem[];
      const kept = items.find((item) => item.id === keepId);
      if (!kept || items.length !== ids.length) {
        return null;
      }

      const others = items.filter((item) => item.id !== keepId);
      const stock = items.reduce((sum, item) => sum + Math.max(item.stock_number ?? 0, 0), 0);
      const details = MERGED_DETAIL_COLUMNS.map((column) => {
        const source = [kept, ...others].find((item) => item[column]);
        return source ? source[column] : null;
      });

      const assignments = MERGED_DETAIL_COLUMNS.map((column, i) => `${column} = $${i + 4}`).join(', ');
      const updated = await client.query(
        `UPDATE inventory_items SET stock_number = $1, ${assignments} WHERE id = $2 AND user_id = $3 RETURNING *`,
        [stock > 0 ? stock : null, keepId, userId, ...details]
      );
      await client.query(
        'DELETE FROM inventory_items WHERE user_id = $1 AND id = ANY($2::int[])',
        [userId, removeIds]
      );

      return updated.rows[0] as InventoryItem;
    });
  }

  /**
   * Delete a single item
   *
   * Returns false if item doesn't exist or doesn't belong to user
   */
  async delete(itemId: number, userId: number): Promise<boolean> {
    if (!await this.exists(itemId, userId)) {
      return false;
    }

    await execute(
      'DELETE FROM inventory_items WHERE id = $1 AND user_id = $2',
      [itemId, userId]
    );

    return true;
  }

  /**
   * Bulk delete items
   *
   * Returns count of deleted items (only deletes items belonging to user)
   */
  async bulkDelete(ids: number[], userId: number): Promise<number> {
    const placeholders = ids.map((_, i) => `$${i + 2}`).join(',');

    const result = await execute(`
      DELETE FROM inventory_items
      WHERE id IN (${placeholders}) AND user_id = $1
    `, [userId, ...ids]);

    return result.rowCount ?? 0;
  }

  /**
   * Import items from parsed CSV records
   */
  async importFromCSV(userId: number, records: Record<string, unknown>[]): Promise<ImportResult> {
    let imported = 0;
    const errors: Array<{ row: number; error: string }> = [];

    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      const rowNumber = i + 2; // +2 because: 0-indexed + header row

      // Skip completely empty rows (common in CSVs with trailing empty lines)
      if (this.isEmptyRow(record)) {
        continue;
      }

      try {
        const validation = this.validateItemData(record);

        if (!validation.isValid) {
          errors.push({
            row: rowNumber,
            error: validation.errors.join(', ')
          });
          continue;
        }

        await this.create(userId, validation.sanitized!);
        imported++;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to import row';
        errors.push({
          row: rowNumber,
          error: message
        });
      }
    }

    return {
      imported,
      failed: errors.length,
      errors
    };
  }

  /**
   * Validate and sanitize inventory item data
   * Handles both API requests and CSV imports with flexible column names
   */
  validateItemData(record: Record<string, unknown>): ValidationResult {
    const errors: string[] = [];

    // Try to find the name field with various possible column names
    const nameField = this.findField(record, [
      'name', 'Name', 'NAME',
      'Spirit Name', 'spirit name', 'Spirit', 'spirit',
      'Bottle Name', 'bottle name', 'Bottle', 'bottle',
      'Product Name', 'product name', 'Product', 'product',
      'Brand', 'brand'
    ]);

    // Require name field
    if (!nameField || (typeof nameField === 'string' && nameField.trim().length === 0)) {
      errors.push(`Missing name field. Available columns: ${Object.keys(record).join(', ')}`);
      return { isValid: false, errors };
    }

    // Helper functions
    const safeString = (val: unknown) => val ? String(val).trim() : null;
    const safeNumber = (val: unknown) => {
      const num = parseInt(String(val));
      return isNaN(num) ? null : num;
    };

    // Extract type and classification fields for auto-categorization
    const type = safeString(this.findField(record, ['type', 'Type', 'TYPE', 'Liquor Type', 'liquor type']));
    const classification = safeString(this.findField(record, ['spirit_classification', 'Detailed Spirit Classification', 'Classification', 'classification', 'Spirit Type', 'spirit type']));
    const name = safeString(nameField);

    // Try to find explicit category, otherwise auto-categorize
    const explicitCategory = this.findField(record, ['category', 'Category', 'CATEGORY']);
    const category = explicitCategory
      ? String(explicitCategory).trim().toLowerCase()
      : this.autoCategorize(type, classification, name);

    // Validate category
    if (!VALID_CATEGORIES.includes(category as InventoryCategory)) {
      errors.push(`Invalid category: "${category}". Must be one of: ${VALID_CATEGORIES.join(', ')}`);
      return { isValid: false, errors };
    }

    // Parse periodic group and period fields (use unique names to avoid conflicts with other fields)
    const periodicGroupRaw = safeString(this.findField(record, ['periodic_group', 'periodicGroup', 'Periodic Group', 'periodic group']));
    const periodicPeriodRaw = safeString(this.findField(record, ['periodic_period', 'periodicPeriod', 'Periodic Period', 'periodic period']));

    // Validate periodic group if provided
    let periodicGroup: PeriodicGroup | null = null;
    if (periodicGroupRaw) {
      // Try to match case-insensitively
      const matched = VALID_GROUPS.find(g => g.toLowerCase() === periodicGroupRaw.toLowerCase());
      if (matched) {
        periodicGroup = matched;
      } else {
        errors.push(`Invalid periodic_group: "${periodicGroupRaw}". Must be one of: ${VALID_GROUPS.join(', ')}`);
        return { isValid: false, errors };
      }
    }

    // Validate periodic period if provided
    let periodicPeriod: PeriodicPeriod | null = null;
    if (periodicPeriodRaw) {
      // Try to match case-insensitively
      const matched = VALID_PERIODS.find(p => p.toLowerCase() === periodicPeriodRaw.toLowerCase());
      if (matched) {
        periodicPeriod = matched;
      } else {
        errors.push(`Invalid periodic_period: "${periodicPeriodRaw}". Must be one of: ${VALID_PERIODS.join(', ')}`);
        return { isValid: false, errors };
      }
    }

    // Extract individual tasting profile fields
    const profileNose = safeString(this.findField(record, ['profile_nose', 'Profile (Nose)', 'Nose', 'nose', 'Aroma', 'aroma', 'Smell', 'smell']));
    const palate = safeString(this.findField(record, ['palate', 'Palate', 'Taste', 'taste', 'Flavor', 'flavor']));
    const finish = safeString(this.findField(record, ['finish', 'Finish', 'Aftertaste', 'aftertaste']));
    let tastingNotes = safeString(this.findField(record, ['tasting_notes', 'Tasting Notes', 'tasting notes', 'Tasting', 'Profile', 'profile']));

    // Combine individual fields into tasting_notes if not already set
    // This ensures BottleCard can display the profile without requiring edit+save
    if (!tastingNotes && (profileNose || palate || finish)) {
      const parts: string[] = [];
      if (profileNose) parts.push(`Nose: ${profileNose}`);
      if (palate) parts.push(`Palate: ${palate}`);
      if (finish) parts.push(`Finish: ${finish}`);
      tastingNotes = parts.join('\n');
    }

    // Build sanitized data
    const sanitized: SanitizedInventoryItem = {
      name: name!,
      category: category as InventoryCategory,
      type,
      abv: safeString(this.findField(record, ['abv', 'ABV', 'ABV (%)', 'Alcohol', 'alcohol'])) ?? this.readProof(record),
      // No stock column at all means "I own these", not "I have zero of these"
      stock_number: STOCK_COLUMNS.some(column => column in record)
        ? safeNumber(this.findField(record, STOCK_COLUMNS))
        : 1,
      spirit_classification: classification,
      distillation_method: safeString(this.findField(record, ['distillation_method', 'Distillation Method', 'distillation method', 'Method', 'method'])),
      distillery_location: safeString(this.findField(record, ['distillery_location', 'Distillery Location', 'distillery location', 'Location', 'location', 'Origin', 'origin', 'Country', 'country'])),
      age_statement: safeString(this.findField(record, ['age_statement', 'Age Statement or Barrel Finish', 'Age Statement', 'age statement', 'Age', 'age', 'Barrel Finish', 'barrel finish'])),
      additional_notes: safeString(this.findField(record, ['additional_notes', 'Additional Notes', 'additional notes', 'Notes', 'notes', 'Description', 'description', 'Comments', 'comments'])),
      profile_nose: profileNose,
      palate: palate,
      finish: finish,
      tasting_notes: tastingNotes,
      periodic_group: periodicGroup,
      periodic_period: periodicPeriod,
    };

    return { isValid: true, errors: [], sanitized };
  }

  /** A "Proof" column as ABV. US proof is twice the percentage. */
  private readProof(record: Record<string, unknown>): string | null {
    const proof = parseFloat(String(this.findField(record, ['Proof', 'proof']) ?? ''));
    return proof > 0 ? `${proof / 2}%` : null;
  }

  /**
   * Find a field value from record using multiple possible column names
   */
  private findField(record: Record<string, unknown>, possibleNames: string[]): unknown {
    for (const name of possibleNames) {
      const value = record[name];
      if (value !== undefined && value !== null && value !== '') {
        return value;
      }
    }
    return null;
  }

  /**
   * Auto-categorize items based on liquor type, classification, or name
   * Uses word boundary matching to prevent false positives (e.g., "ginger" matching "gin")
   */
  private autoCategorize(type: string | null, classification: string | null, name: string | null = null): string {
    const combined = `${name || ''} ${type || ''} ${classification || ''}`.toLowerCase();

    // Check mixers FIRST - these exclusions need to be checked before spirits
    // to prevent "ginger beer" matching "gin" or "beer"
    const mixerKeywords = [
      'pineapple juice', 'cranberry juice', 'tomato juice',
      'tonic', 'tonic water', 'soda', 'cola', 'ginger beer', 'ginger ale',
      'club soda', 'seltzer', 'sparkling water', 'soda water',
      'cream', 'milk', 'coconut cream', 'coconut milk', 'root beer'
    ];

    for (const keyword of mixerKeywords) {
      if (isWordMatch(combined, keyword)) return 'mixer';
    }

    // Check liqueurs (before spirits)
    const liqueurKeywords = [
      'liqueur', 'amaro', 'amaretto', 'aperitif', 'aperitivo',
      'creme de', 'crème de', 'curacao', 'curaçao',
      'triple sec', 'cointreau', 'grand marnier',
      'chambord', 'chartreuse', 'drambuie', 'frangelico',
      'kahlua', 'baileys', 'irish cream',
      'limoncello', 'sambuca', 'schnapps',
      'st germain', 'st-germain', 'elderflower',
      'campari', 'aperol', 'cynar', 'fernet',
      'allspice dram', 'dram', 'falernum liqueur'
    ];

    for (const keyword of liqueurKeywords) {
      if (isWordMatch(combined, keyword)) return 'liqueur';
    }

    // Check spirits - use word boundary matching to prevent "gin" matching "ginger"
    const spiritKeywords = [
      'whiskey', 'whisky', 'bourbon', 'rye', 'scotch', 'irish whiskey',
      'rum', 'rhum', 'rhum agricole', 'agricole', 'cachaca', 'cachaça',
      'vodka', 'gin', 'tequila', 'mezcal',
      'brandy', 'cognac', 'armagnac', 'pisco',
      'absinthe', 'aquavit', 'jenever',
      'baijiu', 'shochu', 'soju'
    ];

    for (const keyword of spiritKeywords) {
      if (isWordMatch(combined, keyword)) return 'spirit';
    }

    // Check wine (includes fortified wines and sparkling)
    const wineKeywords = [
      'wine', 'vermouth', 'sherry', 'port', 'madeira',
      'marsala', 'champagne', 'prosecco', 'sparkling wine',
      'cava', 'cremant', 'sekt'
    ];

    for (const keyword of wineKeywords) {
      if (isWordMatch(combined, keyword)) return 'wine';
    }

    // Check beer & cider
    const beerKeywords = ['beer', 'ale', 'lager', 'stout', 'ipa', 'cider', 'hard cider', 'perry'];

    for (const keyword of beerKeywords) {
      if (isWordMatch(combined, keyword)) return 'beer';
    }

    // Check bitters (dash-able aromatic bitters)
    const bittersKeywords = [
      'bitters', 'angostura', 'peychaud', "peychaud's",
      'orange bitters', 'aromatic bitters', 'chocolate bitters',
      'mole bitters', 'celery bitters', 'grapefruit bitters',
      'lavender bitters', 'coffee bitters', 'cherry bitters',
      'fee brothers', 'scrappy', 'regans', "regan's",
      'bittermens', 'bitter truth'
    ];

    for (const keyword of bittersKeywords) {
      if (isWordMatch(combined, keyword)) return 'bitters';
    }

    // Check syrups
    if (!isWordMatch(combined, 'liqueur') && isWordMatch(combined, 'falernum')) {
      return 'syrup';
    }

    const syrupKeywords = [
      'syrup', 'grenadine', 'orgeat',
      'honey', 'agave', 'simple syrup', 'rich syrup'
    ];

    for (const keyword of syrupKeywords) {
      if (isWordMatch(combined, keyword)) return 'syrup';
    }

    // Check garnishes (fruits, herbs, picks - NOT salts/spices)
    const garnishKeywords = [
      'garnish', 'cherry', 'olive', 'onion',
      'mint', 'herb', 'basil', 'rosemary', 'thyme',
      'peel', 'twist', 'wheel', 'wedge', 'slice',
      'umbrella', 'pick', 'skewer'
    ];

    for (const keyword of garnishKeywords) {
      if (isWordMatch(combined, keyword)) return 'garnish';
    }

    // Check pantry items (salts, spices, acids, citrus)
    const pantryKeywords = [
      // Citrus (whole fruit and juice)
      'lemon', 'lime', 'orange', 'grapefruit', 'citrus',
      'lemon juice', 'lime juice', 'orange juice', 'grapefruit juice',
      // Salts
      'salt', 'sea salt', 'kosher salt', 'himalayan salt', 'smoked salt',
      // Peppers & spices
      'pepper', 'black pepper', 'white pepper', 'pink pepper',
      'tajin', 'chili powder', 'cayenne', 'paprika',
      // Acids
      'citric acid', 'malic acid', 'tartaric acid', 'ascorbic acid',
      // Other
      'msg', 'monosodium glutamate',
      'sugar rim', 'salt rim', 'rimming salt', 'rim'
    ];

    for (const keyword of pantryKeywords) {
      if (isWordMatch(combined, keyword)) return 'pantry';
    }

    // Default to pantry for unrecognized items
    return 'pantry';
  }

  /**
   * Validate category is valid
   */
  isValidCategory(category: string): category is InventoryCategory {
    return VALID_CATEGORIES.includes(category as InventoryCategory);
  }

  /**
   * Auto-classify an item into periodic group and period
   * Based on the Periodic Table of Mixology V2 classification logic
   */
  autoClassifyPeriodicTags(item: InventoryItem): { group: PeriodicGroup; period: PeriodicPeriod } {
    const combined = `${item.name || ''} ${item.type || ''} ${item.spirit_classification || ''}`.toLowerCase();

    // Check the classification map for matches
    const classification = this.getClassificationFromKeywords(combined);
    if (classification) {
      return classification;
    }

    // Fallback based on category
    return this.getCategoryFallback(item.category);
  }

  /**
   * Get classification from keyword matching
   * Uses the same logic as periodicTableV2.ts CLASSIFICATION_MAP
   */
  private getClassificationFromKeywords(text: string): { group: PeriodicGroup; period: PeriodicPeriod } | null {
    // Check flavored spirits FIRST (before base spirits) - these are Modifiers
    // Flavored rums go to Modifier/Cane (sweetened, flavored)
    if (/\b(mango rum|banana rum|coconut rum|pineapple rum|passion fruit rum|spiced rum|flavored rum)\b/.test(text)) {
      return { group: 'Modifier', period: 'Cane' };
    }

    // Group 1: Base spirits (high-proof backbone)
    // Period 1: Agave
    if (/\b(tequila|mezcal|raicilla|sotol|bacanora)\b/.test(text)) {
      return { group: 'Base', period: 'Agave' };
    }
    // Period 2: Cane (including overproof indicators like "151")
    if (/\b(rum|cachaca|cachaça|rhum agricole|agricole|clairin|151|overproof)\b/.test(text)) {
      return { group: 'Base', period: 'Cane' };
    }
    // Period 3: Grain
    if (/\b(whiskey|whisky|bourbon|rye|scotch|vodka|genever|soju|sake|baijiu|shochu)\b/.test(text)) {
      return { group: 'Base', period: 'Grain' };
    }
    // Period 4: Grape
    if (/\b(brandy|cognac|armagnac|pisco|grappa)\b/.test(text)) {
      return { group: 'Base', period: 'Grape' };
    }
    // Period 5: Fruit
    if (/\b(applejack|calvados|eau de vie|kirsch|pommeau|umeshu)\b/.test(text)) {
      return { group: 'Base', period: 'Fruit' };
    }
    // Period 6: Botanic (neutral base, botanical defines character)
    if (/\b(gin|absinthe|aquavit|akvavit)\b/.test(text)) {
      return { group: 'Base', period: 'Botanic' };
    }

    // Group 2: Bridge (fortified/aromatized wines)
    if (/\b(vermouth|sherry|port|madeira|marsala|dubonnet)\b/.test(text)) {
      return { group: 'Bridge', period: 'Grape' };
    }
    if (/\b(amaro|aperol|campari|cynar|fernet|lillet|cocchi americano)\b/.test(text)) {
      return { group: 'Bridge', period: 'Botanic' };
    }
    if (/\b(irish cream|baileys|drambuie)\b/.test(text)) {
      return { group: 'Bridge', period: 'Grain' };
    }

    // Group 3: Modifier (sweetened liqueurs)
    if (/\b(agavero|damiana)\b/.test(text)) {
      return { group: 'Modifier', period: 'Agave' };
    }
    if (/\b(falernum|malibu|pimento dram|allspice dram)\b/.test(text)) {
      return { group: 'Modifier', period: 'Cane' };
    }
    if (/\b(kahlua|kahlúa|coffee liqueur|mr black|tia maria|amaretto|frangelico)\b/.test(text)) {
      return { group: 'Modifier', period: 'Grain' };
    }
    if (/\b(grand marnier|chambord|maraschino|luxardo|cherry heering|cassis)\b/.test(text)) {
      return { group: 'Modifier', period: 'Grape' };
    }
    if (/\b(triple sec|cointreau|curacao|curaçao|orange liqueur|banana liqueur|midori|limoncello)\b/.test(text)) {
      return { group: 'Modifier', period: 'Fruit' };
    }
    if (/\b(st-germain|st germain|elderflower|chartreuse|benedictine|galliano|pernod|pastis|ouzo|sambuca)\b/.test(text)) {
      return { group: 'Modifier', period: 'Botanic' };
    }
    // Generic liqueur check
    if (/\b(liqueur)\b/.test(text)) {
      return { group: 'Modifier', period: 'Botanic' };
    }

    // Group 4: Sweetener (0% ABV, primarily sugar)
    if (/\b(agave nectar|agave syrup)\b/.test(text)) {
      return { group: 'Sweetener', period: 'Agave' };
    }
    if (/\b(demerara|molasses|panela|piloncillo|cane syrup)\b/.test(text)) {
      return { group: 'Sweetener', period: 'Cane' };
    }
    if (/\b(simple syrup|sugar syrup|orgeat|almond syrup|rice syrup)\b/.test(text)) {
      return { group: 'Sweetener', period: 'Grain' };
    }
    if (/\b(honey|honey syrup|balsamic)\b/.test(text)) {
      return { group: 'Sweetener', period: 'Grape' };
    }
    if (/\b(grenadine|passion fruit syrup|raspberry syrup|strawberry syrup)\b/.test(text)) {
      return { group: 'Sweetener', period: 'Fruit' };
    }
    if (/\b(ginger syrup|cinnamon syrup|vanilla syrup|lavender syrup)\b/.test(text)) {
      return { group: 'Sweetener', period: 'Botanic' };
    }
    // Generic syrup check
    if (/\b(syrup)\b/.test(text)) {
      return { group: 'Sweetener', period: 'Grain' };
    }

    // Group 5: Reagent (acids/juices)
    if (/\b(lime|lime juice)\b/.test(text)) {
      return { group: 'Reagent', period: 'Agave' };
    }
    if (/\b(grapefruit|grapefruit juice)\b/.test(text)) {
      return { group: 'Reagent', period: 'Cane' };
    }
    if (/\b(lemon|lemon juice|verjus|citric acid)\b/.test(text)) {
      return { group: 'Reagent', period: 'Grape' };
    }
    if (/\b(orange juice|pineapple|passion fruit|mango|cranberry|yuzu)\b/.test(text)) {
      return { group: 'Reagent', period: 'Fruit' };
    }
    if (/\b(ginger juice|cucumber|tomato juice|celery juice)\b/.test(text)) {
      return { group: 'Reagent', period: 'Botanic' };
    }
    // Carbonated mixers - Group 5: Reagent, Period 6: Botanic
    if (/\b(ginger beer|ginger ale|tonic|tonic water|soda water|club soda|seltzer)\b/.test(text)) {
      return { group: 'Reagent', period: 'Botanic' };
    }
    // Generic juice check
    if (/\b(juice)\b/.test(text)) {
      return { group: 'Reagent', period: 'Fruit' };
    }

    // Group 6: Catalyst (bitters/extracts)
    if (/\b(mole bitters|habanero bitters|hellfire)\b/.test(text)) {
      return { group: 'Catalyst', period: 'Agave' };
    }
    if (/\b(tiki bitters)\b/.test(text)) {
      return { group: 'Catalyst', period: 'Cane' };
    }
    if (/\b(angostura|aromatic bitters|walnut bitters|chocolate bitters)\b/.test(text)) {
      return { group: 'Catalyst', period: 'Grain' };
    }
    if (/\b(peychaud|creole bitters)\b/.test(text)) {
      return { group: 'Catalyst', period: 'Grape' };
    }
    if (/\b(orange bitters|grapefruit bitters|cherry bitters|rhubarb bitters)\b/.test(text)) {
      return { group: 'Catalyst', period: 'Fruit' };
    }
    if (/\b(celery bitters|lavender bitters|cardamom)\b/.test(text)) {
      return { group: 'Catalyst', period: 'Botanic' };
    }
    // Generic bitters check
    if (/\b(bitters)\b/.test(text)) {
      return { group: 'Catalyst', period: 'Botanic' };
    }

    return null;
  }

  /**
   * Get fallback classification based on inventory category
   */
  private getCategoryFallback(category: InventoryCategory): { group: PeriodicGroup; period: PeriodicPeriod } {
    switch (category) {
      case 'spirit':
        return { group: 'Base', period: 'Grain' };
      case 'liqueur':
        return { group: 'Modifier', period: 'Botanic' };
      case 'mixer':
        return { group: 'Reagent', period: 'Fruit' };
      case 'syrup':
        return { group: 'Sweetener', period: 'Grain' };
      case 'garnish':
        return { group: 'Catalyst', period: 'Botanic' };
      case 'wine':
        return { group: 'Bridge', period: 'Grape' };
      case 'beer':
        return { group: 'Base', period: 'Grain' };
      default:
        return { group: 'Modifier', period: 'Botanic' };
    }
  }

  /**
   * Backfill periodic tags for all items
   * If force=true, re-classifies ALL items (not just ones with NULL tags)
   * Returns count of items updated
   * Uses bulk UPDATE with CASE statements to avoid N+1 queries
   */
  async backfillPeriodicTags(userId: number, force: boolean = false): Promise<{ updated: number; total: number }> {
    // Get items to update - either all items (force) or just those missing tags
    const items = await queryAll<InventoryItem>(`
      SELECT * FROM inventory_items
      WHERE user_id = $1
      ${force ? '' : 'AND (periodic_group IS NULL OR periodic_period IS NULL)'}
    `, [userId]);

    const total = items.length;
    if (total === 0) {
      return { updated: 0, total: 0 };
    }

    // Build bulk update with CASE statements
    const updates: { id: number; group: string; period: string }[] = [];
    for (const item of items) {
      const tags = this.autoClassifyPeriodicTags(item);
      updates.push({ id: item.id, group: tags.group, period: tags.period });
    }

    // Build parameterized bulk UPDATE query
    const ids = updates.map(u => u.id);
    const groupCases = updates.map((u, i) => `WHEN $${i * 3 + 2} THEN $${i * 3 + 3}`).join(' ');
    const periodCases = updates.map((u, i) => `WHEN $${i * 3 + 2} THEN $${i * 3 + 4}`).join(' ');

    // Flatten params: [userId, id1, group1, period1, id2, group2, period2, ...]
    const params: (number | string)[] = [userId];
    for (const u of updates) {
      params.push(u.id, u.group, u.period);
    }

    // Create placeholders for IN clause
    const idPlaceholders = updates.map((_, i) => `$${i * 3 + 2}`).join(', ');

    await execute(`
      UPDATE inventory_items
      SET
        periodic_group = CASE id ${groupCases} END,
        periodic_period = CASE id ${periodCases} END
      WHERE user_id = $1 AND id IN (${idPlaceholders})
    `, params);

    return { updated: total, total };
  }

  /**
   * Backfill categories for all items
   * Re-runs autoCategorize() on all items and updates their category
   */
  async backfillCategories(userId: number): Promise<{ updated: number; total: number }> {
    // Get all items for this user
    const items = await queryAll<InventoryItem>(`
      SELECT * FROM inventory_items
      WHERE user_id = $1
    `, [userId]);

    const total = items.length;
    if (total === 0) {
      return { updated: 0, total: 0 };
    }

    let updated = 0;
    for (const item of items) {
      const category = this.autoCategorize(item.type ?? null, item.spirit_classification ?? null, item.name ?? null);

      // Validate category is valid
      if (!VALID_CATEGORIES.includes(category as InventoryCategory)) {
        logger.error('Invalid category from autoCategorize', {
          category,
          itemId: item.id,
          name: item.name,
          type: item.type,
          classification: item.spirit_classification
        });
        continue;
      }

      // Skip if category hasn't changed
      if (item.category === category) {
        continue;
      }

      try {
        await execute(`
          UPDATE inventory_items
          SET category = $1
          WHERE id = $2 AND user_id = $3
        `, [category, item.id, userId]);
        updated++;
        logger.debug('Updated item category', { itemId: item.id, name: item.name, oldCategory: item.category, newCategory: category });
      } catch (err) {
        logger.error('Failed to update item category', {
          itemId: item.id,
          name: item.name,
          oldCategory: item.category,
          newCategory: category,
          error: err instanceof Error ? err.message : String(err)
        });
      }
    }

    return { updated, total };
  }

  /**
   * Update the image_path for an inventory item
   */
  async updateImagePath(itemId: number, userId: number, imagePath: string | null): Promise<void> {
    await execute(
      'UPDATE inventory_items SET image_path = $1 WHERE id = $2 AND user_id = $3',
      [imagePath, itemId, userId]
    );
  }

  /**
   * Get the image_path for an inventory item
   */
  async getImagePath(itemId: number, userId: number): Promise<string | null> {
    const result = await queryOne<{ image_path: string | null }>(
      'SELECT image_path FROM inventory_items WHERE id = $1 AND user_id = $2',
      [itemId, userId]
    );
    return result?.image_path || null;
  }

  /**
   * Check if a CSV row is completely empty
   *
   * Returns true if all values in the record are empty, null, undefined,
   * or whitespace-only strings. Common in CSVs with trailing empty lines.
   */
  private isEmptyRow(record: Record<string, unknown>): boolean {
    for (const value of Object.values(record)) {
      if (value === undefined || value === null) {
        continue;
      }
      if (typeof value === 'string' && value.trim().length === 0) {
        continue;
      }
      // Found a non-empty value
      return false;
    }
    return true;
  }
}

// Export singleton instance
export const inventoryService = new InventoryService();
