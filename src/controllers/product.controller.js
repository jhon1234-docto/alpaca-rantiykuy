const pool = require('../db');

// ======================================================
// HELPERS
// ======================================================

function parseBooleanFlag(value, fallback = null) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;

  const normalized = String(value).trim().toLowerCase();

  if (['1', 'true', 'yes', 'si', 'sí'].includes(normalized)) return true;
  if (['0', 'false', 'no'].includes(normalized)) return false;

  return fallback;
}

function parsePositiveInteger(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

async function queryRows(sql, params = []) {
  const result = await pool.query(sql, params);
  return result.rows || [];
}

// ======================================================
// GET /api/products
// ======================================================

exports.getProducts = async (req, res) => {
  try {
    const params = [];
    const where = [];

    const q = String(req.query.q || '').trim().toLowerCase();
    const gender = String(req.query.gender || '').trim().toLowerCase();
    const material = String(req.query.material || '').trim().toLowerCase();
    const model = String(req.query.model || '').trim().toLowerCase();
    const active = parseBooleanFlag(req.query.active, true);

    if (active !== null) {
      params.push(active);
      where.push(`p.active = $${params.length}`);
    }

    if (gender) {
      params.push(gender);
      where.push(`LOWER(COALESCE(p.gender, '')) = $${params.length}`);
    }

    if (material) {
      params.push(material);
      where.push(`LOWER(COALESCE(p.material, '')) = $${params.length}`);
    }

    if (model) {
      params.push(model);
      where.push(`LOWER(COALESCE(p.model, '')) = $${params.length}`);
    }

    if (q) {
      params.push(`%${q}%`);
      where.push(`(
        LOWER(COALESCE(p.name, '')) LIKE $${params.length}
        OR LOWER(COALESCE(p.description, '')) LIKE $${params.length}
        OR LOWER(COALESCE(p.material, '')) LIKE $${params.length}
        OR LOWER(COALESCE(p.model, '')) LIKE $${params.length}
        OR LOWER(COALESCE(c.name, '')) LIKE $${params.length}
      )`);
    }

    const sql = `
      SELECT 
        p.id,
        p.name,
        p.description,
        p.price,
        p.active,
        p.category_id,
        p.gender,
        p.model,
        p.material,
        p.created_at,
        c.name AS category_name,
        COALESCE(stock_summary.total_stock, 0) AS stock,
        COALESCE(images_summary.images, '[]'::json) AS images,
        images_summary.image_url
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id

      LEFT JOIN (
        SELECT 
          pv.product_id,
          COALESCE(SUM(s.quantity), 0) AS total_stock
        FROM product_variants pv
        LEFT JOIN stock s ON s.variant_id = pv.id
        GROUP BY pv.product_id
      ) AS stock_summary
        ON stock_summary.product_id = p.id

      LEFT JOIN (
        SELECT
          pi.product_id,
          json_agg(
            jsonb_build_object(
              'id', pi.id,
              'url', pi.url,
              'variant_id', pi.variant_id
            )
            ORDER BY CASE WHEN pi.variant_id IS NULL THEN 0 ELSE 1 END, pi.id ASC
          ) AS images,
          (
            SELECT pi2.url
            FROM product_images pi2
            WHERE pi2.product_id = pi.product_id
            ORDER BY CASE WHEN pi2.variant_id IS NULL THEN 0 ELSE 1 END, pi2.id ASC
            LIMIT 1
          ) AS image_url
        FROM product_images pi
        GROUP BY pi.product_id
      ) AS images_summary
        ON images_summary.product_id = p.id

      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY p.created_at DESC, p.id DESC
    `;

    const { rows: products } = await pool.query(sql, params);

    if (!products.length) {
      return res.json([]);
    }

    const productIds = products.map((product) => product.id);

    const variants = await queryRows(
      `SELECT 
         pv.id,
         pv.product_id,
         pv.color,
         pv.size,
         pv.sku,
         pv.price_override,
         COALESCE(s.quantity, 0) AS stock
       FROM product_variants pv
       LEFT JOIN stock s ON s.variant_id = pv.id
       WHERE pv.product_id = ANY($1::int[])
       ORDER BY pv.product_id ASC, pv.id ASC`,
      [productIds]
    );

    const variantsByProductId = new Map();

    for (const variant of variants) {
      if (!variantsByProductId.has(variant.product_id)) {
        variantsByProductId.set(variant.product_id, []);
      }
      variantsByProductId.get(variant.product_id).push(variant);
    }

    for (const product of products) {
      product.variants = variantsByProductId.get(product.id) || [];
    }

    return res.json(products);
  } catch (error) {
    console.error('getProducts error:', error);
    return res.status(500).json({ error: 'Error al obtener productos' });
  }
};

// ======================================================
// GET /api/products/:id
// ======================================================

exports.getProductById = async (req, res) => {
  try {
    const id = parsePositiveInteger(req.params.id);

    if (!id) {
      return res.status(400).json({ error: 'ID de producto inválido' });
    }

    const includeInactive = parseBooleanFlag(req.query.include_inactive, false);

    const products = await queryRows(
      `SELECT 
         p.id,
         p.category_id,
         p.name,
         p.description,
         p.price,
         p.active,
         p.created_at,
         p.gender,
         p.model,
         p.material,
         c.name AS category_name,
         COALESCE(stock_summary.total_stock, 0) AS stock
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN (
         SELECT 
           pv.product_id,
           COALESCE(SUM(s.quantity), 0) AS total_stock
         FROM product_variants pv
         LEFT JOIN stock s ON s.variant_id = pv.id
         GROUP BY pv.product_id
       ) AS stock_summary
         ON stock_summary.product_id = p.id
       WHERE p.id = $1
       LIMIT 1`,
      [id]
    );

    if (!products.length) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    const product = products[0];

    if (!product.active && !includeInactive) {
      return res.status(404).json({ error: 'Producto no disponible' });
    }

    const [images, variants, related] = await Promise.all([
      queryRows(
        `SELECT 
           id,
           product_id,
           variant_id,
           url,
           created_at
         FROM product_images
         WHERE product_id = $1
         ORDER BY CASE WHEN variant_id IS NULL THEN 0 ELSE 1 END, id ASC`,
        [id]
      ),

      queryRows(
        `SELECT 
           pv.id,
           pv.product_id,
           pv.color,
           pv.size,
           pv.sku,
           pv.price_override,
           COALESCE(s.quantity, 0) AS stock
         FROM product_variants pv
         LEFT JOIN stock s ON s.variant_id = pv.id
         WHERE pv.product_id = $1
         ORDER BY pv.id ASC`,
        [id]
      ),

      queryRows(
        `SELECT
           p.id,
           p.name,
           p.price,
           p.gender,
           p.model,
           p.material,
           c.name AS category_name,
           (
             SELECT pi.url
             FROM product_images pi
             WHERE pi.product_id = p.id
             ORDER BY CASE WHEN pi.variant_id IS NULL THEN 0 ELSE 1 END, pi.id ASC
             LIMIT 1
           ) AS image_url
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.id <> $1
           AND p.active = true
           AND (
             (p.category_id IS NOT NULL AND p.category_id = $2)
             OR LOWER(COALESCE(p.material, '')) = LOWER(COALESCE($3, ''))
             OR LOWER(COALESCE(p.model, '')) = LOWER(COALESCE($4, ''))
           )
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT 8`,
        [id, product.category_id, product.material, product.model]
      )
    ]);

    product.images = images;
    product.variants = variants;
    product.image_url = images.length > 0 ? images[0].url : null;
    product.related = related;

    return res.json(product);
  } catch (error) {
    console.error('getProductById error:', error);
    return res.status(500).json({ error: 'Error al obtener producto' });
  }
};