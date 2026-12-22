import express from 'express';
import { protect, restrictTo } from '../middleware/authMiddleware.js';
import {
  getCollections,
  createCollection,
  getNextReceiptNumber,
  bulkImportCollections,
  updateCollection,
  deleteCollection,
  bulkDeleteCollections,
  getVaultDeposits,
  upsertVaultDeposit,
  bulkConfirmDeposits,
  getCollectionBillingSheet,
  saveCollectionBillingSheet,
  getBillingSheetsSummary,
  getCollectionDropdownOptions,
  createCollectionDropdownOption,
  updateCollectionDropdownOption,
  deleteCollectionDropdownOption
} from '../controllers/collectionController.js';
import {
  getMerchandiseCatalog,
  createMerchandiseCatalogItem,
  updateMerchandiseCatalogItem,
  updateMerchandiseStockCount,
  getMerchandiseMonthlyCounts,
  upsertMerchandiseMonthlyCount,
  saveMerchandiseMonthlySnapshot,
  deleteMerchandiseCatalogItem,
  bulkImportMerchandiseCatalog,
  getMerchandiseStockIns,
  createMerchandiseStockIn,
  deleteMerchandiseStockIn
} from '../controllers/merchandiseCatalogController.js';

const router = express.Router();

router.use(protect);
router.use(restrictTo('admin', 'staff'));

// Merchandise Catalog Routes
router.get('/catalog', getMerchandiseCatalog);
router.get('/catalog/monthly-counts', getMerchandiseMonthlyCounts);
router.post('/catalog/monthly-counts/save', saveMerchandiseMonthlySnapshot);
router.get('/catalog/stock-ins', getMerchandiseStockIns);
router.post('/catalog/stock-ins', createMerchandiseStockIn);
router.delete('/catalog/stock-ins/:id', deleteMerchandiseStockIn);
router.post('/catalog', restrictTo('admin'), createMerchandiseCatalogItem);
router.post('/catalog/bulk-import', restrictTo('admin'), bulkImportMerchandiseCatalog);
router.put('/catalog/:id', restrictTo('admin'), updateMerchandiseCatalogItem);
router.patch('/catalog/:id/stock', updateMerchandiseStockCount);
router.put('/catalog/:id/monthly-count', upsertMerchandiseMonthlyCount);
router.delete('/catalog/:id', restrictTo('admin'), deleteMerchandiseCatalogItem);

router.get('/next-receipt-no', getNextReceiptNumber);
router.get('/dropdown-options', getCollectionDropdownOptions);
router.post('/dropdown-options', restrictTo('admin'), createCollectionDropdownOption);
router.put('/dropdown-options/:id', restrictTo('admin'), updateCollectionDropdownOption);
router.delete('/dropdown-options/:id', restrictTo('admin'), deleteCollectionDropdownOption);
router.get('/billing-sheets/summary', getBillingSheetsSummary);
router.get('/vault-deposits', getVaultDeposits);
router.put('/vault-deposits', restrictTo('admin'), upsertVaultDeposit);
router.put('/confirm-deposits', restrictTo('admin'), bulkConfirmDeposits);

router.route('/')
  .get(getCollections)
  .post(createCollection);

router.post('/bulk', bulkImportCollections);
router.post('/bulk-delete', bulkDeleteCollections);

router.route('/:id/billing-sheet')
  .get(getCollectionBillingSheet)
  .put(saveCollectionBillingSheet);

router.route('/:id')
  .put(updateCollection)
  .delete(deleteCollection);

export default router;
