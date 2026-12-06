const express = require('express');
const mongoose = require('mongoose');

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());

async function start() {
  if (!process.env.MONGODB_URI) {
    throw new Error('Miljövariabeln MONGODB_URI saknas.');
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: 'coworking',
  });

  console.log('MongoDB är ansluten.');

  app.listen(port, () => {
    console.log(`Express kör på http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error('Kunde inte starta API:t:', error.message);
  process.exitCode = 1;
});
