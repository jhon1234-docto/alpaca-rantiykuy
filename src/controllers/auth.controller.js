const pool = require('../db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

function normalizeText(value) {
    return String(value || '').trim();
}

function normalizeEmail(value) {
    return normalizeText(value).toLowerCase();
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateName(name) {
    if (!name) return 'El nombre es obligatorio';
    if (name.length < 2) return 'El nombre debe tener al menos 2 caracteres';
    if (name.length > 120) return 'El nombre es demasiado largo';
    return null;
}

function validatePassword(password) {
    if (!password) return 'La contraseña es obligatoria';
    if (password.length < 6) return 'La contraseña debe tener al menos 6 caracteres';
    if (password.length > 72) return 'La contraseña es demasiado larga';
    return null;
}

function getJwtSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret || !String(secret).trim()) {
        throw new Error('JWT_SECRET no definido');
    }
    return secret;
}

// ============================
// REGISTRO
// ============================
exports.register = async (req, res) => {
    const name = normalizeText(req.body?.name);
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || '');

    const nameError = validateName(name);
    if (nameError) {
        return res.status(400).json({ error: nameError });
    }

    if (!email) {
        return res.status(400).json({ error: 'El correo es obligatorio' });
    }

    if (!isValidEmail(email)) {
        return res.status(400).json({ error: 'El correo no es válido' });
    }

    const passwordError = validatePassword(password);
    if (passwordError) {
        return res.status(400).json({ error: passwordError });
    }

    try {
        const existing = await pool.query(
            'SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
            [email]
        );

        if (existing.rows.length > 0) {
            return res.status(400).json({ error: 'El correo ya está registrado' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const result = await pool.query(
            `INSERT INTO users (name, email, password, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role`,
            [name, email, hashedPassword, 'CLIENT']
        );

        const user = result.rows[0];

        res.status(201).json({
            message: 'Usuario registrado con éxito',
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: String(user.role || '').trim().toUpperCase()
            }
        });
    } catch (error) {
        console.error('REGISTER ERROR:', error);

        if (error.code === '23505') {
            return res.status(400).json({ error: 'El correo ya está registrado' });
        }

        res.status(500).json({ error: 'Error en el servidor' });
    }
};

// ============================
// LOGIN
// ============================
exports.login = async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || '');

    if (!email || !password) {
        return res.status(400).json({
            error: 'Debes ingresar correo y contraseña'
        });
    }

    if (!isValidEmail(email)) {
        return res.status(400).json({
            error: 'El correo no es válido'
        });
    }

    try {
        const result = await pool.query(
            'SELECT id, name, email, password, role FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
            [email]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }

        const user = result.rows[0];

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }

        const normalizedRole = String(user.role || '').trim().toUpperCase();

        const token = jwt.sign(
            {
                id: user.id,
                name: user.name,
                email: user.email,
                role: normalizedRole
            },
            getJwtSecret(),
            { expiresIn: '4h' }
        );

        //const normalizedRole = String(user.role || '').trim().toUpperCase();

        res.json({
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: normalizedRole
            }
        });
    } catch (error) {
        console.error('LOGIN ERROR:', error);
        res.status(500).json({ error: 'Error en el login' });
    }
};