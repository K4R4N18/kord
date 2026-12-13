const router = require('express').Router();
const fileController = require('../controllers/fileController');
const { requireAuth } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const { uploadLimiter } = require('../middleware/rateLimiter');

router.use(requireAuth);
router.post('/upload', uploadLimiter, upload.array('files', 5), fileController.uploadFiles);
router.get('/:id/download', fileController.downloadFile);

module.exports = router;
