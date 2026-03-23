const express = require('express');
const router = express.Router();
const pool = require('../db');
const { requireAuth, requireSuperAdmin } = require('../middlewares/auth');

const ALLOWED_ROLES = ['CLIENT', 'ADMIN', 'SUPERADMIN'];

function normalizeText(value) {
    return String(value || '').trim();
}

function normalizeUpper(value) {
    return normalizeText(value).toUpperCase();
}

/* =========================================================
   GET /api/users
   Listar usuarios (solo superadmin)
========================================================= */
router.get('/', requireAuth, requireSuperAdmin, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, name, email, role
       FROM users
       ORDER BY id DESC`
        );

        res.json(result.rows);
    } catch (error) {
        console.error('ERROR LISTAR USUARIOS:', error);
        res.status(500).json({ error: 'Error al obtener usuarios' });
    }
});

/* =========================================================
   PUT /api/users/:id/role
   Cambiar rol (solo superadmin)
========================================================= */
router.put('/:id/role', requireAuth, requireSuperAdmin, async (req, res) => {
    try {
        const userId = Number(req.params.id);
        const nextRole = normalizeUpper(req.body?.role);

        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(400).json({ error: 'ID de usuario inválido' });
        }

        if (!ALLOWED_ROLES.includes(nextRole)) {
            return res.status(400).json({ error: 'Rol inválido' });
        }

        const existing = await pool.query(
            `SELECT id, name, email, role
       FROM users
       WHERE id = $1
       LIMIT 1`,
            [userId]
        );

        if (existing.rows.length === 0) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }

        const targetUser = existing.rows[0];

        // Evita que un superadmin se quite a sí mismo el rol por accidente
        if (Number(req.user.id) === userId && nextRole !== 'SUPERADMIN') {
            return res.status(400).json({
                error: 'No puedes quitarte a ti mismo el rol de SUPERADMIN'
            });
        }

        const updated = await pool.query(
            `UPDATE users
       SET role = $1
       WHERE id = $2
       RETURNING id, name, email, role`,
            [nextRole, userId]
        );

        res.json({
            message: `Rol actualizado correctamente para ${targetUser.email}`,
            user: updated.rows[0]
        });
    } catch (error) {
        console.error('ERROR ACTUALIZAR ROL:', error);
        res.status(500).json({ error: 'Error al actualizar rol' });
    }
});

module.exports = router;