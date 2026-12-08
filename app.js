const express = require('express');
const mongoose = require('mongoose');
const authRouter = require('./routes/auth');
const roomsRouter = require('./routes/rooms');
const usersRouter = require('./routes/users');
const bookingsRouter = require('./routes/bookings');
const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(authRouter);
app.use('/rooms', roomsRouter);
app.use('/users', usersRouter);
app.use('/bookings', bookingsRouter);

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

  app.listen(port, () => {
    console.log(`Express kör på http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error('Kunde inte starta API', error.message);
  process.exitCode = 1;
});
