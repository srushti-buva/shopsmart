const express = require('express');
const {
  list, lowStock, getOne, create, update, remove, adjustStock,
} = require('../controllers/productController');
const { authenticate, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

// '/low-stock' must come before '/:id', otherwise "low-stock" is read as an id
router.get('/low-stock', lowStock);
router.get('/', list);
router.get('/:id', getOne);
router.post('/', authorizeRoles('admin'), create);
router.put('/:id', authorizeRoles('admin'), update);
router.delete('/:id', authorizeRoles('admin'), remove);
router.post('/:id/stock', authorizeRoles('admin'), adjustStock);

module.exports = router;
