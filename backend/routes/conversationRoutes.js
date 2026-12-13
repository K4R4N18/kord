const router = require('express').Router();
const conversationController = require('../controllers/conversationController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', conversationController.listConversations);
router.post('/', conversationController.startOrGetConversation);
router.get('/:id', conversationController.getConversation);
router.patch('/:id/e2ee', conversationController.toggleE2EE);
router.post('/:id/read', conversationController.markAsRead);

module.exports = router;
