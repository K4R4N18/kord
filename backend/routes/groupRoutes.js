const router = require('express').Router();
const groupController = require('../controllers/groupController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', groupController.listGroups);
router.post('/', groupController.createGroup);
router.get('/:id', groupController.getGroup);
router.patch('/:id', groupController.updateGroup);
router.post('/:id/members', groupController.addMember);
router.delete('/:id/members/:userId', groupController.removeMember);
router.patch('/:id/members/role', groupController.updateMemberRole);
router.post('/:id/mute', groupController.toggleMute);
router.post('/:id/read', groupController.markAsRead);

module.exports = router;
