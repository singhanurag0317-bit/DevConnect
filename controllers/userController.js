const User = require('../models/User');

// GET USER PROFILE
exports.getUserProfile = async (req, res) => {
    try {
        const user = await User.findById(req.params.id).select('name bio createdAt');

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        res.status(200).json({ user });
    } catch (err) {
        res.status(500).json({ message: 'Unable to process profile request' });
    }
};

// UPDATE YOUR OWN PROFILE
exports.updateUserProfile = async (req, res) => {
    try {
        // Can only update your own profile
        if (req.params.id !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized to update this profile' });
        }

        const { name, bio } = req.body || {};
        if ((name === undefined && bio === undefined) ||
            (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 80)) ||
            (bio !== undefined && (typeof bio !== 'string' || bio.length > 500))) {
            return res.status(400).json({ message: 'Enter a name (up to 80 characters) and bio (up to 500 characters).' });
        }

        const user = await User.findByIdAndUpdate(
            req.params.id,
            { ...(name !== undefined && { name: name.trim() }), ...(bio !== undefined && { bio }) },
            { new: true, runValidators: true }
        ).select('name bio createdAt');

        res.status(200).json({ message: 'Profile updated', user });
    } catch (err) {
        res.status(500).json({ message: 'Unable to process profile request' });
    }
};