const router = require('express').Router();
const userController = require('../controllers/userController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', userController.listUsers);
router.get('/:id', userController.getUserById);
router.patch('/me', userController.updateProfile);

module.exports = router;
