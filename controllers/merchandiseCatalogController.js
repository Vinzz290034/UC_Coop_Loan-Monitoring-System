import pool from '../config/db.js';

const NOVEMBER_2026_PHYSICAL_COUNTS = [
  ['Type C', 'BSMT', 'xl', 62],
  ['Type C', 'BSMT', '2xl', 68],
  ['Type C', 'BSMT', '3xl', 35],
  ['Type C', 'BSMT', '4xl', 46],
  ['Type C', 'BSMARE', 'small', 93],
  ['Type C', 'BSMARE', 'medium', 60],
  ['Type C', 'BSMARE', 'xl', 20],
  ['Type C', 'BSMARE', '2xl', 21],
  ['Type C', 'BSMARE', '3xl', 44],
  ['Type C', 'BSMARE', '4xl', 25],
  ['Type C', 'JHS', 'small', 11],
  ['Type C', 'JHS', 'medium', 23],
  ['Type C', 'JHS', 'large', 25],
  ['Type C', 'JHS', 'xl', 25],
  ['Type C', 'SHS-stem', '2xl', 1],
  ['Type C', 'SHS-maritime', '16', 6],
  ['Type C', 'SHS-maritime', 'small', 30],
  ['Type C', 'SHS-maritime', 'medium', 10],
  ['Type C', 'SHS-maritime', 'large', 15],
  ['Type C', 'SHS-maritime', 'xl', 11],
  ['Type C', 'SHS-maritime', '2xl', 3],
  ['Type C', 'SHS-maritime', '3xl', 2],
  ['Swimming', 'Trunks & Cap', 'xl', 6],
  ['Swimming', 'Trunks & Cap', '3xl', 6],
  ['PE', 't shirt', 'xl', 75],
  ['PE', 't shirt', '3xl', 3],
  ['PE', 't shirt', '4xl', 10],
  ['PE', 't shirt', '5xl', 8],
  ['PE', 'j.pants', 'small', 44],
  ['PE', 'short', 'small', 71],
  ['PE', 'short', 'medium', 101],
  ['PE', 'short', 'large', 10],
  ['PE', 'short', '2xl', 23],
  ['Cloth', 'sofia blue', '', 27],
  ['Cloth', 'sofia brown', '', 13],
  ['Patch', 'UC logo', '', 35],
  ['Coverall', 'class A', '3xl', 1],
  ['Coverall', 'class B', '2xl', 7],
  ['Goggles', 'class B', '', 144],
  ['Hard hat', 'class B', 'yellow', 53],
  ['Hard hat', 'class B', 'blue', 33],
  ['Safety gloves', 'class B', '', 48],
  ['Lanyard', 'SHS', '', 5],
  ['Lanyard', 'BSMT', '', 610],
  ['Lanyard', 'BSMARE', '', 125],
  ['Lanyard', 'DHM', '', 323],
  ['Lanyard', 'DTM', '', 304],
  ['ID case', '', '', 2588],
  ['Bag', 'handbag', 'with Green', 67],
  ['shoes', 'white', '', 112],
  ['shoes', 'black', '', 5],
  ['Sheets', 'plotting', '', 971],
  ['Rope', 'dolphin 12mm', '3 meters', 168],
  ['Sticker', 'uc logo', '', 156],
  ['Manual', 'ROTC', '2', 28],
  ['Cap device', 'propeller', '', 26],
  ['Class bar', 'I', '', 511],
  ['Class bar', 'II', '', 102],
  ['Class bar', 'III', '', 277],
  ['Class bar', 'IV', '', 36],
  ['Pin', 'anchor', '', 94],
  ['Pin', 'propeller', '', 696],
  ['Pin', 'cross anchor', '', 472],
  ['Buttons', 'big', 'gold', 1400],
  ['Buttons', 'big', 'brown', 40],
  ['Buttons', 'small', 'gold', 349],
  ['gloves', 'cotton', 'white', 3750],
  ['S.board', 'marine', 'no bar', 32],
  ['S.board', 'marine', '2 bars', 10],
  ['S.board', 'marine', '3 bars', 6],
  ['S.board', 'nautical', 'no bar', 8],
  ['S.board', 'nautical', '2 bars', 6],
  ['S.board', 'nautical', '3 bars', 22],
  ['Buckle & belt', 'maritime', 'white', 18],
  ['Buckle & belt', 'maritime', 'black', 19],
];

