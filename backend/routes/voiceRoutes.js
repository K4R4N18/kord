const router = require('express').Router();
const voiceController = require('../controllers/voiceController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/inbox', voiceController.getVoiceInbox);

module.exports = router;
