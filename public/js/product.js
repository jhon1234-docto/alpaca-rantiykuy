(function () {
    const stateEl = document.getElementById("product-state");
    const detailEl = document.getElementById("product-detail");

    const relatedSectionEl = document.getElementById("related-section");
    const relatedGridEl = document.getElementById("related-grid");

    const mainImageEl = document.getElementById("main-image");
    const thumbsContainerEl = document.getElementById("thumbs-container");

    const breadcrumbCurrentEl = document.getElementById("breadcrumb-current");
    const categoryEl = document.getElementById("product-category");
    const nameEl = document.getElementById("product-name");
    const metaEl = document.getElementById("product-meta");

    const priceEl = document.getElementById("product-price");
    const descriptionEl = document.getElementById("product-description");

    const colorOptionsEl = document.getElementById("color-options");
    const sizeOptionsEl = document.getElementById("size-options");

    const selectedColorLabelEl = document.getElementById("selected-color-label");
    const selectedSizeLabelEl = document.getElementById("selected-size-label");

    const stockBadgeEl = document.getElementById("stock-badge");
    const stockPillEl = document.getElementById("stock-pill");
    const stockMessageEl = document.getElementById("stock-message");

    const skuDisplayEl = document.getElementById("sku-display");
    const quantitySelectEl = document.getElementById("quantity-select");
    const addToCartBtn = document.getElementById("add-to-cart-btn");
    const feedbackEl = document.getElementById("cart-feedback");

    let PRODUCT = null;
    let selectedColor = "";
    let selectedSize = "";
    let selectedImage = "/img/no-image.png";

    function money(value) {
        return `S/ ${Number(value || 0).toFixed(2)}`;
    }

    function capitalize(value) {
        const text = String(value || "").trim();
        if (!text) return "";
        return text.charAt(0).toUpperCase() + text.slice(1);
    }

    function getProductId() {
        const id = Number(new URLSearchParams(window.location.search).get("id"));
        return Number.isInteger(id) && id > 0 ? id : null;
    }

    function normalizeImage(url) {
        if (!url) return "/img/no-image.png";
        if (url.startsWith("http")) return url;
        return url.startsWith("/") ? url : `/${url}`;
    }

    function attachImageFallback(scope = document) {
        scope.querySelectorAll("img").forEach((img) => {
            img.addEventListener(
                "error",
                () => {
                    img.src = "/img/no-image.png";
                },
                { once: true }
            );
        });
    }

    function updateMainImage(src, alt = PRODUCT?.name || "Producto") {
        if (!mainImageEl) return;

        mainImageEl.classList.add("image-switching");

        setTimeout(() => {
            mainImageEl.src = src || "/img/no-image.png";
            mainImageEl.alt = alt;
            mainImageEl.classList.remove("image-switching");
        }, 120);
    }

    function clearElement(el) {
        while (el && el.firstChild) {
            el.removeChild(el.firstChild);
        }
    }

    function showElementAsBlock(el) {
        if (!el) return;
        el.classList.remove("hidden", "visible-grid");
        el.classList.add("visible-block");
    }

    function showElementAsGrid(el) {
        if (!el) return;
        el.classList.remove("hidden", "visible-block");
        el.classList.add("visible-grid");
    }

    function hideElement(el) {
        if (!el) return;
        el.classList.remove("visible-block", "visible-grid");
        el.classList.add("hidden");
    }

    function showState(title, message, isError = false) {
        stateEl.className = `state-box${isError ? " state-error" : ""}`;
        stateEl.innerHTML = `
      <h1 class="state-title">${title}</h1>
      <p>${message}</p>
    `;

        showElementAsBlock(stateEl);
        hideElement(detailEl);
        hideElement(relatedSectionEl);
    }

    function setFeedback(message, type) {
        if (!feedbackEl) return;
        feedbackEl.className = `cart-feedback ${type} visible-block`;
        feedbackEl.textContent = message;
        feedbackEl.classList.remove("hidden");
    }

    function clearFeedback() {
        if (!feedbackEl) return;
        feedbackEl.textContent = "";
        feedbackEl.classList.remove("visible-block");
        feedbackEl.classList.add("hidden");
    }

    function getUniqueColors() {
        return [
            ...new Set(
                (PRODUCT?.variants || [])
                    .map((variant) => String(variant.color || "").trim())
                    .filter(Boolean)
            )
        ];
    }

    function getSizesForColor(color) {
        return (PRODUCT?.variants || []).filter(
            (variant) => String(variant.color || "").trim() === String(color || "").trim()
        );
    }

    function getSelectedVariant() {
        return (
            (PRODUCT?.variants || []).find(
                (variant) =>
                    String(variant.color || "").trim() === selectedColor &&
                    String(variant.size || "").trim() === selectedSize
            ) || null
        );
    }

    function getImagesForSelectedColor() {
        const allImages = Array.isArray(PRODUCT?.images) ? PRODUCT.images : [];
        const variants = Array.isArray(PRODUCT?.variants) ? PRODUCT.variants : [];

        const variantIdsForColor = variants
            .filter((variant) => String(variant.color || "").trim() === selectedColor)
            .map((variant) => Number(variant.id));

        const colorImages = allImages.filter((img) =>
            variantIdsForColor.includes(Number(img.variant_id))
        );

        const generalImages = allImages.filter(
            (img) => img.variant_id === null || img.variant_id === undefined
        );

        const source = colorImages.length
            ? colorImages
            : generalImages.length
                ? generalImages
                : allImages;

        return source.map((img) => normalizeImage(img.url));
    }

    function getPreviewImageForColor(color) {
        const allImages = Array.isArray(PRODUCT?.images) ? PRODUCT.images : [];
        const variants = Array.isArray(PRODUCT?.variants) ? PRODUCT.variants : [];

        const variantIdsForColor = variants
            .filter((variant) => String(variant.color || "").trim() === String(color || "").trim())
            .map((variant) => Number(variant.id));

        const colorImage = allImages.find((img) =>
            variantIdsForColor.includes(Number(img.variant_id))
        );

        const generalImage = allImages.find(
            (img) => img.variant_id === null || img.variant_id === undefined
        );

        return normalizeImage(colorImage?.url || generalImage?.url || "/img/no-image.png");
    }

    function getCart() {
        try {
            return JSON.parse(localStorage.getItem("cart") || "[]");
        } catch {
            return [];
        }
    }

    function saveCart(cart) {
        localStorage.setItem("cart", JSON.stringify(cart));
    }

    function getVariantStockTone(stock) {
        const safeStock = Number(stock || 0);

        if (safeStock <= 0) {
            return {
                badge: "Agotado",
                badgeClass: "is-out",
                pill: "Sin stock disponible",
                pillClass: "is-out",
                message: "Sin stock",
                messageClass: "out-of-stock"
            };
        }

        if (safeStock <= 3) {
            return {
                badge: "Últimas unidades",
                badgeClass: "is-low",
                pill: `Quedan ${safeStock} unidad(es)`,
                pillClass: "is-low",
                message: `Stock bajo: ${safeStock}`,
                messageClass: "low-stock"
            };
        }

        return {
            badge: "Disponible",
            badgeClass: "is-in",
            pill: `${safeStock} unidad(es) disponibles`,
            pillClass: "is-in",
            message: `Stock: ${safeStock}`,
            messageClass: "in-stock"
        };
    }

    function updateStockUi(stock) {
        const tone = getVariantStockTone(stock);

        stockBadgeEl.textContent = tone.badge;
        stockBadgeEl.className = `stock-badge ${tone.badgeClass}`;

        if (stockPillEl) {
            stockPillEl.textContent = tone.pill;
            stockPillEl.className = `selection-stock-pill ${tone.pillClass}`;
        }

        stockMessageEl.textContent = tone.message;
        stockMessageEl.className = `stock-message ${tone.messageClass}`;
    }

    function renderGallery(images) {
        const safeImages = images.length ? images : ["/img/no-image.png"];

        selectedImage = safeImages[0];
        updateMainImage(selectedImage, PRODUCT?.name || "Producto");

        clearElement(thumbsContainerEl);

        safeImages.forEach((url, index) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `thumb-btn${index === 0 ? " active" : ""}`;

            const img = document.createElement("img");
            img.src = url;
            img.alt = `Vista ${index + 1}`;

            btn.appendChild(img);

            btn.addEventListener("click", () => {
                selectedImage = url;
                updateMainImage(url, PRODUCT?.name || "Producto");

                thumbsContainerEl
                    .querySelectorAll(".thumb-btn")
                    .forEach((el) => el.classList.remove("active"));

                btn.classList.add("active");
            });

            thumbsContainerEl.appendChild(btn);
        });

        attachImageFallback(thumbsContainerEl);
    }

    function renderColorOptions() {
        const colors = getUniqueColors();
        clearElement(colorOptionsEl);

        colors.forEach((color) => {
            const previewImage = getPreviewImageForColor(color);

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `color-card${color === selectedColor ? " active" : ""}`;

            const thumbWrap = document.createElement("div");
            thumbWrap.className = "color-card-thumb";

            const img = document.createElement("img");
            img.src = previewImage;
            img.alt = `Color ${color}`;
            img.className = "color-card-image";

            const label = document.createElement("span");
            label.className = "color-card-label";
            label.textContent = color;

            thumbWrap.appendChild(img);
            btn.appendChild(thumbWrap);
            btn.appendChild(label);

            btn.addEventListener("click", () => {
                selectedColor = color;

                const variantsForColor = getSizesForColor(color);

                const firstAvailable =
                    variantsForColor.find((variant) => Number(variant.stock || 0) > 0) ||
                    variantsForColor[0] ||
                    null;

                selectedSize = firstAvailable ? String(firstAvailable.size || "") : "";

                renderColorOptions();
                renderSizeOptions();
                syncVariantState();
                clearFeedback();
            });

            colorOptionsEl.appendChild(btn);
        });

        if (selectedColorLabelEl) {
            selectedColorLabelEl.textContent = selectedColor || "Sin selección";
        }

        attachImageFallback(colorOptionsEl);
    }

    function renderSizeOptions() {
        const variants = getSizesForColor(selectedColor);
        clearElement(sizeOptionsEl);

        variants.forEach((variant) => {
            const stock = Number(variant.stock || 0);
            const sizeValue = String(variant.size || "");
            const btn = document.createElement("button");

            btn.type = "button";
            btn.className = `option-btn${sizeValue === selectedSize ? " active" : ""}${stock <= 0 ? " disabled" : ""
                }`;

            btn.textContent = variant.size || "Única";
            btn.disabled = stock <= 0;

            btn.addEventListener("click", () => {
                selectedSize = sizeValue;
                renderSizeOptions();
                syncVariantState();
                clearFeedback();
            });

            sizeOptionsEl.appendChild(btn);
        });

        if (selectedSizeLabelEl) {
            selectedSizeLabelEl.textContent = selectedSize || "Sin selección";
        }
    }

    function updateQuantityOptions(max) {
        const safeMax = Math.max(1, Math.min(10, Number(max || 0)));
        const currentValue = Number(quantitySelectEl?.value || 1);

        clearElement(quantitySelectEl);

        for (let i = 1; i <= safeMax; i++) {
            const option = document.createElement("option");
            option.value = i;
            option.textContent = i;
            quantitySelectEl.appendChild(option);
        }

        quantitySelectEl.value = String(Math.min(currentValue, safeMax));
    }

    function syncVariantState() {
        const variant = getSelectedVariant();

        if (!variant) {
            stockBadgeEl.textContent = "Sin selección";
            stockBadgeEl.className = "stock-badge is-neutral";

            if (stockPillEl) {
                stockPillEl.textContent = "Selecciona una variante";
                stockPillEl.className = "selection-stock-pill is-neutral";
            }

            stockMessageEl.textContent = "Selecciona color y talla.";
            stockMessageEl.className = "stock-message";

            skuDisplayEl.textContent = "SKU: —";
            priceEl.textContent = money(PRODUCT?.price || 0);

            addToCartBtn.disabled = true;
            addToCartBtn.textContent = "Selecciona una variante";
            updateQuantityOptions(1);
            renderGallery(getImagesForSelectedColor());

            return;
        }

        const stock = Number(variant.stock || 0);
        const unitPrice = Number(variant.price_override || PRODUCT.price || 0);

        priceEl.textContent = money(unitPrice);
        skuDisplayEl.textContent = `SKU: ${variant.sku || "—"}`;

        renderGallery(getImagesForSelectedColor());
        updateStockUi(stock);

        if (stock <= 0) {
            addToCartBtn.disabled = true;
            addToCartBtn.textContent = "Sin stock";
            updateQuantityOptions(1);
            return;
        }

        updateQuantityOptions(stock);
        addToCartBtn.disabled = false;
        addToCartBtn.textContent = "Agregar al carrito";
    }

    function renderMeta(product) {
        clearElement(metaEl);

        [product.gender, product.material, product.model]
            .filter(Boolean)
            .forEach((value) => {
                const span = document.createElement("span");
                span.className = "meta-chip";
                span.textContent = capitalize(value);
                metaEl.appendChild(span);
            });
    }

    function renderRelated(items) {
        if (!relatedSectionEl || !relatedGridEl) return;

        if (!items.length) {
            hideElement(relatedSectionEl);
            return;
        }

        showElementAsBlock(relatedSectionEl);
        clearElement(relatedGridEl);

        const fragment = document.createDocumentFragment();

        items.forEach((item) => {
            const article = document.createElement("article");
            article.className = "related-card";

            const link = document.createElement("a");
            link.href = `/product.html?id=${encodeURIComponent(item.id)}`;
            link.className = "related-card-link";

            const media = document.createElement("div");
            media.className = "related-card-media";

            const img = document.createElement("img");
            img.src = normalizeImage(item.image_url);
            img.alt = item.name || "Producto relacionado";
            img.className = "related-card-image";

            media.appendChild(img);

            const body = document.createElement("div");
            body.className = "related-card-body";

            const category = document.createElement("p");
            category.className = "related-card-category";
            category.textContent = item.category_name || "Colección";

            const title = document.createElement("h3");
            title.className = "related-card-title";
            title.textContent = item.name || "Sin nombre";

            const meta = document.createElement("p");
            meta.className = "related-card-meta";
            meta.textContent = [item.gender, item.material, item.model]
                .filter(Boolean)
                .map(capitalize)
                .join(" · ");

            const footer = document.createElement("div");
            footer.className = "related-card-footer";

            const price = document.createElement("strong");
            price.className = "related-card-price";
            price.textContent = money(item.price);

            const action = document.createElement("span");
            action.className = "related-card-action";
            action.textContent = "Ver producto";

            footer.appendChild(price);
            footer.appendChild(action);

            body.appendChild(category);
            body.appendChild(title);
            body.appendChild(meta);
            body.appendChild(footer);

            link.appendChild(media);
            link.appendChild(body);
            article.appendChild(link);

            fragment.appendChild(article);
        });

        relatedGridEl.appendChild(fragment);
        attachImageFallback(relatedGridEl);
    }

    function renderProduct(product) {
        PRODUCT = product;

        const colors = getUniqueColors();
        selectedColor = colors[0] || "";

        const firstVariantForColor =
            getSizesForColor(selectedColor).find((variant) => Number(variant.stock || 0) > 0) ||
            getSizesForColor(selectedColor)[0] ||
            null;

        selectedSize = firstVariantForColor ? String(firstVariantForColor.size || "") : "";

        hideElement(stateEl);
        showElementAsGrid(detailEl);

        document.title = `${product.name} | Alpaca Rantiykuy`;

        if (breadcrumbCurrentEl) {
            breadcrumbCurrentEl.textContent = product.name || "Detalle";
        }

        categoryEl.textContent = product.category_name || "Colección";
        nameEl.textContent = product.name || "Producto";
        descriptionEl.textContent =
            product.description || "Producto textil disponible en la colección.";

        renderMeta(product);
        renderColorOptions();
        renderSizeOptions();
        syncVariantState();
        renderRelated(product.related || []);
    }

    function addToCart() {
        const variant = getSelectedVariant();

        if (!variant) {
            setFeedback("Selecciona una variante antes de continuar.", "error");
            return;
        }

        const variantStock = Number(variant.stock || 0);
        if (variantStock <= 0) {
            setFeedback("Esta variante no tiene stock disponible.", "error");
            return;
        }

        const quantity = Number(quantitySelectEl.value || 1);
        if (!Number.isInteger(quantity) || quantity <= 0) {
            setFeedback("Cantidad inválida.", "error");
            return;
        }

        if (quantity > variantStock) {
            setFeedback(`Stock máximo disponible: ${variantStock}`, "error");
            return;
        }

        const cart = getCart();
        const existing = cart.find(
            (item) => Number(item.variant_id) === Number(variant.id)
        );

        if (existing) {
            const totalWanted = Number(existing.quantity || 0) + quantity;

            if (totalWanted > variantStock) {
                setFeedback(
                    `Ya tienes ${existing.quantity}. Máximo disponible: ${variantStock}`,
                    "error"
                );
                return;
            }

            existing.quantity = totalWanted;
            existing.price = Number(variant.price_override || PRODUCT.price || 0);
            existing.image = selectedImage;
            existing.color = variant.color || "";
            existing.size = variant.size || "";
            existing.sku = variant.sku || "";
            existing.stock = variantStock;
        } else {
            cart.push({
                id: PRODUCT.id,
                product_id: PRODUCT.id,
                variant_id: variant.id,
                name: PRODUCT.name,
                price: Number(variant.price_override || PRODUCT.price || 0),
                image: selectedImage,
                quantity,
                color: variant.color || "",
                size: variant.size || "",
                sku: variant.sku || "",
                stock: variantStock
            });
        }

        saveCart(cart);
        setFeedback("Producto agregado al carrito correctamente.", "success");
    }

    async function loadProduct() {
        const productId = getProductId();

        if (!productId) {
            showState("Producto no válido", "El ID del producto es incorrecto.", true);
            return;
        }

        try {
            const res = await fetch(`/api/products/${productId}`);
            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || "No se pudo cargar el producto.");
            }

            renderProduct(data);
            attachImageFallback();
        } catch (err) {
            showState("Error cargando producto", err.message, true);
        }
    }

    addToCartBtn?.addEventListener("click", addToCart);
    loadProduct();
})();