const express = require('express');
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Room = require('../models/Room');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function notifyBookingOwner(req, event, booking) {
  req.app.get('io').to(`user:${booking.userId}`).emit(event, {
    bookingId: booking.id,
    roomId: booking.roomId,
    startTime: booking.startTime,
    endTime: booking.endTime,
  });
}

function parseUtcTime(value) {
  const format = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

  if (typeof value !== 'string' || !format.test(value)) {
    return null;
  }

  const date = new Date(value);
  const expected = value.includes('.') ? value : value.replace('Z', '.000Z');

  if (Number.isNaN(date.getTime()) || date.toISOString() !== expected) {
    return null;
  }
  return date;
}

router.post('/', requireAuth, async (req, res, next) => {
  const { roomId, startTime, endTime } = req.body ?? {};

  if (!mongoose.isObjectIdOrHexString(roomId)) {
    return res.status(400).json({ message: 'Ogiltigt rums ID' });
  }

  const start = parseUtcTime(startTime);
  const end = parseUtcTime(endTime);

  if (!start || !end || start >= end) {
    return res.status(400).json({
      message: 'Ange giltiga UTC tider där sluttiden är efter starttiden',
    });
  }

  try {
    const result = await mongoose.connection.transaction(async (session) => {
      const room = await Room.findByIdAndUpdate(
        roomId,
        { $inc: { __v: 1 } },
        { session }
      );

      if (!room) {
        return { status: 404, body: { message: 'Rummet finns inte' } };
      }

      const user = await User.findByIdAndUpdate(
        req.user._id,
        { $inc: { __v: 1 } },
        { session }
      ).select('_id');

      if (!user) {
        return {
          status: 401,
          body: { message: 'Användaren finns inte längre' },
        };
      }

      const overlap = await Booking.exists({
        roomId,
        startTime: { $lt: end },
        endTime: { $gt: start },
      }).session(session);

      if (overlap) {
        return {
          status: 409,
          body: { message: 'Rummet är redan bokat under den tiden' },
        };
      }

      const [booking] = await Booking.create(
        [{ roomId, userId: req.user._id, startTime: start, endTime: end }],
        { session }
      );

      return { status: 201, body: booking };
    });

    if (result.status === 201) {
      notifyBookingOwner(req, 'booking:created', result.body);
    }

    res.status(result.status).json(result.body);
  } catch (error) {
    next(error);
  }
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const filter = req.user.role === 'Admin' ? {} : { userId: req.user._id };

    const bookings = await Booking.find(filter).sort({ startTime: 1 });
    res.json(bookings);
  } catch (error) {
    next(error);
  }
});

router.put('/:id', requireAuth, async (req, res, next) => {
  const { id } = req.params;
  const { roomId, startTime, endTime } = req.body ?? {};

  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ message: 'Ogiltigt boknings ID' });
  }

  if (!mongoose.isObjectIdOrHexString(roomId)) {
    return res.status(400).json({ message: 'ogiltigt rums ID' });
  }

  const start = parseUtcTime(startTime);
  const end = parseUtcTime(endTime);

  if (!start || !end || start >= end) {
    return res.status(400).json({
      message: 'Ange giltiga UTC tider där sluttiden är efter starttiden',
    });
  }

  try {
    const result = await mongoose.connection.transaction(async (session) => {
      const booking = await Booking.findById(id).session(session);

      if (!booking) {
        return { status: 404, body: { message: 'Bokningen finns inte' } };
      }

      const isOwner = booking.userId.equals(req.user._id);
      const isAdmin = req.user.role === 'Admin';

      if (!isOwner && !isAdmin) {
        return {
          status: 403,
          body: { message: 'Du får inte ändra den här bokningen' },
        };
      }

      const room = await Room.findByIdAndUpdate(
        roomId,
        { $inc: { __v: 1 } },
        { session }
      );

      if (!room) {
        return { status: 404, body: { message: 'Rummet finns inte' } };
      }

      const overlap = await Booking.exists({
        _id: { $ne: booking._id },
        roomId,
        startTime: { $lt: end },
        endTime: { $gt: start },
      }).session(session);

      if (overlap) {
        return {
          status: 409,
          body: { message: 'Rummet är redan bokat under den tiden' },
        };
      }

      booking.roomId = roomId;
      booking.startTime = start;
      booking.endTime = end;
      await booking.save({ session });

      return { status: 200, body: booking };
    });

    if (result.status === 200) {
      notifyBookingOwner(req, 'booking:updated', result.body);
    }

    res.status(result.status).json(result.body);
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ message: 'Ogiltigt boknings ID' });
  }
  const filter = { _id: id };

  if (req.user.role !== 'Admin') {
    filter.userId = req.user._id;
  }

  try {
    const deletedBooking = await Booking.findOneAndDelete(filter);

    if (deletedBooking) {
      notifyBookingOwner(req, 'booking:deleted', deletedBooking);
      return res.status(204).end();
    }

    const bookingExists = await Booking.exists({ _id: id });

    if (bookingExists) {
      return res.status(403).json({
        message: 'Du får inte radera den här bokningen',
      });
    }

    return res.status(404).json({ message: 'Bokningen finns inte' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
