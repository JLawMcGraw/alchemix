/**
 * Inventory Items Routes
 *
 * Handles HTTP layer for user's inventory (spirits, mixers, garnishes, etc.).
 * Business logic delegated to InventoryService.
 *
 * Features:
 * - GET /api/inventory-items - List user's inventory items with pagination and filtering
 * - GET /api/inventory-items/category-counts - Get counts for all categories
 * - POST /api/inventory-items - Add new item to inventory
 * - PUT /api/inventory-items/:id - Update existing item
 * - PATCH /api/inventory-items/:id/stock - Add to or take from stock
 * - POST /api/inventory-items/merge - Merge duplicate items
 * - DELETE /api/inventory-items/:id - Remove item from inventory
 * - DELETE /api/inventory-items/bulk - Bulk delete items
 * - POST /api/inventory-items/import - CSV import
 *
 * Security:
 * - All routes require JWT authentication (authMiddleware)
 * - User isolation: Can only access their own items
 * - Input validation: Sanitized via InventoryService
 * - SQL injection prevention: Parameterized queries (in service)
 * - Pagination: Prevents DoS via large result sets
 */

import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { parse } from 'csv-parse/sync';
import { authMiddleware } from '../middleware/auth';
import { importLimiter } from '../config/rateLimiter';
import { validateNumber } from '../utils/inputValidator';
import { asyncHandler } from '../utils/asyncHandler';
import { inventoryService, VALID_CATEGORIES } from '../services/InventoryService';
import { logger } from '../utils/logger';

const router = Router();

/**
 * Multer Configuration for File Uploads
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  },
});

/**
 * Multer Configuration for Image Uploads
 */
const imageUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const userId = (req as any).user?.userId;
      const dir = path.join(process.cwd(), 'uploads', 'bottles', `user_${userId}`);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const itemId = req.params.id;
      cb(null, `item_${itemId}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    const allowedExts = ['.jpg', '.jpeg', '.png', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedExts.includes(ext) && allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, and WebP images are allowed'));
    }
  },
});

// All routes require authentication
router.use(authMiddleware);

/**
 * GET /api/inventory-items - List User's Inventory Items with Pagination & Filtering
 *
 * Query Parameters:
 * - page: Page number (default: 1, min: 1)
 * - limit: Items per page (default: 50, max: 100, min: 1)
 * - category: Filter by category (optional)
 */
router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  // Validate page parameter
  const pageParam = req.query.page as string | undefined;
  const pageValidation = validateNumber(pageParam || '1', 1, undefined);

  if (!pageValidation.isValid) {
    return res.status(400).json({
      success: false,
      error: 'Invalid page parameter',
      details: pageValidation.errors
    });
  }

  const page = pageValidation.sanitized || 1;

  // Validate limit parameter (max 500 to support periodic table which needs all items)
  const limitParam = req.query.limit as string | undefined;
  const limitValidation = validateNumber(limitParam || '50', 1, 500);

  if (!limitValidation.isValid) {
    return res.status(400).json({
      success: false,
      error: 'Invalid limit parameter',
      details: limitValidation.errors
    });
  }

  const limit = limitValidation.sanitized || 50;

  // Validate category parameter
  const categoryParam = req.query.category as string | undefined;

  if (categoryParam && !inventoryService.isValidCategory(categoryParam)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid category parameter',
      details: `Category must be one of: ${VALID_CATEGORIES.join(', ')}`
    });
  }

  const inStockOnly = req.query.inStock === 'true';
  const result = await inventoryService.getAll(userId, { page, limit }, categoryParam, inStockOnly);

  res.json({
    success: true,
    data: result.items,
    pagination: result.pagination
  });
}));

/**
 * GET /api/inventory-items/category-counts - Get Counts for All Categories
 */
router.get('/category-counts', asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  const counts = await inventoryService.getCategoryCounts(userId, req.query.inStock === 'true');

  logger.debug('Category counts calculated', { counts });

  res.json({
    success: true,
    data: counts
  });
}));

/**
 * POST /api/inventory-items - Add New Item to Inventory
 */
router.post('/', asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  const validation = inventoryService.validateItemData(req.body);

  if (!validation.isValid) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: validation.errors
    });
  }

  const item = await inventoryService.create(userId, validation.sanitized!);

  res.status(201).json({
    success: true,
    data: item
  });
}));

/**
 * PUT /api/inventory-items/:id - Update Existing Item
 *
 * Only the fields sent are changed. Send an empty string to clear a field.
 */
router.put('/:id', asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;
  const itemId = parseInt(req.params.id);

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  if (isNaN(itemId) || itemId <= 0) {
    return res.status(400).json({
      success: false,
      error: 'Invalid item ID'
    });
  }

  const existing = await inventoryService.getById(itemId, userId);

  if (!existing) {
    return res.status(404).json({
      success: false,
      error: 'Item not found'
    });
  }

  const validation = inventoryService.validateItemData({ ...existing, ...req.body });

  if (!validation.isValid) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: validation.errors
    });
  }

  const updatedItem = await inventoryService.update(itemId, userId, validation.sanitized!);

  if (!updatedItem) {
    return res.status(404).json({
      success: false,
      error: 'Item not found'
    });
  }

  res.json({
    success: true,
    data: updatedItem
  });
}));

/**
 * PATCH /api/inventory-items/:id/stock - Add To or Take From Stock
 *
 * Request Body: { "delta": 1 }  // whole number from -999 to 999, not 0
 */
router.patch('/:id/stock', asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;
  const itemId = parseInt(req.params.id);
  const delta: unknown = req.body?.delta;

  if (!userId) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }
  if (isNaN(itemId) || itemId <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid item ID' });
  }
  if (typeof delta !== 'number' || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 999) {
    return res.status(400).json({
      success: false,
      error: 'delta must be a whole number from -999 to 999, and not 0'
    });
  }

  const item = await inventoryService.adjustStock(itemId, userId, delta);

  if (!item) {
    return res.status(404).json({ success: false, error: 'Item not found' });
  }

  res.json({ success: true, data: item });
}));

/**
 * POST /api/inventory-items/merge - Merge Duplicate Items
 *
 * Request Body: { "keepId": 1, "removeIds": [2, 3] }
 * Stock is added together; the removed items are deleted.
 */
router.post('/merge', asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const { keepId, removeIds } = req.body ?? {};
  const isId = (id: unknown): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0;

  if (
    !isId(keepId) ||
    !Array.isArray(removeIds) ||
    removeIds.length === 0 ||
    removeIds.length > 100 ||
    !removeIds.every(isId) ||
    removeIds.includes(keepId) ||
    new Set(removeIds).size !== removeIds.length
  ) {
    return res.status(400).json({
      success: false,
      error: 'keepId and removeIds must be different item IDs (1 to 100 to remove)'
    });
  }

  const item = await inventoryService.merge(userId, keepId, removeIds);

  if (!item) {
    return res.status(404).json({ success: false, error: 'Item not found' });
  }

  res.json({ success: true, data: item });
}));

/**
 * POST /api/inventory-items/:id/image - Upload Bottle Photo
 */
router.post('/:id/image', imageUpload.single('image'), asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;
  const itemId = parseInt(req.params.id);

  if (!userId) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }
  if (isNaN(itemId) || itemId <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid item ID' });
  }
  if (!req.file) {
    return res.status(400).json({ success: false, error: 'No image file provided' });
  }

  // Clean up old image if it has a different extension (prevents orphaned files)
  const existingPath = await inventoryService.getImagePath(itemId, userId);
  const relativePath = `uploads/bottles/user_${userId}/item_${itemId}${path.extname(req.file.originalname).toLowerCase()}`;
  if (existingPath && existingPath !== relativePath) {
    const fullPath = path.join(process.cwd(), existingPath);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }

  await inventoryService.updateImagePath(itemId, userId, relativePath);

  res.json({ success: true, data: { image_path: relativePath } });
}));

/**
 * DELETE /api/inventory-items/:id/image - Delete Bottle Photo
 */
router.delete('/:id/image', asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;
  const itemId = parseInt(req.params.id);

  if (!userId) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }
  if (isNaN(itemId) || itemId <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid item ID' });
  }

  const currentPath = await inventoryService.getImagePath(itemId, userId);
  if (currentPath) {
    const fullPath = path.join(process.cwd(), currentPath);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }

  await inventoryService.updateImagePath(itemId, userId, null);
  res.json({ success: true });
}));

/**
 * DELETE /api/inventory-items/bulk - Bulk Delete Inventory Items
 *
 * Request Body:
 * {
 *   "ids": [1, 2, 3, 4, 5]  // Array of item IDs to delete (max 500)
 * }
 */
router.delete('/bulk', asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  const { ids } = req.body;

  if (!ids || !Array.isArray(ids)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid request: ids must be an array'
    });
  }

  if (ids.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'No items specified for deletion'
    });
  }

  if (ids.length > 500) {
    return res.status(400).json({
      success: false,
      error: 'Too many items (max 500 per request)'
    });
  }

  const validIds = ids.every((id: unknown) => typeof id === 'number' || (typeof id === 'string' && !isNaN(parseInt(id))));
  if (!validIds) {
    return res.status(400).json({
      success: false,
      error: 'All IDs must be valid numbers'
    });
  }

  const deleted = await inventoryService.bulkDelete(ids, userId);

  res.json({
    success: true,
    deleted,
    message: `Successfully deleted ${deleted} item${deleted === 1 ? '' : 's'}`
  });
}));

/**
 * DELETE /api/inventory-items/:id - Delete Item
 */
router.delete('/:id', asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;
  const itemId = parseInt(req.params.id);

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  if (isNaN(itemId) || itemId <= 0) {
    return res.status(400).json({
      success: false,
      error: 'Invalid item ID'
    });
  }

  const deleted = await inventoryService.delete(itemId, userId);

  if (!deleted) {
    return res.status(404).json({
      success: false,
      error: 'Item not found'
    });
  }

  res.json({
    success: true,
    message: 'Item deleted successfully'
  });
}));

/**
 * POST /api/inventory-items/backfill-periodic-tags - Backfill Periodic Tags
 *
 * Auto-classifies inventory items missing periodic_group and periodic_period tags.
 * Uses the Periodic Table of Mixology V2 classification logic.
 *
 * Query params:
 * - force=true: Re-classify ALL items, not just ones missing tags
 */
router.post('/backfill-periodic-tags', asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;
  const force = req.query.force === 'true';

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  const result = await inventoryService.backfillPeriodicTags(userId, force);

  res.json({
    success: true,
    message: `Successfully classified ${result.updated} of ${result.total} items`,
    updated: result.updated,
    total: result.total
  });
}));

/**
 * POST /api/inventory-items/backfill-categories - Backfill Categories
 *
 * Re-runs auto-categorization on all inventory items.
 * Updates category field (spirit, liqueur, bitters, mixer, syrup, garnish, pantry, etc.)
 */
router.post('/backfill-categories', asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  const result = await inventoryService.backfillCategories(userId);

  res.json({
    success: true,
    message: `Successfully re-categorized ${result.updated} of ${result.total} items`,
    updated: result.updated,
    total: result.total
  });
}));

/**
 * POST /api/inventory-items/import - CSV Import
 */
router.post('/import', importLimiter, upload.single('file'), asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  if (!req.file) {
    return res.status(400).json({
      success: false,
      error: 'No file uploaded'
    });
  }

  // Parse CSV with encoding detection
  // Handle UTF-8 BOM and fallback for Windows-1252/Latin-1 encoded files
  let csvContent: string;
  const buffer = req.file.buffer;

  // Check for UTF-8 BOM (EF BB BF) and strip it
  if (buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
    csvContent = buffer.slice(3).toString('utf-8');
  } else {
    // Try UTF-8 first
    csvContent = buffer.toString('utf-8');

    // Check for replacement characters (indicates encoding issue)
    // The � character (U+FFFD) appears when UTF-8 decoding fails
    if (csvContent.includes('\uFFFD')) {
      // Fallback to Latin-1 (Windows-1252 compatible) for legacy CSV files
      csvContent = buffer.toString('latin1');
    }
  }

  let records: Record<string, string>[];

  try {
    records = parse(csvContent, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
  } catch (parseError) {
    const message = parseError instanceof Error ? parseError.message : 'Unknown parse error';
    return res.status(400).json({
      success: false,
      error: 'Failed to parse CSV file',
      details: message
    });
  }

  // Limit to 1000 rows to prevent DoS
  if (records.length > 1000) {
    return res.status(400).json({
      success: false,
      error: 'Too many rows',
      details: 'Maximum 1000 inventory_items per import'
    });
  }

  if (records.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'CSV file is empty'
    });
  }

  const result = await inventoryService.importFromCSV(userId, records);

  res.json({
    success: true,
    imported: result.imported,
    failed: result.failed,
    errors: result.errors.length > 0 ? result.errors : undefined
  });
}));

export default router;
