import pool from '../config/db.js';

/**
 * Audited Opening Balances as of January 01, 2026 (and Jan 01, 2025)
 * Shared single source of truth for General Ledger, Trial Balance, and Balance Sheet.
 */
export const OPENING_BASELINE = {
  cash_in_vault: { label: 'Cash in Vault', type: 'Asset', normal: 'debit', cur: 323314.63, prev: 323314.63 },
  cib_bdo: { label: 'Cash in Bank - BDO', type: 'Asset', normal: 'debit', cur: 2031307.38, prev: 2031307.38 },
  cib_metrobank: { label: 'Cash in Bank - MBTC', type: 'Asset', normal: 'debit', cur: 632451.36, prev: 632451.36 },
  victo: { label: 'Cash in Coop Federation - Victo', type: 'Asset', normal: 'debit', cur: 43287.77, prev: 43287.77 },
  climbs_federation: { label: 'Cash in Coop Federation - CLIMBS', type: 'Asset', normal: 'debit', cur: 105076.43, prev: 105076.43 },
  other_funds: { label: 'Cash in Reserve Funds', type: 'Asset', normal: 'debit', cur: 0.00, prev: 0.00 },
  nafe: { label: 'Cash in Coop Federation - NAFE', type: 'Asset', normal: 'debit', cur: 10000.00, prev: 10000.00 },
  rf_stl: { label: 'Revolving Fund - STL', type: 'Asset', normal: 'debit', cur: 43900.00, prev: 43900.00 },
  rf_haw: { label: 'Revolving Fund - HAW', type: 'Asset', normal: 'debit', cur: 56100.00, prev: 56100.00 },
  rf_operation: { label: 'Revolving Fund - Operation', type: 'Asset', normal: 'debit', cur: 100000.00, prev: 100000.00 },
  rf_rice: { label: 'Revolving Fund - Rice', type: 'Asset', normal: 'debit', cur: 50000.00, prev: 50000.00 },
  petty_cash: { label: 'Petty Cash Fund', type: 'Asset', normal: 'debit', cur: 3000.00, prev: 3000.00 },
  reg_loans: { label: 'Loans Receivable - Regular', type: 'Asset', normal: 'debit', cur: 3021041.35, prev: 2723224.50 },
  cash_express: { label: 'Loans Receivable - Cash Express', type: 'Asset', normal: 'debit', cur: 61088.93, prev: 57250.00 },
  special_loans: { label: 'Loans Receivable - Special Occasion', type: 'Asset', normal: 'debit', cur: 126799.00, prev: 119046.00 },
  emergency_loans: { label: 'Loans Receivable - Emergency', type: 'Asset', normal: 'debit', cur: 32500.00, prev: 83750.00 },
  calamity_loans: { label: 'Loans Receivable - Calamity', type: 'Asset', normal: 'debit', cur: 650625.03, prev: 0.00 },
  unearned_interest: { label: 'Unearned Interest & Discounts', type: 'Asset', normal: 'debit', cur: 0.00, prev: -172315.00 },
  ar_insurance: { label: 'Accounts Receivable - Insurance', type: 'Asset', normal: 'debit', cur: 3300.00, prev: 0.00 },
  ar_uc: { label: 'Accounts Receivable - UC', type: 'Asset', normal: 'debit', cur: 0.00, prev: 134781.00 },
  rec_members: { label: 'Accounts Receivable - Members', type: 'Asset', normal: 'debit', cur: 12124.50, prev: 0.00 },
  inv_type_c: { label: 'Merchandise Inventory - Type C', type: 'Asset', normal: 'debit', cur: 805739.00, prev: 805739.00 },
  inv_rice: { label: 'Merchandise Inventory - Rice', type: 'Asset', normal: 'debit', cur: 27735.50, prev: 27735.50 },
  inv_pe: { label: 'Merchandise Inventory - PE Uniform', type: 'Asset', normal: 'debit', cur: 58762.60, prev: 58762.60 },
  inv_pe_tshirt: { label: 'Merchandise Inventory - PE T-Shirt', type: 'Asset', normal: 'debit', cur: 0.00, prev: 0.00 },
  inv_pe_shorts: { label: 'Merchandise Inventory - PE Shorts', type: 'Asset', normal: 'debit', cur: 0.00, prev: 0.00 },
  inv_pe_pants: { label: 'Merchandise Inventory - PE Jogging Pants', type: 'Asset', normal: 'debit', cur: 0.00, prev: 0.00 },
  inv_ppe: { label: 'Merchandise Inventory - PPE', type: 'Asset', normal: 'debit', cur: 109590.36, prev: 109590.36 },
  inv_accessories: { label: 'Merchandise Inventory - Accessories', type: 'Asset', normal: 'debit', cur: 53305.30, prev: 53305.30 },
  inv_soap: { label: 'Merchandise Inventory - Laundry Soap', type: 'Asset', normal: 'debit', cur: 2700.00, prev: 2700.00 },
  inv_type_ab: { label: 'Merchandise Inventory - Type A&B', type: 'Asset', normal: 'debit', cur: 2750.00, prev: 2750.00 },
  inv_rotc: { label: 'Merchandise Inventory - ROTC Manual', type: 'Asset', normal: 'debit', cur: 60880.00, prev: 60880.00 },
  inv_gala: { label: 'Merchandise Inventory - GALA', type: 'Asset', normal: 'debit', cur: 90920.00, prev: 90920.00 },
  inv_hardbound: { label: 'Merchandise Inventory - Hardbound', type: 'Asset', normal: 'debit', cur: 1750.00, prev: 1750.00 },
  inv_plotting: { label: 'Merchandise Inventory - Plotting Sheet', type: 'Asset', normal: 'debit', cur: 5500.00, prev: 5500.00 },
  inv_bsname: { label: 'Merchandise Inventory - BSNAME', type: 'Asset', normal: 'debit', cur: 133300.00, prev: 133300.00 },
  unused_supplies: { label: 'Unused Office Supplies', type: 'Asset', normal: 'debit', cur: 20754.84, prev: 27500.00 },
  prepaid_expenses: { label: 'Prepaid Expenses', type: 'Asset', normal: 'debit', cur: 0.00, prev: 437933.40 },
  office_equipment: { label: 'Office Equipment', type: 'Asset', normal: 'debit', cur: 61669.60, prev: 42979.00 },
  depr_office_equipment: { label: 'Accumulated Depreciation - Office Equipment', type: 'Asset', normal: 'debit', cur: -28230.40, prev: -1797.00 },
  furnitures_fixtures: { label: 'Furnitures & Fixtures', type: 'Asset', normal: 'debit', cur: 326177.20, prev: 52744.00 },
  depr_furnitures_fixtures: { label: 'Accumulated Depreciation - Furnitures & Fixtures', type: 'Asset', normal: 'debit', cur: -56574.13, prev: -18261.04 },
  deposit_container: { label: 'Returnable Container Deposit', type: 'Asset', normal: 'debit', cur: 7500.00, prev: 0.00 },
  ap_trade: { label: 'Accounts Payable - Trade', type: 'Liabilities', normal: 'credit', cur: 291050.00, prev: 0.00 },
  ap_others: { label: 'Accounts Payable - Others', type: 'Liabilities', normal: 'credit', cur: 39965.00, prev: 0.00 },
  loans_payable: { label: 'Loans Payable', type: 'Liabilities', normal: 'credit', cur: 1860000.00, prev: 0.00 },
  accrued_expenses: { label: 'Accrued Expenses', type: 'Liabilities', normal: 'credit', cur: 1780.00, prev: 0.00 },
  due_cetf_apex: { label: 'Due to CETF - Apex Organization', type: 'Liabilities', normal: 'credit', cur: 67002.34, prev: 67002.34 },
  clpp_premium: { label: 'CLPP Premium Payable', type: 'Liabilities', normal: 'credit', cur: 581.40, prev: 0.00 },
  insurance_payable: { label: 'Insurance Payable', type: 'Liabilities', normal: 'credit', cur: 2423.35, prev: 0.00 },
  other_payables: { label: 'Other Payables', type: 'Liabilities', normal: 'credit', cur: 0.00, prev: 991.40 },
  dividend_payable: { label: 'Interest & Patronage Refund Payable', type: 'Liabilities', normal: 'credit', cur: 0.00, prev: 289790.90 },
  other_noncurrent_liabs: { label: 'Other Non-Current Liabilities', type: 'Liabilities', normal: 'credit', cur: 0.00, prev: 188225.63 },
  common_shares: { label: 'Common Shares - Subscribed & Paid-Up', type: 'Equity', normal: 'credit', cur: 5676500.19, prev: 3247030.24 },
  undivided_surplus: { label: 'Undivided Net Surplus', type: 'Equity', normal: 'credit', cur: 1040024.48, prev: 14570.15 },
  donations_grants: { label: 'Donations & Grants', type: 'Equity', normal: 'credit', cur: 4303.00, prev: 0.00 },
  reserve_fund: { label: 'Reserve Fund', type: 'Equity', normal: 'credit', cur: 206717.21, prev: 206717.21 },
  cetf_fund: { label: 'Education & Training Fund (CETF)', type: 'Equity', normal: 'credit', cur: 67002.34, prev: 67002.34 },
  optional_fund: { label: 'Optional Fund', type: 'Equity', normal: 'credit', cur: 86764.23, prev: 86764.23 },
  community_dev_fund: { label: 'Community Development Fund', type: 'Equity', normal: 'credit', cur: 44736.51, prev: 44736.51 },
};

