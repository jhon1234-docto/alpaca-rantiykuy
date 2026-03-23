const express = require('express');
const router = express.Router();
const pool = require('../db');
const { requireAuth, requireAdmin } = require('../middlewares/auth');

// ==============================
// LISTAR CLIENTES (ADMIN)
// GET /api/customers
// ==============================
router.get('/', requireAuth, requireAdmin, async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                c.id,
                c.name,
                c.email,
                c.phone,
                c.address,
                COUNT(o.id) AS total_orders,
                COALESCE(SUM(o.total), 0) AS total_spent
            FROM customers c
            LEFT JOIN orders o ON o.customer_id = c.id
            GROUP BY c.id, c.name, c.email, c.phone, c.address
            ORDER BY c.id DESC
        `);

        res.json(result.rows);
    } catch (error) {
        console.error('ERROR LISTAR CLIENTES:', error);
        res.status(500).json({ error: 'Error al obtener clientes' });
    }
});

module.exports = router;