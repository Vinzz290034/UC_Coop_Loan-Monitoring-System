import express from 'express';
import {
  createLoanProduct,
  getLoanProducts,
  updateLoanProductStatus,
  applyForLoan,
  disburseLoan,
  getLoans,
  getLoanById,
  postRepayment,
  getRepayments,
  getRepaymentSummary,
  rejectLoanApplication,
  getLoanMetricsSummary,
  previewAmortizationSchedule,
  getMyLoanHistory,
  getCalamityStatus,
  updateCalamityStatus,
  getTableEditStatus,
  updateTableEditStatus,
  getNextLafNumber,
  updateLoanLafNo,
  updateLoanDetails,
  deleteLoan
} from '../controllers/loanController.js';
import { protect, restrictTo, requireApprovedProfile } from '../middleware/authMiddleware.js';

const router = express.Router();

// Apply auth protection to all loan routes
router.use(protect);

// ==========================================
// 1. LOAN PRODUCTS REGISTRY & CALAMITY STATUS
// ==========================================
router.route('/calamity-status')
  .get(getCalamityStatus)
  .patch(restrictTo('admin', 'staff'), updateCalamityStatus);

router.route('/table-edit-status')
  .get(getTableEditStatus)
  .patch(restrictTo('admin'), updateTableEditStatus);

router.route('/products')
  .post(restrictTo('admin', 'staff'), createLoanProduct)
  .get(getLoanProducts);

router.patch('/products/:id/status', restrictTo('admin', 'staff'), updateLoanProductStatus);

// ==========================================
// 2. AMORTIZATION PREVIEW & CALCULATIONS
// ==========================================
// Placed before /:id routes to avoid route collision
router.post('/preview-schedule', previewAmortizationSchedule);

// ==========================================
// 3. LOAN METRICS & REPORTING
// ==========================================
// Placed before /:id routes to avoid route collision
router.route('/metrics/summary')
  .get(restrictTo('admin', 'staff'), getLoanMetricsSummary);

// ==========================================
// 4. REPAYMENTS
// ==========================================
router.get('/repayments/summary', restrictTo('admin', 'staff'), getRepaymentSummary);

router.route('/repayments')
  .get(getRepayments)
  .post(restrictTo('admin', 'staff'), postRepayment);

// ==========================================

// 5. MEMBER SPECIFIC HISTORY
// ==========================================
// Placed before /:id routes to avoid route collision
router.route('/my-history')
  .get(restrictTo('member'), getMyLoanHistory);

// ==========================================
// 6. LOAN APPLICATIONS & LISTING
// ==========================================
router.get('/next-laf-no', getNextLafNumber);

router.route('/')
  .post(restrictTo('admin', 'staff', 'member'), requireApprovedProfile, applyForLoan)
  .get(getLoans);

router.route('/:id')
  .get(getLoanById)
  .put(restrictTo('admin', 'staff', 'manager'), updateLoanDetails)
  .delete(restrictTo('admin', 'staff', 'manager'), deleteLoan);

// ==========================================
// 7. LOAN ACTIONS (DISBURSE & REJECT)
// ==========================================
router.route('/:id/disburse')
  .post(restrictTo('admin', 'staff'), disburseLoan);

router.route('/:id/reject')
  .patch(restrictTo('admin', 'staff'), rejectLoanApplication);

router.route('/:id/laf-no')
  .patch(restrictTo('admin', 'staff'), updateLoanLafNo);

export default router;