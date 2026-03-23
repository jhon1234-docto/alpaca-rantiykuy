const pool = require('../db');

async function getUserOrders(req, res) {
    try {
        const email = String(req.user?.email || '').trim().toLowerCase();

        if (!email) {
            return res.status(400).json({ error: 'No se pudo identificar al usuario' });
        }

        const result = await pool.query(
            `SELECT
         o.id,
         o.total,
         o.status,
         o.notes,
         o.created_at,
         c.name AS customer_name,
         c.email AS customer_email,
         c.phone AS customer_phone,
         c.address AS customer_address
       FROM orders o
       INNER JOIN customers c ON c.id = o.customer_id
       WHERE LOWER(c.email) = LOWER($1)
       ORDER BY o.created_at DESC, o.id DESC`,
            [email]
        );

        res.json(result.rows);
    } catch (err) {
        console.error('getUserOrders error:', err);
        res.status(500).json({ error: 'Error al obtener pedidos del usuario' });
    }
}

module.exports = {
    getUserOrders
};
