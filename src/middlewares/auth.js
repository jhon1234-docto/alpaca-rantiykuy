const jwt = require('jsonwebtoken');

function getJwtSecret() {
    const secret = process.env.JWT_SECRET;

    if (!secret || !String(secret).trim()) {
        throw new Error('JWT_SECRET no está definido en las variables de entorno');
    }

    return secret;
}

function normalizeRole(role) {
    return String(role || '').trim().toUpperCase();
}

// ===============================
// VERIFICAR AUTENTICACIÓN
// ===============================
function requireAuth(req, res, next) {
    const header = req.headers.authorization || '';

    const token = header.startsWith('Bearer ')
        ? header.slice(7).trim()
        : null;

    if (!token) {
        return res.status(401).json({
            error: 'No autorizado'
        });
    }

    try {
        const decoded = jwt.verify(token, getJwtSecret());

        req.user = {
            id: decoded.id,
            name: decoded.name,
            email: decoded.email,
            role: normalizeRole(decoded.role)
        };

        next();
    } catch (error) {
        return res.status(401).json({
            error: 'Token inválido o expirado'
        });
    }
}

// ===============================
// VERIFICAR ADMIN O SUPERADMIN
// ===============================
function requireAdmin(req, res, next) {
    if (!req.user) {
        return res.status(401).json({
            error: 'No autorizado'
        });
    }

    const role = normalizeRole(req.user.role);

    if (role !== 'ADMIN' && role !== 'SUPERADMIN') {
        return res.status(403).json({
            error: 'Acceso solo para administradores'
        });
    }

    next();
}

// ===============================
// VERIFICAR SOLO SUPERADMIN
// ===============================
function requireSuperAdmin(req, res, next) {
    if (!req.user) {
        return res.status(401).json({
            error: 'No autorizado'
        });
    }

    const role = normalizeRole(req.user.role);

    if (role !== 'SUPERADMIN') {
        return res.status(403).json({
            error: 'Acceso solo para super administradores'
        });
    }

    next();
}

module.exports = {
    requireAuth,
    requireAdmin,
    requireSuperAdmin
};