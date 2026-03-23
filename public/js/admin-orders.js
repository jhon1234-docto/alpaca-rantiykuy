(function () {
    let ORDERS_CACHE = [];
    let CURRENT_ORDER = null;

    const ordersTableEl = document.getElementById('orders-table');
    const ordersSearchEl = document.getElementById('orders-search');
    const ordersStatusFilterEl = document.getElementById('orders-status-filter');

    const orderDetailModalEl = document.getElementById('order-detail-modal');
    const closeOrderModalBtn = document.getElementById('close-order-modal-btn');
    const saveOrderStatusBtn = document.getElementById('save-order-status-btn');

    const orderModalTitleEl = document.getElementById('order-modal-title');
    const orderModalSubtitleEl = document.getElementById('order-modal-subtitle');

    const detailOrderIdEl = document.getElementById('detail-order-id');
    const detailOrderTotalEl = document.getElementById('detail-order-total');
    const detailOrderStatusEl = document.getElementById('detail-order-status');
    const detailOrderDateEl = document.getElementById('detail-order-date');

    const detailCustomerNameEl = document.getElementById('detail-customer-name');
    const detailCustomerEmailEl = document.getElementById('detail-customer-email');
    const detailCustomerPhoneEl = document.getElementById('detail-customer-phone');
    const detailCustomerAddressEl = document.getElementById('detail-customer-address');

    const detailPaymentMethodEl = document.getElementById('detail-payment-method');
    const detailPaymentStatusEl = document.getElementById('detail-payment-status');
    const detailPaymentAmountEl = document.getElementById('detail-payment-amount');
    const detailPaymentDateEl = document.getElementById('detail-payment-date');

    const detailOrderNotesEl = document.getElementById('detail-order-notes');
    const detailStatusSelectEl = document.getElementById('detail-status-select');
    const orderItemsTableBodyEl = document.getElementById('order-items-table-body');
    const orderDetailFeedbackEl = document.getElementById('order-detail-feedback');

    function safeText(value, fallback = '—') {
        const text = String(value ?? '').trim();
        return text || fallback;
    }

    function money(value) {
        return `S/ ${Number(value || 0).toFixed(2)}`;
    }

    function escapeHtml(value) {
        return String(value || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function normalizeUpper(value) {
        return String(value || '').trim().toUpperCase();
    }

    function translateStatus(status) {
        const map = {
            PENDING: 'Pendiente',
            PAID: 'Pagado',
            SHIPPED: 'Enviado',
            DELIVERED: 'Entregado',
            CANCELLED: 'Cancelado'
        };

        return map[normalizeUpper(status)] || safeText(status);
    }

    function getStatusClass(status) {
        const normalized = String(status || '').trim().toLowerCase();

        if (normalized === 'pending') return 'pending';
        if (normalized === 'paid') return 'paid';
        if (normalized === 'shipped') return 'shipped';
        if (normalized === 'delivered') return 'delivered';
        if (normalized === 'cancelled') return 'cancelled';

        return 'pending';
    }

    function formatDate(value) {
        if (!value) return '—';

        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return '—';

        return date.toLocaleString('es-PE', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    function setOrdersMessage(text, type = 'success') {
        const msgEl = document.getElementById('msg-pedidos');
        if (!msgEl) return;

        msgEl.textContent = text;
        msgEl.className = `admin-feedback ${type}`;
        msgEl.style.display = 'block';

        setTimeout(() => {
            msgEl.style.display = 'none';
        }, 4000);
    }

    function setDetailMessage(text, type = 'success') {
        if (!orderDetailFeedbackEl) return;

        if (!text) {
            orderDetailFeedbackEl.textContent = '';
            orderDetailFeedbackEl.className = 'admin-feedback';
            orderDetailFeedbackEl.style.display = 'none';
            return;
        }

        orderDetailFeedbackEl.textContent = text;
        orderDetailFeedbackEl.className = `admin-feedback ${type}`;
        orderDetailFeedbackEl.style.display = 'block';
    }

    function clearElement(el) {
        while (el && el.firstChild) {
            el.removeChild(el.firstChild);
        }
    }

    function getAllowedNextStatuses(currentStatus) {
        const current = normalizeUpper(currentStatus);

        const map = {
            PENDING: ['PENDING', 'PAID', 'CANCELLED'],
            PAID: ['PAID', 'SHIPPED', 'CANCELLED'],
            SHIPPED: ['SHIPPED', 'DELIVERED'],
            DELIVERED: ['DELIVERED'],
            CANCELLED: ['CANCELLED']
        };

        return map[current] || ['PENDING', 'PAID', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
    }

    function updateStatusSelectOptions(currentStatus) {
        if (!detailStatusSelectEl) return;

        const allowed = getAllowedNextStatuses(currentStatus);
        const current = normalizeUpper(currentStatus);

        Array.from(detailStatusSelectEl.options).forEach((option) => {
            option.disabled = !allowed.includes(option.value);
        });

        detailStatusSelectEl.value = current || 'PENDING';
    }

    function renderOrdersTable(orders) {
        if (!ordersTableEl) return;

        ordersTableEl.innerHTML = '';

        if (!Array.isArray(orders) || orders.length === 0) {
            ordersTableEl.innerHTML = '<tr><td colspan="7" class="empty-msg">No se encontraron pedidos</td></tr>';
            return;
        }

        orders.forEach((order) => {
            const tr = document.createElement('tr');

            tr.innerHTML = `
        <td><strong>#${Number(order.id || 0)}</strong></td>
        <td>${escapeHtml(safeText(order.customer_name))}</td>
        <td>${escapeHtml(safeText(order.customer_email))}</td>
        <td>${money(order.total)}</td>
        <td>
          <span class="badge-status ${getStatusClass(order.status)}">
            ${escapeHtml(translateStatus(order.status))}
          </span>
        </td>
        <td>${escapeHtml(formatDate(order.created_at))}</td>
        <td class="actions">
          <button type="button" class="admin-btn secondary small btn-view-order" data-order-id="${Number(order.id || 0)}">
            Ver detalle
          </button>
        </td>
      `;

            ordersTableEl.appendChild(tr);
        });
    }

    function filterOrders() {
        const search = String(ordersSearchEl?.value || '').trim().toLowerCase();
        const status = normalizeUpper(ordersStatusFilterEl?.value || '');

        const filtered = ORDERS_CACHE.filter((order) => {
            const haystack = [
                order.id,
                order.customer_name,
                order.customer_email,
                order.customer_phone,
                order.payment_method
            ]
                .map((v) => String(v || '').toLowerCase())
                .join(' ');

            const matchesSearch = !search || haystack.includes(search);
            const matchesStatus = !status || normalizeUpper(order.status) === status;

            return matchesSearch && matchesStatus;
        });

        renderOrdersTable(filtered);
    }

    async function loadOrders() {
        if (!ordersTableEl) return;

        try {
            ORDERS_CACHE = await window.apiFetchAuth('/api/orders');
            renderOrdersTable(ORDERS_CACHE);
        } catch (err) {
            console.error('loadOrders error:', err);
            ordersTableEl.innerHTML = '<tr><td colspan="7" class="error-msg">Error cargando pedidos</td></tr>';
        }
    }

    function openModal() {
        if (!orderDetailModalEl) return;

        orderDetailModalEl.classList.add('active');
        orderDetailModalEl.removeAttribute('hidden');
        document.body.classList.add('modal-open');
    }

    function closeModal() {
        if (!orderDetailModalEl) return;

        orderDetailModalEl.classList.remove('active');
        orderDetailModalEl.setAttribute('hidden', 'hidden');
        document.body.classList.remove('modal-open');
        CURRENT_ORDER = null;
        setDetailMessage('');
    }

    function renderOrderItems(items) {
        if (!orderItemsTableBodyEl) return;

        clearElement(orderItemsTableBodyEl);

        if (!Array.isArray(items) || items.length === 0) {
            orderItemsTableBodyEl.innerHTML = '<tr><td colspan="6">Sin items</td></tr>';
            return;
        }

        const fragment = document.createDocumentFragment();

        items.forEach((item) => {
            const tr = document.createElement('tr');

            const productTd = document.createElement('td');
            productTd.textContent = safeText(item.product_name);

            const variantTd = document.createElement('td');
            variantTd.textContent = `${safeText(item.color)} / ${safeText(item.size)}`;

            const skuTd = document.createElement('td');
            skuTd.textContent = safeText(item.sku);

            const qtyTd = document.createElement('td');
            qtyTd.textContent = String(Number(item.quantity || 0));

            const priceTd = document.createElement('td');
            priceTd.textContent = money(item.unit_price);

            const subtotalTd = document.createElement('td');
            subtotalTd.textContent = money(item.subtotal);

            tr.appendChild(productTd);
            tr.appendChild(variantTd);
            tr.appendChild(skuTd);
            tr.appendChild(qtyTd);
            tr.appendChild(priceTd);
            tr.appendChild(subtotalTd);

            fragment.appendChild(tr);
        });

        orderItemsTableBodyEl.appendChild(fragment);
    }

    function renderOrderDetail(order) {
        CURRENT_ORDER = order;

        if (orderModalTitleEl) {
            orderModalTitleEl.textContent = `Pedido #${order.id}`;
        }

        if (orderModalSubtitleEl) {
            orderModalSubtitleEl.textContent = `${safeText(order.customer_name)} · ${formatDate(order.created_at)}`;
        }

        if (detailOrderIdEl) detailOrderIdEl.textContent = `#${order.id}`;
        if (detailOrderTotalEl) detailOrderTotalEl.textContent = money(order.total);
        if (detailOrderStatusEl) detailOrderStatusEl.textContent = translateStatus(order.status);
        if (detailOrderDateEl) detailOrderDateEl.textContent = formatDate(order.created_at);

        if (detailCustomerNameEl) detailCustomerNameEl.textContent = safeText(order.customer_name);
        if (detailCustomerEmailEl) detailCustomerEmailEl.textContent = safeText(order.customer_email);
        if (detailCustomerPhoneEl) detailCustomerPhoneEl.textContent = safeText(order.customer_phone);
        if (detailCustomerAddressEl) detailCustomerAddressEl.textContent = safeText(order.customer_address);

        if (detailPaymentMethodEl) detailPaymentMethodEl.textContent = safeText(order.payment?.method);
        if (detailPaymentStatusEl) detailPaymentStatusEl.textContent = safeText(order.payment?.status);
        if (detailPaymentAmountEl) detailPaymentAmountEl.textContent = money(order.payment?.amount || 0);
        if (detailPaymentDateEl) detailPaymentDateEl.textContent = formatDate(order.payment?.paid_at);

        if (detailOrderNotesEl) {
            detailOrderNotesEl.textContent = safeText(order.notes, 'Sin observaciones.');
        }

        updateStatusSelectOptions(order.status);
        renderOrderItems(order.items || []);
        setDetailMessage('');
        openModal();
    }

    async function openOrderDetail(orderId) {
        try {
            setDetailMessage('');
            const order = await window.apiFetchAuth(`/api/orders/${orderId}`);
            renderOrderDetail(order);
        } catch (err) {
            console.error('openOrderDetail error:', err);
            setOrdersMessage(err.message || 'No se pudo cargar el detalle del pedido', 'error');
        }
    }

    async function saveOrderStatus() {
        if (!CURRENT_ORDER?.id) {
            setDetailMessage('No hay un pedido seleccionado', 'error');
            return;
        }

        const nextStatus = normalizeUpper(detailStatusSelectEl?.value || '');
        if (!nextStatus) {
            setDetailMessage('Selecciona un estado válido', 'error');
            return;
        }

        const currentStatus = normalizeUpper(CURRENT_ORDER.status);
        if (currentStatus === nextStatus) {
            setDetailMessage('El pedido ya tiene ese estado', 'error');
            return;
        }

        try {
            setDetailMessage('Guardando estado...', 'success');
            if (saveOrderStatusBtn) saveOrderStatusBtn.disabled = true;

            const response = await window.apiFetchAuth(`/api/orders/${CURRENT_ORDER.id}/status`, {
                method: 'PUT',
                body: { status: nextStatus }
            });

            setDetailMessage(response.message || 'Estado actualizado correctamente', 'success');

            await loadOrders();
            await openOrderDetail(CURRENT_ORDER.id);

            if (typeof window.loadDashboard === 'function') {
                await window.loadDashboard();
            }
        } catch (err) {
            console.error('saveOrderStatus error:', err);
            setDetailMessage(err.message || 'No se pudo actualizar el estado', 'error');
        } finally {
            if (saveOrderStatusBtn) saveOrderStatusBtn.disabled = false;
        }
    }

    function bindModalEvents() {
        closeOrderModalBtn?.addEventListener('click', closeModal);

        orderDetailModalEl?.addEventListener('click', (e) => {
            if (e.target?.dataset?.closeOrderModal === 'true') {
                closeModal();
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && orderDetailModalEl?.classList.contains('active')) {
                closeModal();
            }
        });

        saveOrderStatusBtn?.addEventListener('click', saveOrderStatus);
    }

    function bindFilters() {
        ordersSearchEl?.addEventListener('input', filterOrders);
        ordersStatusFilterEl?.addEventListener('change', filterOrders);
    }

    function bindTableEvents() {
        ordersTableEl?.addEventListener('click', (e) => {
            const btn = e.target.closest('.btn-view-order');
            if (!btn) return;

            const orderId = Number(btn.dataset.orderId || 0);
            if (orderId <= 0) return;

            openOrderDetail(orderId);
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        bindFilters();
        bindModalEvents();
        bindTableEvents();

        if (orderDetailModalEl) {
            orderDetailModalEl.setAttribute('hidden', 'hidden');
        }
    });

    window.loadOrders = loadOrders;
})();