const { randomUUID } = require('node:crypto');
const { Redis } = require('@upstash/redis');
const express = require('express');
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Room = require('../models/Room');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const router = express.Router();
const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
const redis =
  redisUrl && redisToken
    ? new Redis({ url: redisUrl, token: redisToken })
    : null;

const roomsVersionKey = 'coworking:room:version';

async function invalidateRoomsCache() {
  if (!redis) return;

  try {
    await redis.set(roomsVersionKey, randomUUID());
  } catch (error) {
    console.warn('Kunde inte uppdatera rumscachen:', error.name);
  }
}

router.use(requireAuth, requireAdmin);
function isValidRoom({ name, capacity, type }) {
  return (
    typeof name === 'string' &&
    name.trim().length > 0 &&
    Number.isInteger(capacity) &&
    capacity > 0 &&
    ['workspace', 'conference'].includes(type)
  );
}

const invalidRoomMessage = 'Ange ett namn, antal, och typen';

router.post('/', async (req, res, next) => {
  const { name, capacity, type } = req.body ?? {};

  if (!isValidRoom({ name, capacity, type })) {
    return res.status(400).json({
      message: 'invalidRoomMessage',
    });
  }

  try {
    const room = await Room.create({ name: name.trim(), capacity, type });
    await invalidateRoomsCache();
    res.status(201).json(room);
  } catch (error) {
    next(error);
  }
});

router.get('/', async (_req, res, next) => {
  let cacheKey;

  try {
    if (redis) {
      try {
        const version = (await redis.get(roomsVersionKey)) ?? 'initial';
        cacheKey = `coworking:rooms_list:${version}`;
        const cachedRooms = await redis.get(cacheKey);

        if (cachedRooms !== null) {
          res.set('X-Cache', 'HIT');
          return res.json(cachedRooms);
        }
      } catch (error) {
        cacheKey = undefined;
        console.warn('Kunde inte läsa rumscachen:', error.name);
      }
    }
    const rooms = await Room.find().lean();
    if (cacheKey) {
      try {
        await redis.set(cacheKey, rooms, { ex: 60 });
      } catch (error) {
        console.warn('Kunde inte spara rumscachen:', error.name);
      }
    }
    res.set('X-Cache', cacheKey ? 'MISS' : 'BYPASS');
    res.json(rooms);
  } catch (error) {
    next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  const { id } = req.params;
  const { name, capacity, type } = req.body ?? {};

  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ message: 'ogiltigt rum ID' });
  }

  if (!isValidRoom({ name, capacity, type })) {
    return res.status(400).json({ message: invalidRoomMessage });
  }

  try {
    const room = await Room.findByIdAndUpdate(
      id,
      { name: name.trim(), capacity, type },
      { returnDocument: 'after', runValidators: true }
    );

    if (!room) {
      return res.status(404).json({ message: 'Rummet finns inte' });
    }

    await invalidateRoomsCache();
    res.json(room);
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ message: 'Ogiltigt rum ID' });
  }

  try {
    const deleted = await mongoose.connection.transaction(async (session) => {
      const room = await Room.findByIdAndDelete(id, { session });

      if (!room) {
        return false;
      }

      const hasBookings = await Booking.exists({ roomId: id }).session(session);

      if (hasBookings) {
        const error = new Error('Rummet har bokningar och kan inte tas bort');
        error.status = 409;
        throw error;
      }

      return true;
    });

    if (!deleted) {
      return res.status(409).json({ message: 'Rummet finns inte' });
    }

    await invalidateRoomsCache();
    res.status(204).end();
  } catch (error) {
    if (error.status === 409) {
      return res.status(409).json({ message: error.message });
    }
    next(error);
  }
});

module.exports = router;
