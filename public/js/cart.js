(function () {
    const CART_KEY = "cart";

    function getCart() {
        try {
            const parsed = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    function saveCart(cart) {
        localStorage.setItem(CART_KEY, JSON.stringify(cart));
    }

    function money(value) {
        return `S/ ${Number(value || 0).toFixed(2)}`;
    }

    function clearElement(el) {
        while (el && el.firstChild) {
            el.removeChild(el.firstChild);
        }
    }

    function normalizeImage(url) {
        if (!url) return "/img/no-image.png";
        if (url.startsWith("http://") || url.startsWith("https://")) return url;
        return url.startsWith("/") ? url : `/${url}`;
    }

    function normalizeCartItem(item) {
        return {
            id: Number(item.id || item.product_id || 0),
            product_id: Number(item.product_id || item.id || 0),
            variant_id: Number(item.variant_id || 0),
            name: String(item.name || "Producto"),
            price: Number(item.price || 0),
            image: String(item.image || ""),
            quantity: Number(item.quantity || 0),
            color: String(item.color || ""),
            size: String(item.size || ""),
            sku: String(item.sku || ""),
            stock: Number(item.stock || 0)
        };
    }

    function findItemIndex(cart, item) {
        const variantId = Number(item.variant_id || 0);

        if (variantId > 0) {
            return cart.findIndex((i) => Number(i.variant_id || 0) === variantId);
        }

        return cart.findIndex(
            (i) =>
                Number(i.product_id || 0) === Number(item.product_id || 0) &&
                String(i.color || "") === String(item.color || "") &&
                String(i.size || "") === String(item.size || "")
        );
    }

    function addToCart(item) {
        const normalizedItem = normalizeCartItem(item);

        if (normalizedItem.product_id <= 0) {
            alert("Producto inválido");
            return;
        }

        if (normalizedItem.variant_id <= 0) {
            alert("Variante inválida");
            return;
        }

        if (normalizedItem.quantity <= 0) {
            alert("Cantidad inválida");
            return;
        }

        if (normalizedItem.stock <= 0) {
            alert("Producto sin stock");
            return;
        }

        const cart = getCart().map(normalizeCartItem);
        const index = findItemIndex(cart, normalizedItem);

        if (index >= 0) {
            const existing = cart[index];
            const newQty = Number(existing.quantity || 0) + normalizedItem.quantity;

            existing.stock = normalizedItem.stock;
            existing.price = normalizedItem.price;
            existing.image = normalizedItem.image;
            existing.color = normalizedItem.color;
            existing.size = normalizedItem.size;
            existing.sku = normalizedItem.sku;
            existing.name = normalizedItem.name;
            existing.product_id = normalizedItem.product_id;
            existing.id = normalizedItem.id;
            existing.variant_id = normalizedItem.variant_id;

            if (newQty > existing.stock) {
                alert(`Stock máximo disponible: ${existing.stock}`);
                existing.quantity = existing.stock;
            } else {
                existing.quantity = newQty;
            }
        } else {
            if (normalizedItem.quantity > normalizedItem.stock) {
                alert(`Stock máximo disponible: ${normalizedItem.stock}`);
                normalizedItem.quantity = normalizedItem.stock;
            }

            cart.push(normalizedItem);
        }

        saveCart(cart);
        renderCart();
    }

    function updateQuantity(index, newQty) {
        const cart = getCart().map(normalizeCartItem);
        const item = cart[index];

        if (!item) return;

        const safeQty = Number(newQty || 0);

        if (safeQty <= 0) {
            cart.splice(index, 1);
        } else if (safeQty > Number(item.stock || 0)) {
            alert(`Stock máximo disponible: ${item.stock}`);
            item.quantity = Number(item.stock || 0);
        } else {
            item.quantity = safeQty;
        }

        saveCart(cart);
        renderCart();
    }

    function removeItem(index) {
        const cart = getCart().map(normalizeCartItem);

        if (index < 0 || index >= cart.length) return;

        cart.splice(index, 1);
        saveCart(cart);
        renderCart();
    }

    function clearCart() {
        saveCart([]);
        renderCart();
    }

    function createButton(text, className, onClick) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = className;
        btn.textContent = text;
        btn.addEventListener("click", onClick);
        return btn;
    }

    function updateSummary(cart, total) {
        const itemsCountEl = document.getElementById("summary-items-count");
        const subtotalEl = document.getElementById("summary-subtotal");
        const totalEl = document.getElementById("summary-total");
        const checkoutBtn = document.getElementById("checkout-btn");

        const itemsCount = cart.reduce((acc, item) => acc + Number(item.quantity || 0), 0);

        if (itemsCountEl) itemsCountEl.textContent = String(itemsCount);
        if (subtotalEl) subtotalEl.textContent = money(total);
        if (totalEl) totalEl.textContent = money(total);

        if (checkoutBtn) {
            checkoutBtn.classList.toggle("is-hidden", cart.length === 0);
        }
    }

    function createCartItemElement(item, index) {
        const subtotal = Number(item.price || 0) * Number(item.quantity || 0);

        const article = document.createElement("article");
        article.className = "cart-item";

        const imageWrap = document.createElement("div");
        imageWrap.className = "cart-item-image-wrap";

        const image = document.createElement("img");
        image.className = "cart-item-image";
        image.src = normalizeImage(item.image);
        image.alt = item.name || "Producto";
        image.addEventListener(
            "error",
            () => {
                image.src = "/img/no-image.png";
            },
            { once: true }
        );

        imageWrap.appendChild(image);

        const info = document.createElement("div");
        info.className = "cart-item-info";

        const top = document.createElement("div");
        top.className = "cart-item-top";

        const textBlock = document.createElement("div");

        const title = document.createElement("h3");
        title.className = "cart-item-name";
        title.textContent = item.name || "Producto";

        const meta = document.createElement("p");
        meta.className = "cart-item-meta";
        meta.textContent = `Color: ${item.color || "—"} · Talla: ${item.size || "—"}`;

        const sku = document.createElement("p");
        sku.className = "cart-item-sku";
        sku.textContent = `SKU: ${item.sku || "—"}`;

        const stock = document.createElement("p");
        stock.className = "cart-item-sku";
        stock.textContent = `Stock disponible: ${Number(item.stock || 0)}`;

        textBlock.appendChild(title);
        textBlock.appendChild(meta);
        textBlock.appendChild(sku);
        textBlock.appendChild(stock);

        const removeBtn = createButton("Eliminar", "remove-btn", () => removeItem(index));

        top.appendChild(textBlock);
        top.appendChild(removeBtn);

        const bottom = document.createElement("div");
        bottom.className = "cart-item-bottom";

        const qtyBox = document.createElement("div");
        qtyBox.className = "qty-box";

        const minusBtn = createButton("-", "qty-btn", () =>
            updateQuantity(index, Number(item.quantity || 0) - 1)
        );

        const qtyValue = document.createElement("span");
        qtyValue.className = "qty-value";
        qtyValue.textContent = String(Number(item.quantity || 0));

        const plusBtn = createButton("+", "qty-btn", () =>
            updateQuantity(index, Number(item.quantity || 0) + 1)
        );

        qtyBox.appendChild(minusBtn);
        qtyBox.appendChild(qtyValue);
        qtyBox.appendChild(plusBtn);

        const prices = document.createElement("div");
        prices.className = "cart-prices";

        const unitPrice = document.createElement("div");
        unitPrice.className = "unit-price";
        unitPrice.textContent = `Precio unitario: ${money(item.price)}`;

        const itemTotal = document.createElement("div");
        itemTotal.className = "item-total";
        itemTotal.textContent = money(subtotal);

        prices.appendChild(unitPrice);
        prices.appendChild(itemTotal);

        bottom.appendChild(qtyBox);
        bottom.appendChild(prices);

        info.appendChild(top);
        info.appendChild(bottom);

        article.appendChild(imageWrap);
        article.appendChild(info);

        return { element: article, subtotal };
    }

    function renderCart() {
        const container = document.getElementById("cart-items");
        const emptyBox = document.getElementById("cart-empty");

        if (!container) return;

        const cart = getCart().map(normalizeCartItem);
        clearElement(container);

        if (cart.length === 0) {
            if (emptyBox) emptyBox.classList.remove("is-hidden");
            updateSummary([], 0);
            return;
        }

        if (emptyBox) emptyBox.classList.add("is-hidden");

        let total = 0;

        cart.forEach((item, index) => {
            const rendered = createCartItemElement(item, index);
            total += rendered.subtotal;
            container.appendChild(rendered.element);
        });

        updateSummary(cart, total);
    }

    window.addToCart = addToCart;
    window.updateQuantity = updateQuantity;
    window.removeItem = removeItem;
    window.clearCart = clearCart;

    renderCart();
})();