const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const Booking = require('../models/Booking');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth, requireAdmin);

router.get('/', async (_req, res, next) => {
  try {
    const users = await User.find().select('_id username role');
    res.json(users);
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ message: 'Ogiltigt användar ID' });
  }

  try {
    const deleted = await mongoose.connection.transaction(async (session) => {
      const user = await User.findByIdAndDelete(id, { session });

      if (!user) {
        return false;
      }

      await Booking.deleteMany({ userId: id }, { session });
      return true;
    });

    if (!deleted) {
      return res.status(404).json({ message: 'Användaren finns inte' });
    }

    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

module.exports = router;
