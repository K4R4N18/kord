const router = require('express').Router();
const commitmentController = require('../controllers/commitmentController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
// Static paths come before any /:id route.
router.get('/mine', commitmentController.listMyCommitments);
router.get('/', commitmentController.listCommitments);
router.patch('/:id', commitmentController.updateCommitment);

module.exports = router;
