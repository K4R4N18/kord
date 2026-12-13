const router = require('express').Router();
const invitationController = require('../controllers/invitationController');
const { requireAuth } = require('../middleware/auth');

router.get('/token/:token', invitationController.getInvitationByToken);
router.use(requireAuth);
router.get('/me', invitationController.listMyInvitations);
router.get('/team/:teamId', invitationController.listTeamInvitations);
router.post('/team/:teamId', invitationController.createInvitation);
router.post('/token/:token/accept', invitationController.acceptInvitation);
router.post('/token/:token/reject', invitationController.rejectInvitation);
router.delete('/:id', invitationController.revokeInvitation);

module.exports = router;
