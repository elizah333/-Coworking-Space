const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const User = require('../models/User');

async function seedAdmin() {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (
    !username ||
    !password ||
    password.length < 8 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new Error(
      'Ange ADMIN_USERNAME och ett giltigt ADMIN_PASSWORD i .env'
    );
  }

  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'coworking' });

  try {
    const existingUser = await User.findOne({ username });

    if (existingUser?.role === 'Admin') {
      console.log('Adminkontot finns redan');
      return;
    }

    if (existingUser) {
      throw new Error('Användarnamnet är upptaget');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await User.create({ username, password: passwordHash, role: 'Admin' });
    console.log('Adminkontot skapades');
  } finally {
    await mongoose.disconnect();
  }
}

seedAdmin().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
