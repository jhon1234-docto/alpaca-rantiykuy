const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const pool = require('../db');
const productController = require('../controllers/product.controller');
const { requireAuth, requireAdmin } = require('../middlewares/auth');
const { buildVariantSku } = require('../utils/product');

const uploadsDir = path.join(__dirname, '../../uploads');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
]);

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 20;

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, unique + path.extname(file.originalname).toLowerCase());
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_FILES
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Formato de imagen no permitido. Usa JPG, PNG, WEBP o GIF.'));
    }
    cb(null, true);
  }
});

// ======================================================
// HELPERS
// ======================================================

function sanitizeText(value) {
  const text = String(value || '').trim();
  return text || null;
}

function sanitizePositiveNumber(value, fallback = null) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return num;
}

function sanitizeNonNegativeNumber(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, num);
}

function sanitizeVariants(variants, fallbackStock = 0) {
  const normalized = Array.isArray(variants) ? variants : [];

  return normalized
    .map((variant) => ({
      color: sanitizeText(variant?.color),
      size: sanitizeText(variant?.size) || 'Única',
      stock: sanitizeNonNegativeNumber(variant?.stock, sanitizeNonNegativeNumber(fallbackStock, 0)),
      price_override:
        variant?.price_override !== undefined &&
          variant?.price_override !== null &&
          variant?.price_override !== ''
          ? sanitizeNonNegativeNumber(variant.price_override, null)
          : null
    }))
    .filter((variant) => variant.color);
}

function normalizeRoleSafeId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function productExists(client, productId) {
  const result = await client.query(
    `SELECT id
     FROM products
     WHERE id = $1
     LIMIT 1`,
    [productId]
  );

  return result.rows[0] || null;
}

async function findVariantIdByColor(productId, color) {
  if (!color || String(color).trim() === '') return null;

  const result = await pool.query(
    `SELECT id
     FROM product_variants
     WHERE product_id = $1
       AND LOWER(color) = LOWER($2)
     ORDER BY id ASC
     LIMIT 1`,
    [productId, String(color).trim()]
  );

  return result.rows[0]?.id || null;
}

async function productHasOrders(client, productId) {
  const result = await client.query(
    `SELECT 1
     FROM order_items oi
     JOIN product_variants pv ON pv.id = oi.variant_id
     WHERE pv.product_id = $1
     LIMIT 1`,
    [productId]
  );

  return result.rows.length > 0;
}

