const express = require('express');
const router = express.Router();
const pool = require('../db');
const { requireAuth, requireAdmin } = require('../middlewares/auth');

const ALLOWED_STATUSES = ['PENDING', 'PAID', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
const ALLOWED_PAYMENT_METHODS = ['TRANSFERENCIA', 'EFECTIVO', 'YAPE', 'PLIN', 'TARJETA', 'OTRO'];

function normalizeText(value) {
    return String(value || '').trim();
}

function normalizeUpper(value) {
    return normalizeText(value).toUpperCase();
}

function normalizeEmail(value) {
    return normalizeText(value).toLowerCase();
}

function toNumber(value, fallback = 0) {
    const num = Number(value);
    return Number.isFinite(num) ? num : fallback;
}

function roundMoney(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function groupItemsByVariant(items) {
    const grouped = new Map();

    for (const rawItem of items) {
        const variantId = toNumber(rawItem?.variant_id, 0);
        const productId = toNumber(rawItem?.product_id, 0);
        const color = normalizeText(rawItem?.color);
        const size = normalizeText(rawItem?.size);
        const quantity = toNumber(rawItem?.quantity, 0);

        const key = variantId > 0
            ? `variant:${variantId}`
            : `product:${productId}|color:${color}|size:${size}`;

        if (!grouped.has(key)) {
            grouped.set(key, {
                ...rawItem,
                variant_id: variantId,
                product_id: productId,
                color,
                size,
                quantity
            });
        } else {
            const existing = grouped.get(key);
            existing.quantity = toNumber(existing.quantity, 0) + quantity;
        }
    }

    return [...grouped.values()];
}

async function upsertCustomer(client, customer) {
    const name = normalizeText(customer?.name);
    const email = normalizeEmail(customer?.email);
    const phone = normalizeText(customer?.phone) || null;
    const address = normalizeText(customer?.address);

    if (!name || !email || !address) {
        throw new Error('Faltan datos obligatorios del cliente');
    }

    if (!isValidEmail(email)) {
        throw new Error('El correo del cliente no es válido');
    }

    const existingCustomer = await client.query(
        `SELECT id
         FROM customers
         WHERE LOWER(email) = LOWER($1)
         LIMIT 1`,
        [email]
    );

    if (existingCustomer.rows.length > 0) {
        const customerId = existingCustomer.rows[0].id;

        await client.query(
            `UPDATE customers
             SET name = $1,
                 phone = $2,
                 address = $3
             WHERE id = $4`,
            [name, phone, address, customerId]
        );

        return customerId;
    }

    const inserted = await client.query(
        `INSERT INTO customers (name, email, phone, address)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [name, email, phone, address]
    );

    return inserted.rows[0].id;
}

async function getVariantCommercialInfo(client, variantId) {
    const result = await client.query(
        `SELECT
            pv.id AS variant_id,
            pv.product_id,
            pv.color,
            pv.size,
            pv.sku,
            COALESCE(pv.price_override, p.price) AS unit_price,
            p.name AS product_name,
            p.price AS base_price,
            p.active,
            COALESCE(s.quantity, 0) AS stock
         FROM product_variants pv
         INNER JOIN products p ON p.id = pv.product_id
         LEFT JOIN stock s ON s.variant_id = pv.id
         WHERE pv.id = $1
         LIMIT 1`,
        [variantId]
    );

    return result.rows[0] || null;
}

async function resolveVariantId(client, item) {
    const directVariantId = toNumber(item?.variant_id, 0);

    if (directVariantId > 0) {
        return directVariantId;
    }

    const productId = toNumber(item?.product_id, 0);
    const color = normalizeText(item?.color);
    const size = normalizeText(item?.size);

    if (productId <= 0) {
        throw new Error('Cada item debe incluir variant_id o product_id válido');
    }

    if (color && size) {
        const exact = await client.query(
            `SELECT id
             FROM product_variants
             WHERE product_id = $1
               AND LOWER(color) = LOWER($2)
               AND LOWER(size) = LOWER($3)
             ORDER BY id ASC
             LIMIT 1`,
            [productId, color, size]
        );

        if (exact.rows.length > 0) {
            return exact.rows[0].id;
        }
    }

    if (color) {
        const byColor = await client.query(
            `SELECT id
             FROM product_variants
             WHERE product_id = $1
               AND LOWER(color) = LOWER($2)
             ORDER BY id ASC
             LIMIT 1`,
            [productId, color]
        );

        if (byColor.rows.length > 0) {
            return byColor.rows[0].id;
        }
    }

    const fallback = await client.query(
        `SELECT id
         FROM product_variants
         WHERE product_id = $1
         ORDER BY id ASC
         LIMIT 1`,
        [productId]
    );

    if (fallback.rows.length === 0) {
        throw new Error(`El producto ${productId} no tiene variantes registradas`);
    }

    return fallback.rows[0].id;
}

async function lockOrder(client, orderId) {
    const result = await client.query(
        `SELECT id, status, total, customer_id, created_at
         FROM orders
         WHERE id = $1
         LIMIT 1
         FOR UPDATE`,
        [orderId]
    );

    return result.rows[0] || null;
}

async function getOrderItems(dbClient, orderId) {
    const result = await dbClient.query(
        `SELECT
            oi.id,
            oi.variant_id,
            oi.quantity,
            oi.unit_price,
            oi.subtotal,
            pv.color,
            pv.size,
            pv.sku,
            p.name AS product_name,
            p.id AS product_id
         FROM order_items oi
         INNER JOIN product_variants pv ON pv.id = oi.variant_id
         INNER JOIN products p ON p.id = pv.product_id
         WHERE oi.order_id = $1
         ORDER BY oi.id ASC`,
        [orderId]
    );

    return result.rows;
}

async function decreaseStockForPaidOrder(client, orderId) {
    const items = await client.query(
        `SELECT variant_id, quantity
         FROM order_items
         WHERE order_id = $1
         ORDER BY id ASC`,
        [orderId]
    );

    for (const item of items.rows) {
        const lockedStock = await client.query(
            `SELECT id, quantity
             FROM stock
             WHERE variant_id = $1
             LIMIT 1
             FOR UPDATE`,
            [item.variant_id]
        );

        if (lockedStock.rows.length === 0) {
            throw new Error(`No existe registro de stock para la variante ${item.variant_id}`);
        }

        const available = toNumber(lockedStock.rows[0].quantity, 0);
        const requested = toNumber(item.quantity, 0);

        if (requested <= 0) {
            throw new Error(`Cantidad inválida en la variante ${item.variant_id}`);
        }

        if (available < requested) {
            throw new Error(`Stock insuficiente para la variante ${item.variant_id}`);
        }

        await client.query(
            `UPDATE stock
             SET quantity = quantity - $1,
                 updated_at = NOW()
             WHERE variant_id = $2`,
            [requested, item.variant_id]
        );
    }
}

async function restoreStockForCancelledPaidOrder(client, orderId) {
    const items = await client.query(
        `SELECT variant_id, quantity
         FROM order_items
         WHERE order_id = $1
         ORDER BY id ASC`,
        [orderId]
    );

    for (const item of items.rows) {
        const lockedStock = await client.query(
            `SELECT id
             FROM stock
             WHERE variant_id = $1
             LIMIT 1
             FOR UPDATE`,
            [item.variant_id]
        );

        if (lockedStock.rows.length === 0) {
            throw new Error(`No existe registro de stock para la variante ${item.variant_id}`);
        }

        await client.query(
            `UPDATE stock
             SET quantity = quantity + $1,
                 updated_at = NOW()
             WHERE variant_id = $2`,
            [toNumber(item.quantity, 0), item.variant_id]
        );
    }
}

function canTransitionOrderStatus(currentStatus, nextStatus) {
    const current = normalizeUpper(currentStatus);
    const next = normalizeUpper(nextStatus);

    if (current === next) return true;

    const allowedTransitions = {
        PENDING: ['PAID', 'CANCELLED'],
        PAID: ['SHIPPED', 'CANCELLED'],
        SHIPPED: ['DELIVERED'],
        DELIVERED: [],
        CANCELLED: []
    };

    return (allowedTransitions[current] || []).includes(next);
}

async function updatePaymentStatusByOrder(client, orderId, paymentStatus, paidAt = null) {
    await client.query(
        `UPDATE payments
         SET status = $1,
             paid_at = $2
         WHERE order_id = $3`,
        [paymentStatus, paidAt, orderId]
    );
}

/* =========================================================
   POST /api/orders
   Crear pedido público
========================================================= */
router.post('/', async (req, res) => {
    const client = await pool.connect();

    try {
        const { customer, payment_method, items, notes } = req.body;
        const orderNotes = normalizeText(notes) || null;

        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: 'El carrito está vacío' });
        }

        const groupedItems = groupItemsByVariant(items);

        await client.query('BEGIN');

        const customerId = await upsertCustomer(client, customer);

        const normalizedItems = [];
        let total = 0;

        for (const rawItem of groupedItems) {
            const quantity = toNumber(rawItem?.quantity, 0);

            if (!Number.isInteger(quantity) || quantity <= 0) {
                throw new Error('Todos los items deben tener una cantidad válida');
            }

            const variantId = await resolveVariantId(client, rawItem);
            const variantInfo = await getVariantCommercialInfo(client, variantId);

            if (!variantInfo) {
                throw new Error(`La variante ${variantId} no existe`);
            }

            if (!variantInfo.active) {
                throw new Error(`El producto "${variantInfo.product_name}" no está activo`);
            }

            if (toNumber(variantInfo.stock, 0) < quantity) {
                throw new Error(
                    `Stock insuficiente para ${variantInfo.product_name} - ${variantInfo.color || 'Sin color'} / ${variantInfo.size || 'Sin talla'}`
                );
            }

            const unitPrice = roundMoney(variantInfo.unit_price);
            const subtotal = roundMoney(unitPrice * quantity);

            normalizedItems.push({
                variant_id: variantId,
                product_id: variantInfo.product_id,
                product_name: variantInfo.product_name,
                color: variantInfo.color,
                size: variantInfo.size,
                sku: variantInfo.sku,
                quantity,
                unit_price: unitPrice,
                subtotal
            });

            total = roundMoney(total + subtotal);
        }

        const paymentMethod = normalizeUpper(payment_method || 'TRANSFERENCIA');
        const safePaymentMethod = ALLOWED_PAYMENT_METHODS.includes(paymentMethod)
            ? paymentMethod
            : 'OTRO';

        const initialOrderStatus = 'PENDING';

        const orderResult = await client.query(
            `INSERT INTO orders (customer_id, total, status, notes)
             VALUES ($1, $2, $3, $4)
             RETURNING id, total, status, notes, created_at`,
            [customerId, total, initialOrderStatus, orderNotes]
        );

        const order = orderResult.rows[0];

        for (const item of normalizedItems) {
            await client.query(
                `INSERT INTO order_items (order_id, variant_id, quantity, unit_price, subtotal)
                 VALUES ($1, $2, $3, $4, $5)`,
                [order.id, item.variant_id, item.quantity, item.unit_price, item.subtotal]
            );
        }

        await client.query(
            `INSERT INTO payments (order_id, method, amount, status, paid_at)
             VALUES ($1, $2, $3, $4, NULL)`,
            [order.id, safePaymentMethod, total, 'PENDING']
        );

        await client.query('COMMIT');

        res.status(201).json({
            message: 'Pedido creado correctamente',
            orderId: order.id,
            order: {
                id: order.id,
                total: order.total,
                status: order.status,
                notes: order.notes,
                payment_method: safePaymentMethod,
                created_at: order.created_at
            },
            items: normalizedItems
        });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('ERROR CREAR PEDIDO:', error);
        res.status(400).json({
            error: error.message || 'Error al crear el pedido'
        });
    } finally {
        client.release();
    }
});

/* =========================================================
   GET /api/orders
   Listar pedidos (admin)
========================================================= */
router.get('/', requireAuth, requireAdmin, async (req, res) => {
    try {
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
                c.address AS customer_address,
                pay.method AS payment_method,
                pay.status AS payment_status
             FROM orders o
             LEFT JOIN customers c ON c.id = o.customer_id
             LEFT JOIN LATERAL (
                SELECT p.method, p.status
                FROM payments p
                WHERE p.order_id = o.id
                ORDER BY p.id ASC
                LIMIT 1
             ) pay ON TRUE
             ORDER BY o.created_at DESC, o.id DESC`
        );

        res.json(result.rows);
    } catch (error) {
        console.error('ERROR LISTAR PEDIDOS:', error);
        res.status(500).json({ error: 'Error al obtener pedidos' });
    }
});