let stockColumnEnsured = false;
async function ensureStockQuantityColumn() {
  if (stockColumnEnsured) return;
  await pool.query(
    'ALTER TABLE merchandise_catalog ADD COLUMN IF NOT EXISTS stock_quantity INTEGER NOT NULL DEFAULT 0;'
  );
  await pool.query(
    'ALTER TABLE merchandise_catalog ADD COLUMN IF NOT EXISTS updated_by TEXT;'
  );
  await pool.query(
    'ALTER TABLE merchandise_catalog ADD COLUMN IF NOT EXISTS updated_by_role TEXT;'
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS merchandise_monthly_counts (
      id SERIAL PRIMARY KEY,
      catalog_id TEXT NOT NULL,
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      stock_in INTEGER NOT NULL DEFAULT 0,
      ending_override INTEGER,
      is_closed BOOLEAN NOT NULL DEFAULT false,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (catalog_id, year, month)
    );
  `);
  await pool.query(
    'ALTER TABLE merchandise_monthly_counts ADD COLUMN IF NOT EXISTS is_closed BOOLEAN NOT NULL DEFAULT false;'
  );
  await pool.query(
    'ALTER TABLE merchandise_monthly_counts ADD COLUMN IF NOT EXISTS stock_in_date DATE;'
  );
  await pool.query(
    'ALTER TABLE merchandise_monthly_counts ADD COLUMN IF NOT EXISTS end_count_date DATE;'
  );
  await pool.query(
    'ALTER TABLE merchandise_monthly_counts ADD COLUMN IF NOT EXISTS end_count_by TEXT;'
  );
  await pool.query(
    'ALTER TABLE merchandise_monthly_counts ADD COLUMN IF NOT EXISTS end_count_by_role TEXT;'
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS merchandise_stock_ins (
      id SERIAL PRIMARY KEY,
      catalog_id TEXT NOT NULL,
      stock_date DATE NOT NULL,
      quantity INTEGER NOT NULL,
      remarks TEXT,
      created_by TEXT,
      created_by_role TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await pool.query(
    'ALTER TABLE merchandise_stock_ins ADD COLUMN IF NOT EXISTS created_by_role TEXT;'
  );

  // Seed November 2026 (month = 10) physical inventory baseline once if empty
  const existingNov = await pool.query(
    'SELECT 1 FROM merchandise_monthly_counts WHERE year = 2026 AND month = 10 LIMIT 1'
  );
  if (existingNov.rowCount === 0) {
    const catRes = await pool.query(
      `SELECT id, item_name, description, size, category FROM merchandise_catalog
       WHERE LOWER(COALESCE(category, '')) NOT LIKE '%service%'`
    );
    const norm = (v) => String(v || '').trim().toLowerCase();
    const countMap = new Map(
      NOVEMBER_2026_PHYSICAL_COUNTS.map(([item, desc, size, qty]) => [
        `${norm(item)}::${norm(desc)}::${norm(size)}`,
        qty,
      ])
    );
    for (const row of catRes.rows) {
      const key = `${norm(row.item_name)}::${norm(row.description)}::${norm(row.size)}`;
      const qty = countMap.get(key) ?? 0;
      await pool.query(
        `INSERT INTO merchandise_monthly_counts (catalog_id, year, month, stock_in, ending_override, is_closed, updated_at)
         VALUES ($1, 2026, 10, 0, $2, true, CURRENT_TIMESTAMP)
         ON CONFLICT (catalog_id, year, month) DO NOTHING`,
        [String(row.id), qty]
      );
    }
  }

  stockColumnEnsured = true;
}

/**
 * @desc Get all merchandise items from catalog
 * @route GET /api/collections/catalog
 * @access Private (Admin, Staff)
 */
const DEFAULT_COOP_SERVICES = [
  'Wifi',
  'Water Vendo',
  'Printing & Photocopy',
  'Photo',
  'Gcash',
  'Type A & B',
  'GALA',
];
let defaultServicesSeededOnce = false;

async function ensureDefaultServicesInCatalog() {
  if (defaultServicesSeededOnce) return;
  try {
    const existingRes = await pool.query(
      `SELECT LOWER(item_name) AS name_lower FROM merchandise_catalog WHERE LOWER(category) IN ('services', 'coop services')`
    );
    const existingSet = new Set(existingRes.rows.map(r => r.name_lower));
    for (const svcName of DEFAULT_COOP_SERVICES) {
      if (!existingSet.has(svcName.toLowerCase())) {
        await pool.query(
          `INSERT INTO merchandise_catalog (item_name, description, size, cost_price, selling_price, cost_price_2025, selling_price_2025, category, effective_date)
           VALUES ($1, '', '—', 0, 0, 0, 0, 'Services', 'As of October 15, 2026')`,
          [svcName]
        );
      }
    }
    defaultServicesSeededOnce = true;
  } catch (err) {
    console.warn('Could not seed default Coop Services in catalog:', err.message);
  }
}

export async function getMerchandiseCatalog(req, res) {
  try {
    await ensureStockQuantityColumn();
    await ensureDefaultServicesInCatalog();
    const { category, search } = req.query;
    let query = `SELECT * FROM merchandise_catalog WHERE 1=1`;
    const params = [];

    if (category && category !== 'all') {
      params.push(category);
      query += ` AND category = $${params.length}`;
    }

    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      query += ` AND (item_name ILIKE $${params.length} OR description ILIKE $${params.length} OR size ILIKE $${params.length})`;
    }

    query += ` ORDER BY item_name ASC, description ASC, size ASC`;

    const result = await pool.query(query, params);

    return res.status(200).json({
      success: true,
      data: result.rows,
      count: result.rowCount
    });
  } catch (error) {
    console.error('Error fetching merchandise catalog:', error);
    return res.status(500).json({
      success: false,
      error: { message: 'Failed to fetch merchandise catalog' }
    });
  }
}

/**
 * @desc Create single merchandise catalog item
 * @route POST /api/collections/catalog
 * @access Private (Admin)
 */
export async function createMerchandiseCatalogItem(req, res) {
  try {
    await ensureStockQuantityColumn();
    const {
      item_name,
      description,
      size,
      cost_price,
      selling_price,
      cost_price_2025,
      selling_price_2025,
      category,
      effective_date
    } = req.body;

    if (!item_name || !item_name.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: 'Item name is required' }
      });
    }

    const profileName = req.user?.profile
      ? `${req.user.profile.first_name || ''} ${req.user.profile.last_name || ''}`.trim()
      : '';
    const actorName = profileName || req.user?.username || 'Staff';
    const actorRole = req.user?.role || 'staff';

    const result = await pool.query(
      `INSERT INTO merchandise_catalog (
        item_name, description, size, cost_price, selling_price,
        cost_price_2025, selling_price_2025, category, effective_date, updated_by, updated_by_role, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, CURRENT_TIMESTAMP)
      RETURNING *`,
      [
        item_name.trim(),
        description ? description.trim() : null,
        size ? size.trim() : null,
        parseFloat(cost_price) || 0,
        parseFloat(selling_price) || 0,
        parseFloat(cost_price_2025) || 0,
        parseFloat(selling_price_2025) || 0,
        category || 'Merchandise',
        effective_date || '2026-10-15',
        actorName,
        actorRole
      ]
    );

    return res.status(201).json({
      success: true,
      data: result.rows[0],
      message: 'Item added to catalog'
    });
  } catch (error) {
    console.error('Error creating catalog item:', error);
    return res.status(500).json({
      success: false,
      error: { message: 'Failed to create catalog item' }
    });
  }
}

/**
 * @desc Update merchandise catalog item
 * @route PUT /api/collections/catalog/:id
 * @access Private (Admin)
 */
export async function updateMerchandiseCatalogItem(req, res) {
  try {
    await ensureStockQuantityColumn();
    const { id } = req.params;
    const {
      item_name,
      description,
      size,
      cost_price,
      selling_price,
      cost_price_2025,
      selling_price_2025,
      category,
      effective_date
    } = req.body;

    const existingRes = await pool.query('SELECT * FROM merchandise_catalog WHERE id = $1', [id]);
    if (existingRes.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: { message: 'Catalog item not found' }
      });
    }
    const existing = existingRes.rows[0];

    const nextItemName = item_name !== undefined && String(item_name).trim()
      ? String(item_name).trim()
      : existing.item_name;
    const nextDescription = description !== undefined
      ? (String(description || '').trim() || null)
      : existing.description;
    const nextSize = size !== undefined
      ? (String(size || '').trim() || null)
      : existing.size;
    const nextCostPrice = cost_price !== undefined ? (parseFloat(cost_price) || 0) : existing.cost_price;
    const nextSellingPrice = selling_price !== undefined ? (parseFloat(selling_price) || 0) : existing.selling_price;
    const nextCostPrice2025 = cost_price_2025 !== undefined ? (parseFloat(cost_price_2025) || 0) : existing.cost_price_2025;
    const nextSellingPrice2025 = selling_price_2025 !== undefined ? (parseFloat(selling_price_2025) || 0) : existing.selling_price_2025;
    const nextCategory = category !== undefined ? (category || null) : existing.category;
    const nextEffectiveDate = effective_date !== undefined ? (effective_date || null) : existing.effective_date;

    const profileName = req.user?.profile
      ? `${req.user.profile.first_name || ''} ${req.user.profile.last_name || ''}`.trim()
      : '';
    const actorName = profileName || req.user?.username || 'Staff';
    const actorRole = req.user?.role || 'staff';

    const result = await pool.query(
      `UPDATE merchandise_catalog SET
        item_name = $1,
        description = $2,
        size = $3,
        cost_price = $4,
        selling_price = $5,
        cost_price_2025 = $6,
        selling_price_2025 = $7,
        category = $8,
        effective_date = $9,
        updated_by = $10,
        updated_by_role = $11,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $12
      RETURNING *`,
      [
        nextItemName,
        nextDescription,
        nextSize,
        nextCostPrice,
        nextSellingPrice,
        nextCostPrice2025,
        nextSellingPrice2025,
        nextCategory,
        nextEffectiveDate,
        actorName,
        actorRole,
        id
      ]
    );

    const updatedRow = result.rows[0];

    // Sync renamed item_name / description to existing collections & Sales Registry items
    const oldName = String(existing.item_name || '').trim();
    const oldDesc = String(existing.description || '').trim();
    const nameChanged = oldName && nextItemName.toLowerCase() !== oldName.toLowerCase();
    const descChanged = (oldDesc || '') !== (nextDescription || '');
    if (nameChanged || descChanged) {
      try {
        if (nameChanged) {
          await pool.query(
            `UPDATE collections
             SET item_name = $1
             WHERE LOWER(TRIM(COALESCE(item_name, ''))) = LOWER(TRIM($2))`,
            [nextItemName, oldName]
          );
          await pool.query(
            `UPDATE collections
             SET service_type = $1
             WHERE LOWER(TRIM(COALESCE(service_type, ''))) = LOWER(TRIM($2))`,
            [nextItemName, oldName]
          );
        }

        const colRows = await pool.query(
          `SELECT id, items FROM collections WHERE items IS NOT NULL AND CAST(items AS TEXT) ILIKE $1`,
          [`%${oldName}%`]
        );
        for (const colRow of colRows.rows) {
          let parsed = colRow.items;
          if (typeof parsed === 'string') {
            try { parsed = JSON.parse(parsed); } catch { parsed = []; }
          }
          if (!Array.isArray(parsed)) continue;
          let changed = false;
          const nextItems = parsed.map((it) => {
            if (!it || typeof it !== 'object') return it;
            const itItem = String(it.item || it.item_name || '').trim();
            const itDesc = String(it.description || '').trim();
            const matchesName = itItem.toLowerCase() === oldName.toLowerCase();
            const matchesDesc = !oldDesc || !itDesc || itDesc.toLowerCase() === oldDesc.toLowerCase();
            if (matchesName && matchesDesc) {
              changed = true;
              const updatedItem = { ...it };
              if (updatedItem.item !== undefined) updatedItem.item = nextItemName;
              if (updatedItem.item_name !== undefined) updatedItem.item_name = nextItemName;
              if (updatedItem.item === undefined && updatedItem.item_name === undefined) {
                updatedItem.item = nextItemName;
              }
              if (descChanged) {
                updatedItem.description = nextDescription || '';
              }
              return updatedItem;
            }
            return it;
          });
          if (changed) {
            await pool.query(
              'UPDATE collections SET items = $1::jsonb WHERE id = $2',
              [JSON.stringify(nextItems), colRow.id]
            );
          }
        }
      } catch (syncErr) {
        console.warn('Non-blocking: could not sync catalog rename to collections:', syncErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      data: updatedRow,
      message: 'Catalog item updated'
    });
  } catch (error) {
    console.error('Error updating catalog item:', error);
    return res.status(500).json({
      success: false,
      error: { message: 'Failed to update catalog item' }
    });
  }
}

/**
 * @desc Delete merchandise catalog item
 * @route DELETE /api/collections/catalog/:id
 * @access Private (Admin)
 */
export async function deleteMerchandiseCatalogItem(req, res) {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM merchandise_catalog WHERE id = $1 RETURNING id', [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: { message: 'Catalog item not found' }
      });
    }
    return res.status(200).json({
      success: true,
      message: 'Catalog item deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting catalog item:', error);
    return res.status(500).json({
      success: false,
      error: { message: 'Failed to delete catalog item' }
    });
  }
}

/**
 * @desc Bulk import or replace merchandise catalog items from Excel
 * @route POST /api/collections/catalog/bulk-import
 * @access Private (Admin)
 */
export async function bulkImportMerchandiseCatalog(req, res) {
  const client = await pool.connect();
  try {
    const { items, mode, effective_date } = req.body; // mode: 'append' | 'replace'
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: 'No items provided for import' }
      });
    }

    await client.query('BEGIN');

    if (mode === 'replace') {
      await client.query('TRUNCATE TABLE merchandise_catalog');
    }

    let inserted = 0;
    for (const it of items) {
      const name = String(it.item_name || it.item || '').trim();
      if (!name) continue;

      const desc = it.description !== undefined ? String(it.description || '').trim() : null;
      const size = it.size !== undefined ? String(it.size || '').trim() : null;
      const cp = parseFloat(it.cost_price || it.cost || 0) || 0;
      const sp = parseFloat(it.selling_price || it.price || 0) || 0;
      const cp2025 = parseFloat(it.cost_price_2025 || 0) || 0;
      const sp2025 = parseFloat(it.selling_price_2025 || 0) || 0;
      const category = it.category || 'Merchandise';
      const effDate = it.effective_date || effective_date || 'As of October 15, 2026';

      await client.query(
        `INSERT INTO merchandise_catalog (
          item_name, description, size, cost_price, selling_price,
          cost_price_2025, selling_price_2025, category, effective_date, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP)`,
        [name, desc, size, cp, sp, cp2025, sp2025, category, effDate]
      );
      inserted++;
    }

    await client.query('COMMIT');

    return res.status(200).json({
      success: true,
      message: `Successfully imported ${inserted} merchandise items into catalog`,
      count: inserted
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error bulk importing merchandise catalog:', error);
    return res.status(500).json({
      success: false,
      error: { message: error.message || 'Failed to bulk import merchandise catalog' }
    });
  } finally {
    client.release();
  }
}

/**
 * @desc Update physical stock count for a merchandise catalog item
 * @route PATCH /api/collections/catalog/:id/stock
 * @access Private (Admin, Staff)
 */
export async function updateMerchandiseStockCount(req, res) {
  try {
    await ensureStockQuantityColumn();
    const { id } = req.params;
    const rawQty = req.body?.stock_quantity;
    const parsedQty = parseInt(String(rawQty ?? '0'), 10);
    if (Number.isNaN(parsedQty) || parsedQty < 0) {
      return res.status(400).json({
        success: false,
        error: { message: 'Stock quantity must be a non-negative whole number.' }
      });
    }

    const result = await pool.query(
      `UPDATE merchandise_catalog
       SET stock_quantity = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING *`,
      [parsedQty, id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: { message: 'Catalog item not found' }
      });
    }

    return res.status(200).json({
      success: true,
      data: result.rows[0],
      message: 'Physical stock count updated'
    });
  } catch (error) {
    console.error('Error updating merchandise stock count:', error);
    return res.status(500).json({
      success: false,
      error: { message: 'Failed to update physical stock count' }
    });
  }
}

/**
 * @desc Get monthly physical count roll-forward records for a year (and prior year)
 * @route GET /api/collections/catalog/monthly-counts
 * @access Private (Admin, Staff)
 */
export async function getMerchandiseMonthlyCounts(req, res) {
  try {
    await ensureStockQuantityColumn();
    const targetYear = parseInt(String(req.query.year || new Date().getFullYear()), 10) || new Date().getFullYear();
    const result = await pool.query(
      `SELECT catalog_id, year, month, stock_in, stock_in_date, ending_override, end_count_date, end_count_by, end_count_by_role, is_closed, updated_at
       FROM merchandise_monthly_counts
       WHERE year IN ($1, $2)
       ORDER BY year ASC, month ASC`,
      [targetYear - 1, targetYear]
    );
    return res.status(200).json({
      success: true,
      data: result.rows
    });
  } catch (error) {
    console.error('Error fetching merchandise monthly counts:', error);
    return res.status(500).json({
      success: false,
      error: { message: 'Failed to fetch monthly inventory counts' }
    });
  }
}

/**
 * @desc Upsert monthly stock_in / end-of-month physical count override
 * @route PUT /api/collections/catalog/:id/monthly-count
 * @access Private (Admin, Staff)
 */
export async function upsertMerchandiseMonthlyCount(req, res) {
  try {
    await ensureStockQuantityColumn();
    const { id } = req.params;
    const year = parseInt(String(req.body?.year ?? ''), 10);
    const month = parseInt(String(req.body?.month ?? ''), 10);

    if (Number.isNaN(year) || year < 2000 || year > 2100 || Number.isNaN(month) || month < 0 || month > 11) {
      return res.status(400).json({
        success: false,
        error: { message: 'Valid year and month (0-11) are required.' }
      });
    }

    const stockInRaw = req.body?.stock_in;
    const hasStockIn = stockInRaw !== undefined;
    const stockInVal = hasStockIn ? Math.max(0, parseInt(String(stockInRaw || '0'), 10) || 0) : null;

    const hasEndingOverride = req.body?.ending_override !== undefined;
    const endingOverrideVal =
      !hasEndingOverride || req.body.ending_override === null || req.body.ending_override === ''
        ? null
        : Math.max(0, parseInt(String(req.body.ending_override), 10) || 0);

    const existingRes = await pool.query(
      `SELECT stock_in, stock_in_date, ending_override, end_count_date, end_count_by, end_count_by_role FROM merchandise_monthly_counts
       WHERE catalog_id = $1 AND year = $2 AND month = $3`,
      [String(id), year, month]
    );

    const profileName = req.user?.profile
      ? `${req.user.profile.first_name || ''} ${req.user.profile.last_name || ''}`.trim()
      : '';
    const actorName = profileName || req.user?.username || 'Staff';
    const actorRole = req.user?.role || 'staff';

    const finalStockIn = hasStockIn ? stockInVal : (existingRes.rows[0]?.stock_in ?? 0);
    const finalStockInDate = req.body?.stock_in_date !== undefined
      ? (req.body.stock_in_date || null)
      : (hasStockIn && stockInVal > 0 ? new Date().toISOString().slice(0, 10) : (existingRes.rows[0]?.stock_in_date ?? null));
    const finalEndingOverride = hasEndingOverride ? endingOverrideVal : (existingRes.rows[0]?.ending_override ?? null);
    const endingChanged =
      hasEndingOverride && endingOverrideVal !== (existingRes.rows[0]?.ending_override ?? null);
    const finalEndCountDate = req.body?.end_count_date !== undefined
      ? (req.body.end_count_date || null)
      : (endingChanged && endingOverrideVal !== null
          ? new Date().toISOString().slice(0, 10)
          : (existingRes.rows[0]?.end_count_date ?? null));
    const finalEndCountBy = endingChanged && endingOverrideVal !== null
      ? actorName
      : (existingRes.rows[0]?.end_count_by ?? null);
    const finalEndCountByRole = endingChanged && endingOverrideVal !== null
      ? actorRole
      : (existingRes.rows[0]?.end_count_by_role ?? null);

    const result = await pool.query(
      `INSERT INTO merchandise_monthly_counts (catalog_id, year, month, stock_in, stock_in_date, ending_override, end_count_date, end_count_by, end_count_by_role, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP)
       ON CONFLICT (catalog_id, year, month)
       DO UPDATE SET
         stock_in = EXCLUDED.stock_in,
         stock_in_date = COALESCE(EXCLUDED.stock_in_date, merchandise_monthly_counts.stock_in_date),
         ending_override = EXCLUDED.ending_override,
         end_count_date = COALESCE(EXCLUDED.end_count_date, merchandise_monthly_counts.end_count_date),
         end_count_by = COALESCE(EXCLUDED.end_count_by, merchandise_monthly_counts.end_count_by),
         end_count_by_role = COALESCE(EXCLUDED.end_count_by_role, merchandise_monthly_counts.end_count_by_role),
         updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [String(id), year, month, finalStockIn, finalStockInDate, finalEndingOverride, finalEndCountDate, finalEndCountBy, finalEndCountByRole]
    );

    return res.status(200).json({
      success: true,
      data: result.rows[0],
      message: 'Monthly physical count updated'
    });
  } catch (error) {
    console.error('Error updating merchandise monthly count:', error);
    return res.status(500).json({
      success: false,
      error: { message: 'Failed to update monthly physical count' }
    });
  }
}

