const router = require('express').Router();
const messageController = require('../controllers/messageController');
const commitmentController = require('../controllers/commitmentController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
// The target type is matched explicitly, so /:id/reactions is not read as a thread URL.
router.get('/:targetType(dm|group|channel)/:targetId', messageController.getMessages);
router.post('/:targetType(dm|group|channel)/:targetId', messageController.sendMessage);
router.patch('/:id', messageController.editMessage);
router.delete('/:id', messageController.deleteMessage);
router.post('/:id/commitments', commitmentController.createCommitment);
router.post('/:id/reactions', messageController.toggleReaction);
router.post('/:id/pin', messageController.togglePin);

module.exports = router;
