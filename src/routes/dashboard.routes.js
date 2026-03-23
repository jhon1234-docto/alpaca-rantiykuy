const express = require('express');
const router = express.Router();
const pool = require('../db');
const { requireAuth, requireAdmin } = require('../middlewares/auth');

router.get('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const [
      salesRes,
      productsRes,
      customersRes,
      pendingOrdersRes,
      paidOrdersRes,
      shippedOrdersRes,
      deliveredOrdersRes,
      cancelledOrdersRes,
      outOfStockRes,
      lowStockRes,
      recentOrdersRes,
      recentCustomersRes
    ] = await Promise.all([
      pool.query(`
        SELECT COALESCE(SUM(total), 0) AS total
        FROM orders
        WHERE status = 'PAID'
      `),

      pool.query(`
        SELECT COUNT(*) AS total
        FROM products
        WHERE active = true
      `),

      pool.query(`
        SELECT COUNT(*) AS total
        FROM customers
      `),

      pool.query(`
        SELECT COUNT(*) AS total
        FROM orders
        WHERE status = 'PENDING'
      `),

      pool.query(`
        SELECT COUNT(*) AS total
        FROM orders
        WHERE status = 'PAID'
      `),

      pool.query(`
        SELECT COUNT(*) AS total
        FROM orders
        WHERE status = 'SHIPPED'
      `),

      pool.query(`
        SELECT COUNT(*) AS total
        FROM orders
        WHERE status = 'DELIVERED'
      `),

      pool.query(`
        SELECT COUNT(*) AS total
        FROM orders
        WHERE status = 'CANCELLED'
      `),

      pool.query(`
        SELECT
          p.id,
          p.name,
          pv.color,
          pv.size,
          COALESCE(s.quantity, 0) AS stock
        FROM stock s
        INNER JOIN product_variants pv ON pv.id = s.variant_id
        INNER JOIN products p ON p.id = pv.product_id
        WHERE p.active = true
          AND COALESCE(s.quantity, 0) <= 0
        ORDER BY p.name ASC, pv.color ASC, pv.size ASC
      `),

      pool.query(`
        SELECT
          p.id,
          p.name,
          pv.color,
          pv.size,
          COALESCE(s.quantity, 0) AS stock,
          COALESCE(s.min_quantity, 5) AS min_quantity
        FROM stock s
        INNER JOIN product_variants pv ON pv.id = s.variant_id
        INNER JOIN products p ON p.id = pv.product_id
        WHERE p.active = true
          AND COALESCE(s.quantity, 0) > 0
          AND COALESCE(s.quantity, 0) <= COALESCE(s.min_quantity, 5)
        ORDER BY s.quantity ASC, p.name ASC
      `),

      pool.query(`
        SELECT
          o.id,
          o.total,
          o.status,
          o.created_at,
          c.name AS customer_name,
          c.email AS customer_email
        FROM orders o
        LEFT JOIN customers c ON c.id = o.customer_id
        ORDER BY o.created_at DESC, o.id DESC
        LIMIT 8
      `),

      pool.query(`
        SELECT
          id,
          name,
          email,
          phone,
          address
        FROM customers
        ORDER BY id DESC
        LIMIT 8
      `)
    ]);

    res.json({
      summary: {
        sales: Number(salesRes.rows[0]?.total || 0),
        products: Number(productsRes.rows[0]?.total || 0),
        customers: Number(customersRes.rows[0]?.total || 0),
        pending_orders: Number(pendingOrdersRes.rows[0]?.total || 0),
        paid_orders: Number(paidOrdersRes.rows[0]?.total || 0),
        shipped_orders: Number(shippedOrdersRes.rows[0]?.total || 0),
        delivered_orders: Number(deliveredOrdersRes.rows[0]?.total || 0),
        cancelled_orders: Number(cancelledOrdersRes.rows[0]?.total || 0),
        out_of_stock_count: outOfStockRes.rows.length,
        low_stock_count: lowStockRes.rows.length
      },
      out_of_stock: outOfStockRes.rows,
      low_stock: lowStockRes.rows,
      recent_orders: recentOrdersRes.rows,
      recent_customers: recentCustomersRes.rows
    });
  } catch (error) {
    console.error('ERROR DASHBOARD:', error);
    res.status(500).json({ error: 'Error al obtener dashboard' });
  }
});

module.exports = router;