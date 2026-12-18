import express from 'express';
import { getBillingQueue, getAgingReport, getBillingByLoanId, getPayrollCollectionList, createScheduleRow, reorderScheduleRows, updateScheduleRow, deleteScheduleRow } from '../controllers/billingController.js';
import { protect, restrictTo } from '../middleware/authMiddleware.js';

const router = express.Router();

// Apply auth verification to all routes
router.use(protect);
router.use(restrictTo('admin', 'staff', 'manager'));

// Billing and Collections Queues
router.get('/due', getBillingQueue);
router.get('/aging', getAgingReport);
router.get('/payroll-collection', getPayrollCollectionList);

// Individual Account Ledger Breakdown & Schedule Row Management
router.get('/loan/:loanId', getBillingByLoanId); // Injected targeted asset route
router.post('/loan/:loanId/schedules', createScheduleRow);
router.put('/loan/:loanId/schedules/reorder', reorderScheduleRows);
router.put('/schedules/:scheduleId', updateScheduleRow);
router.delete('/schedules/:scheduleId', deleteScheduleRow);

export default router;
