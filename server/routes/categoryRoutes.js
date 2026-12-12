const express = require('express');
const { getAll, create, update, remove } = require('../controllers/categoryController');
const { authenticate, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate); // every route below needs a valid token

router.get('/', getAll);
router.post('/', authorizeRoles('admin'), create);
router.put('/:id', authorizeRoles('admin'), update);
router.delete('/:id', authorizeRoles('admin'), remove);

module.exports = router;
