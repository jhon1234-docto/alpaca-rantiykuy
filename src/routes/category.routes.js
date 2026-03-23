const express = require('express');
const router = express.Router();
const pool = require('../db');

// GET /api/categories
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, name, created_at FROM categories ORDER BY id DESC'
    );
    res.json(rows);
  } catch (err) {
    console.error('getCategories error:', err);
    res.status(500).json({ error: 'Error al obtener categorías' });
  }
});

module.exports = router;