export async function ensureManualJournalTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS manual_journal_entries (
      id SERIAL PRIMARY KEY,
      jev_no VARCHAR(64) NOT NULL,
      entry_date DATE NOT NULL,
      description TEXT DEFAULT '',
      created_by VARCHAR(150) DEFAULT 'Admin',
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS manual_journal_lines (
      id SERIAL PRIMARY KEY,
      entry_id INTEGER NOT NULL REFERENCES manual_journal_entries(id) ON DELETE CASCADE,
      account_name VARCHAR(255) NOT NULL,
      account_type VARCHAR(64) NOT NULL DEFAULT 'Expense',
      debit NUMERIC(15, 2) NOT NULL DEFAULT 0,
      credit NUMERIC(15, 2) NOT NULL DEFAULT 0
    );
  `);
}

export async function ensureImportedOpeningBalancesTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS imported_opening_balances (
      id SERIAL PRIMARY KEY,
      target_year INTEGER NOT NULL,
      source_label VARCHAR(255) DEFAULT 'Imported Trial Balance',
      account_code VARCHAR(64) DEFAULT '',
      account_name VARCHAR(255) NOT NULL,
      account_type VARCHAR(64) NOT NULL DEFAULT 'Asset',
      normal_balance VARCHAR(16) NOT NULL DEFAULT 'debit',
      opening_balance NUMERIC(15, 2) NOT NULL DEFAULT 0,
      created_by VARCHAR(150) DEFAULT 'Admin',
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

export async function ensureOpeningBalanceOverridesTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS account_opening_overrides (
      id SERIAL PRIMARY KEY,
      target_year INTEGER NOT NULL,
      account_name VARCHAR(255) NOT NULL,
      account_key VARCHAR(255) NOT NULL,
      account_type VARCHAR(64) DEFAULT 'Asset',
      normal_balance VARCHAR(16) NOT NULL DEFAULT 'debit',
      opening_balance NUMERIC(15, 2) NOT NULL DEFAULT 0,
      updated_by VARCHAR(150) DEFAULT 'Admin',
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (target_year, account_key)
    );
  `);
}

export function canonicalGlAccountKey(raw) {
  let s = String(raw || '').trim().toLowerCase();
  s = s.replace(/\s*&\s*/g, ' and ');
  s = s.replace(/^cib\s*[-–—]?\s*bdo\b/, 'cash in bank bdo');
  s = s.replace(/^cib\s*[-–—]?\s*mbtc\b/, 'cash in bank mbtc');
  s = s.replace(/^cib\s*[-–—]?\s*metro\s*bank\b/, 'cash in bank mbtc');
  s = s.replace(/\ba\s*\/\s*r\b/g, 'account receivable');
  s = s.replace(/\ba\s*\/\s*p\b/g, 'account payable');
  s = s.replace(/\baccum\.?\s*depr\.?\b/g, 'accumulated depreciation');
  s = s.replace(/\bcash\s+in\s+(?:coop(?:erative)?\s+)?federation\b/g, 'cash in coop federation');
  s = s.replace(/\bpag\s*[-–—]?\s*ibig\b/g, 'pagibig');
  s = s.replace(/\baccounts\b/g, 'account');
  s = s.replace(/\bloans\b/g, 'loan');
  s = s.replace(/\bfurnitures\b/g, 'furniture');
  s = s.replace(/\bfixtures\b/g, 'fixture');
  s = s.replace(/\bfixture\s+and\s+furniture\b/g, 'furniture and fixture');
  s = s.replace(/\bdeposit\s+on\s+returnable\s+containers?\b/g, 'returnable container deposit');
  s = s.replace(/\bequipments\b/g, 'equipment');
  s = s.replace(/\bemployees\b/g, 'employee');
  s = s.replace(/\bsupplies\b/g, 'supply');
  s = s.replace(/\brepairs\b/g, 'repair');
  s = s.replace(/\bmeetings\b/g, 'meeting');
  s = s.replace(/\bseminars\b/g, 'seminar');
  s = s.replace(/\btrainings\b/g, 'training');
  s = s.replace(/\bsalaries\b/g, 'salary');
  s = s.replace(/\bexpenses\b/g, 'expense');
  s = s.replace(/\bfees\b/g, 'fee');
  s = s.replace(/\bcommon\s+shares?\s*[-–—]?\s*subscribed\s*(?:&|and)\s*paid\s*[-–—]?\s*up\b/g, 'common share');
  s = s.replace(/\bshares\b/g, 'share');
  return s.replace(/[^a-z0-9]+/g, ' ').trim();
}

