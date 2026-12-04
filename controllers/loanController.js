import pool, { query } from '../config/db.js';
import { calculateFlatRate, calculateDiminishingBalance, addMonths } from '../services/calculationCore.js';

/**
 * Universal Amortization Schedule Generator (Supports standard Diminishing, Flat Rate, and Custom Manual Installments)
 */
export const generateLoanSchedules = (loan, startDateInput) => {
  const p = parseFloat(loan.principal_amount);
  let rate = parseFloat(loan.interest_rate);
  if (rate > 1) rate = rate / 100;
  const terms = parseInt(loan.term_months, 10);
  const startDate = startDateInput
    ? new Date(startDateInput)
    : (loan.disbursed_at ? new Date(loan.disbursed_at) : (loan.created_at ? new Date(loan.created_at) : new Date()));
  const amortType = loan.amortization_type || 'diminishing_balance';

  // Check if custom_schedule exists and matches terms
  let custom = loan.custom_schedule;
  if (typeof custom === 'string') {
    try {
      custom = JSON.parse(custom);
    } catch {
      custom = null;
    }
  }

  if (Array.isArray(custom) && custom.length === terms && custom.some(c => c && c.payment > 0)) {
    let remaining = p;
    return custom.map((item, idx) => {
      const monthNum = idx + 1;
      const dueDate = addMonths(startDate, monthNum);
      const totalDue = parseFloat(item.payment) || 0;

      let interestDue = 0;
      if (amortType === 'flat_rate') {
        interestDue = Math.round((p * rate * (terms / 12) / terms) * 100) / 100;
      } else {
        interestDue = Math.round((remaining * rate) * 100) / 100;
      }
      interestDue = Math.min(interestDue, totalDue);
      const principalDue = Math.round((totalDue - interestDue) * 100) / 100;
      remaining = Math.max(0, remaining - principalDue);

      return {
        installment_number: monthNum,
        due_date: dueDate,
        principal_due: principalDue,
        interest_due: interestDue,
        total_due: totalDue,
        status: 'unpaid'
      };
    });
  }

  if (amortType === 'flat_rate') {
    return calculateFlatRate(p, rate, terms, startDate);
  }
  return calculateDiminishingBalance(p, rate, terms, startDate);
};

/**
 * Automatically synchronize a loan application with the Check Voucher / Disbursement Registry
 */
export const syncLoanCheckVoucher = async (clientOrPool, loanId) => {
  const db = clientOrPool || pool;
  try {
    const loanRes = await db.query(`
      SELECT l.*, lp.name as product_name, m.first_name, m.middle_name, m.last_name
      FROM loans l
      LEFT JOIN loan_products lp ON l.loan_product_id = lp.id
      LEFT JOIN members m ON l.member_id = m.id
      WHERE l.id = $1
    `, [loanId]);

    if (loanRes.rowCount === 0) return null;
    const l = loanRes.rows[0];

    // If rejected, remove any linked check voucher
    if (l.status === 'rejected') {
      await db.query('DELETE FROM check_vouchers WHERE loan_id = $1', [loanId]);
      return null;
    }

    // Determine category / folder_name:
    const prodName = l.product_name || 'Loan';
    const isSpecial = /special|calamity/i.test(prodName);
    const isStl = !isSpecial && /stl|short\s*term/i.test(prodName);
    const isProduct = !isSpecial && !isStl && (l.product_category === 'Product Loan' || /product\s*loan/i.test(prodName));
    const folderName = isSpecial ? 'Special Loans' : isStl ? 'Short Term Loans' : isProduct ? 'Product Loans' : 'Regular Loans';

    // Short Term Loans (STL) are disbursed from the STL Revolving Fund, NOT individual bank check vouchers!
    if (isStl) {
      await db.query('DELETE FROM check_vouchers WHERE loan_id = $1', [loanId]);
      return null;
    }

    // Check if an official check voucher is already linked to this loan
    const existingCv = await db.query(
      'SELECT id, voucher_no, check_no FROM check_vouchers WHERE loan_id = $1 LIMIT 1',
      [loanId]
    );

    // If no check voucher has been issued for this loan, do NOT auto-generate a dummy check voucher using LAF number.
    // Check vouchers must be officially issued with sequential voucher numbers (e.g. 26-285).
    if (existingCv.rowCount === 0) {
      return null;
    }

    const cvId = existingCv.rows[0].id;
    const vNo = existingCv.rows[0].voucher_no; // PRESERVE actual voucher number!
    const existingCheckNo = existingCv.rows[0].check_no || l.disbursement_reference || null;

    const payeeName = [l.first_name, l.middle_name, l.last_name].filter(Boolean).join(' ').trim().toUpperCase() || 'MEMBER BORROWER';

    // Status mapping:
    // disbursed or fully_paid -> 'filed'
    // approved -> 'for release'
    // pending_approval -> 'edit'
    let cvStatus = 'for release';
    if (l.status === 'disbursed' || l.status === 'fully_paid') {
      cvStatus = 'filed';
    } else if (l.status === 'pending_approval') {
      cvStatus = 'edit';
    }

    // Amount: net proceeds or principal minus total deductions
    let netAmt = parseFloat(l.net_proceeds);
    if (isNaN(netAmt) || netAmt <= 0) {
      const pAmt = parseFloat(l.principal_amount) || 0;
      const dAmt = parseFloat(l.total_deductions) || 0;
      netAmt = Math.max(0, pAmt - dAmt) || pAmt;
    }

    // Voucher date & released date
    const vDate = l.disbursed_at
      ? new Date(l.disbursed_at).toISOString().split('T')[0]
      : (l.created_at ? new Date(l.created_at).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);
    const relDate = (l.status === 'disbursed' || l.status === 'fully_paid')
      ? (l.disbursed_at ? new Date(l.disbursed_at).toISOString().split('T')[0] : new Date().toISOString().split('T')[0])
      : null;

    // Breakdown details
    let deds = [];
    if (l.deductions_breakdown) {
      if (typeof l.deductions_breakdown === 'string') {
        try { deds = JSON.parse(l.deductions_breakdown); } catch { deds = []; }
      } else if (Array.isArray(l.deductions_breakdown)) {
        deds = l.deductions_breakdown;
      }
    }

    const cvDetails = [
      { book_of_account: `Loans Receivable - ${isSpecial ? 'Special' : (isStl ? 'STL' : 'Regular')}`, amount: parseFloat(l.principal_amount) || 0 }
    ];
    if (Array.isArray(deds)) {
      for (const d of deds) {
        if (d && d.name && parseFloat(d.amount) > 0) {
          cvDetails.push({ book_of_account: String(d.name).trim(), amount: -parseFloat(d.amount) });
        }
      }
    }

    await db.query(`
      UPDATE check_vouchers
      SET 
        voucher_date = $1,
        check_no = COALESCE($2, check_no),
        payee = $3,
        bank = COALESCE(bank, 'BDO'),
        particulars = $4,
        amount = $5,
        folder_name = $6,
        status = $7,
        date_released = $8,
        details = $9::jsonb,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $10
    `, [
      vDate,
      existingCheckNo,
      payeeName,
      prodName,
      netAmt,
      folderName,
      cvStatus,
      relDate,
      JSON.stringify(cvDetails),
      cvId
    ]);
  } catch (err) {
    console.error(`[syncLoanCheckVoucher] Error syncing CV for loan ${loanId}:`, err.message);
  }
};

// @desc    Create a new loan product
let loanProductCategoryEnsured = false;
async function ensureLoanProductCategoryColumn() {
  if (loanProductCategoryEnsured) return;
  await query('ALTER TABLE loan_products ADD COLUMN IF NOT EXISTS category VARCHAR(80);');
  loanProductCategoryEnsured = true;
}

