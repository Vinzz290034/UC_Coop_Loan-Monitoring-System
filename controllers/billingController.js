import { query } from '../config/db.js';

// @desc    Get billing queue for upcoming dues (loans & scheduled items)
// @route   GET /api/billing/due
// @access  Protected (Admin, Manager)
export const getBillingQueue = async (req, res, next) => {
  try {
    const { start_date, end_date } = req.query;

    // Default billing period: from today to 30 days in the future
    const today = new Date().toISOString().split('T')[0];
    const defaultEnd = new Date();
    defaultEnd.setDate(defaultEnd.getDate() + 30);
    const defaultEndStr = defaultEnd.toISOString().split('T')[0];

    const startDate = start_date || today;
    const endDate = end_date || defaultEndStr;

    // Fetch repayment schedules falling due within the range
    const billingQuery = `
      SELECT 
        rs.id as schedule_id,
        rs.installment_number,
        rs.due_date,
        rs.principal_due,
        rs.interest_due,
        rs.total_due,
        rs.principal_paid,
        rs.interest_paid,
        (rs.total_due - (rs.principal_paid + rs.interest_paid)) as amount_remaining,
        rs.status as installment_status,
        l.id as loan_id,
        l.laf_no,
        l.principal_amount as loan_principal,
        l.interest_rate as loan_interest_rate,
        lp.name as product_name,
        m.id as member_id,
        m.first_name,
        m.last_name,
        m.email,
        m.phone
      FROM repayment_schedules rs
      JOIN loans l ON rs.loan_id = l.id
      JOIN loan_products lp ON l.loan_product_id = lp.id
      JOIN members m ON l.member_id = m.id
      WHERE rs.due_date BETWEEN $1 AND $2
        AND rs.status IN ('unpaid', 'partially_paid')
        AND l.status = 'disbursed'
      ORDER BY rs.due_date ASC, m.last_name ASC
    `;

    const result = await query(billingQuery, [startDate, endDate]);

    // Calculate aggregated billing totals for the period
    let totalPrincipalDue = 0;
    let totalInterestDue = 0;
    let totalAmountRemaining = 0;

    result.rows.forEach(row => {
      totalPrincipalDue += parseFloat(row.principal_due - row.principal_paid);
      totalInterestDue += parseFloat(row.interest_due - row.interest_paid);
      totalAmountRemaining += parseFloat(row.amount_remaining);
    });

    res.status(200).json({
      success: true,
      billing_period: {
        start: startDate,
        end: endDate
      },
      summary: {
        records_count: result.rowCount,
        total_principal_remaining: Math.round(totalPrincipalDue * 100) / 100,
        total_interest_remaining: Math.round(totalInterestDue * 100) / 100,
        total_amount_due: Math.round(totalAmountRemaining * 100) / 100
      },
      data: result.rows
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get delinquency aging report (30, 60, 90+ days past due)
// @route   GET /api/billing/aging
// @access  Protected (Admin, Manager)
export const getAgingReport = async (req, res, next) => {
  try {
    const agingQuery = `
      WITH loan_balances AS (
        SELECT loan_id, SUM(total_due - (principal_paid + interest_paid)) as total_outstanding_loan_balance
        FROM repayment_schedules
        GROUP BY loan_id
      )
      SELECT 
        l.id as loan_id,
        l.laf_no,
        l.principal_amount,
        l.status as loan_status,
        lp.name as product_name,
        m.id as member_id,
        m.first_name,
        m.last_name,
        rs.installment_number,
        rs.due_date,
        (rs.total_due - (rs.principal_paid + rs.interest_paid)) as amount_past_due,
        (CURRENT_DATE - rs.due_date) as days_past_due,
        COALESCE(lb.total_outstanding_loan_balance, 0) as total_outstanding_loan_balance
      FROM repayment_schedules rs
      JOIN loans l ON rs.loan_id = l.id
      JOIN loan_products lp ON l.loan_product_id = lp.id
      JOIN members m ON l.member_id = m.id
      LEFT JOIN loan_balances lb ON lb.loan_id = l.id
      WHERE l.status IN ('disbursed', 'defaulted')
        AND rs.status IN ('unpaid', 'partially_paid')
        AND rs.due_date < CURRENT_DATE
      ORDER BY (CURRENT_DATE - rs.due_date) DESC
    `;

    const result = await query(agingQuery);

    // Classify rows into tranches and calculate metrics
    const reportData = {
      tranches: {
        tranche_30: { label: '1 - 30 days past due', count: 0, loanIds: {}, balance: 0, items: [] },
        tranche_60: { label: '31 - 60 days past due', count: 0, loanIds: {}, balance: 0, items: [] },
        tranche_90: { label: '61 - 90 days past due', count: 0, loanIds: {}, balance: 0, items: [] },
        tranche_90_plus: { label: '91+ days past due (Default Risk)', count: 0, loanIds: {}, balance: 0, items: [] }
      },
      summary: {
        total_past_due_loans: 0,
        total_outstanding_delinquent_balance: 0
      }
    };

    const globalLoanIds = {};

    result.rows.forEach(row => {
      const dpd = parseInt(row.days_past_due, 10);
      const amount = parseFloat(row.amount_past_due);
      
      let trancheKey = 'tranche_90_plus';
      if (dpd <= 30) {
        trancheKey = 'tranche_30';
      } else if (dpd <= 60) {
        trancheKey = 'tranche_60';
      } else if (dpd <= 90) {
        trancheKey = 'tranche_90';
      }

      reportData.tranches[trancheKey].loanIds[row.loan_id] = true;
      reportData.tranches[trancheKey].balance += amount;
      reportData.tranches[trancheKey].items.push(row);

      globalLoanIds[row.loan_id] = true;
      reportData.summary.total_outstanding_delinquent_balance += amount;
    });

    // Finalize counts and formatting
    Object.keys(reportData.tranches).forEach(key => {
      reportData.tranches[key].count = Object.keys(reportData.tranches[key].loanIds).length;
      delete reportData.tranches[key].loanIds;
      reportData.tranches[key].balance = Math.round(reportData.tranches[key].balance * 100) / 100;
    });

    reportData.summary.total_past_due_loans = Object.keys(globalLoanIds).length;
    reportData.summary.total_outstanding_delinquent_balance = 
      Math.round(reportData.summary.total_outstanding_delinquent_balance * 100) / 100;

    res.status(200).json({
      success: true,
      data: reportData
    });
  } catch (error) {
    next(error);
  }
};

let datePaidColumnEnsured = false;
const ensureScheduleDatePaidColumn = async () => {
  if (datePaidColumnEnsured) return;
  await query('ALTER TABLE repayment_schedules ADD COLUMN IF NOT EXISTS date_paid DATE');
  datePaidColumnEnsured = true;
};

// @desc    Get complete billing status and history for a single specific loan
// @route   GET /api/billing/loan/:loanId
// @access  Protected (Admin, Manager)
export const getBillingByLoanId = async (req, res, next) => {
  try {
    const { loanId } = req.params;
    await ensureScheduleDatePaidColumn();

    const historyQuery = `
      SELECT 
        rs.id as schedule_id,
        rs.installment_number,
        rs.due_date,
        rs.date_paid,
        rs.principal_due,
        rs.interest_due,
        rs.total_due,
        rs.principal_paid,
        rs.interest_paid,
        rs.status as installment_status,
        (rs.total_due - (rs.principal_paid + rs.interest_paid)) as outstanding_remaining,
        CASE 
          WHEN rs.due_date < CURRENT_DATE AND rs.status IN ('unpaid', 'partially_paid') THEN (CURRENT_DATE - rs.due_date)
          ELSE 0
        END as days_overdue
      FROM repayment_schedules rs
      WHERE rs.loan_id = $1
      ORDER BY rs.installment_number ASC
    `;

    const result = await query(historyQuery, [loanId]);

    // Query all individual payments allocated to schedules for this loan
    const paymentsQuery = `
      SELECT 
        lp.id as payment_id,
        lp.amount,
        lp.payment_date,
        lp.payment_method,
        lp.reference_no,
        lpa.repayment_schedule_id,
        lpa.principal_allocated,
        lpa.interest_allocated
      FROM loan_payments lp
      JOIN loan_payment_allocations lpa ON lp.id = lpa.loan_payment_id
      WHERE lp.loan_id = $1
      ORDER BY lp.payment_date ASC
    `;
    const paymentsRes = await query(paymentsQuery, [loanId]);

    const paymentsBySchedule = {};
    paymentsRes.rows.forEach(p => {
      if (p.repayment_schedule_id) {
        if (!paymentsBySchedule[p.repayment_schedule_id]) {
          paymentsBySchedule[p.repayment_schedule_id] = [];
        }
        paymentsBySchedule[p.repayment_schedule_id].push(p);
      }
    });

    const loanQuery = `
      SELECT 
        l.id,
        l.laf_no,
        l.principal_amount,
        l.interest_rate,
        l.term_months,
        l.status,
        l.payment_mode,
        l.disbursed_at,
        l.maturity_date,
        lp.name as product_name,
        m.first_name,
        m.last_name,
        CONCAT(m.first_name, ' ', m.last_name) as borrower_name
      FROM loans l
      LEFT JOIN loan_products lp ON l.loan_product_id = lp.id
      LEFT JOIN members m ON l.member_id = m.id
      WHERE l.id = $1
    `;
    const loanRes = await query(loanQuery, [loanId]);
    const loanDetails = loanRes.rows[0] || null;
    const isSd2 = loanDetails?.payment_mode === 'SD2';
    const now = new Date();

    const expandedRows = [];
    result.rows.forEach(s => {
      const sPayments = paymentsBySchedule[s.schedule_id] || [];
      const remainingBal = parseFloat(s.outstanding_remaining || '0');

      if (sPayments.length > 0) {
        // Multi-cutoff semi-monthly payments or single payment
        sPayments.forEach((p, pIdx) => {
          const isSubRow = pIdx > 0;
          const isLastPayment = pIdx === sPayments.length - 1;

          // Only attribute the remaining balance to the final payment record of this installment so totals don't duplicate
          const rowRemaining = (isLastPayment && remainingBal > 0)
            ? parseFloat(s.outstanding_remaining).toFixed(2)
            : '0.00';

          expandedRows.push({
            schedule_id: `${s.schedule_id}-${p.payment_id}`,
            raw_schedule_id: s.schedule_id,
            installment_number: s.installment_number,
            is_sub_row: isSubRow,
            due_date: isSubRow ? null : s.due_date,
            principal_due: isSubRow ? '0.00' : s.principal_due,
            interest_due: isSubRow ? '0.00' : s.interest_due,
            total_due: isSubRow ? '0.00' : s.total_due,
            amount_paid: p.amount,
            principal_paid: p.principal_allocated ? parseFloat(p.principal_allocated).toFixed(2) : p.amount,
            interest_paid: p.interest_allocated ? parseFloat(p.interest_allocated).toFixed(2) : '0.00',
            reference_no: p.reference_no || 'SD',
            installment_status: remainingBal === 0 ? 'paid' : 'partially_paid',
            outstanding_remaining: rowRemaining,
            date_paid: p.payment_date,
            days_overdue: remainingBal > 0 ? s.days_overdue : 0
          });
        });
      } else {
        const pPaid = parseFloat(s.principal_paid || '0');
        const iPaid = parseFloat(s.interest_paid || '0');
        const totalPaid = pPaid + iPaid;
        const isPaid = s.installment_status === 'paid' || remainingBal <= 0.01;

        const d = s.due_date ? new Date(s.due_date) : null;
        let isOverdue = false;
        let dOverdue = 0;
        if (!isPaid && remainingBal > 0 && d && now > d) {
          isOverdue = true;
          dOverdue = Math.max(1, Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24)));
        }

        expandedRows.push({
          schedule_id: s.schedule_id,
          raw_schedule_id: s.schedule_id,
          installment_number: s.installment_number,
          is_sub_row: false,
          due_date: s.due_date,
          principal_due: s.principal_due,
          interest_due: s.interest_due,
          total_due: s.total_due,
          amount_paid: totalPaid > 0 ? totalPaid.toFixed(2) : '0.00',
          principal_paid: pPaid.toFixed(2),
          interest_paid: iPaid.toFixed(2),
          installment_status: isPaid ? 'paid' : (isOverdue ? 'unpaid' : (totalPaid > 0 ? 'partially_paid' : 'pending')),
          outstanding_remaining: isPaid ? '0.00' : parseFloat(s.outstanding_remaining).toFixed(2),
          date_paid: isPaid ? (s.date_paid || s.due_date) : (totalPaid > 0 ? (s.date_paid || null) : null),
          days_overdue: isPaid ? 0 : dOverdue
        });
      }
    });

    res.status(200).json({
      success: true,
      loan_id: loanId,
      loan: loanDetails,
      records_count: expandedRows.length,
      data: expandedRows
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get METC Coop Payroll Billing & Collection Matrix List for salary deduction endorsement
// @route   GET /api/billing/payroll-collection
// @access  Protected (Admin, Staff)
export const getPayrollCollectionList = async (req, res, next) => {
  try {
    const { start_date, end_date } = req.query;

    const today = new Date().toISOString().split('T')[0];
    const defaultEnd = new Date();
    defaultEnd.setDate(defaultEnd.getDate() + 30);
    const defaultEndStr = defaultEnd.toISOString().split('T')[0];

    const startDate = start_date || today;
    const endDate = end_date || defaultEndStr;

    // Query all loan repayment schedules falling due or past due up to endDate
    const queryStr = `
      SELECT 
        m.id as member_id,
        m.member_no,
        m.first_name,
        m.last_name,
        m.middle_name,
        lp.name as product_name,
        rs.principal_due,
        rs.interest_due,
        rs.total_due,
        rs.principal_paid,
        rs.interest_paid,
        COALESCE(rs.fines_due, 0) as fines_due,
        CASE 
          WHEN rs.due_date < CURRENT_DATE AND rs.status IN ('unpaid', 'partially_paid') 
          THEN ROUND(((rs.total_due - (rs.principal_paid + rs.interest_paid)) * 0.02)::numeric, 2)
          ELSE 0
        END as overdue_fine,
        (rs.total_due - (rs.principal_paid + rs.interest_paid)) as amount_remaining,
        rs.due_date
      FROM members m
      JOIN loans l ON l.member_id = m.id
      JOIN loan_products lp ON l.loan_product_id = lp.id
      JOIN repayment_schedules rs ON rs.loan_id = l.id
      WHERE (rs.due_date <= $1)
        AND rs.status IN ('unpaid', 'partially_paid')
        AND l.status = 'disbursed'
      ORDER BY m.last_name ASC, m.first_name ASC
    `;

    const result = await query(queryStr, [endDate]);

    // Query real Share Capital / Fixed Deposit contributions for the period
    const shareCapRes = await query(`
      SELECT 
        member_id, 
        SUM(amount) as total_share_deposit
      FROM share_capital_transactions
      WHERE transaction_type = 'credit'
        AND status = 'completed'
        AND transaction_date BETWEEN $1 AND $2
      GROUP BY member_id
    `, [startDate, endDate]);

    const shareCapMap = {};
    shareCapRes.rows.forEach(sc => {
      shareCapMap[sc.member_id] = parseFloat(sc.total_share_deposit || 0);
    });

    // Group by member to form collection matrix rows matching paper form
    const memberMap = {};

    result.rows.forEach(r => {
      const mId = r.member_id;
      if (!memberMap[mId]) {
        const midInitial = r.middle_name ? `${r.middle_name.trim().charAt(0)}.` : '';
        memberMap[mId] = {
          member_id: r.member_id,
          member_no: r.member_no || 'N/A',
          name: `${r.last_name.toUpperCase()}, ${r.first_name.toUpperCase()} ${midInitial}`.trim(),
          calamity_int: 0,
          calamity_principal: 0,
          emer_int: 0,
          emer_principal: 0,
          ce_int: 0,
          ce_principal: 0,
          so_int: 0,
          so_principal: 0,
          rice_int: 0,
          rice_principal: 0,
          reg_int: 0,
          reg_principal: 0,
          fines: 0,
          fixed_deposit: shareCapMap[mId] || 0, // Real Share Capital / Investment contribution
          total: 0
        };
      }

      const row = memberMap[mId];
      const pName = (r.product_name || '').toLowerCase();
      const pDue = Math.max(0, parseFloat(r.principal_due) - parseFloat(r.principal_paid));
      const iDue = Math.max(0, parseFloat(r.interest_due) - parseFloat(r.interest_paid));
      const finesDue = (parseFloat(r.fines_due) || 0) + (parseFloat(r.overdue_fine) || 0);

      row.fines += finesDue;

      if (pName.includes('calamity')) {
        row.calamity_int += iDue;
        row.calamity_principal += pDue;
      } else if (pName.includes('emergency') || pName.includes('emer')) {
        row.emer_int += iDue;
        row.emer_principal += pDue;
      } else if (pName.includes('cash express') || pName.includes('ce') || pName.includes('stl')) {
        row.ce_int += iDue;
        row.ce_principal += pDue;
      } else if (pName.includes('special occasion') || pName.includes('so')) {
        row.so_int += iDue;
        row.so_principal += pDue;
      } else if (pName.includes('utility') || pName.includes('rice') || pName.includes('sc')) {
        row.rice_int += iDue;
        row.rice_principal += pDue;
      } else {
        row.reg_int += iDue;
        row.reg_principal += pDue;
      }

      row.total = row.calamity_int + row.calamity_principal +
                  row.emer_int + row.emer_principal +
                  row.ce_int + row.ce_principal +
                  row.so_int + row.so_principal +
                  row.rice_int + row.rice_principal +
                  row.reg_int + row.reg_principal +
                  row.fines + row.fixed_deposit;
    });

    const collectionList = Object.values(memberMap);

    // Calculate grand column totals
    const grandTotals = {
      calamity_int: 0,
      calamity_principal: 0,
      emer_int: 0,
      emer_principal: 0,
      ce_int: 0,
      ce_principal: 0,
      so_int: 0,
      so_principal: 0,
      rice_int: 0,
      rice_principal: 0,
      reg_int: 0,
      reg_principal: 0,
      fines: 0,
      fixed_deposit: 0,
      grand_total: 0
    };

    collectionList.forEach(item => {
      grandTotals.calamity_int += item.calamity_int;
      grandTotals.calamity_principal += item.calamity_principal;
      grandTotals.emer_int += item.emer_int;
      grandTotals.emer_principal += item.emer_principal;
      grandTotals.ce_int += item.ce_int;
      grandTotals.ce_principal += item.ce_principal;
      grandTotals.so_int += item.so_int;
      grandTotals.so_principal += item.so_principal;
      grandTotals.rice_int += item.rice_int;
      grandTotals.rice_principal += item.rice_principal;
      grandTotals.reg_int += item.reg_int;
      grandTotals.reg_principal += item.reg_principal;
      grandTotals.fines += item.fines;
      grandTotals.fixed_deposit += item.fixed_deposit;
      grandTotals.grand_total += item.total;
    });

    res.status(200).json({
      success: true,
      period: {
        start_date: startDate,
        end_date: endDate
      },
      summary: grandTotals,
      data: collectionList
    });
  } catch (error) {
    next(error);
  }
};

// Helper: keep parent loan status in sync when schedule rows are edited or deleted
const syncLoanStatusFromSchedules = async (loanId) => {
  const countsRes = await query(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE status = 'paid')::int AS paid_count
     FROM repayment_schedules
     WHERE loan_id = $1`,
    [loanId]
  );
  const { total, paid_count } = countsRes.rows[0] || { total: 0, paid_count: 0 };
  if (total === 0) return;

  const loanRes = await query('SELECT status FROM loans WHERE id = $1', [loanId]);
  const currentStatus = loanRes.rows[0]?.status;
  if (!currentStatus) return;

  if (paid_count === total && ['disbursed', 'active', 'defaulted'].includes(currentStatus)) {
    await query('UPDATE loans SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', ['fully_paid', loanId]);
  } else if (paid_count < total && currentStatus === 'fully_paid') {
    await query('UPDATE loans SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', ['disbursed', loanId]);
  }
};

const isValidRecordId = (val) => {
  const s = String(val || '').trim();
  return /^\d+$/.test(s) || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
};

// @desc    Update an individual repayment schedule row
// @route   PUT /api/billing/schedules/:scheduleId
// @access  Protected (Admin, Staff, Manager)
export const updateScheduleRow = async (req, res, next) => {
  try {
    await ensureScheduleDatePaidColumn();
    const scheduleId = String(req.params.scheduleId || '').trim();
    if (!isValidRecordId(scheduleId)) {
      return res.status(400).json({ success: false, error: { message: 'Invalid schedule ID.' } });
    }

    const existingRes = await query('SELECT * FROM repayment_schedules WHERE id = $1', [scheduleId]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: { message: 'Installment row not found.' } });
    }
    const existing = existingRes.rows[0];

    const installmentNumber = req.body.installment_number !== undefined
      ? parseInt(req.body.installment_number, 10)
      : existing.installment_number;
    if (!Number.isFinite(installmentNumber) || installmentNumber < 1) {
      return res.status(400).json({ success: false, error: { message: 'Installment number must be a positive integer.' } });
    }

    if (installmentNumber !== existing.installment_number) {
      const dupRes = await query(
        'SELECT id FROM repayment_schedules WHERE loan_id = $1 AND installment_number = $2 AND id != $3',
        [existing.loan_id, installmentNumber, scheduleId]
      );
      if (dupRes.rows.length > 0) {
        return res.status(400).json({
          success: false,
          error: { message: `Installment #${installmentNumber} already exists for this loan.` }
        });
      }
    }

    const dueDate = req.body.due_date !== undefined
      ? (req.body.due_date || null)
      : existing.due_date;
    const principalDue = req.body.principal_due !== undefined
      ? Math.max(0, parseFloat(req.body.principal_due) || 0)
      : parseFloat(existing.principal_due || 0);
    const interestDue = req.body.interest_due !== undefined
      ? Math.max(0, parseFloat(req.body.interest_due) || 0)
      : parseFloat(existing.interest_due || 0);
    const totalDue = Number((principalDue + interestDue).toFixed(2));

    const principalPaid = req.body.principal_paid !== undefined
      ? Math.max(0, parseFloat(req.body.principal_paid) || 0)
      : parseFloat(existing.principal_paid || 0);
    const interestPaid = req.body.interest_paid !== undefined
      ? Math.max(0, parseFloat(req.body.interest_paid) || 0)
      : parseFloat(existing.interest_paid || 0);

    const allowedStatuses = new Set(['unpaid', 'partially_paid', 'paid']);
    let nextStatus = req.body.status && allowedStatuses.has(req.body.status)
      ? req.body.status
      : existing.status;

    if (!req.body.status || !allowedStatuses.has(req.body.status)) {
      const totalPaid = principalPaid + interestPaid;
      if (totalDue > 0 && totalPaid >= totalDue - 0.01) {
        nextStatus = 'paid';
      } else if (totalPaid > 0) {
        nextStatus = 'partially_paid';
      } else {
        nextStatus = 'unpaid';
      }
    }

    const datePaid = (nextStatus === 'paid' || nextStatus === 'partially_paid')
      ? (req.body.date_paid || existing.date_paid || dueDate || new Date().toISOString().slice(0, 10))
      : null;

    const updateRes = await query(
      `UPDATE repayment_schedules
       SET installment_number = $1,
           due_date = $2,
           principal_due = $3,
           interest_due = $4,
           total_due = $5,
           principal_paid = $6,
           interest_paid = $7,
           status = $8,
           date_paid = $9,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $10
       RETURNING *`,
      [
        installmentNumber,
        dueDate,
        principalDue.toFixed(2),
        interestDue.toFixed(2),
        totalDue.toFixed(2),
        principalPaid.toFixed(2),
        interestPaid.toFixed(2),
        nextStatus,
        datePaid,
        scheduleId
      ]
    );

    // Keep single-allocation payment record aligned if present so ledger reflects edited paid amounts
    const allocRes = await query(
      'SELECT id, loan_payment_id FROM loan_payment_allocations WHERE repayment_schedule_id = $1',
      [scheduleId]
    );
    if (nextStatus === 'unpaid' && principalPaid === 0 && interestPaid === 0 && allocRes.rows.length > 0) {
      await query('DELETE FROM loan_payment_allocations WHERE repayment_schedule_id = $1', [scheduleId]);
    } else if (allocRes.rows.length === 1) {
      const alloc = allocRes.rows[0];
      await query(
        'UPDATE loan_payment_allocations SET principal_allocated = $1, interest_allocated = $2 WHERE id = $3',
        [principalPaid.toFixed(2), interestPaid.toFixed(2), alloc.id]
      );
      const siblingCountRes = await query(
        'SELECT COUNT(*)::int AS cnt FROM loan_payment_allocations WHERE loan_payment_id = $1',
        [alloc.loan_payment_id]
      );
      if ((siblingCountRes.rows[0]?.cnt || 0) === 1) {
        if (datePaid) {
          await query(
            'UPDATE loan_payments SET amount = $1, payment_date = $2 WHERE id = $3',
            [(principalPaid + interestPaid).toFixed(2), datePaid, alloc.loan_payment_id]
          );
        } else {
          await query(
            'UPDATE loan_payments SET amount = $1 WHERE id = $2',
            [(principalPaid + interestPaid).toFixed(2), alloc.loan_payment_id]
          );
        }
      }
    }

    await syncLoanStatusFromSchedules(existing.loan_id);

    res.status(200).json({
      success: true,
      data: updateRes.rows[0]
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new repayment schedule row for a loan
// @route   POST /api/billing/loan/:loanId/schedules
// @access  Protected (Admin, Staff, Manager)
export const createScheduleRow = async (req, res, next) => {
  try {
    await ensureScheduleDatePaidColumn();
    const loanId = String(req.params.loanId || '').trim();
    if (!isValidRecordId(loanId)) {
      return res.status(400).json({ success: false, error: { message: 'Invalid loan ID.' } });
    }

    const loanRes = await query('SELECT id FROM loans WHERE id = $1', [loanId]);
    if (loanRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: { message: 'Loan not found.' } });
    }

    let installmentNumber = req.body.installment_number !== undefined && req.body.installment_number !== ''
      ? parseInt(req.body.installment_number, 10)
      : NaN;

    const shiftExisting = Boolean(req.body.shift_existing);

    if (!Number.isFinite(installmentNumber) || installmentNumber < 1) {
      const maxRes = await query(
        'SELECT COALESCE(MAX(installment_number), 0)::int AS max_num FROM repayment_schedules WHERE loan_id = $1',
        [loanId]
      );
      installmentNumber = (maxRes.rows[0]?.max_num || 0) + 1;
    } else {
      const dupRes = await query(
        'SELECT id FROM repayment_schedules WHERE loan_id = $1 AND installment_number = $2',
        [loanId, installmentNumber]
      );
      if (dupRes.rows.length > 0) {
        if (shiftExisting) {
          // Safely shift existing rows >= installmentNumber up by 1 without colliding on UNIQUE(loan_id, installment_number)
          await query(
            `UPDATE repayment_schedules
             SET installment_number = installment_number + 100001
             WHERE loan_id = $1 AND installment_number >= $2`,
            [loanId, installmentNumber]
          );
          await query(
            `UPDATE repayment_schedules
             SET installment_number = installment_number - 100000
             WHERE loan_id = $1 AND installment_number >= 100000`,
            [loanId]
          );
        } else {
          return res.status(400).json({
            success: false,
            error: { message: `Installment #${installmentNumber} already exists for this loan.` }
          });
        }
      }
    }

    const dueDate = req.body.due_date || null;
    const principalDue = Math.max(0, parseFloat(req.body.principal_due) || 0);
    const interestDue = Math.max(0, parseFloat(req.body.interest_due) || 0);
    const totalDue = Number((principalDue + interestDue).toFixed(2));
    const principalPaid = Math.max(0, parseFloat(req.body.principal_paid) || 0);
    const interestPaid = Math.max(0, parseFloat(req.body.interest_paid) || 0);

    const allowedStatuses = new Set(['unpaid', 'partially_paid', 'paid']);
    let nextStatus = req.body.status && allowedStatuses.has(req.body.status)
      ? req.body.status
      : null;

    if (!nextStatus) {
      const totalPaid = principalPaid + interestPaid;
      if (totalDue > 0 && totalPaid >= totalDue - 0.01) {
        nextStatus = 'paid';
      } else if (totalPaid > 0) {
        nextStatus = 'partially_paid';
      } else {
        nextStatus = 'unpaid';
      }
    }

    const datePaid = (nextStatus === 'paid' || nextStatus === 'partially_paid')
      ? (req.body.date_paid || dueDate || new Date().toISOString().slice(0, 10))
      : null;

    const insertRes = await query(
      `INSERT INTO repayment_schedules
         (loan_id, installment_number, due_date, principal_due, interest_due, total_due, principal_paid, interest_paid, status, date_paid)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        loanId,
        installmentNumber,
        dueDate,
        principalDue.toFixed(2),
        interestDue.toFixed(2),
        totalDue.toFixed(2),
        principalPaid.toFixed(2),
        interestPaid.toFixed(2),
        nextStatus,
        datePaid
      ]
    );

    await syncLoanStatusFromSchedules(loanId);

    res.status(201).json({
      success: true,
      data: insertRes.rows[0]
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Reorder repayment schedule rows for a loan (updates installment_number sequentially)
// @route   PUT /api/billing/loan/:loanId/schedules/reorder
// @access  Protected (Admin, Staff, Manager)
export const reorderScheduleRows = async (req, res, next) => {
  try {
    const loanId = String(req.params.loanId || '').trim();
    if (!isValidRecordId(loanId)) {
      return res.status(400).json({ success: false, error: { message: 'Invalid loan ID.' } });
    }

    const rawIds = Array.isArray(req.body.ordered_schedule_ids) ? req.body.ordered_schedule_ids : [];
    const seen = new Set();
    const orderedIds = [];
    for (const id of rawIds) {
      const cleanId = String(id || '').trim();
      if (isValidRecordId(cleanId) && !seen.has(cleanId)) {
        seen.add(cleanId);
        orderedIds.push(cleanId);
      }
    }

    if (orderedIds.length === 0) {
      return res.status(400).json({ success: false, error: { message: 'No schedule IDs provided for reordering.' } });
    }

    // Move all schedules for this loan into a safe temporary range (+100000) to avoid UNIQUE(loan_id, installment_number) conflicts
    await query(
      'UPDATE repayment_schedules SET installment_number = installment_number + 100000 WHERE loan_id = $1',
      [loanId]
    );

    let nextNum = 1;
    for (const id of orderedIds) {
      const upd = await query(
        'UPDATE repayment_schedules SET installment_number = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND loan_id = $3',
        [nextNum, id, loanId]
      );
      if (upd.rowCount > 0) nextNum += 1;
    }

    // Re-number any remaining rows that weren't in orderedIds (if any)
    const remainingRes = await query(
      'SELECT id FROM repayment_schedules WHERE loan_id = $1 AND installment_number >= 100000 ORDER BY installment_number ASC',
      [loanId]
    );
    for (const rem of remainingRes.rows) {
      await query(
        'UPDATE repayment_schedules SET installment_number = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [nextNum, rem.id]
      );
      nextNum += 1;
    }

    res.status(200).json({ success: true, message: 'Installment order updated.' });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete an individual repayment schedule row
// @route   DELETE /api/billing/schedules/:scheduleId
// @access  Protected (Admin, Staff, Manager)
export const deleteScheduleRow = async (req, res, next) => {
  try {
    const scheduleId = String(req.params.scheduleId || '').trim();
    if (!isValidRecordId(scheduleId)) {
      return res.status(400).json({ success: false, error: { message: 'Invalid schedule ID.' } });
    }

    const existingRes = await query('SELECT id, loan_id FROM repayment_schedules WHERE id = $1', [scheduleId]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: { message: 'Installment row not found.' } });
    }
    const { loan_id: loanId } = existingRes.rows[0];

    await query('DELETE FROM loan_payment_allocations WHERE repayment_schedule_id = $1', [scheduleId]);
    await query('DELETE FROM repayment_schedules WHERE id = $1', [scheduleId]);
    await syncLoanStatusFromSchedules(loanId);

    res.status(200).json({
      success: true,
      message: 'Installment row deleted.'
    });
  } catch (error) {
    next(error);
  }
};