/* =========================================================
   GET /api/orders/:id
   Detalle de pedido (admin)
========================================================= */
router.get('/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { id } = req.params;

        const orderRes = await pool.query(
            `SELECT
                o.id,
                o.total,
                o.status,
                o.notes,
                o.created_at,
                c.id AS customer_id,
                c.name AS customer_name,
                c.email AS customer_email,
                c.phone AS customer_phone,
                c.address AS customer_address
             FROM orders o
             LEFT JOIN customers c ON c.id = o.customer_id
             WHERE o.id = $1
             LIMIT 1`,
            [id]
        );

        if (orderRes.rows.length === 0) {
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }

        const order = orderRes.rows[0];
        order.items = await getOrderItems(pool, id);

        const payment = await pool.query(
            `SELECT id, method, amount, status, paid_at
             FROM payments
             WHERE order_id = $1
             ORDER BY id ASC
             LIMIT 1`,
            [id]
        );

        order.payment = payment.rows[0] || null;

        res.json(order);
    } catch (error) {
        console.error('ERROR DETALLE PEDIDO:', error);
        res.status(500).json({ error: 'Error al obtener detalle del pedido' });
    }
});

/* =========================================================
   PUT /api/orders/:id/status
   Actualizar estado (admin)
========================================================= */
router.put('/:id/status', requireAuth, requireAdmin, async (req, res) => {
    const client = await pool.connect();

    try {
        const { id } = req.params;
        const requestedStatus = normalizeUpper(req.body?.status);

        if (!ALLOWED_STATUSES.includes(requestedStatus)) {
            return res.status(400).json({ error: 'Estado inválido' });
        }

        await client.query('BEGIN');

        const currentOrder = await lockOrder(client, id);

        if (!currentOrder) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }

        const currentStatus = normalizeUpper(currentOrder.status);

        if (currentStatus === requestedStatus) {
            await client.query('COMMIT');
            return res.json({
                message: 'El pedido ya tiene ese estado',
                order: currentOrder
            });
        }

        if (!canTransitionOrderStatus(currentStatus, requestedStatus)) {
            throw new Error(`No se puede cambiar el pedido de ${currentStatus} a ${requestedStatus}`);
        }

        if (currentStatus === 'PENDING' && requestedStatus === 'PAID') {
            await decreaseStockForPaidOrder(client, id);
            await updatePaymentStatusByOrder(client, id, 'PAID', new Date());
        }

        if (currentStatus === 'PAID' && requestedStatus === 'CANCELLED') {
            await restoreStockForCancelledPaidOrder(client, id);
            await updatePaymentStatusByOrder(client, id, 'CANCELLED', null);
        }

        if (currentStatus === 'PENDING' && requestedStatus === 'CANCELLED') {
            await updatePaymentStatusByOrder(client, id, 'CANCELLED', null);
        }

        if (currentStatus === 'PAID' && requestedStatus === 'SHIPPED') {
            await updatePaymentStatusByOrder(client, id, 'PAID', new Date());
        }

        if (currentStatus === 'SHIPPED' && requestedStatus === 'DELIVERED') {
            await updatePaymentStatusByOrder(client, id, 'PAID', new Date());
        }

        const updated = await client.query(
            `UPDATE orders
             SET status = $1
             WHERE id = $2
             RETURNING id, customer_id, total, status, created_at`,
            [requestedStatus, id]
        );

        await client.query('COMMIT');

        res.json({
            message: 'Estado actualizado correctamente',
            order: updated.rows[0]
        });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('ERROR ACTUALIZAR ESTADO PEDIDO:', error);
        res.status(400).json({
            error: error.message || 'Error al actualizar estado del pedido'
        });
    } finally {
        client.release();
    }
});

module.exports = router;