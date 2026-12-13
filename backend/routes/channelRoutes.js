const router = require('express').Router();
const channelController = require('../controllers/channelController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/team/:teamId', channelController.listTeamChannels);
router.post('/team/:teamId', channelController.createChannel);
router.patch('/:id', channelController.updateChannel);
router.delete('/:id', channelController.deleteChannel);

module.exports = router;
