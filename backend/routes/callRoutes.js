const router = require('express').Router();
const callController = require('../controllers/callController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
// Call history is read from the database view; records are created by the call socket flow.
router.get('/', callController.listCalls);

module.exports = router;