async function deletePhysicalFileIfExists(fileUrl) {
  try {
    if (!fileUrl) return;

    const filename = path.basename(fileUrl);
    const filePath = path.join(uploadsDir, filename);

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (error) {
    console.warn('No se pudo eliminar archivo físico:', fileUrl, error.message);
  }
}

async function insertVariantsWithStock(client, productData, productId, variants, stock) {
  const safeVariants = sanitizeVariants(variants, stock);

  const variantsToInsert =
    safeVariants.length > 0
      ? safeVariants
      : [
        {
          color: 'General',
          size: 'Única',
          stock: sanitizeNonNegativeNumber(stock, 0),
          price_override: null
        }
      ];

  for (let index = 0; index < variantsToInsert.length; index += 1) {
    const variant = variantsToInsert[index];
    const sku = buildVariantSku(productData, variant, index + 1);

    const variantRes = await client.query(
      `INSERT INTO product_variants (
          product_id,
          color,
          size,
          sku,
          price_override
       )
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [productId, variant.color, variant.size, sku, variant.price_override]
    );

    await client.query(
      `INSERT INTO stock (
          variant_id,
          quantity,
          min_quantity,
          updated_at
       )
       VALUES ($1, $2, $3, NOW())`,
      [variantRes.rows[0].id, variant.stock, 5]
    );
  }
}

function removeUploadedFiles(files = []) {
  for (const file of files) {
    try {
      if (file?.path && fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
    } catch (error) {
      console.warn('No se pudo eliminar archivo temporal:', file?.path, error.message);
    }
  }
}

// ======================================================
// RUTAS PÚBLICAS
// ======================================================

router.get('/', productController.getProducts);
router.get('/:id', productController.getProductById);

// ======================================================
// CREAR PRODUCTO
// ======================================================

router.post('/', requireAuth, requireAdmin, async (req, res) => {
  const client = await pool.connect();

  try {
    const name = sanitizeText(req.body.name);
    const description = sanitizeText(req.body.description) || '';
    const price = sanitizePositiveNumber(req.body.price, null);
    const stock = sanitizeNonNegativeNumber(req.body.stock, 0);
    const category_id =
      req.body.category_id !== undefined && req.body.category_id !== ''
        ? normalizeRoleSafeId(req.body.category_id)
        : null;
    const gender = sanitizeText(req.body.gender);
    const model = sanitizeText(req.body.model);
    const material = sanitizeText(req.body.material);
    const variants = req.body.variants;

    if (!name) {
      return res.status(400).json({ error: 'El nombre del producto es obligatorio' });
    }

    if (!Number.isFinite(price) || price <= 0) {
      return res.status(400).json({ error: 'El precio debe ser un número mayor a 0' });
    }

    await client.query('BEGIN');

    const productRes = await client.query(
      `INSERT INTO products (
          name,
          description,
          price,
          category_id,
          gender,
          model,
          material,
          active
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, true)
       RETURNING id`,
      [name, description, price, category_id, gender, model, material]
    );

    const productId = productRes.rows[0].id;

    await insertVariantsWithStock(
      client,
      { material, model },
      productId,
      variants,
      stock
    );

    await client.query('COMMIT');

    return res.status(201).json({
      message: 'Producto creado correctamente',
      id: productId
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('POST /api/products error:', error);

    if (error.code === '23505') {
      return res.status(409).json({ error: 'Conflicto de datos: SKU duplicado u otro valor único repetido' });
    }

    return res.status(500).json({ error: 'Error interno al crear producto' });
  } finally {
    client.release();
  }
});

// ======================================================
// ACTUALIZAR PRODUCTO
// ======================================================

router.put('/:id', requireAuth, requireAdmin, async (req, res) => {
  const client = await pool.connect();

  try {
    const productId = normalizeRoleSafeId(req.params.id);

    if (!productId) {
      return res.status(400).json({ error: 'ID de producto inválido' });
    }

    const name = req.body.name !== undefined ? sanitizeText(req.body.name) : undefined;
    const description =
      req.body.description !== undefined
        ? sanitizeText(req.body.description) || ''
        : undefined;
    const price =
      req.body.price !== undefined
        ? sanitizePositiveNumber(req.body.price, null)
        : undefined;
    const stock =
      req.body.stock !== undefined
        ? sanitizeNonNegativeNumber(req.body.stock, 0)
        : 0;
    const category_id =
      req.body.category_id !== undefined
        ? req.body.category_id === '' || req.body.category_id === null
          ? null
          : normalizeRoleSafeId(req.body.category_id)
        : undefined;
    const gender = req.body.gender !== undefined ? sanitizeText(req.body.gender) : undefined;
    const model = req.body.model !== undefined ? sanitizeText(req.body.model) : undefined;
    const material = req.body.material !== undefined ? sanitizeText(req.body.material) : undefined;
    const variants = Array.isArray(req.body.variants) ? req.body.variants : [];

    if (price !== undefined && (!Number.isFinite(price) || price <= 0)) {
      return res.status(400).json({ error: 'El precio debe ser un número mayor a 0' });
    }

    await client.query('BEGIN');

    const currentProductRes = await client.query(
      `SELECT id, material, model
       FROM products
       WHERE id = $1
       LIMIT 1`,
      [productId]
    );

    if (currentProductRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    const currentProduct = currentProductRes.rows[0];

    const fields = [];
    const values = [];
    let index = 1;

    if (name !== undefined) {
      fields.push(`name = $${index++}`);
      values.push(name);
    }

    if (description !== undefined) {
      fields.push(`description = $${index++}`);
      values.push(description);
    }

    if (price !== undefined) {
      fields.push(`price = $${index++}`);
      values.push(price);
    }

    if (category_id !== undefined) {
      fields.push(`category_id = $${index++}`);
      values.push(category_id);
    }

    if (gender !== undefined) {
      fields.push(`gender = $${index++}`);
      values.push(gender);
    }

    if (model !== undefined) {
      fields.push(`model = $${index++}`);
      values.push(model);
    }

    if (material !== undefined) {
      fields.push(`material = $${index++}`);
      values.push(material);
    }

    let updatedProduct = currentProduct;

    if (fields.length > 0) {
      values.push(productId);

      const result = await client.query(
        `UPDATE products
         SET ${fields.join(', ')}
         WHERE id = $${index}
         RETURNING *`,
        values
      );

      updatedProduct = result.rows[0];
    }

    const hasOrders = await productHasOrders(client, productId);
    let warning = null;

    if (hasOrders) {
      warning =
        'Producto actualizado, pero no se modificaron variantes porque ya tiene historial de pedidos.';
    } else {
      const safeVariants = sanitizeVariants(variants, stock);

      if (safeVariants.length > 0) {
        const existingVariantsRes = await client.query(
          `SELECT id, color, size
           FROM product_variants
           WHERE product_id = $1
           ORDER BY id ASC`,
          [productId]
        );

        const existingVariants = existingVariantsRes.rows;

        const makeKey = (color, size) =>
          `${String(color || '').trim().toLowerCase()}::${String(size || 'Única').trim().toLowerCase()}`;

        const existingMap = new Map();
        for (const variant of existingVariants) {
          existingMap.set(makeKey(variant.color, variant.size), variant);
        }

        const seenKeys = new Set();

        for (let i = 0; i < safeVariants.length; i += 1) {
          const variant = safeVariants[i];
          const key = makeKey(variant.color, variant.size);
          seenKeys.add(key);

          const existing = existingMap.get(key);
          const sku = buildVariantSku(
            {
              material: material ?? currentProduct.material,
              model: model ?? currentProduct.model
            },
            variant,
            i + 1
          );

          if (existing) {
            await client.query(
              `UPDATE product_variants
               SET color = $1,
                   size = $2,
                   sku = $3,
                   price_override = $4
               WHERE id = $5`,
              [variant.color, variant.size, sku, variant.price_override, existing.id]
            );

            await client.query(
              `UPDATE stock
               SET quantity = $1,
                   updated_at = NOW()
               WHERE variant_id = $2`,
              [variant.stock, existing.id]
            );
          } else {
            const newVariantRes = await client.query(
              `INSERT INTO product_variants (
                  product_id,
                  color,
                  size,
                  sku,
                  price_override
               )
               VALUES ($1, $2, $3, $4, $5)
               RETURNING id`,
              [productId, variant.color, variant.size, sku, variant.price_override]
            );

            await client.query(
              `INSERT INTO stock (
                  variant_id,
                  quantity,
                  min_quantity,
                  updated_at
               )
               VALUES ($1, $2, $3, NOW())`,
              [newVariantRes.rows[0].id, variant.stock, 5]
            );
          }
        }

        const variantsToDelete = existingVariants.filter((variant) => {
          const key = makeKey(variant.color, variant.size);
          return !seenKeys.has(key);
        });

        for (const variant of variantsToDelete) {
          const imageCountRes = await client.query(
            `SELECT COUNT(*)::int AS total
             FROM product_images
             WHERE variant_id = $1`,
            [variant.id]
          );

          const hasImagesLinked = Number(imageCountRes.rows[0]?.total || 0) > 0;

          if (hasImagesLinked) {
            warning =
              'Producto actualizado. Algunas variantes antiguas no se eliminaron porque tienen imágenes asociadas.';
            continue;
          }

          await client.query(
            `DELETE FROM stock
             WHERE variant_id = $1`,
            [variant.id]
          );

          await client.query(
            `DELETE FROM product_variants
             WHERE id = $1`,
            [variant.id]
          );
        }
      }
    }

    await client.query('COMMIT');

    return res.json({
      message: 'Producto actualizado correctamente',
      warning,
      product: updatedProduct
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('PUT /api/products/:id error:', error);

    if (error.code === '23505') {
      return res.status(409).json({ error: 'Conflicto de datos al actualizar producto' });
    }

    return res.status(500).json({ error: 'Error interno al actualizar producto' });
  } finally {
    client.release();
  }
});

// ======================================================
// ELIMINAR IMAGEN DE PRODUCTO
// ======================================================

router.delete('/images/:imageId', requireAuth, requireAdmin, async (req, res) => {
  try {
    const imageId = normalizeRoleSafeId(req.params.imageId);

    if (!imageId) {
      return res.status(400).json({ error: 'ID de imagen inválido' });
    }

    const imageRes = await pool.query(
      `SELECT id, url
       FROM product_images
       WHERE id = $1
       LIMIT 1`,
      [imageId]
    );

    if (imageRes.rows.length === 0) {
      return res.status(404).json({ error: 'Imagen no encontrada' });
    }

    const image = imageRes.rows[0];

    await pool.query(
      `DELETE FROM product_images
       WHERE id = $1`,
      [imageId]
    );

    await deletePhysicalFileIfExists(image.url);

    return res.json({ message: 'Imagen eliminada correctamente' });
  } catch (error) {
    console.error('DELETE /api/products/images/:imageId error:', error);
    return res.status(500).json({ error: 'Error al eliminar imagen' });
  }
});

// ======================================================
// ELIMINAR PRODUCTO
// ======================================================

router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  const client = await pool.connect();

  try {
    const productId = normalizeRoleSafeId(req.params.id);

    if (!productId) {
      return res.status(400).json({ error: 'ID de producto inválido' });
    }

    await client.query('BEGIN');

    const exists = await productExists(client, productId);

    if (!exists) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    const hasOrders = await productHasOrders(client, productId);

    if (hasOrders) {
      await client.query(
        `UPDATE products
         SET active = false
         WHERE id = $1`,
        [productId]
      );

      await client.query('COMMIT');

      return res.json({
        message: 'El producto tiene historial de pedidos. Se desactivó en lugar de eliminarse.'
      });
    }

    const imageRows = await client.query(
      `SELECT url
       FROM product_images
       WHERE product_id = $1`,
      [productId]
    );

    await client.query(
      `DELETE FROM product_images
       WHERE product_id = $1`,
      [productId]
    );

    await client.query(
      `DELETE FROM stock
       WHERE variant_id IN (
         SELECT id
         FROM product_variants
         WHERE product_id = $1
       )`,
      [productId]
    );

    await client.query(
      `DELETE FROM product_variants
       WHERE product_id = $1`,
      [productId]
    );

    await client.query(
      `DELETE FROM products
       WHERE id = $1`,
      [productId]
    );

    await client.query('COMMIT');

    for (const row of imageRows.rows) {
      await deletePhysicalFileIfExists(row.url);
    }

    return res.json({ message: 'Producto eliminado correctamente' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('DELETE /api/products/:id error:', error);
    return res.status(500).json({ error: 'Error interno al eliminar producto' });
  } finally {
    client.release();
  }
});

// ======================================================
// SUBIR UNA IMAGEN GENERAL
// ======================================================

router.post(
  '/:id/images/upload',
  requireAuth,
  requireAdmin,
  upload.single('image'),
  async (req, res) => {
    try {
      const productId = normalizeRoleSafeId(req.params.id);

      if (!productId) {
        if (req.file) removeUploadedFiles([req.file]);
        return res.status(400).json({ error: 'ID de producto inválido' });
      }

      if (!req.file) {
        return res.status(400).json({ error: 'No se recibió ninguna imagen' });
      }

      const exists = await pool.query(
        `SELECT id
         FROM products
         WHERE id = $1
         LIMIT 1`,
        [productId]
      );

      if (exists.rows.length === 0) {
        removeUploadedFiles([req.file]);
        return res.status(404).json({ error: 'Producto no encontrado' });
      }

      const imageUrl = `/uploads/${req.file.filename}`;

      const result = await pool.query(
        `INSERT INTO product_images (
            product_id,
            url,
            created_at
         )
         VALUES ($1, $2, NOW())
         RETURNING *`,
        [productId, imageUrl]
      );

      return res.status(201).json({
        message: 'Imagen subida correctamente',
        image: result.rows[0]
      });
    } catch (error) {
      if (req.file) removeUploadedFiles([req.file]);
      console.error('POST /api/products/:id/images/upload error:', error);
      return res.status(500).json({ error: error.message || 'Error al subir imagen' });
    }
  }
);

// ======================================================
// SUBIR MÚLTIPLES IMÁGENES
// ======================================================

router.post(
  '/:id/images/upload-multiple',
  requireAuth,
  requireAdmin,
  upload.array('images', MAX_FILES),
  async (req, res) => {
    try {
      const productId = normalizeRoleSafeId(req.params.id);
      const rawVariantId = req.body.variant_id;
      const variantId = rawVariantId ? normalizeRoleSafeId(rawVariantId) : null;

      if (!productId) {
        removeUploadedFiles(req.files);
        return res.status(400).json({ error: 'ID de producto inválido' });
      }

      if (!req.files || !req.files.length) {
        return res.status(400).json({ error: 'No se recibieron imágenes' });
      }

      const exists = await pool.query(
        `SELECT id
         FROM products
         WHERE id = $1
         LIMIT 1`,
        [productId]
      );

      if (exists.rows.length === 0) {
        removeUploadedFiles(req.files);
        return res.status(404).json({ error: 'Producto no encontrado' });
      }

      if (variantId) {
        const variantExists = await pool.query(
          `SELECT id
           FROM product_variants
           WHERE id = $1
             AND product_id = $2
           LIMIT 1`,
          [variantId, productId]
        );

        if (variantExists.rows.length === 0) {
          removeUploadedFiles(req.files);
          return res.status(400).json({
            error: 'La variante seleccionada no pertenece a este producto'
          });
        }
      }

      const inserted = [];

      for (const file of req.files) {
        const imageUrl = `/uploads/${file.filename}`;

        const result = await pool.query(
          `INSERT INTO product_images (
              product_id,
              variant_id,
              url,
              created_at
           )
           VALUES ($1, $2, $3, NOW())
           RETURNING *`,
          [productId, variantId, imageUrl]
        );

        inserted.push(result.rows[0]);
      }

      return res.status(201).json({
        message: 'Imágenes subidas correctamente',
        images: inserted
      });
    } catch (error) {
      removeUploadedFiles(req.files);
      console.error('POST /api/products/:id/images/upload-multiple error:', error);
      return res.status(500).json({ error: error.message || 'Error al subir imágenes múltiples' });
    }
  }
);
// ======================================================
// MANEJO DE ERROR DE MULTER
// ======================================================

router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (req.file) removeUploadedFiles([req.file]);
    if (req.files) removeUploadedFiles(req.files);

    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: 'El archivo es demasiado grande. Tamaño máximo: 5MB'
      });
    }

    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        error: `Se permite un máximo de ${MAX_FILES} imágenes por carga`
      });
    }

    return res.status(400).json({
      error: err.message || 'Error al procesar archivos'
    });
  }

  if (err) {
    if (req.file) removeUploadedFiles([req.file]);
    if (req.files) removeUploadedFiles(req.files);

    return res.status(400).json({
      error: err.message || 'Error al procesar la solicitud'
    });
  }

  next();
});

module.exports = router;