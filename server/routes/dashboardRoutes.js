const express = require('express');
const { summary, salesTrend, topProducts } = require('../controllers/dashboardController');
const { authenticate, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, authorizeRoles('admin')); // dashboard is admin only

router.get('/summary', summary);
router.get('/sales-trend', salesTrend);
router.get('/top-products', topProducts);

module.exports = router;