// @desc    Create a new loan product
// @route   POST /api/loans/products
// @access  Protected (Admin, Manager)
export const createLoanProduct = async (req, res, next) => {
  try {
    await ensureLoanProductCategoryColumn();
    const { name, interest_rate, term_months, amortization_type, category, min_amount, max_amount } = req.body;

    const hasInterest = interest_rate !== undefined && interest_rate !== null && interest_rate !== '';
    if (!name || !hasInterest || !term_months || !amortization_type || !max_amount) {
      return res.status(400).json({
        success: false,
        error: { message: 'Missing required loan product attributes.' }
      });
    }

    const checkProduct = await query('SELECT id FROM loan_products WHERE name = $1', [name]);
    if (checkProduct.rowCount > 0) {
      return res.status(400).json({
        success: false,
        error: { message: 'A loan product with this name already exists.' }
      });
    }

    const insertProduct = `
      INSERT INTO loan_products (name, interest_rate, term_months, amortization_type, category, min_amount, max_amount, is_active)
      VALUES ($1, $2, $3, $4, $5, $6, $7, true)
      RETURNING *
    `;
    const result = await query(insertProduct, [
      name,
      interest_rate,
      term_months,
      amortization_type,
      category || 'Regular Loan',
      min_amount || 0.00,
      max_amount
    ]);

    res.status(201).json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all loan products
// @route   GET /api/loans/products
// @access  Protected
export const getLoanProducts = async (req, res, next) => {
  try {
    await ensureLoanProductCategoryColumn();
    const result = await query('SELECT * FROM loan_products ORDER BY is_active DESC, name ASC');
    res.status(200).json({
      success: true,
      data: result.rows
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Toggle loan product active status
// @route   PATCH /api/loans/products/:id/status
// @access  Protected (Admin, Manager)
export const updateLoanProductStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;

    if (typeof is_active !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: { message: 'Please provide boolean is_active status.' }
      });
    }

    const result = await query(
      'UPDATE loan_products SET is_active = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      [is_active, id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: { message: 'Loan product not found.' }
      });
    }

    res.status(200).json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Generate next sequential LAF number (e.g. 26-01, 26-388)
export const generateNextLafNo = async () => {
  const yearPrefix = String(new Date().getFullYear()).slice(-2) + '-';
  const queryText = `
    SELECT laf_no, 
           CAST(SUBSTRING(laf_no FROM '[0-9]+$') AS INTEGER) as num 
    FROM loans 
    WHERE laf_no ~ ('^' || $1 || '[0-9]+$') 
    ORDER BY num DESC 
    LIMIT 1
  `;
  const res = await query(queryText, [yearPrefix]);
  const maxNum = res.rowCount > 0 ? (res.rows[0].num || 0) : 0;
  const nextNum = maxNum + 1;
  return `${yearPrefix}${nextNum < 10 ? '0' + nextNum : nextNum}`;
};

// @desc    Get next sequential LAF number
// @route   GET /api/loans/next-laf-no
// @access  Protected
export const getNextLafNumber = async (req, res, next) => {
  try {
    const nextLafNo = await generateNextLafNo();
    res.status(200).json({
      success: true,
      data: { next_laf_no: nextLafNo }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Apply for a new loan (status: pending_approval)
// @route   POST /api/loans
// @access  Protected (Admin, Manager)
export const applyForLoan = async (req, res, next) => {
  try {
    let { member_id, loan_product_id, principal_amount, term_months, laf_no, payment_mode, account_classification, purpose, remarks, age } = req.body;

    // Enforce own profile ID if caller is a member
    if (req.user.role === 'member') {
      if (!req.user.profile?.id) {
        return res.status(400).json({
          success: false,
          error: { message: 'Authenticated user session is not linked to a member profile.' }
        });
      }
      member_id = req.user.profile.id;
    }

    if (!member_id || !loan_product_id || !principal_amount) {
      return res.status(400).json({
        success: false,
        error: { message: 'Please provide member_id, loan_product_id, and principal_amount.' }
      });
    }

    const isStaffOrAdmin = req.user.role === 'admin' || req.user.role === 'staff' || req.user.role === 'manager';

    // Verify member exists, completed profile, and has admin approval (only enforced for member self-application)
    const member = await query('SELECT status, profile_completed FROM members WHERE id = $1', [member_id]);
    if (member.rowCount > 0 && age && !isNaN(parseInt(age, 10)) && parseInt(age, 10) > 0) {
      await query('UPDATE members SET age = $1 WHERE id = $2 AND (age IS NULL OR age = 0 OR age != $1)', [parseInt(age, 10), member_id]);
    }
    if (member.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: { message: 'Member not found.' }
      });
    }
    if (!isStaffOrAdmin && (!member.rows[0].profile_completed || member.rows[0].status !== 'approved')) {
      return res.status(403).json({
        success: false,
        error: { message: 'You cannot apply for a loan until your profile verification has been completed and approved by an administrator.' }
      });
    }

    // Verify loan product terms
    const product = await query('SELECT * FROM loan_products WHERE id = $1 AND is_active = true', [loan_product_id]);
    if (product.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: { message: 'Active loan product not found.' }
      });
    }

    const p = product.rows[0];
    const amount = parseFloat(principal_amount);

    // Verify member active loans count by category
    const activeLoans = await query(
      `SELECT l.id, l.principal_amount, l.status, lp.name as product_name
       FROM loans l
       JOIN loan_products lp ON l.loan_product_id = lp.id
       WHERE l.member_id = $1 AND l.status IN ('pending_approval', 'approved', 'disbursed', 'defaulted')`,
      [member_id]
    );

    let regularCount = 0;
    let stlCount = 0;
    let specialCount = 0;
    let totalExistingPrincipal = 0.0;

    for (const loan of activeLoans.rows) {
      const pName = loan.product_name.toLowerCase();
      totalExistingPrincipal += parseFloat(loan.principal_amount);
      if (pName.includes('special loan') || pName.includes('calamity')) {
        specialCount++;
      } else if (pName.includes('regular loan') || pName.startsWith('regular -') || pName.includes('regular')) {
        regularCount++;
      } else if (pName.includes('short term loan') || pName.includes('stl')) {
        stlCount++;
      }
    }

    if (!isStaffOrAdmin) {
      const isSpecialProduct = p.name.toLowerCase().includes('special loan') || p.name.toLowerCase().includes('calamity');
      const isProductLoan = p.category === 'Product Loan' || p.name.toLowerCase().includes('product loan');
      const isRegularProduct = !isSpecialProduct && !isProductLoan && (p.name.toLowerCase().includes('regular loan') || p.name.toLowerCase().startsWith('regular -') || p.name.toLowerCase().includes('regular'));
      const isStlProduct = !isSpecialProduct && !isProductLoan && (p.name.toLowerCase().includes('short term loan') || p.name.toLowerCase().includes('stl'));

      if (isRegularProduct && regularCount >= 1) {
        return res.status(400).json({
          success: false,
          error: { message: 'This member cannot apply for a new Regular Loan because they already have an active Regular Loan.' }
        });
      }
      if (isSpecialProduct && specialCount >= 1) {
        return res.status(400).json({
          success: false,
          error: { message: 'This member cannot apply for a new Special Loan because they already have an active Special Loan.' }
        });
      }
      if (isStlProduct && stlCount >= 3) {
        // Check if at least one of the active STLs has completed 1 month of repayment term
        // (active for >= 30 days OR has at least 1 paid/partially-paid repayment schedule)
        const stlRepaymentCheck = await query(
          `SELECT EXISTS (
            SELECT 1
            FROM loans l
            JOIN loan_products lp ON l.loan_product_id = lp.id
            WHERE l.member_id = $1 
              AND l.status IN ('pending_approval', 'approved', 'disbursed', 'defaulted')
              AND (LOWER(lp.name) LIKE '%short term loan%' OR LOWER(lp.name) LIKE '%stl%')
              AND (
                COALESCE(l.disbursed_at, l.created_at) <= NOW() - INTERVAL '30 days'
                OR EXISTS (
                  SELECT 1 FROM repayment_schedules rs 
                  WHERE rs.loan_id = l.id AND (rs.status = 'paid' OR rs.status = 'partially_paid' OR rs.principal_paid > 0)
                )
              )
          ) as eligible`,
          [member_id]
        );

        const hasStlWith1MonthRepayment = stlRepaymentCheck.rows[0]?.eligible || false;

        if (!hasStlWith1MonthRepayment) {
          return res.status(400).json({
            success: false,
            error: { message: 'This member cannot apply for a new Short Term Loan (STL) because they have 3 active STLs and none have completed 1 month of repayment yet.' }
          });
        }
      }
    }

    // Fetch progressive loan limits first
    // 1. Fetch current Share Capital balance
    const shareCapitalQuery = `
      SELECT balance_after 
      FROM share_capital_transactions 
      WHERE member_id = $1 AND status = 'completed' 
      ORDER BY transaction_date DESC LIMIT 1
    `;
    const shareCapitalResult = await query(shareCapitalQuery, [member_id]);
    const shareCapital = shareCapitalResult.rowCount > 0 ? parseFloat(shareCapitalResult.rows[0].balance_after) : 0.0;

    // 2. Fetch approved historical loans count
    const historicalLoansQuery = `
      SELECT COUNT(*) as count 
      FROM loans 
      WHERE member_id = $1 AND status IN ('approved', 'disbursed', 'fully_paid', 'defaulted')
    `;
    const historicalLoansResult = await query(historicalLoansQuery, [member_id]);
    const historicalCount = parseInt(historicalLoansResult.rows[0].count, 10);

    // 3. Compute limits
    let borrowLimit = 0.0;
    let multiplierText = '';
    let tierName = '';
    
    if (historicalCount === 0) {
      borrowLimit = 0.8 * shareCapital;
      multiplierText = '80% (0.8x)';
      tierName = '1st Loan (First-Time Borrower)';
    } else if (historicalCount === 1) {
      borrowLimit = 2.0 * shareCapital;
      multiplierText = '200% (2.0x)';
      tierName = '2nd Loan (Established Track Record)';
    } else {
      borrowLimit = 3.0 * shareCapital;
      multiplierText = '300% (3.0x)';
      tierName = '3rd Loan & Onwards (Maximum Tier)';
    }

    // Amount validation: Only enforced as hard block for member self-application;
    // admin/staff desk entry allows entering any requested amount from the physical form
    const remainingCapacity = Math.max(0, borrowLimit - totalExistingPrincipal);
    const minAllowed = Math.min(parseFloat(p.min_amount), remainingCapacity);
    const maxAllowed = Math.min(parseFloat(p.max_amount), remainingCapacity);

    if (!isStaffOrAdmin) {
      if (amount < minAllowed || amount > maxAllowed) {
        return res.status(400).json({
          success: false,
          error: { 
            message: `Requested loan amount must be between ₱${minAllowed.toLocaleString()} and ₱${maxAllowed.toLocaleString()} for product "${p.name}".`
          }
        });
      }

      if ((amount + totalExistingPrincipal) > borrowLimit) {
        return res.status(400).json({
          success: false,
          error: { 
            message: `Your requested loan amount of ₱${amount.toLocaleString()} (plus your existing active loans total of ₱${totalExistingPrincipal.toLocaleString()}) exceeds your borrowing limit of ₱${borrowLimit.toLocaleString()} based on the Progressive Loan Policy.`
          }
        });
      }
    }

    // 4. Co-maker verification
    // Co-maker is required if the loan amount exceeds 100% of Share Capital for regular member portal requests
    const { co_maker_name, co_maker_phone, deductions, application_date, custom_schedule } = req.body;
    if (!isStaffOrAdmin && amount > shareCapital) {
      if (!co_maker_name) {
        return res.status(400).json({
          success: false,
          error: {
            message: `A Co-maker is required because the requested loan amount (₱${amount.toLocaleString()}) exceeds 100% of your paid-up Share Capital (₱${shareCapital.toLocaleString()}).`
          }
        });
      }
    }

    let finalTermMonths = p.term_months;
    if (term_months !== undefined && term_months !== null) {
      const parsedTerm = parseInt(term_months, 10);
      if (isNaN(parsedTerm) || parsedTerm <= 0 || (!isStaffOrAdmin && parsedTerm > p.term_months)) {
        return res.status(400).json({
          success: false,
          error: { message: `Selected term must be between 1 and ${p.term_months} months for product "${p.name}".` }
        });
      }
      finalTermMonths = parsedTerm;
    }

    // Product standard interest rate (e.g. 0.02 for 2% monthly), overridden if manually specified
    let finalInterestRate = parseFloat(p.interest_rate) || 0.02;
    if (req.body.interest_rate !== undefined && req.body.interest_rate !== null && !isNaN(parseFloat(req.body.interest_rate))) {
      finalInterestRate = parseFloat(req.body.interest_rate);
    }

    // Validate or auto-generate LAF No. (Only staff and admin can specify LAF No.)
    let finalLafNo = null;
    if (req.user.role !== 'member') {
      if (laf_no && String(laf_no).trim()) {
        finalLafNo = String(laf_no).trim();
        const existingLaf = await query('SELECT id FROM loans WHERE LOWER(laf_no) = LOWER($1)', [finalLafNo]);
        if (existingLaf.rowCount > 0) {
          return res.status(400).json({
            success: false,
            error: { message: `LAF No. "${finalLafNo}" is already assigned to an existing loan. Please specify a unique LAF No.` }
          });
        }
      } else {
        finalLafNo = await generateNextLafNo();
      }
    }

    // Deductions & net proceeds calculation
    const deductionsList = Array.isArray(deductions)
      ? deductions
          .filter(d => d && d.name && !isNaN(parseFloat(d.amount)) && parseFloat(d.amount) > 0)
          .map(d => ({ name: String(d.name).trim(), amount: parseFloat(d.amount) }))
      : [];
    const totalDeductions = deductionsList.reduce((sum, d) => sum + d.amount, 0);
    const netProceeds = Math.max(0, amount - totalDeductions);
    const applicationDate = application_date ? new Date(application_date) : new Date();

    const initialStatus = isStaffOrAdmin ? 'approved' : 'pending_approval';

    const insertLoan = `
      INSERT INTO loans (
        member_id, loan_product_id, principal_amount, interest_rate, 
        term_months, amortization_type, status, co_maker_name, co_maker_phone,
        laf_no, payment_mode, total_deductions, net_proceeds, deductions_breakdown,
        custom_schedule, created_at, account_classification, purpose, remarks)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
      RETURNING *
    `;
    let result;
    try {
      result = await query(insertLoan, [
        member_id,
        loan_product_id,
        amount,
        finalInterestRate,
        finalTermMonths,
        p.amortization_type,
        initialStatus,
        co_maker_name || null,
        co_maker_phone || null,
        finalLafNo,
        payment_mode || 'SD',
        totalDeductions,
        netProceeds,
        JSON.stringify(deductionsList),
        custom_schedule ? JSON.stringify(custom_schedule) : null,
        applicationDate.toISOString(),
        account_classification || 'Non DOSRI',
        purpose || null,
        remarks ? String(remarks).trim() : null
      ]);
    } catch (insertErr) {
      if (insertErr.code === '42703' && String(insertErr.message).includes('custom_schedule')) {
        console.warn('[Auto-Migrate] custom_schedule column missing. Adding column dynamically...');
        await query('ALTER TABLE loans ADD COLUMN IF NOT EXISTS custom_schedule JSONB DEFAULT NULL');
        result = await query(insertLoan, [
          member_id,
          loan_product_id,
          amount,
          finalInterestRate,
          finalTermMonths,
          p.amortization_type,
          initialStatus,
          co_maker_name || null,
          co_maker_phone || null,
          finalLafNo,
          payment_mode || 'SD',
          totalDeductions,
          netProceeds,
          JSON.stringify(deductionsList),
          custom_schedule ? JSON.stringify(custom_schedule) : null,
          applicationDate.toISOString(),
        account_classification || 'Non DOSRI',
        purpose || null,
        remarks ? String(remarks).trim() : null
      ]);
      } else {
        throw insertErr;
      }
    }

    // Generate amortization repayment schedule immediately upon booking / approval
    const loanRecord = result.rows[0];
    if (initialStatus === 'approved' || initialStatus === 'disbursed') {
      try {
        const newSchedule = generateLoanSchedules(loanRecord, applicationDate);
        const insertInstallment = `
          INSERT INTO repayment_schedules (loan_id, installment_number, due_date, principal_due, interest_due, total_due, status)
          VALUES ($1, $2, $3, $4, $5, $6, 'unpaid')
          ON CONFLICT (loan_id, installment_number) DO UPDATE
          SET due_date = EXCLUDED.due_date,
              principal_due = EXCLUDED.principal_due,
              interest_due = EXCLUDED.interest_due,
              total_due = EXCLUDED.total_due
        `;
        for (const inst of newSchedule) {
          await query(insertInstallment, [
            loanRecord.id,
            inst.installment_number,
            inst.due_date,
            inst.principal_due,
            inst.interest_due,
            inst.total_due
          ]);
        }
      } catch (schedErr) {
        console.warn('Failed to pre-generate repayment schedule on booking:', schedErr.message);
      }
    }

    // Synchronize with Check Voucher / Disbursement Registry
    if (initialStatus === 'approved' || initialStatus === 'disbursed') {
      await syncLoanCheckVoucher(pool, loanRecord.id);
    }

    res.status(201).json({
      success: true,
      data: loanRecord
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Disburse loan and automatically generate amortization schedules
// @route   POST /api/loans/:id/disburse
// @access  Protected (Admin, Manager)
export const disburseLoan = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    await client.query('BEGIN');

    // Fetch loan details
    const loanCheck = await client.query('SELECT * FROM loans WHERE id = $1 FOR UPDATE', [id]);
    if (loanCheck.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        error: { message: 'Loan application not found.' }
      });
    }

    const loan = loanCheck.rows[0];
    if (loan.status !== 'pending_approval' && loan.status !== 'approved') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        error: { message: `Loan cannot be disbursed. Current status: ${loan.status}` }
      });
    }

    const {
      laf_no,
      principal_amount,
      term_months,
      interest_rate,
      amortization_type,
      payment_mode,
      deductions,
      disbursement_method,
      disbursement_reference,
      disbursement_remarks,
      disbursement_date
    } = req.body;

    let finalLaf = loan.laf_no;
    if (laf_no && String(laf_no).trim()) {
      finalLaf = String(laf_no).trim();
      const existingLaf = await client.query('SELECT id FROM loans WHERE LOWER(laf_no) = LOWER($1) AND id != $2', [finalLaf, id]);
      if (existingLaf.rowCount > 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          success: false,
          error: { message: `LAF No. "${finalLaf}" is already assigned to another loan.` }
        });
      }
    }

    // Determine final parameters (edited or fallback to original)
    const finalPrincipal = principal_amount !== undefined && !isNaN(parseFloat(principal_amount)) && parseFloat(principal_amount) > 0
      ? parseFloat(principal_amount)
      : parseFloat(loan.principal_amount);

    let finalRate = loan.interest_rate;
    if (interest_rate !== undefined && !isNaN(parseFloat(interest_rate))) {
      const parsedRate = parseFloat(interest_rate);
      finalRate = parsedRate > 1 ? parsedRate / 100 : parsedRate;
    }

    const finalTerms = term_months !== undefined && parseInt(term_months, 10) > 0
      ? parseInt(term_months, 10)
      : parseInt(loan.term_months, 10);

    const finalAmortizationType = amortization_type || loan.amortization_type || 'diminishing_balance';
    const finalPaymentMode = payment_mode || loan.payment_mode;

    // Deductions calculation
    const deductionsList = Array.isArray(deductions)
      ? deductions
          .filter(d => d && d.name && !isNaN(parseFloat(d.amount)) && parseFloat(d.amount) > 0)
          .map(d => ({ name: String(d.name).trim(), amount: parseFloat(d.amount) }))
      : [];
    const totalDeductions = deductionsList.reduce((sum, d) => sum + d.amount, 0);
    const netProceeds = Math.max(0, finalPrincipal - totalDeductions);

    const disbursementDate = disbursement_date ? new Date(disbursement_date) : new Date();
    
    // Calculate maturity date
    const maturityDate = new Date(disbursementDate);
    maturityDate.setMonth(maturityDate.getMonth() + finalTerms);
    const maturityDateStr = maturityDate.toISOString().split('T')[0];

    // 1. Generate amortization schedule
    let schedule = [];
    if (finalAmortizationType === 'flat_rate') {
      schedule = calculateFlatRate(finalPrincipal, finalRate, finalTerms, disbursementDate);
    } else {
      schedule = calculateDiminishingBalance(finalPrincipal, finalRate, finalTerms, disbursementDate);
    }

    // 2. Update loan status to disbursed with deductions and net proceeds
    const updateLoan = `
      UPDATE loans
      SET 
        status = 'disbursed',
        principal_amount = $1,
        interest_rate = $2,
        term_months = $3,
        amortization_type = $4,
        payment_mode = COALESCE($5, payment_mode),
        disbursed_at = $6,
        maturity_date = $7,
        laf_no = COALESCE($8, laf_no),
        net_proceeds = $9,
        total_deductions = $10,
        deductions_breakdown = $11,
        disbursement_method = $12,
        disbursement_reference = $13,
        disbursement_remarks = $14,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $15
      RETURNING *
    `;
    const updatedLoanResult = await client.query(updateLoan, [
      finalPrincipal,
      finalRate,
      finalTerms,
      finalAmortizationType,
      finalPaymentMode,
      disbursementDate.toISOString(),
      maturityDateStr,
      finalLaf,
      netProceeds,
      totalDeductions,
      JSON.stringify(deductionsList),
      disbursement_method || null,
      disbursement_reference || null,
      disbursement_remarks || null,
      id
    ]);

    // 3. Save the amortization schedule installments to DB (delete previous unpaid pre-generated schedules if any)
    await client.query("DELETE FROM repayment_schedules WHERE loan_id = $1 AND status != 'paid'", [id]);
    const insertInstallment = `
      INSERT INTO repayment_schedules (loan_id, installment_number, due_date, principal_due, interest_due, total_due, status)
      VALUES ($1, $2, $3, $4, $5, $6, 'unpaid')
    `;

    for (const inst of schedule) {
      await client.query(insertInstallment, [
        id,
        inst.installment_number,
        inst.due_date,
        inst.principal_due,
        inst.interest_due,
        inst.total_due
      ]);
    }

    // 4. Record Audit Log
    try {
      await client.query(`
        INSERT INTO audit_logs (user_id, username, action, module, details)
        VALUES ($1, $2, 'LOAN_DISBURSEMENT', 'loans', $3)
      `, [
        req.user?.id || null,
        req.user?.username || 'admin',
        JSON.stringify({
          loan_id: String(id),
          principal_amount: finalPrincipal,
          total_deductions: totalDeductions,
          net_proceeds: netProceeds,
          deductions: deductionsList,
          laf_no: finalLaf,
          disbursement_method: disbursement_method || 'Standard',
          disbursement_reference
        })
      ]);
    } catch (auditErr) {
      console.warn('Audit log write warning:', auditErr.message);
    }

    // 5. Create notification for member user
    const memUserRes = await client.query('SELECT user_id FROM members WHERE id = $1', [loan.member_id]);
    if (memUserRes.rows.length > 0 && memUserRes.rows[0].user_id) {
      const deductionMsg = totalDeductions > 0
        ? ` with net take-home proceeds of ₱${netProceeds.toLocaleString('en-US', { minimumFractionDigits: 2 })} (Deductions: ₱${totalDeductions.toLocaleString('en-US', { minimumFractionDigits: 2 })})`
        : '';
      await client.query(
        `INSERT INTO notifications (user_id, title, message, type)
         VALUES ($1, 'Loan Application Approved & Disbursed', $2, 'loan_approval')`,
        [memUserRes.rows[0].user_id, `Your loan application for ₱${finalPrincipal.toLocaleString('en-US', { minimumFractionDigits: 2 })} has been approved and disbursed${deductionMsg}. You can view your repayment schedule and deduction voucher in your portal.`]
      );
    }

    // 6. Check Voucher Integration (Synchronize check voucher in Disbursement module)
    try {
      await syncLoanCheckVoucher(client, id);
    } catch (cvErr) {
      console.warn('Check voucher sync notice on loan disbursement:', cvErr.message);
    }

    await client.query('COMMIT');

    res.status(200).json({
      success: true,
      message: 'Loan disbursed successfully. Amortization schedule generated.',
      loan: updatedLoanResult.rows[0],
      schedule,
      net_proceeds: netProceeds,
      total_deductions: totalDeductions,
      deductions: deductionsList
    });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};

