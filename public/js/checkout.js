(function () {
    const itemsContainer = document.getElementById("checkout-items");
    const subtotalEl = document.getElementById("checkout-subtotal");
    const totalEl = document.getElementById("checkout-total");
    const form = document.getElementById("checkout-form");
    const messageEl = document.getElementById("checkout-message");
    const paymentMethodEl = document.getElementById("payment-method");
    const paymentHelpEl = document.getElementById("payment-help");
    const paymentLabelEl = document.getElementById("checkout-payment-label");

    const WHATSAPP_NUMBER = "51934192289"; // REEMPLAZA por el número real del negocio

    const PAYMENT_INFO = {
        TRANSFERENCIA: {
            label: "Transferencia bancaria",
            tone: "is-transfer",
            body: [
                "Realiza el pago mediante transferencia bancaria.",
                "Luego de registrar tu pedido, nos comunicaremos contigo para confirmar el abono y coordinar la entrega.",
                "Puedes usar las notas adicionales para indicar el banco o alguna observación."
            ]
        },
        EFECTIVO: {
            label: "Pago en efectivo",
            tone: "is-cash",
            body: [
                "El pago en efectivo queda sujeto a coordinación previa.",
                "Este método aplica principalmente para entregas acordadas directamente.",
                "Después de registrar el pedido, confirmaremos disponibilidad y modalidad."
            ]
        },
        YAPE: {
            label: "Pago por Yape",
            tone: "is-yape",
            body: [
                "Puedes pagar con Yape después de registrar el pedido.",
                "Número Yape: 9XXXXXXXX",
                "Comparte tu comprobante por WhatsApp o por el medio que coordinen contigo."
            ]
        },
        PLIN: {
            label: "Pago por Plin",
            tone: "is-plin",
            body: [
                "Puedes pagar con Plin después de registrar el pedido.",
                "Número Plin: 9XXXXXXXX",
                "Comparte tu comprobante por WhatsApp o por el medio que coordinen contigo."
            ]
        },
        TARJETA: {
            label: "Pago con tarjeta",
            tone: "is-card",
            body: [
                "Por ahora el pago con tarjeta se coordina manualmente.",
                "Después de registrar el pedido, el equipo te indicará cómo completar el proceso.",
                "Puedes dejar una nota indicando tu preferencia."
            ]
        },
        OTRO: {
            label: "Otro método de pago",
            tone: "is-other",
            body: [
                "Puedes registrar el pedido y luego coordinar el método de pago con el equipo.",
                "Usa las notas adicionales para explicar la modalidad que prefieres.",
                "Nos comunicaremos contigo para confirmarlo."
            ]
        }
    };

    function money(value) {
        return `S/ ${Number(value || 0).toFixed(2)}`;
    }

    function getCart() {
        try {
            const cart = JSON.parse(localStorage.getItem("cart") || "[]");
            return Array.isArray(cart) ? cart : [];
        } catch {
            return [];
        }
    }

    function clearElement(el) {
        while (el && el.firstChild) {
            el.removeChild(el.firstChild);
        }
    }

    function normalizeText(value) {
        return String(value || "").trim();
    }

    function normalizeEmail(value) {
        return normalizeText(value).toLowerCase();
    }

    function setMessage(text, type = "") {
        if (!messageEl) return;
        messageEl.textContent = text;
        messageEl.className = `checkout-message ${type}`.trim();
    }

    function isValidEmail(email) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    }

    function getSelectedPaymentMethod() {
        const value = normalizeText(paymentMethodEl?.value).toUpperCase();
        return PAYMENT_INFO[value] ? value : "TRANSFERENCIA";
    }

    function renderPaymentHelp() {
        if (!paymentHelpEl) return;

        const paymentMethod = getSelectedPaymentMethod();
        const info = PAYMENT_INFO[paymentMethod];

        paymentHelpEl.className = `payment-help-card ${info.tone}`.trim();
        paymentHelpEl.innerHTML = `
            <div class="payment-help-head">
                <strong>${info.label}</strong>
            </div>
            <ul class="payment-help-list">
                ${info.body.map((item) => `<li>${item}</li>`).join("")}
            </ul>
        `;

        if (paymentLabelEl) {
            paymentLabelEl.textContent = info.label;
        }
    }

    function validateCart(cart) {
        if (!Array.isArray(cart) || cart.length === 0) {
            throw new Error("El carrito está vacío");
        }

        for (const item of cart) {
            const productId = Number(item.product_id || item.id);
            const variantId = Number(item.variant_id);
            const quantity = Number(item.quantity || 0);

            if (!Number.isInteger(productId) || productId <= 0) {
                throw new Error("Hay un producto inválido en el carrito");
            }

            if (!Number.isInteger(variantId) || variantId <= 0) {
                throw new Error(`La variante de "${item.name || "un producto"}" no es válida`);
            }

            if (!Number.isInteger(quantity) || quantity <= 0) {
                throw new Error(`La cantidad de "${item.name || "un producto"}" no es válida`);
            }
        }
    }

    function renderCart() {
        if (!itemsContainer || !subtotalEl || !totalEl) return;

        const cart = getCart();
        clearElement(itemsContainer);

        if (!cart.length) {
            const empty = document.createElement("p");
            empty.textContent = "No hay productos.";
            itemsContainer.appendChild(empty);
            subtotalEl.textContent = money(0);
            totalEl.textContent = money(0);
            return;
        }

        let subtotal = 0;
        const fragment = document.createDocumentFragment();

        cart.forEach((item) => {
            const quantity = Number(item.quantity || 0);
            const price = Number(item.price || 0);
            const lineTotal = price * quantity;
            subtotal += lineTotal;

            const row = document.createElement("div");
            row.className = "checkout-item";

            const left = document.createElement("div");

            const title = document.createElement("strong");
            title.textContent = item.name || "Producto";

            const meta = document.createElement("div");
            meta.className = "meta";
            meta.textContent = `${item.color || "—"}${item.size ? ` · ${item.size}` : ""}`;

            const line = document.createElement("div");
            line.className = "meta subtle";
            line.textContent = `${quantity} x ${money(price)}`;

            left.appendChild(title);
            left.appendChild(meta);
            left.appendChild(line);

            const right = document.createElement("div");
            right.className = "checkout-line-total";
            right.textContent = money(lineTotal);

            row.appendChild(left);
            row.appendChild(right);
            fragment.appendChild(row);
        });

        itemsContainer.appendChild(fragment);
        subtotalEl.textContent = money(subtotal);
        totalEl.textContent = money(subtotal);
    }

    function validateForm() {
        const name = normalizeText(document.getElementById("customer-name")?.value);
        const email = normalizeEmail(document.getElementById("customer-email")?.value);
        const phone = normalizeText(document.getElementById("customer-phone")?.value);
        const address = normalizeText(document.getElementById("customer-address")?.value);

        if (!name || name.length < 2) {
            throw new Error("Debes ingresar un nombre válido");
        }

        if (!email) {
            throw new Error("Debes ingresar el correo electrónico");
        }

        if (!isValidEmail(email)) {
            throw new Error("El correo electrónico no es válido");
        }

        if (!phone || phone.length < 6) {
            throw new Error("Debes ingresar un teléfono válido");
        }

        if (!address || address.length < 5) {
            throw new Error("Debes ingresar una dirección válida");
        }

        return { name, email, phone, address };
    }

    function buildWhatsAppMessage(payload) {
        const paymentLabel =
            PAYMENT_INFO[payload.paymentMethod]?.label || payload.paymentMethod || "No especificado";

        let total = 0;

        const lines = [
            "Hola, envío un pedido registrado desde la tienda virtual:",
            "",
            `Pedido N°: ${payload.orderId || "—"}`,
            `Cliente: ${payload.customer?.name || "—"}`,
            `Correo: ${payload.customer?.email || "—"}`,
            `Teléfono: ${payload.customer?.phone || "—"}`,
            `Dirección: ${payload.customer?.address || "—"}`,
            `Método de pago: ${paymentLabel}`,
            ""
        ];

        if (Array.isArray(payload.items) && payload.items.length) {
            lines.push("Detalle del pedido:");

            payload.items.forEach((item, index) => {
                const quantity = Number(item.quantity || 0);
                const price = Number(item.price || 0);
                const subtotal = quantity * price;
                total += subtotal;

                lines.push(
                    `${index + 1}. ${item.name || "Producto"}`,
                    `   Color: ${item.color || "—"} | Talla: ${item.size || "—"}`,
                    `   Cantidad: ${quantity}`,
                    `   Precio: ${money(price)}`,
                    `   Subtotal: ${money(subtotal)}`,
                    ""
                );
            });
        }

        lines.push(`Total estimado: ${money(total)}`);

        if (payload.notes) {
            lines.push("", `Notas: ${payload.notes}`);
        }

        lines.push("", "Quedo atento(a) a la confirmación. Gracias.");

        return encodeURIComponent(lines.join("\n"));
    }

    async function submitOrder(event) {
        event.preventDefault();

        const submitBtn = form?.querySelector('button[type="submit"]');
        const cart = getCart();

        try {
            setMessage("");
            validateCart(cart);

            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = "Registrando pedido...";
            }

            const customer = validateForm();
            const notes = normalizeText(document.getElementById("order-notes")?.value);
            const paymentMethod = getSelectedPaymentMethod();

            const order = {
                customer,
                payment_method: paymentMethod,
                notes,
                items: cart.map((item) => ({
                    product_id: Number(item.product_id || item.id),
                    variant_id: Number(item.variant_id),
                    quantity: Number(item.quantity || 0),
                    color: item.color || "",
                    size: item.size || ""
                }))
            };

            const response = await fetch("/api/orders", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(order)
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "No se pudo registrar el pedido");
            }

            const orderId = data?.order?.id || data?.order_id || data?.id || "";

            const checkoutSnapshot = {
                orderId,
                paymentMethod,
                customer,
                notes,
                items: cart.map((item) => ({
                    name: item.name || "Producto",
                    color: item.color || "",
                    size: item.size || "",
                    quantity: Number(item.quantity || 0),
                    price: Number(item.price || 0)
                }))
            };

            localStorage.removeItem("cart");
            localStorage.setItem("last_payment_method", paymentMethod);
            localStorage.setItem("last_order_payload", JSON.stringify(checkoutSnapshot));

            setMessage("Pedido registrado. Redirigiendo a WhatsApp...", "success");

            const message = buildWhatsAppMessage(checkoutSnapshot);
            const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${message}`;
            const successUrl = orderId
                ? `/order-success.html?orderId=${encodeURIComponent(orderId)}`
                : "/order-success.html";

            setTimeout(() => {
                window.open(whatsappUrl, "_blank", "noopener");
                window.location.href = successUrl;
            }, 700);
        } catch (error) {
            console.error("submitOrder error:", error);
            setMessage(error.message || "No se pudo registrar el pedido.", "error");
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = "Confirmar pedido";
            }
        }
    }

    if (paymentMethodEl) {
        paymentMethodEl.addEventListener("change", renderPaymentHelp);
    }

    if (form) {
        form.addEventListener("submit", submitOrder);
    }

    renderCart();
    renderPaymentHelp();
})();