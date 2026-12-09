const express = require('express');
const mongoose = require('mongoose');
const http = require('node:http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { requestLogger, notFound, errorHandler } = require('./middleware/http');
const User = require('./models/User');
const authRouter = require('./routes/auth');
const roomsRouter = require('./routes/rooms');
const usersRouter = require('./routes/users');
const bookingsRouter = require('./routes/bookings');
const app = express();
const port = process.env.PORT || 3000;

const server = http.createServer(app);
const io = new Server(server);

app.set('io', io);

io.use(async (socket, next) => {
  const authorization = socket.handshake.headers.authorization ?? '';
  const token = authorization.match(/^Bearer (\S+)$/i)?.[1];

  if (!token) {
    return next(new Error('Token saknas'));
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
    });

    if (
      !mongoose.isObjectIdOrHexString(payload.sub) ||
      !Number.isFinite(payload.exp)
    ) {
      return next(new Error('Ogiltig token'));
    }

    const user = await User.findById(payload.sub).select('_id');

    if (!user) {
      return next(new Error('Användaren finns inte längre'));
    }

    socket.data.userId = user.id;
    socket.data.expiresAt = payload.exp * 1000;
    next();
  } catch (error) {
    console.error('Socket.IO-autentiseringg:', error);
    return next(new Error('Anslutningen kunde inte autentiseras'));
  }
});

io.on('connection', (socket) => {
  socket.join(`user:${socket.data.userId}`);

  const remainingTime = socket.data.expiresAt - Date.now();
  const expiryTimer = setTimeout(() => socket.disconnect(true), remainingTime);

  socket.once('disconnect', () => clearTimeout(expiryTimer));
});

app.use(requestLogger);
app.use(express.json());
app.use(authRouter);
app.use('/rooms', roomsRouter);
app.use('/users', usersRouter);
app.use('/bookings', bookingsRouter);
app.use(notFound);
app.use(errorHandler);

async function start() {
  if (!process.env.JWT_SECRET) {
    throw new Error('Miljövariabeln JWT_SECRET saknas.');
  }
  if (!process.env.MONGODB_URI) {
    throw new Error('Miljövariabeln MONGODB_URI saknas.');
  }
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: 'coworking',
  });
  console.log('MongoDB är ansluten');

  server.listen(port, () => {
    console.log(`Express kör på http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error('Kunde inte starta API', error.message);
  process.exitCode = 1;
});
