const express = require('express');
const { create, list, getOne } = require('../controllers/billController');
const { invoice } = require('../controllers/invoiceController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate); // admin and staff can both bill

router.post('/', create);
router.get('/', list);
router.get('/:id/invoice', invoice);
router.get('/:id', getOne);

module.exports = router;
