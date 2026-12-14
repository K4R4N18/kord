const router = require('express').Router();
const teamController = require('../controllers/teamController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', teamController.listTeams);
router.post('/', teamController.createTeam);
router.get('/:id', teamController.getTeam);
router.patch('/:id', teamController.updateTeam);
router.delete('/:id', teamController.deleteTeam);
router.patch('/:id/members/:userId/role', teamController.updateMemberRole);
router.delete('/:id/members/:userId', teamController.removeMember);
router.post('/:id/transfer-ownership', teamController.transferOwnership);

module.exports = router;