export async function upsertAccountOpeningOverride({
  targetYear,
  accountName,
  accountType,
  normalBalance,
  openingBalance,
  updatedBy = 'Admin',
}) {
  await ensureOpeningBalanceOverridesTable();
  const trimmedName = String(accountName || '').trim();
  const accountKey = canonicalGlAccountKey(trimmedName) || trimmedName.toLowerCase();
  const normal = String(normalBalance || '').toLowerCase() === 'credit' ? 'credit' : 'debit';
  const val = Math.round((Number(openingBalance) || 0) * 100) / 100;

  const result = await pool.query(
    `INSERT INTO account_opening_overrides (
      target_year, account_name, account_key, account_type, normal_balance, opening_balance, updated_by, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
    ON CONFLICT (target_year, account_key)
    DO UPDATE SET
      account_name = EXCLUDED.account_name,
      account_type = COALESCE(EXCLUDED.account_type, account_opening_overrides.account_type),
      normal_balance = EXCLUDED.normal_balance,
      opening_balance = EXCLUDED.opening_balance,
      updated_by = EXCLUDED.updated_by,
      updated_at = CURRENT_TIMESTAMP
    RETURNING *`,
    [targetYear, trimmedName, accountKey, accountType || null, normal, val, updatedBy]
  );
  return result.rows[0];
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Infer standard Account Type & Normal Balance from Chart of Accounts or account name.
 */
export function inferAccountClassification(accountName, coaTypeMap = new Map()) {
  const name = String(accountName || '').trim();
  const lower = name.toLowerCase();
  if (coaTypeMap.has(lower)) {
    const t = coaTypeMap.get(lower);
    const tl = t.toLowerCase();
    if (tl.includes('asset')) return { type: 'Asset', normal: 'debit' };
    if (tl.includes('liab')) return { type: 'Liabilities', normal: 'credit' };
    if (tl.includes('equit')) return { type: 'Equity', normal: 'credit' };
    if (tl.includes('rev') || tl.includes('income')) return { type: 'Revenue', normal: 'credit' };
    return { type: 'Expense', normal: 'debit' };
  }

  if (
    /cash|cib|bank|vault|petty\s*cash|revolving\s*fund|\brf\s*-|receivable|loans?\s*receivable|inventory|equipment|furniture|fixture|prepaid|unused\s*supplies|deposit\s*container|federation|victo/i.test(lower) &&
    !/interest|income|expense|repay/i.test(lower)
  ) {
    return { type: 'Asset', normal: /accumulated\s*depr|unearned/i.test(lower) ? 'credit' : 'debit' };
  }
  if (/payable|accrued|due\s*to|locker\s*deposit|fixed\s*deposit|withholding|sss.*ee|pag-ibig.*ee|philhealth.*ee/i.test(lower)) {
    return { type: 'Liabilities', normal: 'credit' };
  }
  if (/common\s*share|share\s*capital|reserve\s*fund|cetf|optional\s*fund|community\s*dev|undivided\s*surplus|donation|grant/i.test(lower)) {
    return { type: 'Equity', normal: 'credit' };
  }
  if (/interest\s*(income|received)|fines|penalt|service\s*(fee|charge)|membership\s*fee|sales|income|revenue|raffle|withdrawal\s*fee|water\s*vendo|photocopy|2x2|hardbound|gnomonic|locker\s*rent|key\s*duplicate|ctpl/i.test(lower)) {
    return { type: 'Revenue', normal: 'credit' };
  }
  return { type: 'Expense', normal: 'debit' };
}

const normalizeDateStr = (val) => {
  if (!val) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  }
  const d = new Date(val);
  if (isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const resolveBankCashAccount = (voucher) => {
  const text = `${voucher.folder_name || ''} ${voucher.bank_name || ''} ${voucher.particulars || ''}`.toLowerCase();
  if (text.includes('mbtc') || text.includes('metrobank')) return 'Cash in Bank - MBTC';
  if (text.includes('vault') || text.includes('cash on hand')) return 'Cash in Vault';
  return 'Cash in Bank - BDO';
};

const resolveCollectionCashAccount = (col) => {
  const s = `${col.status || ''} ${col.bank_name || ''}`.toLowerCase();
  if (s.includes('mbtc') || s.includes('metrobank')) return 'Cash in Bank - MBTC';
  if (s.includes('bdo')) return 'Cash in Bank - BDO';
  return 'Cash in Vault';
};

/**
 * Build balanced General Journal entries, T-Accounts (General Ledger), and Trial Balance
 * for the requested year (and optional month 1..12).
 */
export async function buildAccountingLedger({ year, month = null, exactMonth = false } = {}) {
  await ensureManualJournalTables();
  const targetYear = Number(year) || new Date().getFullYear();
  const targetMonth = month ? Number(month) : null;

  const [coaRes, cvRes, colRes, rfRes, scRes, manualRes, manualLinesRes, billingSheetRes] = await Promise.all([
    pool.query('SELECT account_type, account_title FROM chart_of_accounts').catch(() => ({ rows: [] })),
    pool.query(`
      SELECT id, voucher_no, voucher_date, payee, particulars, folder_name, details, amount, status
      FROM check_vouchers
      WHERE status != 'cancelled'
      ORDER BY voucher_date ASC, id ASC
    `),
    pool.query(`
      SELECT id, date, or_no, payor_name, tab, items, item_name, service_type, particulars, other_category, remarks, amount,
             loans, loan_account, principal_amount, interest_account, interest_amount, fines_account, fines_amount,
             common_share_amount, membership_fee, billing_amount, particulars_amount, status, bank_name, created_at
      FROM collections
      WHERE COALESCE(status, 'completed') != 'cancelled'
      ORDER BY date ASC, id ASC
    `),
    pool.query(`
      SELECT rfe.id, rfe.entry_date, rfe.voucher_no, rfe.account_name, rfe.particulars, rfe.recipient, rfe.amount,
             rf.fund_name
      FROM revolving_fund_entries rfe
      LEFT JOIN revolving_funds rf ON rf.id = rfe.fund_id
      WHERE COALESCE(rfe.is_cancelled, false) = false
      ORDER BY rfe.entry_date ASC, rfe.id ASC
    `).catch(() => ({ rows: [] })),
    pool.query(`
      SELECT sct.id, sct.member_id, sct.amount, sct.transaction_type, sct.transaction_date, sct.remarks, sct.invoice_no,
             m.first_name, m.middle_name, m.last_name
      FROM share_capital_transactions sct
      LEFT JOIN members m ON m.id = sct.member_id
      WHERE COALESCE(sct.status, 'completed') = 'completed'
        AND sct.collection_id IS NULL
      ORDER BY sct.transaction_date ASC, sct.id ASC
    `).catch(() => ({ rows: [] })),
    pool.query(`
      SELECT id, jev_no, entry_date, description, created_by, created_at
      FROM manual_journal_entries
      ORDER BY entry_date ASC, id ASC
    `),
    pool.query(`
      SELECT id, entry_id, account_name, account_type, debit, credit
      FROM manual_journal_lines
      ORDER BY id ASC
    `),
    pool.query(`SELECT collection_id, header, rows FROM collection_billing_sheets`).catch(() => ({ rows: [] })),
  ]);

  const billingSheetsByColId = new Map();
  for (const bs of (billingSheetRes?.rows || [])) {
    if (bs.collection_id && Array.isArray(bs.rows) && bs.rows.length > 0) {
      billingSheetsByColId.set(String(bs.collection_id), {
        header: bs.header && typeof bs.header === 'object' ? bs.header : {},
        rows: bs.rows,
      });
    }
  }

  const coaTypeMap = new Map();
  const coaTitleByLower = new Map();
  const coaCanonicalMap = new Map();
  const canonicalKey = canonicalGlAccountKey;

  for (const row of coaRes.rows) {
    if (row.account_title && row.account_type) {
      const title = String(row.account_title).trim();
      const lower = title.toLowerCase();
      coaTypeMap.set(lower, String(row.account_type).trim());
      coaTitleByLower.set(lower, title);
      const cKey = canonicalKey(title);
      if (cKey && !coaCanonicalMap.has(cKey)) {
        coaCanonicalMap.set(cKey, title);
      }
    }
  }

  const resolveBookTitle = (candidate) => {
    const lower = String(candidate || '').trim().toLowerCase();
    if (coaTitleByLower.has(lower)) return coaTitleByLower.get(lower);
    const cKey = canonicalKey(candidate);
    if (cKey && coaCanonicalMap.has(cKey)) return coaCanonicalMap.get(cKey);
    return candidate;
  };

  const normalizeGlAccountTitle = (raw) => {
    let trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    // Strip borrower/note suffix after semicolon (e.g. "Cash Express - Loans Receivable; Benigay")
    if (trimmed.includes(';')) {
      trimmed = trimmed.split(';')[0].trim();
    }
    if (!trimmed) return '';
    if (/^(?:cetf(?:\s*subsidy|\s*[-–—]|\s*training|\s*seminar|\s*fund)?|education\s*(?:&|and)?\s*training\s*fund(?:\s*\(cetf\))?)$/i.test(trimmed)) {
      return 'Education & Training Fund (CETF)';
    }
    const lower = trimmed.toLowerCase();
    if (coaTitleByLower.has(lower)) return coaTitleByLower.get(lower);
    const cKey = canonicalKey(trimmed);
    if (cKey && coaCanonicalMap.has(cKey)) return coaCanonicalMap.get(cKey);

    if (/^(cib\s*[-–—]?\s*bdo|cash\s*in\s*bank\s*[-–—]?\s*bdo|bdo)$/i.test(trimmed)) {
      return resolveBookTitle('Cash in Bank - BDO');
    }
    if (/^(cib\s*[-–—]?\s*(mbtc|metro\s*bank)|cash\s*in\s*bank\s*[-–—]?\s*(mbtc|metro\s*bank)|mbtc)$/i.test(trimmed)) {
      return resolveBookTitle('Cash in Bank - MBTC');
    }
    if (/^(cash\s*in\s*vault|cash\s*on\s*hand\s*[-–—]?\s*vault)$/i.test(trimmed)) {
      return resolveBookTitle('Cash in Vault');
    }
    if (/^(common\s*shares?(\s*[-–—]\s*subscribed\s*(?:&|and)\s*paid\s*[-–—]?\s*up)?|share\s*capital(\s*[-–—]?\s*common)?)$/i.test(trimmed)) {
      return resolveBookTitle(
        coaTitleByLower.has('common shares')
          ? 'Common Shares'
          : 'Common Shares - Subscribed & Paid-Up'
      );
    }
    if (/^a\s*\/\s*r\s*[-–—]?\s*insurance$/i.test(trimmed)) {
      return resolveBookTitle('Accounts Receivable - Insurance');
    }
    if (/^accum\.?\s*depr\.?\s*[-–—]?\s*furniture/i.test(trimmed)) {
      return resolveBookTitle('Accumulated Depreciation - Furnitures & Fixtures');
    }
    if (/^accum\.?\s*depr\.?\s*[-–—]?\s*office\s*equipment/i.test(trimmed)) {
      return resolveBookTitle('Accumulated Depreciation - Office Equipment');
    }
    if (/^(loans?\s*receivable\s*[-–—]?\s*)?calamity(\s*loans?)?(\s*[-–—]\s*loans?\s*receivable)?$/i.test(trimmed)) {
      return resolveBookTitle('Loans Receivable - Calamity');
    }
    if (/^(loans?\s*receivable\s*[-–—]?\s*)?cash\s*express(\s*[-–—]?\s*(current|loans?\s*receivable))?$/i.test(trimmed)) {
      return resolveBookTitle('Loans Receivable - Cash Express');
    }
    if (/^(loans?\s*receivable\s*[-–—]?\s*)?(cash\s*)?emergency(\s*loans?)?(\s*[-–—]\s*loans?\s*receivable)?$/i.test(trimmed)) {
      return resolveBookTitle('Loans Receivable - Emergency');
    }
    if (/^(loans?\s*receivable\s*[-–—]?\s*)?special(\s*occasion)?(\s*loans?)?(\s*[-–—]\s*loans?\s*receivable)?$/i.test(trimmed)) {
      return resolveBookTitle('Loans Receivable - Special Occasion');
    }
    if (/^(loans?\s*receivable\s*[-–—]?\s*)?(regular|salary|project)(\s*loans?)?(\s*[-–—]\s*loans?\s*receivable)?$/i.test(trimmed)) {
      return resolveBookTitle('Loans Receivable - Regular');
    }
    if (/^(merchandise\s*sales|sales)$/i.test(trimmed)) {
      return resolveBookTitle(coaTitleByLower.has('merchandise sales') ? 'Merchandise Sales' : coaTitleByLower.has('sales') ? 'Sales' : 'Merchandise Sales');
    }
    if (/^(service\s*(income|fee|revenue)|photocopy|printing|hardbound|gnomonic|scoresheet|gcash|2x2|locker\s*rent)/i.test(trimmed)) {
      return resolveBookTitle(coaTitleByLower.has('service income') ? 'Service Income' : coaTitleByLower.has('service fee') ? 'Service Fee' : 'Service Income');
    }
    return trimmed;
  };

  const journalEntries = [];
  const matchesPeriod = (dateStr) => {
    if (!dateStr) return false;
    const y = Number(dateStr.slice(0, 4));
    if (y !== targetYear) return false;
    if (targetMonth) {
      const m = Number(dateStr.slice(5, 7));
      if (exactMonth) {
        if (m !== targetMonth) return false; // Exact month only
      } else {
        if (m > targetMonth) return false; // YTD up to targetMonth
      }
    }
    return true;
  };

  const pushBalancedEntry = (entry) => {
    const lines = (entry.lines || [])
      .map((l) => {
        const normalizedName = normalizeGlAccountTitle(l.account_name);
        const cls = inferAccountClassification(normalizedName, coaTypeMap);
        return {
          account_name: normalizedName,
          account_type: l.account_type || cls.type,
          normal: l.normal || cls.normal,
          debit: round2(l.debit),
          credit: round2(l.credit),
          ...(l.description ? { description: l.description } : {}),
          ...(l.payee ? { payee: l.payee } : {}),
        };
      })
      .filter((l) => l.account_name && (l.debit > 0 || l.credit > 0));

    if (lines.length === 0) return;
    const totalDebit = round2(lines.reduce((s, l) => s + l.debit, 0));
    const totalCredit = round2(lines.reduce((s, l) => s + l.credit, 0));
    const diff = round2(totalDebit - totalCredit);
    if (Math.abs(diff) >= 0.01) {
      // Auto-balance tiny rounding or unclassified single-sided entries to Rounding / Suspense Clearing
      lines.push({
        account_name: 'Unclassified / Clearing Adjustment',
        account_type: 'Expense',
        normal: 'debit',
        debit: diff < 0 ? Math.abs(diff) : 0,
        credit: diff > 0 ? diff : 0,
      });
    }
    const finalDebit = round2(lines.reduce((s, l) => s + l.debit, 0));
    const finalCredit = round2(lines.reduce((s, l) => s + l.credit, 0));
    journalEntries.push({
      ...entry,
      lines,
      total_debit: finalDebit,
      total_credit: finalCredit,
      is_balanced: Math.abs(finalDebit - finalCredit) < 0.01,
    });
  };

  // 1. Check Vouchers -> Balanced JEVs
  for (const cv of cvRes.rows) {
    const dateStr = normalizeDateStr(cv.voucher_date);
    if (!matchesPeriod(dateStr)) continue;
    const bankAcc = resolveBankCashAccount(cv);
    const lines = [];
    let netBankCredit = 0;

    if (Array.isArray(cv.details) && cv.details.length > 0) {
      for (const d of cv.details) {
        const boa = String(d.book_of_account || '').trim();
        const rawAmt = parseFloat(d.amount) || 0;
        const absAmt = Math.abs(rawAmt);
        if (!boa || absAmt <= 0) continue;
        const lineDesc = String(d.remarks || d.particulars || d.description || '').trim();
        const linePayee = String(d.recipient || '').trim();
        const isCreditLine = Boolean(d.is_credit) || rawAmt < 0;
        if (isCreditLine) {
          lines.push({
            account_name: boa,
            debit: 0,
            credit: absAmt,
            ...(lineDesc ? { description: lineDesc } : {}),
            ...(linePayee ? { payee: linePayee } : {}),
          });
          netBankCredit -= absAmt;
        } else {
          lines.push({
            account_name: boa,
            debit: absAmt,
            credit: 0,
            ...(lineDesc ? { description: lineDesc } : {}),
            ...(linePayee ? { payee: linePayee } : {}),
          });
          netBankCredit += absAmt;
        }
      }
    } else {
      const amt = Math.abs(parseFloat(cv.amount) || 0);
      if (amt > 0) {
        lines.push({ account_name: cv.particulars || 'General Disbursement', debit: amt, credit: 0 });
        netBankCredit = amt;
      }
    }

    const cashAmt = round2(netBankCredit);
    if (cashAmt > 0) {
      lines.push({ account_name: bankAcc, account_type: 'Asset', normal: 'debit', debit: 0, credit: cashAmt });
    } else if (cashAmt < 0) {
      lines.push({ account_name: bankAcc, account_type: 'Asset', normal: 'debit', debit: Math.abs(cashAmt), credit: 0 });
    }

    pushBalancedEntry({
      entry_id: `cv-${cv.id}`,
      date: dateStr,
      jev_no: cv.voucher_no ? `CV #${cv.voucher_no}` : `CV-${cv.id}`,
      source_type: 'check_voucher',
      source_label: 'Check Voucher',
      payee: cv.payee || 'Payee',
      description: cv.particulars || 'Check Voucher Disbursement',
      lines,
    });
  }

  // 2. Collections -> Balanced JEVs
  for (const col of colRes.rows) {
    const dateStr = normalizeDateStr(col.date || col.created_at);
    if (!matchesPeriod(dateStr)) continue;
    const totalAmt = round2(col.amount);
    if (totalAmt <= 0) continue;

    const cashAcc = resolveCollectionCashAccount(col);
    const lines = [{ account_name: cashAcc, account_type: 'Asset', normal: 'debit', debit: totalAmt, credit: 0 }];
    let credited = 0;

    let parsedItems = [];
    if (Array.isArray(col.items)) {
      parsedItems = col.items;
    } else if (typeof col.items === 'string' && col.items.trim()) {
      try {
        const parsed = JSON.parse(col.items);
        if (Array.isArray(parsed)) parsedItems = parsed;
      } catch {}
    }

    const colTab = String(col.tab || '').trim().toLowerCase();
    const isSalesOrServicesOnly =
      (colTab === 'sales' || colTab === 'services' || colTab === 'merchandise') ||
      (parsedItems.length > 0 && colTab !== 'credit');

    if (!isSalesOrServicesOnly) {
      if (Array.isArray(col.loans) && col.loans.length > 0) {
        for (const l of col.loans) {
          const p = round2(l.principal_amount);
          const i = round2(l.interest_amount);
          const f = round2(l.fines_amount);
          if (p > 0) { lines.push({ account_name: l.loan_account || 'Loans Receivable - Salary', debit: 0, credit: p }); credited += p; }
          if (i > 0) { lines.push({ account_name: l.interest_account || 'Interest Received', debit: 0, credit: i }); credited += i; }
          if (f > 0) { lines.push({ account_name: l.fines_account || 'Fines & Penalties', debit: 0, credit: f }); credited += f; }
        }
      } else {
        const p = round2(col.principal_amount);
        const i = round2(col.interest_amount);
        const f = round2(col.fines_amount);
        if (p > 0) { lines.push({ account_name: col.loan_account || 'Loans Receivable - Salary', debit: 0, credit: p }); credited += p; }
        if (i > 0) { lines.push({ account_name: col.interest_account || 'Interest Received', debit: 0, credit: i }); credited += i; }
        if (f > 0) { lines.push({ account_name: col.fines_account || 'Fines & Penalties', debit: 0, credit: f }); credited += f; }
      }

      const cs = round2(col.common_share_amount);
      if (cs > 0) {
        lines.push({ account_name: 'Common Shares - Subscribed & Paid-Up', account_type: 'Equity', normal: 'credit', debit: 0, credit: cs });
        credited += cs;
      }
      const mf = round2(col.membership_fee);
      if (mf > 0) {
        lines.push({ account_name: 'Membership Fees', account_type: 'Revenue', normal: 'credit', debit: 0, credit: mf });
        credited += mf;
      }
      const pa = round2(col.particulars_amount);
      if (pa > 0 && col.other_category) {
        lines.push({ account_name: col.other_category, debit: 0, credit: pa });
        credited += pa;
      }
    }
    const billingSheetObj = billingSheetsByColId.get(String(col.id));
    const billingSheetRows = billingSheetObj?.rows;
    const billingCustomCols = Array.isArray(billingSheetObj?.header?.custom_columns)
      ? billingSheetObj.header.custom_columns
      : [];
    const customColLabelMap = new Map();
    for (const cc of billingCustomCols) {
      if (cc?.key && cc?.label) {
        customColLabelMap.set(String(cc.key), String(cc.label).trim());
      }
    }
    const resolveCustomBillingAccount = (rawKey) => {
      const k = String(rawKey || '').trim();
      const headerLabel = customColLabelMap.get(k) || '';
      // Strip "custom_", optional "int_", and trailing 4-char random suffix like "_e8qx"
      const strippedSlug = k
        .replace(/^custom_(?:int_)?/i, '')
        .replace(/_[a-z0-9]{4}$/i, '')
        .replace(/_/g, ' ')
        .trim();
      const combined = `${headerLabel} ${strippedSlug}`.trim();

      if (/^custom_int_/i.test(k) || /^(int|interest)$/i.test(headerLabel.trim())) {
        return 'Interest Received';
      }
      if (/share|\bsc\b/i.test(combined)) {
        return 'Common Shares - Subscribed & Paid-Up';
      }
      if (/rice\s*loan/i.test(combined)) {
        return 'Loans Receivable - Rice';
      }
      if (/^rice$/i.test(headerLabel.trim()) || /^rice$/i.test(strippedSlug)) {
        return 'Rice Sales';
      }
      if (/product\s*loan/i.test(combined)) {
        return 'Loans Receivable - Product';
      }
      if (/fixed\s*deposit/i.test(combined)) {
        return 'Fixed Deposits';
      }
      if (/fine|penalt/i.test(combined)) {
        return 'Fines & Penalties';
      }
      if (/loan/i.test(combined)) {
        const cleanTitle = (headerLabel || strippedSlug)
          .replace(/\bloan\b/i, '')
          .trim()
          .replace(/\b\w/g, (c) => c.toUpperCase());
        return cleanTitle ? `Loans Receivable - ${cleanTitle}` : 'Loans Receivable - Other';
      }
      const fallback = headerLabel || strippedSlug || k;
      return fallback.replace(/\b\w/g, (c) => c.toUpperCase());
    };

    if (credited === 0 && Array.isArray(billingSheetRows) && billingSheetRows.length > 0) {
      const sheetTotals = {
        'Loans Receivable - Regular': 0,
        'Loans Receivable - Calamity': 0,
        'Loans Receivable - Emergency': 0,
        'Loans Receivable - Cash Express': 0,
        'Loans Receivable - Special Occasion': 0,
        'Loans Receivable - Utility': 0,
        'Loans Receivable - Petty Cash': 0,
        'Interest Received': 0,
        'Fines & Penalties': 0,
        'Fixed Deposits': 0,
      };
      const customTotals = {};
      for (const r of billingSheetRows) {
        sheetTotals['Loans Receivable - Regular'] += parseFloat(r?.reg) || 0;
        sheetTotals['Loans Receivable - Calamity'] += parseFloat(r?.calamity) || 0;
        sheetTotals['Loans Receivable - Emergency'] += parseFloat(r?.emer) || 0;
        sheetTotals['Loans Receivable - Cash Express'] += parseFloat(r?.ce) || 0;
        sheetTotals['Loans Receivable - Special Occasion'] += parseFloat(r?.so) || 0;
        sheetTotals['Loans Receivable - Utility'] += parseFloat(r?.utility) || 0;
        sheetTotals['Loans Receivable - Petty Cash'] += parseFloat(r?.petty_cash) || 0;
        sheetTotals['Interest Received'] +=
          (parseFloat(r?.int_reg) || 0) +
          (parseFloat(r?.int_calamity) || 0) +
          (parseFloat(r?.int_emer) || 0) +
          (parseFloat(r?.int_ce) || 0) +
          (parseFloat(r?.int_so) || 0) +
          (parseFloat(r?.int_utility) || 0) +
          (parseFloat(r?.int_petty_cash) || 0);
        sheetTotals['Fines & Penalties'] += parseFloat(r?.fines) || 0;
        sheetTotals['Fixed Deposits'] += parseFloat(r?.fixed_deposit) || 0;
        if (r?.custom && typeof r.custom === 'object') {
          for (const [k, v] of Object.entries(r.custom)) {
            const nv = parseFloat(v) || 0;
            if (nv > 0) {
              const accLabel = resolveCustomBillingAccount(k);
              customTotals[accLabel] = (customTotals[accLabel] || 0) + nv;
            }
          }
        }
      }
      for (const [accName, rawSum] of Object.entries({ ...sheetTotals, ...customTotals })) {
        const val = round2(rawSum);
        if (val > 0) {
          lines.push({ account_name: accName, debit: 0, credit: val });
          credited += val;
        }
      }
    }
    if (parsedItems.length > 0) {
      for (const it of parsedItems) {
        const rev = round2(parseFloat(String(it.revenue)) || ((parseFloat(String(it.quantity)) || 1) * (parseFloat(String(it.selling_price || 0)) || 0)));
        if (rev > 0) {
          const itemLabel = String(it.item || it.item_name || '').trim();
          const lowerItem = itemLabel.toLowerCase();
          if (/locker[\s\-\(\)]*deposit|customer\s*deposit(\s*payable)?|deposit\s*from\s*customers?/i.test(lowerItem)) {
            lines.push({
              account_name: 'Deposit From Customers',
              account_type: 'Liabilities',
              normal: 'credit',
              debit: 0,
              credit: rev,
            });
            credited += rev;
            continue;
          }
          const matchedCoa = coaTitleByLower.has(lowerItem)
            ? coaTitleByLower.get(lowerItem)
            : coaCanonicalMap.get(canonicalKey(itemLabel));
          const accName =
            matchedCoa ||
            (it.item_type === 'service' ? 'Service Income' : 'Merchandise Sales');
          lines.push({ account_name: accName, account_type: 'Revenue', normal: 'credit', debit: 0, credit: rev });
          credited += rev;
        }
      }
    }

    const rem = round2(totalAmt - credited);
    if (rem > 0.01) {
      const colDescText = `${col.service_type || ''} ${col.item_name || ''} ${col.particulars || ''} ${col.other_category || ''}`;
      const isCustomerDeposit = /locker[\s\-\(\)]*deposit|customer\s*deposit(\s*payable)?|deposit\s*from\s*customers?/i.test(colDescText);
      const fallbackAcc = isCustomerDeposit
        ? 'Deposit From Customers'
        : col.service_type
        ? 'Service Income'
        : col.item_name
        ? 'Merchandise Sales'
        : col.other_category || 'Miscellaneous Income';
      lines.push({
        account_name: fallbackAcc,
        ...(isCustomerDeposit ? { account_type: 'Liabilities', normal: 'credit' } : {}),
        debit: 0,
        credit: rem,
      });
    }

    pushBalancedEntry({
      entry_id: `col-${col.id}`,
      date: dateStr,
      jev_no: col.or_no ? `OR #${col.or_no}` : `OR-${col.id}`,
      source_type: 'collection',
      source_label: 'Collection Receipt',
      payee: col.payor_name || 'Member',
      description: col.particulars || col.remarks || 'Official Receipt Collection',
      lines,
    });
  }

  // 3. Revolving Fund Liquidations -> Balanced JEVs
  for (const rfe of rfRes.rows) {
    const dateStr = normalizeDateStr(rfe.entry_date);
    if (!matchesPeriod(dateStr)) continue;
    const amt = round2(rfe.amount);
    if (amt <= 0) continue;
    const expAcc = rfe.account_name || 'Operation Expense';
    const rfName = rfe.fund_name ? `Revolving Fund - ${rfe.fund_name}` : 'Revolving Fund - Operation';
    pushBalancedEntry({
      entry_id: `rf-${rfe.id}`,
      date: dateStr,
      jev_no: rfe.voucher_no ? `LF #${rfe.voucher_no}` : `LF-${rfe.id}`,
      source_type: 'revolving_fund',
      source_label: 'RF Liquidation',
      payee: rfe.recipient || 'Staff / Supplier',
      description: rfe.particulars || expAcc,
      lines: [
        { account_name: expAcc, debit: amt, credit: 0 },
        { account_name: rfName, account_type: 'Asset', normal: 'debit', debit: 0, credit: amt },
      ],
    });
  }

  // 4. Manual Share Capital entries (not linked to collections)
  for (const sc of scRes.rows) {
    const dateStr = normalizeDateStr(sc.transaction_date);
    if (!matchesPeriod(dateStr)) continue;
    const amt = round2(sc.amount);
    if (amt <= 0) continue;
    const memberName = [sc.first_name, sc.middle_name, sc.last_name].filter(Boolean).join(' ').trim() || 'Member';
    const isDebit = sc.transaction_type === 'debit';
    const isMemberTransfer = /^transfer\s+(to|from)\b/i.test(sc.remarks || '');
    pushBalancedEntry({
      entry_id: `sc-${sc.id}`,
      member_id: sc.member_id,
      date: dateStr,
      jev_no: sc.invoice_no ? `SC #${sc.invoice_no}` : `SC-${sc.id}`,
      source_type: 'share_capital',
      source_label: isMemberTransfer ? 'Share Capital (Transfer)' : 'Share Capital (Manual)',
      payee: memberName,
      description: sc.remarks || 'Manual Share Capital Entry',
      lines: isMemberTransfer
        ? (isDebit
            ? [
                { account_name: 'Common Shares - Subscribed & Paid-Up', account_type: 'Equity', normal: 'credit', debit: amt, credit: 0 },
                { account_name: 'Common Shares - Subscribed & Paid-Up', account_type: 'Equity', normal: 'credit', debit: 0, credit: amt },
              ]
            : [
                { account_name: 'Common Shares - Subscribed & Paid-Up', account_type: 'Equity', normal: 'credit', debit: amt, credit: 0 },
                { account_name: 'Common Shares - Subscribed & Paid-Up', account_type: 'Equity', normal: 'credit', debit: 0, credit: amt },
              ])
        : isDebit
          ? [
              { account_name: 'Common Shares - Subscribed & Paid-Up', account_type: 'Equity', normal: 'credit', debit: amt, credit: 0 },
              { account_name: 'Cash in Vault', account_type: 'Asset', normal: 'debit', debit: 0, credit: amt },
            ]
          : [
              { account_name: 'Cash in Vault', account_type: 'Asset', normal: 'debit', debit: amt, credit: 0 },
              { account_name: 'Common Shares - Subscribed & Paid-Up', account_type: 'Equity', normal: 'credit', debit: 0, credit: amt },
            ],
    });
  }

  // 5. Persisted Manual Adjusting Journal Entries (JEV)
  const linesByEntry = new Map();
  for (const line of manualLinesRes.rows) {
    if (!linesByEntry.has(line.entry_id)) linesByEntry.set(line.entry_id, []);
    linesByEntry.get(line.entry_id).push(line);
  }
  for (const jev of manualRes.rows) {
    const dateStr = normalizeDateStr(jev.entry_date);
    if (!matchesPeriod(dateStr)) continue;
    const jLines = linesByEntry.get(jev.id) || [];
    if (jLines.length === 0) continue;
    pushBalancedEntry({
      entry_id: `jev-${jev.id}`,
      manual_id: jev.id,
      date: dateStr,
      jev_no: jev.jev_no,
      source_type: 'manual_jev',
      source_label: 'Manual JEV',
      payee: jev.created_by || 'Accountant',
      description: jev.description || 'Adjusting Journal Entry',
      lines: jLines.map((l) => ({
        account_name: l.account_name,
        account_type: l.account_type,
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
      })),
    });
  }

  // Sort General Journal chronologically (newest first for display, or keep date ascending)
  journalEntries.sort((a, b) => (a.date || '').localeCompare(b.date || '') || String(a.entry_id).localeCompare(String(b.entry_id)));

  // Build T-Accounts & General Ledger from Opening Baseline + General Journal lines
  const accountMap = new Map();
  const ensureAccount = (name, typeHint, normalHint) => {
    const trimmedName = String(name || '').trim();
    const key = canonicalKey(trimmedName) || trimmedName.toLowerCase();
    if (!accountMap.has(key)) {
      const cls = inferAccountClassification(trimmedName, coaTypeMap);
      accountMap.set(key, {
        account_name: trimmedName,
        account_type: typeHint || cls.type,
        normal: normalHint || cls.normal,
        opening_balance: 0,
        debit_total: 0,
        credit_total: 0,
        ending_balance: 0,
        debits: [],
        credits: [],
      });
    }
    return accountMap.get(key);
  };

  await ensureManualJournalTables();
  await ensureImportedOpeningBalancesTable();
  await ensureOpeningBalanceOverridesTable();

  // Seed all official Book of Accounts (chart_of_accounts)
  if (coaRes.rows.length > 0) {
    for (const row of coaRes.rows) {
      if (row.account_title) {
        ensureAccount(String(row.account_title).trim());
      }
    }
  }

  const [importedOpeningRes, openingOverridesRes] = await Promise.all([
    pool.query(
      `SELECT id, source_label, account_code, account_name, account_type, normal_balance, opening_balance
       FROM imported_opening_balances
       WHERE target_year = $1
       ORDER BY id ASC`,
      [targetYear]
    ),
    pool.query(
      `SELECT id, account_name, account_key, account_type, normal_balance, opening_balance, updated_by
       FROM account_opening_overrides
       WHERE target_year = $1
       ORDER BY id ASC`,
      [targetYear]
    ),
  ]);

  const overrideMap = new Map();
  for (const ov of openingOverridesRes.rows) {
    if (ov.account_key) {
      overrideMap.set(ov.account_key, ov);
    }
  }
  const appliedOverrideKeys = new Set();
  const baselineAccountKeys = new Set();

  const applyOpeningEntry = (acc, val, normal, desc) => {
    const rounded = round2(val);
    if (rounded === 0) return;
    acc.opening_balance = round2(acc.opening_balance + rounded);
    if (normal === 'debit') {
      if (rounded >= 0) {
        acc.debit_total = round2(acc.debit_total + rounded);
        acc.debits.push({ date: `${targetYear}-01-01`, jev_no: 'OPENING', description: desc, amount: rounded, source_type: 'opening' });
      } else {
        acc.credit_total = round2(acc.credit_total + Math.abs(rounded));
        acc.credits.push({ date: `${targetYear}-01-01`, jev_no: 'OPENING', description: `${desc} (Contra)`, amount: Math.abs(rounded), source_type: 'opening' });
      }
    } else {
      if (rounded >= 0) {
        acc.credit_total = round2(acc.credit_total + rounded);
        acc.credits.push({ date: `${targetYear}-01-01`, jev_no: 'OPENING', description: desc, amount: rounded, source_type: 'opening' });
      } else {
        acc.debit_total = round2(acc.debit_total + Math.abs(rounded));
        acc.debits.push({ date: `${targetYear}-01-01`, jev_no: 'OPENING', description: `${desc} (Contra)`, amount: Math.abs(rounded), source_type: 'opening' });
      }
    }
  };

  if (!(exactMonth && targetMonth)) {
    if (importedOpeningRes.rows.length > 0) {
      for (const row of importedOpeningRes.rows) {
        const normalizedOpeningName = normalizeGlAccountTitle(row.account_name);
        const accKey = canonicalKey(normalizedOpeningName) || normalizedOpeningName.toLowerCase();
        baselineAccountKeys.add(accKey);
        const ov = overrideMap.get(accKey);
        if (ov) {
          appliedOverrideKeys.add(accKey);
          const ovNormal = ov.normal_balance === 'credit' ? 'credit' : 'debit';
          const acc = ensureAccount(normalizedOpeningName, ov.account_type || row.account_type, ovNormal);
          applyOpeningEntry(acc, ov.opening_balance, ovNormal, `Opening Balance (Edited by ${ov.updated_by || 'Admin'})`);
        } else {
          const val = round2(row.opening_balance);
          const normal = row.normal_balance === 'credit' ? 'credit' : 'debit';
          const acc = ensureAccount(normalizedOpeningName, row.account_type, normal);
          applyOpeningEntry(acc, val, normal, row.source_label || 'Imported Opening Balance');
        }
      }
    } else if (targetYear === 2026 || targetYear === 2025) {
      const field = targetYear === 2026 ? 'cur' : 'prev';
      for (const cfg of Object.values(OPENING_BASELINE)) {
        const normalizedBaselineName = normalizeGlAccountTitle(cfg.label);
        const accKey = canonicalKey(normalizedBaselineName) || normalizedBaselineName.toLowerCase();
        baselineAccountKeys.add(accKey);
        const ov = overrideMap.get(accKey);
        if (ov) {
          appliedOverrideKeys.add(accKey);
          const ovNormal = ov.normal_balance === 'credit' ? 'credit' : 'debit';
          const acc = ensureAccount(normalizedBaselineName, ov.account_type || cfg.type, ovNormal);
          applyOpeningEntry(acc, ov.opening_balance, ovNormal, `Opening Balance (Edited by ${ov.updated_by || 'Admin'})`);
        } else {
          const val = round2(cfg[field]);
          const acc = ensureAccount(normalizedBaselineName, cfg.type, cfg.normal);
          applyOpeningEntry(acc, val, cfg.normal, 'Audited Opening Balance');
        }
      }
    }

    // Apply any explicit opening balance overrides for accounts not in baseline/import
    for (const [ovKey, ov] of overrideMap.entries()) {
      baselineAccountKeys.add(ovKey);
      if (appliedOverrideKeys.has(ovKey)) continue;
      appliedOverrideKeys.add(ovKey);
      const normalizedOvName = normalizeGlAccountTitle(ov.account_name);
      const ovNormal = ov.normal_balance === 'credit' ? 'credit' : 'debit';
      const acc = ensureAccount(normalizedOvName, ov.account_type, ovNormal);
      applyOpeningEntry(acc, ov.opening_balance, ovNormal, `Opening Balance (Edited by ${ov.updated_by || 'Admin'})`);
    }

    // Carry forward prior-year Manual JEVs (entry_date < targetYear-01-01) for Balance Sheet accounts
    // that are not already seeded by Imported Opening Balances or Audited Opening Baseline.
    const yearStartStr = `${targetYear}-01-01`;
    const priorJevTotals = new Map();
    for (const jev of manualRes.rows) {
      const dateStr = normalizeDateStr(jev.entry_date);
      if (!dateStr || dateStr >= yearStartStr) continue;
      const jLines = linesByEntry.get(jev.id) || [];
      for (const l of jLines) {
        const cls = inferAccountClassification(l.account_name, coaTypeMap);
        const rawType = String(l.account_type || cls.type || '').trim();
        const typeLower = rawType.toLowerCase();
        const isBalanceSheetAccount =
          typeLower === 'asset' ||
          typeLower === 'assets' ||
          typeLower === 'liabilities' ||
          typeLower === 'liability' ||
          typeLower === 'equity';
        if (!isBalanceSheetAccount) continue;

        const normalizedName = normalizeGlAccountTitle(l.account_name);
        const key = canonicalKey(normalizedName) || normalizedName.toLowerCase();
        if (baselineAccountKeys.has(key)) continue;

        if (!priorJevTotals.has(key)) {
          priorJevTotals.set(key, {
            account_name: normalizedName,
            account_type: rawType || cls.type,
            normal: cls.normal,
            debit: 0,
            credit: 0,
          });
        }
        const entry = priorJevTotals.get(key);
        entry.debit = round2(entry.debit + (Number(l.debit) || 0));
        entry.credit = round2(entry.credit + (Number(l.credit) || 0));
      }
    }

    for (const item of priorJevTotals.values()) {
      const netDebit = round2(item.debit - item.credit);
      if (Math.abs(netDebit) < 0.01) continue;
      const acc = ensureAccount(item.account_name, item.account_type, item.normal);
      const signedVal = acc.normal === 'credit' ? round2(-netDebit) : netDebit;
      acc.opening_balance = round2(acc.opening_balance + signedVal);
      const desc = `Beginning Balance (Prior Year JEV Carry-Forward)`;
      if (netDebit > 0) {
        acc.debit_total = round2(acc.debit_total + netDebit);
        acc.debits.push({
          date: yearStartStr,
          jev_no: 'BEG. BAL',
          description: desc,
          amount: netDebit,
          source_type: 'opening',
        });
      } else {
        const crAmt = Math.abs(netDebit);
        acc.credit_total = round2(acc.credit_total + crAmt);
        acc.credits.push({
          date: yearStartStr,
          jev_no: 'BEG. BAL',
          description: desc,
          amount: crAmt,
          source_type: 'opening',
        });
      }
    }
  }

  for (const je of journalEntries) {
    for (const line of je.lines) {
      const acc = ensureAccount(line.account_name, line.account_type, line.normal);
      if (line.debit > 0) {
        acc.debit_total = round2(acc.debit_total + line.debit);
        acc.debits.push({
          entry_id: je.entry_id,
          member_id: je.member_id,
          date: je.date,
          jev_no: je.jev_no,
          payee: line.payee || je.payee,
          description: line.description || je.description,
          amount: line.debit,
          source_type: je.source_type,
        });
      }
      if (line.credit > 0) {
        acc.credit_total = round2(acc.credit_total + line.credit);
        acc.credits.push({
          entry_id: je.entry_id,
          member_id: je.member_id,
          date: je.date,
          jev_no: je.jev_no,
          payee: line.payee || je.payee,
          description: line.description || je.description,
          amount: line.credit,
          source_type: je.source_type,
        });
      }
    }
  }

  // Finalize T-Account ending balances & Trial Balance rows
  const TYPE_ORDER = { Asset: 1, Liabilities: 2, Equity: 3, Revenue: 4, Expense: 5 };
  const accounts = Array.from(accountMap.values())
    .map((acc) => {
      const effectiveNormal = /accum\.?\s*depr\.?|unearned/i.test(acc.account_name)
        ? 'credit'
        : acc.normal;
      acc.normal = effectiveNormal;
      const net = effectiveNormal === 'debit'
        ? round2(acc.debit_total - acc.credit_total)
        : round2(acc.credit_total - acc.debit_total);
      acc.ending_balance = net;
      const tbDebit = acc.debit_total > acc.credit_total ? round2(acc.debit_total - acc.credit_total) : 0;
      const tbCredit = acc.credit_total > acc.debit_total ? round2(acc.credit_total - acc.debit_total) : 0;
      return {
        ...acc,
        trial_debit: tbDebit,
        trial_credit: tbCredit,
      };
    })
    .filter((a) => coaRes.rows.length > 0 || a.debit_total > 0 || a.credit_total > 0)
    .sort((a, b) => (TYPE_ORDER[a.account_type] || 99) - (TYPE_ORDER[b.account_type] || 99) || a.account_name.localeCompare(b.account_name));

  const trialBalanceRows = accounts.filter((a) => a.debit_total > 0 || a.credit_total > 0);
  const trialBalanceTotalDebit = round2(trialBalanceRows.reduce((s, a) => s + a.trial_debit, 0));
  const trialBalanceTotalCredit = round2(trialBalanceRows.reduce((s, a) => s + a.trial_credit, 0));

  const journalTotalDebit = round2(journalEntries.reduce((s, j) => s + j.total_debit, 0));
  const journalTotalCredit = round2(journalEntries.reduce((s, j) => s + j.total_credit, 0));

  const manualEntriesByAccount = {};
  for (const je of journalEntries) {
    if (je.source_type !== 'manual_jev') continue;
    const mIdx = Number(je.date.slice(5, 7)) - 1;
    if (mIdx < 0 || mIdx > 11) continue;
    for (const l of je.lines) {
      const key = l.account_name.toLowerCase();
      if (!manualEntriesByAccount[key]) {
        manualEntriesByAccount[key] = {
          account_name: l.account_name,
          account_type: l.account_type,
          months: Array(12).fill(0),
          transactions: [],
        };
      }
      const signed = l.account_type === 'Revenue' || l.account_type === 'Liabilities' || l.account_type === 'Equity'
        ? round2(l.credit - l.debit)
        : round2(l.debit - l.credit);
      manualEntriesByAccount[key].months[mIdx] = round2(manualEntriesByAccount[key].months[mIdx] + signed);
      manualEntriesByAccount[key].transactions.push({
        date: je.date,
        month: mIdx + 1,
        year: targetYear,
        payee: je.payee,
        particulars: je.description,
        voucher_no: je.jev_no,
        source: 'manual_jev',
        amount: signed,
      });
    }
  }

  return {
    year: targetYear,
    month: targetMonth,
    general_journal: [...journalEntries].reverse(), // Newest first for UI
    journal_summary: {
      entry_count: journalEntries.length,
      total_debit: journalTotalDebit,
      total_credit: journalTotalCredit,
      is_balanced: Math.abs(journalTotalDebit - journalTotalCredit) < 0.01,
    },
    t_accounts: accounts,
    trial_balance: {
      rows: trialBalanceRows.map((a) => ({
        account_name: a.account_name,
        account_type: a.account_type,
        debit_total: a.debit_total,
        credit_total: a.credit_total,
        trial_debit: a.trial_debit,
        trial_credit: a.trial_credit,
      })),
      total_debit: trialBalanceTotalDebit,
      total_credit: trialBalanceTotalCredit,
      variance: round2(trialBalanceTotalDebit - trialBalanceTotalCredit),
      is_balanced: Math.abs(trialBalanceTotalDebit - trialBalanceTotalCredit) < 0.01,
    },
    manual_adjustments: Object.values(manualEntriesByAccount),
  };
}
