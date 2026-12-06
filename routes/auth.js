const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const router = express.Router();

router.post('/register', async (req, res, next) => {
    const {username, password} = req.body ?? {};

    if (
        typeof username !== 'string' ||
        !username.trim() ||
        typeof password !== 'string' ||
        password.length < 8 ||
        Buffer.byteLength(password, 'utf8') > 72
    ) {
        return res.status(400).json({
            message: 'Ange ett användarnamn och ett lösenord på minst 8 tecken',
        });
    }

    try {
        const passwordHash = await bcrypt.hash(password, 10);
        const user = await User.create({
            username: username.trim(),
            password: passwordHash,
            role: 'User',
        });

        res.status(201).json({
            id: user.id,
            username: user.username,
            role: user.role,
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'Användarnamnet är upptaget'});
        }
        next(error);
    }
});

router.post('/login', async (req, res, next) => {
    const {username, password} = req.body ?? {};

    if (
        typeof username !== 'string' ||
        !username.trim() ||
        typeof password !== 'string' ||
        !password ||
        Buffer.byteLength(password, 'utf8') > 72
    ) {
        return res.status(400).json({ message: 'Ange användarnamn och lösenord'});
    }

    try {
        const user = await User.findOne({ username: username.trim()});

        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ message: 'Fel användarnamn eller lösenord'});
        }

        const token = jwt.sign({ sub: user.id}, process.env.JWT_SECRET, {
            algorithm: 'HS256',
            expiresIn: '1h',
        });
        res.json({ token});
    } catch (error) {
        next(error);
    }
});

module.exports = router;