const express = require('express');
const router = express.Router();
const protect = require('../middlewares/authMiddleware');
const { getUserProfile, updateUserProfile } = require('../controllers/userController');

router.get('/', async (req,res) => res.json(await require('../services/directoryService').discover(req.query)));
router.get('/:id', protect.getCurrentUser, getUserProfile);                    // public
router.put('/:id', protect, updateUserProfile);        // protected

module.exports = router;