// @desc    Get all loans (with filtering)
// @route   GET /api/loans
// @access  Protected
export const getLoans = async (req, res, next) => {
  try {
    const { member_id, status, search, sort_by } = req.query;

    // RBAC: Member can only view their own loans
    if (req.user.role === 'member') {
      const memberCheck = await query('SELECT id FROM members WHERE user_id = $1', [req.user.id]);
      if (memberCheck.rowCount === 0) {
        return res.status(403).json({
          success: false,
          error: { message: 'No member profile associated with this account.' }
        });
      }
      
      const ownMemberId = memberCheck.rows[0].id;
      let queryText = `
        SELECT 
          l.*, 
          lp.name as product_name,
          m.first_name,
          m.middle_name,
          m.last_name,
          m.member_no,
          m.phone,
          m.age,
          m.date_of_birth,
          m.membership_type,
          COALESCE((SELECT SUM(rs.principal_paid + rs.interest_paid) FROM repayment_schedules rs WHERE rs.loan_id = l.id), 0) as total_paid,
          COALESCE((SELECT SUM(rs.total_due - (rs.principal_paid + rs.interest_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id), l.principal_amount) as remaining_balance,
          COALESCE((SELECT SUM(rs.total_due) FROM repayment_schedules rs WHERE rs.loan_id = l.id), l.principal_amount) as total_due,
          COALESCE((SELECT SUM(GREATEST(0, rs.principal_due - rs.principal_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id), l.principal_amount) as remaining_principal,
          COALESCE((SELECT SUM(GREATEST(0, rs.interest_due - rs.interest_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id), 0) as remaining_interest,
          COALESCE((SELECT SUM(COALESCE(rs.fines_due, 0) + CASE WHEN rs.due_date < CURRENT_DATE AND rs.status IN ('unpaid', 'partially_paid') THEN ROUND(((rs.total_due - (rs.principal_paid + rs.interest_paid)) * 0.02)::numeric, 2) ELSE 0 END) FROM repayment_schedules rs WHERE rs.loan_id = l.id), 0) + COALESCE(l.total_fines, 0) as total_fines,
          (SELECT rs.due_date FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid') ORDER BY rs.installment_number ASC LIMIT 1) as next_due_date,
          (SELECT rs.due_date FROM repayment_schedules rs WHERE rs.loan_id = l.id ORDER BY rs.installment_number ASC LIMIT 1) as first_due_date,
          (SELECT (rs.total_due - (rs.principal_paid + rs.interest_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid') ORDER BY rs.installment_number ASC LIMIT 1) as current_month_amortization,
          (SELECT rs.installment_number FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid') ORDER BY rs.installment_number ASC LIMIT 1) as current_installment_number,
          (SELECT COUNT(*) FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid'))::int as unpaid_installments_count,
          (SELECT COUNT(*) FROM repayment_schedules rs WHERE rs.loan_id = l.id)::int as total_installments_count
        FROM loans l 
        JOIN loan_products lp ON l.loan_product_id = lp.id 
        LEFT JOIN members m ON l.member_id = m.id
        WHERE l.member_id = $1
      `;
      const params = [ownMemberId];
      let paramIndex = 2;

      if (status) {
        queryText += ` AND l.status = $${paramIndex}`;
        params.push(status);
        paramIndex++;
      } else {
        queryText += " AND l.status != 'rejected'";
      }

      if (sort_by === 'laf_asc') {
        queryText += ` ORDER BY 
          CASE WHEN l.laf_no ~ '^[0-9]+-[0-9]+$' THEN CAST(SPLIT_PART(l.laf_no, '-', 1) AS INTEGER) ELSE 999999 END ASC,
          CASE WHEN l.laf_no ~ '^[0-9]+-[0-9]+$' THEN CAST(SPLIT_PART(l.laf_no, '-', 2) AS INTEGER) ELSE 999999 END ASC,
          l.laf_no ASC NULLS LAST`;
      } else if (sort_by === 'laf_desc') {
        queryText += ` ORDER BY 
          CASE WHEN l.laf_no ~ '^[0-9]+-[0-9]+$' THEN CAST(SPLIT_PART(l.laf_no, '-', 1) AS INTEGER) ELSE -1 END DESC,
          CASE WHEN l.laf_no ~ '^[0-9]+-[0-9]+$' THEN CAST(SPLIT_PART(l.laf_no, '-', 2) AS INTEGER) ELSE -1 END DESC,
          l.laf_no DESC NULLS LAST`;
      } else {
        queryText += ' ORDER BY l.disbursed_at ASC NULLS LAST, l.created_at DESC';
      }

      const result = await query(queryText, params);
      return res.status(200).json({
        success: true,
        data: result.rows
      });
    }

    // Admin/Manager view
    let queryText = `
      SELECT 
        l.*, 
        lp.name as product_name, 
        m.first_name, 
        m.middle_name,
        m.last_name,
        m.member_no,
        m.phone,
        m.age,
        m.date_of_birth,
        m.membership_type,
        COALESCE((SELECT SUM(rs.principal_paid + rs.interest_paid) FROM repayment_schedules rs WHERE rs.loan_id = l.id), 0) as total_paid,
        COALESCE((SELECT SUM(rs.total_due - (rs.principal_paid + rs.interest_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id), l.principal_amount) as remaining_balance,
        COALESCE((SELECT SUM(rs.total_due) FROM repayment_schedules rs WHERE rs.loan_id = l.id), l.principal_amount) as total_due,
        COALESCE((SELECT SUM(GREATEST(0, rs.principal_due - rs.principal_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id), l.principal_amount) as remaining_principal,
        COALESCE((SELECT SUM(GREATEST(0, rs.interest_due - rs.interest_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id), 0) as remaining_interest,
        COALESCE((SELECT SUM(COALESCE(rs.fines_due, 0) + CASE WHEN rs.due_date < CURRENT_DATE AND rs.status IN ('unpaid', 'partially_paid') THEN ROUND(((rs.total_due - (rs.principal_paid + rs.interest_paid)) * 0.02)::numeric, 2) ELSE 0 END) FROM repayment_schedules rs WHERE rs.loan_id = l.id), 0) + COALESCE(l.total_fines, 0) as total_fines,
          (SELECT rs.due_date FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid') ORDER BY rs.installment_number ASC LIMIT 1) as next_due_date,
          (SELECT rs.due_date FROM repayment_schedules rs WHERE rs.loan_id = l.id ORDER BY rs.installment_number ASC LIMIT 1) as first_due_date,
          (SELECT (rs.total_due - (rs.principal_paid + rs.interest_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid') ORDER BY rs.installment_number ASC LIMIT 1) as current_month_amortization,
          (SELECT rs.installment_number FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid') ORDER BY rs.installment_number ASC LIMIT 1) as current_installment_number,
          (SELECT COUNT(*) FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid'))::int as unpaid_installments_count,
          (SELECT COUNT(*) FROM repayment_schedules rs WHERE rs.loan_id = l.id)::int as total_installments_count
      FROM loans l
      LEFT JOIN loan_products lp ON l.loan_product_id = lp.id
      LEFT JOIN members m ON l.member_id = m.id
      WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;

    if (member_id) {
      queryText += ` AND l.member_id = $${paramIndex}`;
      params.push(member_id);
      paramIndex++;
    }

    if (status) {
      if (status === 'disbursed') {
        queryText += " AND l.status IN ('disbursed', 'approved', 'active')";
      } else {
        queryText += ` AND l.status = $${paramIndex}`;
        params.push(status);
        paramIndex++;
      }
    } else {
      queryText += " AND l.status != 'rejected'";
    }

    if (search) {
      queryText += ` AND (
        m.first_name ILIKE $${paramIndex} OR 
        m.last_name ILIKE $${paramIndex} OR 
        COALESCE(m.member_no, '') ILIKE $${paramIndex} OR 
        COALESCE(l.laf_no, '') ILIKE $${paramIndex} OR 
        lp.name ILIKE $${paramIndex} OR
        CAST(l.id AS TEXT) ILIKE $${paramIndex}
      )`;
      params.push(`%${search}%`);
      paramIndex++;
    }

    if (sort_by === 'laf_asc') {
      queryText += ` ORDER BY 
        CASE WHEN l.laf_no ~ '^[0-9]+-[0-9]+$' THEN CAST(SPLIT_PART(l.laf_no, '-', 1) AS INTEGER) ELSE 999999 END ASC,
        CASE WHEN l.laf_no ~ '^[0-9]+-[0-9]+$' THEN CAST(SPLIT_PART(l.laf_no, '-', 2) AS INTEGER) ELSE 999999 END ASC,
        l.laf_no ASC NULLS LAST`;
    } else if (sort_by === 'laf_desc') {
      queryText += ` ORDER BY 
        CASE WHEN l.laf_no ~ '^[0-9]+-[0-9]+$' THEN CAST(SPLIT_PART(l.laf_no, '-', 1) AS INTEGER) ELSE -1 END DESC,
        CASE WHEN l.laf_no ~ '^[0-9]+-[0-9]+$' THEN CAST(SPLIT_PART(l.laf_no, '-', 2) AS INTEGER) ELSE -1 END DESC,
        l.laf_no DESC NULLS LAST`;
    } else if (member_id) {
      queryText += ' ORDER BY l.disbursed_at ASC NULLS LAST, l.created_at ASC';
    } else {
      queryText += ' ORDER BY l.created_at DESC';
    }

    const result = await query(queryText, params);

    res.status(200).json({
      success: true,
      data: result.rows
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single loan details with installment schedules and payments
// @route   GET /api/loans/:id
// @access  Protected
export const getLoanById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const loanResult = await query(
      `SELECT l.*, lp.name as product_name, m.first_name, m.middle_name, m.last_name, m.member_no, m.phone,
         COALESCE((SELECT SUM(rs.principal_paid + rs.interest_paid) FROM repayment_schedules rs WHERE rs.loan_id = l.id), 0) as total_paid,
         COALESCE((SELECT SUM(rs.total_due - (rs.principal_paid + rs.interest_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id), l.principal_amount) as remaining_balance,
         COALESCE((SELECT SUM(rs.total_due) FROM repayment_schedules rs WHERE rs.loan_id = l.id), l.principal_amount) as total_due,
         COALESCE((SELECT SUM(GREATEST(0, rs.principal_due - rs.principal_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id), l.principal_amount) as remaining_principal,
         COALESCE((SELECT SUM(GREATEST(0, rs.interest_due - rs.interest_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id), 0) as remaining_interest,
         COALESCE((SELECT SUM(COALESCE(rs.fines_due, 0) + CASE WHEN rs.due_date < CURRENT_DATE AND rs.status IN ('unpaid', 'partially_paid') THEN ROUND(((rs.total_due - (rs.principal_paid + rs.interest_paid)) * 0.02)::numeric, 2) ELSE 0 END) FROM repayment_schedules rs WHERE rs.loan_id = l.id), 0) + COALESCE(l.total_fines, 0) as total_fines,
          (SELECT rs.due_date FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid') ORDER BY rs.installment_number ASC LIMIT 1) as next_due_date,
          (SELECT rs.due_date FROM repayment_schedules rs WHERE rs.loan_id = l.id ORDER BY rs.installment_number ASC LIMIT 1) as first_due_date,
          (SELECT (rs.total_due - (rs.principal_paid + rs.interest_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid') ORDER BY rs.installment_number ASC LIMIT 1) as current_month_amortization,
          (SELECT rs.installment_number FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid') ORDER BY rs.installment_number ASC LIMIT 1) as current_installment_number,
          (SELECT COUNT(*) FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid'))::int as unpaid_installments_count,
          (SELECT COUNT(*) FROM repayment_schedules rs WHERE rs.loan_id = l.id)::int as total_installments_count
       FROM loans l
       LEFT JOIN loan_products lp ON l.loan_product_id = lp.id
       LEFT JOIN members m ON l.member_id = m.id
       WHERE l.id = $1`,
      [id]
    );

    if (loanResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: { message: 'Loan not found.' }
      });
    }

    const loan = loanResult.rows[0];

    // RBAC: Member can only view their own loan
    if (req.user.role === 'member') {
      const memberCheck = await query('SELECT id FROM members WHERE user_id = $1', [req.user.id]);
      if (memberCheck.rowCount === 0 || memberCheck.rows[0].id !== loan.member_id) {
        return res.status(403).json({
          success: false,
          error: { message: 'Unauthorized access to this loan.' }
        });
      }
    }

    // Fetch schedules
    let schedules = await query(
      'SELECT * FROM repayment_schedules WHERE loan_id = $1 ORDER BY installment_number ASC',
      [id]
    );

    // If no schedules exist in DB yet (e.g. booked earlier), generate and persist them!
    if (schedules.rowCount === 0 && (loan.status === 'approved' || loan.status === 'disbursed')) {
      try {
        const generated = generateLoanSchedules(loan);
        const insertInstallment = `
          INSERT INTO repayment_schedules (loan_id, installment_number, due_date, principal_due, interest_due, total_due, status)
          VALUES ($1, $2, $3, $4, $5, $6, 'unpaid')
          ON CONFLICT (loan_id, installment_number) DO NOTHING
        `;
        for (const inst of generated) {
          await query(insertInstallment, [
            id,
            inst.installment_number,
            inst.due_date,
            inst.principal_due,
            inst.interest_due,
            inst.total_due
          ]);
        }
        schedules = await query(
          'SELECT * FROM repayment_schedules WHERE loan_id = $1 ORDER BY installment_number ASC',
          [id]
        );
      } catch (autoGenErr) {
        console.warn('Auto-generation of schedules for loan', id, 'warning:', autoGenErr.message);
      }
    }

    // Fetch payments with allocated principal & interest breakdowns
    const payments = await query(
      `SELECT lp.*, 
         COALESCE((SELECT SUM(principal_allocated) FROM loan_payment_allocations WHERE loan_payment_id = lp.id), 0) as principal_paid,
         COALESCE((SELECT SUM(interest_allocated) FROM loan_payment_allocations WHERE loan_payment_id = lp.id), 0) as interest_paid
       FROM loan_payments lp 
       WHERE lp.loan_id = $1 
       ORDER BY lp.payment_date DESC`,
      [id]
    );

    res.status(200).json({
      success: true,
      data: {
        ...loan,
        schedule: schedules.rows,
        payments: payments.rows
      }
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// 3. REPAYMENT postings ENGINE
// ==========================================

// @desc    Post a loan repayment and allocate funds across schedules (interest first, then principal)
// @route   POST /api/loans/repayments
// @access  Protected (Admin, Manager)
export const postRepayment = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { loan_id, amount, payment_method, reference_no } = req.body;

    if (!loan_id || !amount || !payment_method) {
      return res.status(400).json({
        success: false,
        error: { message: 'Please provide loan_id, amount, and payment_method.' }
      });
    }

    const payAmount = parseFloat(amount);
    if (payAmount <= 0) {
      return res.status(400).json({
        success: false,
        error: { message: 'Payment amount must be greater than zero.' }
      });
    }

    await client.query('BEGIN');

    // Verify loan is disbursed/active
    const loanCheck = await client.query('SELECT status FROM loans WHERE id = $1 FOR UPDATE', [loan_id]);
    if (loanCheck.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        error: { message: 'Loan not found.' }
      });
    }

    const loan = loanCheck.rows[0];
    if (loan.status !== 'disbursed' && loan.status !== 'defaulted') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        error: { message: `Repayments can only be posted to active loans. Current loan status is: ${loan.status}` }
      });
    }

    // 1. Record payment transaction
    const insertPayment = `
      INSERT INTO loan_payments (loan_id, amount, payment_method, reference_no)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;
    const paymentResult = await client.query(insertPayment, [
      loan_id,
      payAmount,
      payment_method,
      reference_no || null
    ]);
    const newPayment = paymentResult.rows[0];

    // 2. Fetch all unpaid or partially paid schedules sorted by date/installment number
    const scheduleQuery = `
      SELECT * FROM repayment_schedules 
      WHERE loan_id = $1 AND status IN ('unpaid', 'partially_paid')
      ORDER BY installment_number ASC 
      FOR UPDATE
    `;
    const schedulesResult = await client.query(scheduleQuery, [loan_id]);

    let outstandingPayment = payAmount;
    const allocations = [];

    // Loop through each schedule item and allocate payment: interest first, then principal
    for (const sched of schedulesResult.rows) {
      if (outstandingPayment <= 0) break;

      const schedId = sched.id;
      const interestDue = parseFloat(sched.interest_due);
      const interestPaid = parseFloat(sched.interest_paid);
      const principalDue = parseFloat(sched.principal_due);
      const principalPaid = parseFloat(sched.principal_paid);

      const remainingInterest = Math.round((interestDue - interestPaid) * 100) / 100;
      const remainingPrincipal = Math.round((principalDue - principalPaid) * 100) / 100;

      let allocatedInterest = 0;
      let allocatedPrincipal = 0;

      // A. Allocate to Interest First
      if (remainingInterest > 0) {
        allocatedInterest = Math.min(outstandingPayment, remainingInterest);
        allocatedInterest = Math.round(allocatedInterest * 100) / 100;
        outstandingPayment = Math.round((outstandingPayment - allocatedInterest) * 100) / 100;
      }

      // B. Allocate to Principal Next
      if (outstandingPayment > 0 && remainingPrincipal > 0) {
        allocatedPrincipal = Math.min(outstandingPayment, remainingPrincipal);
        allocatedPrincipal = Math.round(allocatedPrincipal * 100) / 100;
        outstandingPayment = Math.round((outstandingPayment - allocatedPrincipal) * 100) / 100;
      }

      // If any allocation was made, update schedule item and save details
      if (allocatedInterest > 0 || allocatedPrincipal > 0) {
        const newInterestPaid = Math.round((interestPaid + allocatedInterest) * 100) / 100;
        const newPrincipalPaid = Math.round((principalPaid + allocatedPrincipal) * 100) / 100;
        
        let newStatus = 'partially_paid';
        if (newInterestPaid === interestDue && newPrincipalPaid === principalDue) {
          newStatus = 'paid';
        }

        // Update repayment schedule
        const updateSched = `
          UPDATE repayment_schedules
          SET interest_paid = $1, principal_paid = $2, status = $3, updated_at = CURRENT_TIMESTAMP
          WHERE id = $4
        `;
        await client.query(updateSched, [newInterestPaid, newPrincipalPaid, newStatus, schedId]);

        // Insert allocation record
        const insertAlloc = `
          INSERT INTO loan_payment_allocations (loan_payment_id, repayment_schedule_id, principal_allocated, interest_allocated)
          VALUES ($1, $2, $3, $4)
          RETURNING *
        `;
        const allocResult = await client.query(insertAlloc, [
          newPayment.id,
          schedId,
          allocatedPrincipal,
          allocatedInterest
        ]);
        allocations.push(allocResult.rows[0]);
      }
    }

    // 3. Handle overpayments (if any remaining payment is left over after clearing all current schedules)
    if (outstandingPayment > 0) {
      // Find the last schedule installment to dump the extra funds as advanced principal reduction
      const lastInstallmentResult = await client.query(
        'SELECT id, principal_paid, principal_due FROM repayment_schedules WHERE loan_id = $1 ORDER BY installment_number DESC LIMIT 1 FOR UPDATE',
        [loan_id]
      );
      if (lastInstallmentResult.rowCount > 0) {
        const lastInst = lastInstallmentResult.rows[0];
        const newPrincipalPaid = parseFloat(lastInst.principal_paid) + outstandingPayment;
        
        await client.query(
          "UPDATE repayment_schedules SET principal_paid = $1, status = 'paid', updated_at = CURRENT_TIMESTAMP WHERE id = $2",
          [newPrincipalPaid, lastInst.id]
        );

        await client.query(
          "INSERT INTO loan_payment_allocations (loan_payment_id, repayment_schedule_id, principal_allocated, interest_allocated) VALUES ($1, $2, $3, 0.00)",
          [newPayment.id, lastInst.id, outstandingPayment]
        );
      }
    }

    // 4. Check if the entire loan is fully paid
    const remainingUnpaidSchedules = await client.query(
      "SELECT id FROM repayment_schedules WHERE loan_id = $1 AND status != 'paid'",
      [loan_id]
    );

    if (remainingUnpaidSchedules.rowCount === 0) {
      await client.query("UPDATE loans SET status = 'fully_paid', updated_at = CURRENT_TIMESTAMP WHERE id = $1", [loan_id]);
    }

    await client.query('COMMIT');

    res.status(201).json({
      success: true,
      message: 'Repayment posted and allocated successfully.',
      payment: newPayment,
      allocations
    });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};

// @desc    Get all loan repayment logs (with member, loan, and allocation details)
// @route   GET /api/loans/repayments
// @access  Private (Admin, Staff, Member)
export const getRepayments = async (req, res, next) => {
  try {
    const { loan_id, member_id, search, payment_method } = req.query;

    let sql = `
      SELECT 
        lp.id,
        lp.loan_id,
        lp.amount,
        lp.payment_date,
        lp.payment_method,
        lp.reference_no,
        lp.created_at,
        l.laf_no,
        l.status as loan_status,
        l.principal_amount,
        COALESCE((SELECT SUM(rs.total_due - (rs.principal_paid + rs.interest_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id), l.principal_amount) as remaining_balance,
        lp_prod.name as product_name,
        m.id as member_id,
        m.first_name,
        m.middle_name,
        m.last_name,
        m.member_no,
        COALESCE((SELECT SUM(principal_allocated) FROM loan_payment_allocations WHERE loan_payment_id = lp.id), 0) as principal_paid,
        COALESCE((SELECT SUM(interest_allocated) FROM loan_payment_allocations WHERE loan_payment_id = lp.id), 0) as interest_paid
      FROM loan_payments lp
      JOIN loans l ON lp.loan_id = l.id
      JOIN members m ON l.member_id = m.id
      LEFT JOIN loan_products lp_prod ON l.loan_product_id = lp_prod.id
      WHERE 1=1
    `;

    const params = [];

    // Security: Regular members can only view payments related to their own loans
    if (req.user.role === 'member') {
      const memberCheck = await query('SELECT id FROM members WHERE user_id = $1', [req.user.id]);
      if (memberCheck.rowCount === 0) {
        return res.status(200).json({
          success: true,
          count: 0,
          data: []
        });
      }
      params.push(memberCheck.rows[0].id);
      sql += ` AND l.member_id = $${params.length}`;
    } else if (member_id) {
      params.push(member_id);
      sql += ` AND l.member_id = $${params.length}`;
    }

    if (loan_id) {
      params.push(loan_id);
      sql += ` AND lp.loan_id = $${params.length}`;
    }

    if (payment_method && payment_method !== 'all') {
      params.push(payment_method);
      sql += ` AND LOWER(lp.payment_method) = LOWER($${params.length})`;
    }

    if (search) {
      params.push(`%${search.trim()}%`);
      sql += ` AND (
        m.first_name ILIKE $${params.length} OR
        m.last_name ILIKE $${params.length} OR
        COALESCE(m.member_no, '') ILIKE $${params.length} OR
        COALESCE(lp.reference_no, '') ILIKE $${params.length} OR
        COALESCE(l.laf_no, '') ILIKE $${params.length} OR
        lp.id::text ILIKE $${params.length} OR
        lp.loan_id::text ILIKE $${params.length}
      )`;
    }

    sql += ` ORDER BY lp.payment_date DESC`;

    const result = await query(sql, params);

    res.status(200).json({
      success: true,
      count: result.rowCount,
      data: result.rows
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Reject a pending loan application with underwriter remarks
// @route   PATCH /api/loans/:id/reject
// @access  Protected (Admin, Manager)
export const rejectLoanApplication = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { remarks } = req.body;

    await client.query('BEGIN');

    const loanCheck = await client.query('SELECT status, principal_amount FROM loans WHERE id = $1 FOR UPDATE', [id]);
    if (loanCheck.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        error: { message: 'Loan application not found.' }
      });
    }

    const loan = loanCheck.rows[0];

    if (loan.status !== 'pending_approval' && loan.status !== 'approved') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        error: { message: `Only pending or approved applications can be rejected. Current status: ${loan.status}` }
      });
    }

    // Create notification for member user before removal
    const memUserRes = await client.query('SELECT user_id FROM members WHERE id = $1', [loan.member_id]);
    if (memUserRes.rows.length > 0 && memUserRes.rows[0].user_id) {
      const reasonText = remarks ? ` Remarks: ${remarks}` : '';
      await client.query(
        `INSERT INTO notifications (user_id, title, message, type)
         VALUES ($1, 'Loan Application Decision', $2, 'loan_decision')`,
        [memUserRes.rows[0].user_id, `Your loan application for ₱${parseFloat(loan.principal_amount).toLocaleString()} was rejected.${reasonText}`]
      );
    }

    // Permanently remove the rejected loan application, check vouchers, and schedules
    await client.query('DELETE FROM check_vouchers WHERE loan_id = $1', [id]);
    await client.query('DELETE FROM repayment_schedules WHERE loan_id = $1', [id]);
    await client.query('DELETE FROM loans WHERE id = $1', [id]);

    await client.query('COMMIT');

    res.status(200).json({
      success: true,
      message: 'Loan application has been officially rejected and removed from the list.',
      data: {
        loan_id: id,
        status: 'removed',
        underwriter_remarks: remarks || 'No remarks provided.'
      }
    });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};

// @desc    Get system-wide loan portfolio performance and credit risk metrics
// @route   GET /api/loans/metrics/summary
// @access  Protected (Admin, Manager)
export const getLoanMetricsSummary = async (req, res, next) => {
  try {
    // Aggregates high-level credit metrics across the entire database layout
    const metricsQuery = `
      SELECT
        -- Total number of all active loans disbursed
        COUNT(CASE WHEN status IN ('disbursed', 'approved', 'active') THEN 1 END) as active_loans_count,

        -- Total number of fully paid loans
        COUNT(CASE WHEN status = 'paid' THEN 1 END) as paid_loans_count,
        
        -- Total principal capital deployed across active loans
        COALESCE(SUM(CASE WHEN status IN ('disbursed', 'approved', 'active') THEN principal_amount ELSE 0 END), 0) as total_capital_deployed,

        -- Remaining principal balance across active loans only (avoids paid loans dragging active balance to 0)
        COALESCE((
          SELECT SUM(GREATEST(0, l2.principal_amount - COALESCE((
            SELECT SUM(rs2.principal_paid) FROM repayment_schedules rs2 WHERE rs2.loan_id = l2.id
          ), 0)))
          FROM loans l2
          WHERE l2.status IN ('disbursed', 'approved', 'active')
        ), 0) as active_outstanding_principal,
        
        -- Cumulative principal recovered through payments
        COALESCE(
          (SELECT SUM(principal_paid) FROM repayment_schedules WHERE status = 'paid' OR status = 'partially_paid'), 
          0
        ) as total_principal_recovered,

        -- Cumulative interest earned/collected so far
        COALESCE(
          (SELECT SUM(interest_paid) FROM repayment_schedules), 
          0
        ) as total_interest_earned,

        -- Total repayments collected from loan_payments
        COALESCE((SELECT SUM(amount) FROM loan_payments), 0) as total_repayments_collected,
        COALESCE((SELECT COUNT(*) FROM loan_payments), 0) as total_payments_count,
        COALESCE((SELECT SUM(amount) FROM loan_payments WHERE payment_date::date = CURRENT_DATE), 0) as today_repayments,
        COALESCE((SELECT SUM(amount) FROM loan_payments WHERE DATE_TRUNC('month', payment_date) = DATE_TRUNC('month', CURRENT_DATE)), 0) as month_repayments,
        COALESCE((SELECT SUM(amount) FROM loan_payments WHERE EXTRACT(YEAR FROM payment_date) = EXTRACT(YEAR FROM CURRENT_DATE)), 0) as year_repayments,

        -- Total number of applications requiring underwriter review
        COUNT(CASE WHEN status = 'pending_approval' THEN 1 END) as pending_applications_count,

        -- Total number of defaulted/delinquent accounts
        COUNT(CASE WHEN status = 'defaulted' THEN 1 END) as defaulted_loans_count
      FROM loans
    `;

    const result = await query(metricsQuery);
    const metrics = result.rows[0];

    const totalDeployed = parseFloat(metrics.total_capital_deployed);
    const totalRecovered = parseFloat(metrics.total_principal_recovered);
    const totalOutstandingPrincipal = parseFloat(metrics.active_outstanding_principal);

    res.status(200).json({
      success: true,
      data: {
        portfolio_health: {
          active_loans: parseInt(metrics.active_loans_count, 10),
          paid_loans: parseInt(metrics.paid_loans_count, 10),
          defaulted_loans: parseInt(metrics.defaulted_loans_count, 10),
          pending_applications: parseInt(metrics.pending_applications_count, 10),
          total_payments_count: parseInt(metrics.total_payments_count, 10)
        },
        ledger_aggregates: {
          total_capital_deployed: totalDeployed,
          total_principal_recovered: totalRecovered,
          current_outstanding_balance: totalOutstandingPrincipal,
          total_interest_earned: parseFloat(metrics.total_interest_earned),
          total_repayments_collected: parseFloat(metrics.total_repayments_collected),
          today_repayments: parseFloat(metrics.today_repayments),
          month_repayments: parseFloat(metrics.month_repayments),
          year_repayments: parseFloat(metrics.year_repayments)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get repayment and interest paid summary by day, month, or year
// @route   GET /api/loans/repayments/summary
// @access  Protected (Admin, Staff)
export const getRepaymentSummary = async (req, res, next) => {
  try {
    const period = ['day', 'month', 'year'].includes(req.query.period) ? req.query.period : 'month';
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const defaultDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const defaultMonth = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
    const defaultYear = `${now.getFullYear()}`;

    const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || '')) ? String(req.query.date) : defaultDate;
    const selectedMonth = /^\d{4}-\d{2}$/.test(String(req.query.month || '')) ? String(req.query.month) : defaultMonth;
    const selectedYear = /^\d{4}$/.test(String(req.query.year || '')) ? parseInt(String(req.query.year), 10) : parseInt(defaultYear, 10);

    let whereClause = '';
    const params = [];
    if (period === 'day') {
      params.push(selectedDate);
      whereClause = `lp.payment_date::date = $1::date`;
    } else if (period === 'month') {
      const [yr, mo] = selectedMonth.split('-').map(Number);
      params.push(yr, mo);
      whereClause = `EXTRACT(YEAR FROM lp.payment_date) = $1 AND EXTRACT(MONTH FROM lp.payment_date) = $2`;
    } else {
      params.push(selectedYear);
      whereClause = `EXTRACT(YEAR FROM lp.payment_date) = $1`;
    }

    const baseSelect = `
      WITH payment_allocs AS (
        SELECT
          lp.id,
          lp.loan_id,
          lp.amount,
          lp.payment_date,
          lp.payment_method,
          lp.reference_no,
          lp.created_at,
          l.laf_no,
          l.member_id,
          COALESCE(lprod.name, 'General Loan') AS product_name,
          TRIM(CONCAT(m.last_name, ', ', m.first_name)) AS member_name,
          m.member_no,
          COALESCE(alloc.principal_paid, 0) AS principal_paid,
          COALESCE(alloc.interest_paid, 0) AS interest_paid
        FROM loan_payments lp
        JOIN loans l ON lp.loan_id = l.id
        JOIN members m ON l.member_id = m.id
        LEFT JOIN loan_products lprod ON l.loan_product_id = lprod.id
        LEFT JOIN (
          SELECT
            loan_payment_id,
            SUM(principal_allocated) AS principal_paid,
            SUM(interest_allocated) AS interest_paid
          FROM loan_payment_allocations
          GROUP BY loan_payment_id
        ) alloc ON alloc.loan_payment_id = lp.id
      )
    `;

    const [summaryRes, comparisonRes, byProductRes, byMethodRes, timelineRes, txRes] = await Promise.all([
      query(
        `${baseSelect}
         SELECT
           COALESCE(SUM(amount), 0) AS total_repayment,
           COALESCE(SUM(principal_paid), 0) AS principal_paid,
           COALESCE(SUM(interest_paid), 0) AS interest_paid,
           COUNT(*)::int AS payment_count,
           COUNT(DISTINCT member_id)::int AS unique_borrowers,
           COALESCE(AVG(amount), 0) AS avg_payment
         FROM payment_allocs lp
         WHERE ${whereClause}`,
        params
      ),
      query(
        `${baseSelect}
         SELECT
           COALESCE(SUM(CASE WHEN payment_date::date = CURRENT_DATE THEN amount ELSE 0 END), 0) AS today_total,
           COALESCE(SUM(CASE WHEN payment_date::date = CURRENT_DATE THEN principal_paid ELSE 0 END), 0) AS today_principal,
           COALESCE(SUM(CASE WHEN payment_date::date = CURRENT_DATE THEN interest_paid ELSE 0 END), 0) AS today_interest,
           COUNT(CASE WHEN payment_date::date = CURRENT_DATE THEN 1 END)::int AS today_count,

           COALESCE(SUM(CASE WHEN DATE_TRUNC('month', payment_date) = DATE_TRUNC('month', CURRENT_DATE) THEN amount ELSE 0 END), 0) AS month_total,
           COALESCE(SUM(CASE WHEN DATE_TRUNC('month', payment_date) = DATE_TRUNC('month', CURRENT_DATE) THEN principal_paid ELSE 0 END), 0) AS month_principal,
           COALESCE(SUM(CASE WHEN DATE_TRUNC('month', payment_date) = DATE_TRUNC('month', CURRENT_DATE) THEN interest_paid ELSE 0 END), 0) AS month_interest,
           COUNT(CASE WHEN DATE_TRUNC('month', payment_date) = DATE_TRUNC('month', CURRENT_DATE) THEN 1 END)::int AS month_count,

           COALESCE(SUM(CASE WHEN EXTRACT(YEAR FROM payment_date) = EXTRACT(YEAR FROM CURRENT_DATE) THEN amount ELSE 0 END), 0) AS year_total,
           COALESCE(SUM(CASE WHEN EXTRACT(YEAR FROM payment_date) = EXTRACT(YEAR FROM CURRENT_DATE) THEN principal_paid ELSE 0 END), 0) AS year_principal,
           COALESCE(SUM(CASE WHEN EXTRACT(YEAR FROM payment_date) = EXTRACT(YEAR FROM CURRENT_DATE) THEN interest_paid ELSE 0 END), 0) AS year_interest,
           COUNT(CASE WHEN EXTRACT(YEAR FROM payment_date) = EXTRACT(YEAR FROM CURRENT_DATE) THEN 1 END)::int AS year_count
         FROM payment_allocs`
      ),
      query(
        `${baseSelect}
         SELECT
           product_name,
           COUNT(*)::int AS payment_count,
           COALESCE(SUM(amount), 0) AS total_repayment,
           COALESCE(SUM(principal_paid), 0) AS principal_paid,
           COALESCE(SUM(interest_paid), 0) AS interest_paid
         FROM payment_allocs lp
         WHERE ${whereClause}
         GROUP BY product_name
         ORDER BY total_repayment DESC`,
        params
      ),
      query(
        `${baseSelect}
         SELECT
           COALESCE(NULLIF(TRIM(payment_method), ''), 'Unspecified') AS payment_method,
           COUNT(*)::int AS payment_count,
           COALESCE(SUM(amount), 0) AS total_repayment,
           COALESCE(SUM(principal_paid), 0) AS principal_paid,
           COALESCE(SUM(interest_paid), 0) AS interest_paid
         FROM payment_allocs lp
         WHERE ${whereClause}
         GROUP BY COALESCE(NULLIF(TRIM(payment_method), ''), 'Unspecified')
         ORDER BY total_repayment DESC`,
        params
      ),
      period === 'year'
        ? query(
            `${baseSelect}
             SELECT
               EXTRACT(MONTH FROM payment_date)::int AS bucket_num,
               TO_CHAR(payment_date, 'Mon YYYY') AS label,
               TO_CHAR(payment_date, 'YYYY-MM') AS period_key,
               COUNT(*)::int AS payment_count,
               COALESCE(SUM(amount), 0) AS total_repayment,
               COALESCE(SUM(principal_paid), 0) AS principal_paid,
               COALESCE(SUM(interest_paid), 0) AS interest_paid
             FROM payment_allocs lp
             WHERE ${whereClause}
             GROUP BY EXTRACT(MONTH FROM payment_date), TO_CHAR(payment_date, 'Mon YYYY'), TO_CHAR(payment_date, 'YYYY-MM')
             ORDER BY bucket_num ASC`,
            params
          )
        : period === 'month'
        ? query(
            `${baseSelect}
             SELECT
               EXTRACT(DAY FROM payment_date)::int AS bucket_num,
               TO_CHAR(payment_date, 'Mon DD, YYYY') AS label,
               TO_CHAR(payment_date, 'YYYY-MM-DD') AS period_key,
               COUNT(*)::int AS payment_count,
               COALESCE(SUM(amount), 0) AS total_repayment,
               COALESCE(SUM(principal_paid), 0) AS principal_paid,
               COALESCE(SUM(interest_paid), 0) AS interest_paid
             FROM payment_allocs lp
             WHERE ${whereClause}
             GROUP BY EXTRACT(DAY FROM payment_date), TO_CHAR(payment_date, 'Mon DD, YYYY'), TO_CHAR(payment_date, 'YYYY-MM-DD')
             ORDER BY bucket_num ASC`,
            params
          )
        : Promise.resolve({ rows: [] }),
      query(
        `${baseSelect}
         SELECT
           id, loan_id, laf_no, member_name, member_no, product_name,
           payment_date, payment_method, reference_no,
           amount, principal_paid, interest_paid
         FROM payment_allocs lp
         WHERE ${whereClause}
         ORDER BY payment_date DESC, created_at DESC
         LIMIT 500`,
        params
      )
    ]);

    const s = summaryRes.rows[0] || {};
    const c = comparisonRes.rows[0] || {};

    res.status(200).json({
      success: true,
      data: {
        period,
        filters: { date: selectedDate, month: selectedMonth, year: selectedYear },
        summary: {
          total_repayment: parseFloat(s.total_repayment || 0),
          principal_paid: parseFloat(s.principal_paid || 0),
          interest_paid: parseFloat(s.interest_paid || 0),
          payment_count: s.payment_count || 0,
          unique_borrowers: s.unique_borrowers || 0,
          avg_payment: parseFloat(s.avg_payment || 0)
        },
        comparison: {
          today: {
            total_repayment: parseFloat(c.today_total || 0),
            principal_paid: parseFloat(c.today_principal || 0),
            interest_paid: parseFloat(c.today_interest || 0),
            payment_count: c.today_count || 0
          },
          month: {
            total_repayment: parseFloat(c.month_total || 0),
            principal_paid: parseFloat(c.month_principal || 0),
            interest_paid: parseFloat(c.month_interest || 0),
            payment_count: c.month_count || 0
          },
          year: {
            total_repayment: parseFloat(c.year_total || 0),
            principal_paid: parseFloat(c.year_principal || 0),
            interest_paid: parseFloat(c.year_interest || 0),
            payment_count: c.year_count || 0
          }
        },
        by_product: byProductRes.rows.map(r => ({
          product_name: r.product_name,
          payment_count: r.payment_count,
          total_repayment: parseFloat(r.total_repayment || 0),
          principal_paid: parseFloat(r.principal_paid || 0),
          interest_paid: parseFloat(r.interest_paid || 0)
        })),
        by_method: byMethodRes.rows.map(r => ({
          payment_method: r.payment_method,
          payment_count: r.payment_count,
          total_repayment: parseFloat(r.total_repayment || 0),
          principal_paid: parseFloat(r.principal_paid || 0),
          interest_paid: parseFloat(r.interest_paid || 0)
        })),
        timeline: timelineRes.rows.map(r => ({
          label: r.label,
          period_key: r.period_key,
          payment_count: r.payment_count,
          total_repayment: parseFloat(r.total_repayment || 0),
          principal_paid: parseFloat(r.principal_paid || 0),
          interest_paid: parseFloat(r.interest_paid || 0)
        })),
        transactions: txRes.rows.map(r => ({
          ...r,
          amount: parseFloat(r.amount || 0),
          principal_paid: parseFloat(r.principal_paid || 0),
          interest_paid: parseFloat(r.interest_paid || 0)
        }))
      }
    });
  } catch (error) {
    next(error);
  }
};


// @desc    Get loan history specific to logged-in user profile
// @route   GET /api/loans/my-history
// @access  Protected (Member)
export const getMyLoanHistory = async (req, res, next) => {
  try {
    const userId = req.user.id;

    // 1. Resolve member profile ID attached to current user
    const memberResult = await query('SELECT id FROM members WHERE user_id = $1', [userId]);
    if (memberResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: { message: 'No member profile associated with this account.' }
      });
    }

    const memberId = memberResult.rows[0].id;

    // 2. Query member's loan history along with aggregate repayment totals
    const historyQuery = `
      SELECT 
        l.id,
        l.principal_amount,
        l.interest_rate,
        l.term_months,
        l.amortization_type,
        l.status,
        l.disbursed_at,
        l.maturity_date,
        l.created_at,
        lp.name AS product_name,
        COALESCE(SUM(rs.principal_paid), 0) AS total_principal_paid,
        COALESCE(SUM(rs.interest_paid), 0) AS total_interest_paid,
        COALESCE(SUM(rs.total_due), 0) AS total_expected_repayment
      FROM loans l
      LEFT JOIN loan_products lp ON l.loan_product_id = lp.id
      LEFT JOIN repayment_schedules rs ON l.id = rs.loan_id
      WHERE l.member_id = $1
      GROUP BY l.id, lp.name
      ORDER BY l.created_at DESC
    `;

    const historyResult = await query(historyQuery, [memberId]);

    // 3. Format repayment metrics per loan
    const formattedHistory = historyResult.rows.map((loan) => {
      const principalPaid = parseFloat(loan.total_principal_paid);
      const interestPaid = parseFloat(loan.total_interest_paid);
      const totalPaid = principalPaid + interestPaid;
      const principal = parseFloat(loan.principal_amount);

      return {
        id: loan.id,
        product_name: loan.product_name,
        principal_amount: principal,
        interest_rate: parseFloat(loan.interest_rate),
        term_months: parseInt(loan.term_months, 10),
        amortization_type: loan.amortization_type,
        status: loan.status,
        disbursed_at: loan.disbursed_at,
        maturity_date: loan.maturity_date,
        created_at: loan.created_at,
        repayment_summary: {
          total_paid: Math.round(totalPaid * 100) / 100,
          principal_paid: Math.round(principalPaid * 100) / 100,
          interest_paid: Math.round(interestPaid * 100) / 100,
          outstanding_principal: Math.max(0, Math.round((principal - principalPaid) * 100) / 100)
        }
      };
    });

    res.status(200).json({
      success: true,
      count: formattedHistory.length,
      data: formattedHistory
      });
  } catch (error) {
    next(error);
  }
};
// =========================================
// 4. AMORTIZATION PREVIEW & CALCULATIONS
// ==========================================

// @desc    Preview amortization schedule using calculationCore (Flat Rate vs Diminishing Balance)
// @route   POST /api/loans/preview-schedule
// @access  Protected
export const previewAmortizationSchedule = async (req, res, next) => {
  try {
    const { principal_amount, interest_rate, term_months, amortization_type, start_date } = req.body;

    if (!principal_amount || interest_rate === undefined || !term_months || !amortization_type) {
      return res.status(400).json({
        success: false,
        error: { message: 'Missing required parameters: principal_amount, interest_rate, term_months, amortization_type.' }
      });
    }

    const principal = parseFloat(principal_amount);
    const rate = parseFloat(interest_rate);
    const term = parseInt(term_months, 10);
    const startDate = start_date || new Date();

    let schedule = [];
    if (amortization_type === 'diminishing_balance') {
      schedule = calculateDiminishingBalance(principal, rate, term, startDate);
    } else if (amortization_type === 'flat_rate') {
      schedule = calculateFlatRate(principal, rate, term, startDate);
    } else {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid amortization_type. Must be "flat_rate" or "diminishing_balance".' }
      });
    }

    // Summarize monetization totals directly from calculationCore's generated schedule
    const totalInterest = schedule.reduce((sum, item) => sum + item.interest_due, 0);
    const totalPrincipal = schedule.reduce((sum, item) => sum + item.principal_due, 0);
    const totalRepayment = totalPrincipal + totalInterest;

    res.status(200).json({
      success: true,
      data: {
        principal_amount: principal,
        total_interest: Math.round(totalInterest * 100) / 100,
        total_repayment: Math.round(totalRepayment * 100) / 100,
        term_months: term,
        amortization_type,
        schedule
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get state of calamity declared status
// @route   GET /api/loans/calamity-status
// @access  Protected (All logged in users)
export const getCalamityStatus = async (req, res, next) => {
  try {
    const result = await query(
      "SELECT setting_value FROM system_settings WHERE setting_key = 'state_of_calamity_declared'"
    );
    const isDeclared = result.rowCount > 0 && result.rows[0].setting_value === 'true';
    res.status(200).json({
      success: true,
      is_calamity_declared: isDeclared
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update state of calamity declared status
// @route   PATCH /api/loans/calamity-status
// @access  Protected (Admin, Staff)
export const updateCalamityStatus = async (req, res, next) => {
  try {
    const { is_calamity_declared } = req.body;
    const valueStr = is_calamity_declared ? 'true' : 'false';

    await query(
      `INSERT INTO system_settings (setting_key, setting_value, updated_at)
       VALUES ('state_of_calamity_declared', $1, CURRENT_TIMESTAMP)
       ON CONFLICT (setting_key) DO UPDATE SET setting_value = $1, updated_at = CURRENT_TIMESTAMP`,
      [valueStr]
    );

    // Record explicit audit event for state of calamity status changes
    if (req.user) {
      await query(
        `INSERT INTO audit_logs (user_id, username, action, module, method, endpoint, status_code, status, details)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          req.user.id,
          req.user.username || req.user.email || 'system_user',
          'UPDATE_CALAMITY_STATUS',
          'LOANS',
          'PATCH',
          '/api/loans/calamity-status',
          200,
          'success',
          JSON.stringify({ is_calamity_declared: Boolean(is_calamity_declared) })
        ]
      ).catch((auditErr) => {
        console.warn('Failed to insert explicit calamity audit log:', auditErr.message);
      });
    }

    res.status(200).json({
      success: true,
      is_calamity_declared: Boolean(is_calamity_declared),
      message: `State of Calamity declared status updated to ${valueStr}.`
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get Loan Tracker table editing lock status
// @route   GET /api/loans/table-edit-status
// @access  Protected (All logged in users)
export const getTableEditStatus = async (req, res, next) => {
  try {
    const result = await query(
      "SELECT setting_value FROM system_settings WHERE setting_key = 'loan_tracker_table_edit_unlocked'"
    );
    const isUnlocked = result.rowCount > 0 && result.rows[0].setting_value === 'true';
    res.status(200).json({
      success: true,
      is_table_edit_unlocked: isUnlocked
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update Loan Tracker table editing lock status (shared across Admin & Staff)
// @route   PATCH /api/loans/table-edit-status
// @access  Protected (Admin only)
export const updateTableEditStatus = async (req, res, next) => {
  try {
    const { is_table_edit_unlocked } = req.body;
    const valueStr = is_table_edit_unlocked ? 'true' : 'false';

    await query(
      `INSERT INTO system_settings (setting_key, setting_value, updated_at)
       VALUES ('loan_tracker_table_edit_unlocked', $1, CURRENT_TIMESTAMP)
       ON CONFLICT (setting_key) DO UPDATE SET setting_value = $1, updated_at = CURRENT_TIMESTAMP`,
      [valueStr]
    );

    if (req.user) {
      await query(
        `INSERT INTO audit_logs (user_id, username, action, module, method, endpoint, status_code, status, details)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          req.user.id,
          req.user.username || req.user.email || 'system_user',
          'UPDATE_TABLE_EDIT_STATUS',
          'LOANS',
          'PATCH',
          '/api/loans/table-edit-status',
          200,
          'success',
          JSON.stringify({ is_table_edit_unlocked: Boolean(is_table_edit_unlocked) })
        ]
      ).catch((auditErr) => {
        console.warn('Failed to insert table edit status audit log:', auditErr.message);
      });
    }

    res.status(200).json({
      success: true,
      is_table_edit_unlocked: Boolean(is_table_edit_unlocked),
      message: `Loan Tracker table editing ${is_table_edit_unlocked ? 'enabled' : 'locked'} for Admin and Staff.`
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update or assign LAF number for a loan (Admin/Staff only)
// @route   PATCH /api/loans/:id/laf-no
// @access  Protected (Admin, Staff)
export const updateLoanLafNo = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { laf_no } = req.body;

    if (!laf_no || !String(laf_no).trim()) {
      return res.status(400).json({
        success: false,
        error: { message: 'Please provide a valid LAF No.' }
      });
    }

    const trimmedLaf = String(laf_no).trim();
    const existingLaf = await query(
      'SELECT id FROM loans WHERE LOWER(laf_no) = LOWER($1) AND id != $2',
      [trimmedLaf, id]
    );
    if (existingLaf.rowCount > 0) {
      return res.status(400).json({
        success: false,
        error: { message: `LAF No. "${trimmedLaf}" is already assigned to another loan.` }
      });
    }

    const result = await query(
      'UPDATE loans SET laf_no = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      [trimmedLaf, id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: { message: 'Loan not found.' }
      });
    }

    res.status(200).json({
      success: true,
      message: `LAF No. successfully set to "${trimmedLaf}".`,
      data: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Manually adjust / edit member loan details
// @route   PUT /api/loans/:id
// @access  Protected (Admin, Staff)
export const updateLoanDetails = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const {
      laf_no,
      principal_amount,
      interest_rate,
      term_months,
      amortization_type,
      status,
      disbursed_at,
      maturity_date,
      co_maker_name,
      co_maker_phone,
      payment_mode,
      recalculate_schedules,
      mark_fully_paid,
      deductions,
      net_proceeds,
      total_deductions,
      custom_schedule,
      application_date,
      remarks,
      account_classification,
      purpose
    } = req.body;

    await client.query('BEGIN');

    // 1. Fetch current loan
    const loanCheck = await client.query('SELECT * FROM loans WHERE id = $1 FOR UPDATE', [id]);
    if (loanCheck.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        error: { message: 'Loan record not found.' }
      });
    }

    const currentLoan = loanCheck.rows[0];

    // 2. Validate & check duplicate LAF No if provided
    let finalLaf = currentLoan.laf_no;
    if (laf_no !== undefined && laf_no !== null) {
      const trimmedLaf = String(laf_no).trim();
      if (trimmedLaf) {
        const dupCheck = await client.query(
          'SELECT id FROM loans WHERE LOWER(laf_no) = LOWER($1) AND id != $2',
          [trimmedLaf, id]
        );
        if (dupCheck.rowCount > 0) {
          await client.query('ROLLBACK');
          return res.status(400).json({
            success: false,
            error: { message: `LAF No. "${trimmedLaf}" is already assigned to another loan.` }
          });
        }
        finalLaf = trimmedLaf;
      } else {
        finalLaf = null;
      }
    }

    // 3. Process principal amount
    const finalPrincipal = principal_amount !== undefined && !isNaN(parseFloat(principal_amount))
      ? parseFloat(principal_amount)
      : parseFloat(currentLoan.principal_amount);

    // 4. Process interest rate (handle % or decimal e.g. 2% vs 0.02)
    let finalRate = currentLoan.interest_rate;
    if (interest_rate !== undefined && !isNaN(parseFloat(interest_rate))) {
      let r = parseFloat(interest_rate);
      if (r > 1) r = r / 100;
      finalRate = r;
    }

    // 5. Process terms
    const finalTerms = term_months !== undefined && !isNaN(parseInt(term_months, 10))
      ? parseInt(term_months, 10)
      : parseInt(currentLoan.term_months, 10);

    // 6. Process amortization type
    const finalAmortType = amortization_type || currentLoan.amortization_type || 'diminishing_balance';

    // 7. Process status
    let finalStatus = status || currentLoan.status;

    // 8. Process dates
    let finalDisbursedAt = disbursed_at !== undefined
      ? (disbursed_at ? new Date(disbursed_at).toISOString() : null)
      : currentLoan.disbursed_at;

    let finalMaturityDate = maturity_date !== undefined
      ? (maturity_date ? new Date(maturity_date).toISOString().split('T')[0] : null)
      : currentLoan.maturity_date;

    // If maturity date not provided but disbursedAt and terms exist, calculate it
    if (!finalMaturityDate && finalDisbursedAt && finalTerms > 0) {
      const d = new Date(finalDisbursedAt);
      d.setMonth(d.getMonth() + finalTerms);
      finalMaturityDate = d.toISOString().split('T')[0];
    }

    // 9. Process Co-maker & payment mode
    const finalCoMakerName = co_maker_name !== undefined ? (co_maker_name ? String(co_maker_name).trim() : null) : currentLoan.co_maker_name;
    const finalCoMakerPhone = co_maker_phone !== undefined ? (co_maker_phone ? String(co_maker_phone).trim() : null) : currentLoan.co_maker_phone;
    const finalPaymentMode = payment_mode !== undefined ? (payment_mode ? String(payment_mode).trim() : null) : currentLoan.payment_mode;

    // 10. Process deductions & net proceeds
    let finalDeductionsBreakdown = currentLoan.deductions_breakdown;
    let finalTotalDeductions = currentLoan.total_deductions;
    let finalNetProceeds = currentLoan.net_proceeds;

    if (Array.isArray(deductions)) {
      const validDeds = deductions
        .filter(d => d && d.name && !isNaN(parseFloat(d.amount)) && parseFloat(d.amount) > 0)
        .map(d => ({ name: String(d.name).trim(), amount: parseFloat(d.amount) }));
      finalDeductionsBreakdown = JSON.stringify(validDeds);
      finalTotalDeductions = validDeds.reduce((sum, d) => sum + d.amount, 0);
      finalNetProceeds = Math.max(0, finalPrincipal - finalTotalDeductions);
    } else if (net_proceeds !== undefined) {
      finalNetProceeds = parseFloat(net_proceeds);
      finalTotalDeductions = total_deductions !== undefined ? parseFloat(total_deductions) : finalTotalDeductions;
    } else if (currentLoan.net_proceeds !== null && currentLoan.net_proceeds !== undefined) {
      finalNetProceeds = Math.max(0, finalPrincipal - (parseFloat(finalTotalDeductions) || 0));
    }

    // Ensure finalDeductionsBreakdown is ALWAYS a valid JSON string for PostgreSQL JSONB
    if (typeof finalDeductionsBreakdown !== 'string') {
      finalDeductionsBreakdown = JSON.stringify(finalDeductionsBreakdown || []);
    }

    // 11. Process custom schedule & application date
    let finalCustomSchedule = currentLoan.custom_schedule;
    if (custom_schedule !== undefined) {
      finalCustomSchedule = custom_schedule ? JSON.stringify(custom_schedule) : null;
    } else if (finalTerms !== currentLoan.term_months) {
      finalCustomSchedule = null;
    } else if (typeof finalCustomSchedule !== 'string' && finalCustomSchedule !== null) {
      finalCustomSchedule = JSON.stringify(finalCustomSchedule);
    }

    let finalCreatedAt = currentLoan.created_at;
    if (application_date) {
      finalCreatedAt = new Date(application_date).toISOString();
    }

    // 12. Handle 'mark_fully_paid' or setting status to 'fully_paid'
    if (mark_fully_paid || finalStatus === 'fully_paid') {
      finalStatus = 'fully_paid';
      // Mark all existing repayment schedules as paid so balance drops to 0 across the entire system
      await client.query(`
        UPDATE repayment_schedules
        SET 
          principal_paid = principal_due,
          interest_paid = interest_due,
          status = 'paid',
          updated_at = CURRENT_TIMESTAMP
        WHERE loan_id = $1 AND status != 'paid'
      `, [id]);
    } else if (recalculate_schedules && (finalStatus === 'approved' || finalStatus === 'disbursed' || finalStatus === 'pending_approval')) {
      // Check if existing payments exist
      const paymentsCheck = await client.query('SELECT COUNT(*) FROM loan_payments WHERE loan_id = $1', [id]);
      const paymentCount = parseInt(paymentsCheck.rows[0].count, 10);

      // If no payments yet, safe to recreate schedules with new terms/principal/rate/custom_schedule
      if (paymentCount === 0) {
        await client.query('DELETE FROM repayment_schedules WHERE loan_id = $1', [id]);
        const startDate = finalDisbursedAt ? new Date(finalDisbursedAt) : (finalCreatedAt ? new Date(finalCreatedAt) : new Date());
        const tempLoan = {
          principal_amount: finalPrincipal,
          interest_rate: finalRate,
          term_months: finalTerms,
          amortization_type: finalAmortType,
          custom_schedule: finalCustomSchedule,
          created_at: finalCreatedAt,
          disbursed_at: finalDisbursedAt
        };
        const newSchedule = generateLoanSchedules(tempLoan, startDate);

        const insertInstallment = `
          INSERT INTO repayment_schedules (loan_id, installment_number, due_date, principal_due, interest_due, total_due, status)
          VALUES ($1, $2, $3, $4, $5, $6, 'unpaid')
        `;
        for (const inst of newSchedule) {
          await client.query(insertInstallment, [
            id,
            inst.installment_number,
            inst.due_date,
            inst.principal_due,
            inst.interest_due,
            inst.total_due
          ]);
        }
      }
    }

    const finalAccountClassification = account_classification !== undefined
      ? (account_classification ? String(account_classification).trim() : 'Non DOSRI')
      : currentLoan.account_classification;

    const finalPurpose = purpose !== undefined
      ? (purpose ? String(purpose).trim() : null)
      : currentLoan.purpose;

    const finalRemarks = remarks !== undefined
      ? (remarks ? String(remarks).trim() : null)
      : currentLoan.remarks;

    // 11. Update loan in database
    const updateQuery = `
      UPDATE loans
      SET 
        laf_no = $1,
        principal_amount = $2,
        interest_rate = $3,
        term_months = $4,
        amortization_type = $5,
        status = $6,
        disbursed_at = $7,
        maturity_date = $8,
        co_maker_name = $9,
        co_maker_phone = $10,
        payment_mode = $11,
        net_proceeds = $12,
        total_deductions = $13,
        deductions_breakdown = $14::jsonb,
        custom_schedule = $15::jsonb,
        created_at = $16,
        account_classification = $17,
        purpose = $18,
        remarks = $19,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $20
      RETURNING *
    `;

    await client.query(updateQuery, [
      finalLaf,
      finalPrincipal,
      finalRate,
      finalTerms,
      finalAmortType,
      finalStatus,
      finalDisbursedAt,
      finalMaturityDate,
      finalCoMakerName,
      finalCoMakerPhone,
      finalPaymentMode,
      finalNetProceeds,
      finalTotalDeductions,
      finalDeductionsBreakdown,
      finalCustomSchedule,
      finalCreatedAt,
      finalAccountClassification,
      finalPurpose,
      finalRemarks,
      id
    ]);

    // 12. Record Audit Trail
    try {
      await client.query(`
        INSERT INTO audit_logs (user_id, action, module, details)
        VALUES ($1, $2, $3, $4::jsonb)
      `, [
        req.user.id,
        'LOAN_MANUAL_ADJUSTMENT',
        'loans',
        JSON.stringify({
          previous: {
            laf_no: currentLoan.laf_no,
            principal_amount: currentLoan.principal_amount,
            status: currentLoan.status,
            term_months: currentLoan.term_months,
            interest_rate: currentLoan.interest_rate
          },
          updated: {
            laf_no: finalLaf,
            principal_amount: finalPrincipal,
            status: finalStatus,
            term_months: finalTerms,
            interest_rate: finalRate
          },
          remarks: remarks || 'Manual loan correction by administrator'
        })
      ]);
    } catch (auditErr) {
      console.warn('Audit log write warning:', auditErr.message);
    }

    // Synchronize check voucher in Disbursement module with updated loan details
    try {
      await syncLoanCheckVoucher(client, id);
    } catch (cvErr) {
      console.warn('Check voucher sync notice on loan update:', cvErr.message);
    }

    await client.query('COMMIT');

    // 13. Fetch updated loan with member info & recalculated balances
    const fullRes = await query(`
      SELECT 
        l.*, 
        lp.name as product_name, 
        m.first_name, 
        m.middle_name,
        m.last_name,
        m.member_no,
        COALESCE((SELECT SUM(rs.principal_paid + rs.interest_paid) FROM repayment_schedules rs WHERE rs.loan_id = l.id), 0) as total_paid,
        COALESCE((SELECT SUM(rs.total_due - (rs.principal_paid + rs.interest_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id), l.principal_amount) as remaining_balance,
        COALESCE((SELECT SUM(rs.total_due) FROM repayment_schedules rs WHERE rs.loan_id = l.id), l.principal_amount) as total_due,
        COALESCE((SELECT SUM(GREATEST(0, rs.principal_due - rs.principal_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id), l.principal_amount) as remaining_principal,
        COALESCE((SELECT SUM(GREATEST(0, rs.interest_due - rs.interest_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id), 0) as remaining_interest,
        COALESCE((SELECT SUM(COALESCE(rs.fines_due, 0) + CASE WHEN rs.due_date < CURRENT_DATE AND rs.status IN ('unpaid', 'partially_paid') THEN ROUND(((rs.total_due - (rs.principal_paid + rs.interest_paid)) * 0.02)::numeric, 2) ELSE 0 END) FROM repayment_schedules rs WHERE rs.loan_id = l.id), 0) + COALESCE(l.total_fines, 0) as total_fines,
          (SELECT rs.due_date FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid') ORDER BY rs.installment_number ASC LIMIT 1) as next_due_date,
          (SELECT rs.due_date FROM repayment_schedules rs WHERE rs.loan_id = l.id ORDER BY rs.installment_number ASC LIMIT 1) as first_due_date,
          (SELECT (rs.total_due - (rs.principal_paid + rs.interest_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid') ORDER BY rs.installment_number ASC LIMIT 1) as current_month_amortization,
          (SELECT rs.installment_number FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid') ORDER BY rs.installment_number ASC LIMIT 1) as current_installment_number,
          (SELECT COUNT(*) FROM repayment_schedules rs WHERE rs.loan_id = l.id AND rs.status IN ('unpaid', 'partially_paid'))::int as unpaid_installments_count,
          (SELECT COUNT(*) FROM repayment_schedules rs WHERE rs.loan_id = l.id)::int as total_installments_count
      FROM loans l
      LEFT JOIN loan_products lp ON l.loan_product_id = lp.id
      LEFT JOIN members m ON l.member_id = m.id
      WHERE l.id = $1
    `, [id]);

    res.status(200).json({
      success: true,
      message: `Loan (LAF: ${finalLaf || id.slice(0, 8)}) successfully adjusted.`,
      data: fullRes.rows[0]
    });

  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};

// @desc    Delete errant or mistakenly imported loan
// @route   DELETE /api/loans/:id
// @access  Protected (Admin only)
export const deleteLoan = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    await client.query('BEGIN');

    // Check if loan exists
    const loanCheck = await client.query('SELECT * FROM loans WHERE id = $1 FOR UPDATE', [id]);
    if (loanCheck.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        error: { message: 'Loan record not found.' }
      });
    }

    const loan = loanCheck.rows[0];

    // Check if actual incoming payments exist
    const paymentsCheck = await client.query('SELECT COUNT(*) FROM loan_payments WHERE loan_id = $1', [id]);
    const paymentCount = parseInt(paymentsCheck.rows[0].count, 10);
    if (paymentCount > 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        error: { message: `Cannot delete loan with ${paymentCount} recorded payment(s). Set status to 'cancelled' instead.` }
      });
    }

    // Delete check vouchers, schedules & loan
    await client.query('DELETE FROM check_vouchers WHERE loan_id = $1', [id]);
    await client.query('DELETE FROM repayment_schedules WHERE loan_id = $1', [id]);
    await client.query('DELETE FROM loans WHERE id = $1', [id]);

    await client.query('COMMIT');

    // Audit log (performed post-commit with valid schema columns)
    try {
      await pool.query(`
        INSERT INTO audit_logs (user_id, username, action, module, details)
        VALUES ($1, $2, $3, $4, $5)
      `, [
        req.user?.id || null,
        req.user?.username || 'admin',
        'LOAN_MANUAL_DELETE',
        'loans',
        JSON.stringify({
          loan_id: String(id),
          deleted_loan: loan
        })
      ]);
    } catch (auditErr) {
      console.warn('Audit log write warning:', auditErr.message);
    }

    res.status(200).json({
      success: true,
      message: `Loan (LAF: ${loan.laf_no || id.slice(0, 8)}) successfully deleted.`
    });

  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};