/**
 * @desc Save / lock (or unlock) a full month's physical count snapshot
 * @route POST /api/collections/catalog/monthly-counts/save
 * @access Private (Admin, Staff)
 */
export async function saveMerchandiseMonthlySnapshot(req, res) {
  const client = await pool.connect();
  try {
    await ensureStockQuantityColumn();
    const year = parseInt(String(req.body?.year ?? ''), 10);
    const month = parseInt(String(req.body?.month ?? ''), 10);
    const unlock = Boolean(req.body?.unlock);
    const items = Array.isArray(req.body?.items) ? req.body.items : [];

    if (Number.isNaN(year) || year < 2000 || year > 2100 || Number.isNaN(month) || month < 0 || month > 11) {
      return res.status(400).json({
        success: false,
        error: { message: 'Valid year and month (0-11) are required.' }
      });
    }

    await client.query('BEGIN');

    if (unlock) {
      await client.query(
        `UPDATE merchandise_monthly_counts
         SET is_closed = false, updated_at = CURRENT_TIMESTAMP
         WHERE year = $1 AND month = $2`,
        [year, month]
      );
      await client.query('COMMIT');
      return res.status(200).json({
        success: true,
        message: 'Month unlocked for editing'
      });
    }

    const savedRows = [];
    const profileName = req.user?.profile
      ? `${req.user.profile.first_name || ''} ${req.user.profile.last_name || ''}`.trim()
      : '';
    const actorName = profileName || req.user?.username || 'Staff';
    const actorRole = req.user?.role || 'staff';
    for (const item of items) {
      const catalogId = String(item?.catalog_id ?? '').trim();
      if (!catalogId) continue;
      const stockIn = Math.max(0, parseInt(String(item?.stock_in ?? '0'), 10) || 0);
      const endingCount = Math.max(0, parseInt(String(item?.ending_count ?? '0'), 10) || 0);
      const stockInDate = item?.stock_in_date || null;
      const endCountEdited = Boolean(item?.end_count_edited);
      const endCountDate = item?.end_count_date || null;
      const endCountBy = endCountEdited ? actorName : null;
      const endCountByRole = endCountEdited ? actorRole : null;
      const r = await client.query(
        `INSERT INTO merchandise_monthly_counts (catalog_id, year, month, stock_in, stock_in_date, ending_override, end_count_date, end_count_by, end_count_by_role, is_closed, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, CURRENT_TIMESTAMP)
         ON CONFLICT (catalog_id, year, month)
         DO UPDATE SET
           stock_in = EXCLUDED.stock_in,
           stock_in_date = COALESCE(EXCLUDED.stock_in_date, merchandise_monthly_counts.stock_in_date),
           ending_override = EXCLUDED.ending_override,
           end_count_date = COALESCE(EXCLUDED.end_count_date, merchandise_monthly_counts.end_count_date),
           end_count_by = COALESCE(EXCLUDED.end_count_by, merchandise_monthly_counts.end_count_by),
           end_count_by_role = COALESCE(EXCLUDED.end_count_by_role, merchandise_monthly_counts.end_count_by_role),
           is_closed = true,
           updated_at = CURRENT_TIMESTAMP
         RETURNING catalog_id, year, month, stock_in, stock_in_date, ending_override, end_count_date, end_count_by, end_count_by_role, is_closed`,
        [catalogId, year, month, stockIn, stockInDate, endingCount, endCountDate, endCountBy, endCountByRole]
      );
      if (r.rows[0]) savedRows.push(r.rows[0]);
    }

    await client.query('COMMIT');
    return res.status(200).json({
      success: true,
      data: savedRows,
      message: `Saved physical count snapshot for ${savedRows.length} items`
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error saving merchandise monthly snapshot:', error);
    return res.status(500).json({
      success: false,
      error: { message: 'Failed to save monthly physical count snapshot' }
    });
  } finally {
    client.release();
  }
}

async function syncMonthlyStockInFromLedger(catalogId, year, month) {
  const sumRes = await pool.query(
    `SELECT COALESCE(SUM(quantity), 0)::int AS total_qty, MAX(stock_date) AS latest_date
     FROM merchandise_stock_ins
     WHERE catalog_id = $1
       AND EXTRACT(YEAR FROM stock_date)::int = $2
       AND (EXTRACT(MONTH FROM stock_date)::int - 1) = $3`,
    [String(catalogId), year, month]
  );
  const totalQty = sumRes.rows[0]?.total_qty || 0;
  const latestDate = sumRes.rows[0]?.latest_date || null;

  await pool.query(
    `INSERT INTO merchandise_monthly_counts (catalog_id, year, month, stock_in, stock_in_date, updated_at)
     VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
     ON CONFLICT (catalog_id, year, month)
     DO UPDATE SET
       stock_in = EXCLUDED.stock_in,
       stock_in_date = EXCLUDED.stock_in_date,
       updated_at = CURRENT_TIMESTAMP`,
    [String(catalogId), year, month, totalQty, latestDate]
  );
}

/**
 * @desc List recorded stock-in entries for a year
 * @route GET /api/collections/catalog/stock-ins
 */
export async function getMerchandiseStockIns(req, res) {
  try {
    await ensureStockQuantityColumn();
    const targetYear = parseInt(String(req.query.year || new Date().getFullYear()), 10) || new Date().getFullYear();
    const result = await pool.query(
      `SELECT si.id, si.catalog_id, si.stock_date, si.quantity, si.remarks, si.created_by, si.created_by_role, si.created_at,
              mc.item_name, mc.description, mc.size
       FROM merchandise_stock_ins si
       LEFT JOIN merchandise_catalog mc ON mc.id::text = si.catalog_id
       WHERE EXTRACT(YEAR FROM si.stock_date)::int IN ($1, $2)
       ORDER BY si.stock_date DESC, si.id DESC`,
      [targetYear - 1, targetYear]
    );
    return res.status(200).json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Error fetching merchandise stock-ins:', error);
    return res.status(500).json({ success: false, error: { message: 'Failed to load stock-in history' } });
  }
}

/**
 * @desc Record a dated merchandise stock-in entry and update monthly Stock In total
 * @route POST /api/collections/catalog/stock-ins
 */
export async function createMerchandiseStockIn(req, res) {
  try {
    await ensureStockQuantityColumn();
    const catalogId = String(req.body?.catalog_id ?? '').trim();
    const stockDate = String(req.body?.stock_date || '').trim();
    const quantity = parseInt(String(req.body?.quantity ?? '0'), 10);
    const remarks = String(req.body?.remarks || '').trim() || null;
    const profileName = req.user?.profile
      ? `${req.user.profile.first_name || ''} ${req.user.profile.last_name || ''}`.trim()
      : '';
    const createdBy = profileName || req.user?.username || 'Staff';
    const createdByRole = req.user?.role || 'staff';

    if (!catalogId) {
      return res.status(400).json({ success: false, error: { message: 'Merchandise item is required.' } });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(stockDate)) {
      return res.status(400).json({ success: false, error: { message: 'Valid stock-in date (YYYY-MM-DD) is required.' } });
    }
    if (!Number.isFinite(quantity) || quantity < 1) {
      return res.status(400).json({ success: false, error: { message: 'Stock-in quantity must be at least 1.' } });
    }

    const insertRes = await pool.query(
      `INSERT INTO merchandise_stock_ins (catalog_id, stock_date, quantity, remarks, created_by, created_by_role)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [catalogId, stockDate, quantity, remarks, createdBy, createdByRole]
    );

    const [yStr, mStr] = stockDate.split('-');
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10) - 1;
    await syncMonthlyStockInFromLedger(catalogId, year, month);

    return res.status(201).json({
      success: true,
      data: insertRes.rows[0],
      message: 'Stock-in entry recorded.'
    });
  } catch (error) {
    console.error('Error recording merchandise stock-in:', error);
    return res.status(500).json({ success: false, error: { message: 'Failed to record stock-in entry' } });
  }
}

/**
 * @desc Delete a stock-in entry and recalculate monthly Stock In total
 * @route DELETE /api/collections/catalog/stock-ins/:id
 */
export async function deleteMerchandiseStockIn(req, res) {
  try {
    await ensureStockQuantityColumn();
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ success: false, error: { message: 'Invalid stock-in ID.' } });
    }

    const existingRes = await pool.query('SELECT catalog_id, stock_date FROM merchandise_stock_ins WHERE id = $1', [id]);
    if (existingRes.rowCount === 0) {
      return res.status(404).json({ success: false, error: { message: 'Stock-in entry not found.' } });
    }
    const { catalog_id: catalogId, stock_date: stockDate } = existingRes.rows[0];

    await pool.query('DELETE FROM merchandise_stock_ins WHERE id = $1', [id]);

    const d = new Date(stockDate);
    if (!isNaN(d.getTime())) {
      await syncMonthlyStockInFromLedger(catalogId, d.getFullYear(), d.getMonth());
    }

    return res.status(200).json({ success: true, message: 'Stock-in entry deleted.' });
  } catch (error) {
    console.error('Error deleting merchandise stock-in:', error);
    return res.status(500).json({ success: false, error: { message: 'Failed to delete stock-in entry' } });
  }
}

