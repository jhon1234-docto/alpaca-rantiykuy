(function () {
    const featuredContainer = document.getElementById('featured-products');
    const searchInput = document.getElementById('search-input');
    const searchForm = document.getElementById('home-search-form');
    const cartCountEl = document.getElementById('cart-count');

    function money(value) {
        return `S/ ${Number(value || 0).toFixed(2)}`;
    }

    function safeImage(url, fallback = '/img/no-image.png') {
        if (!url || typeof url !== 'string') return fallback;
        if (url.startsWith('http://') || url.startsWith('https://')) return url;
        return url.startsWith('/') ? url : `/${url}`;
    }

    function clearElement(el) {
        while (el && el.firstChild) {
            el.removeChild(el.firstChild);
        }
    }

    function getCart() {
        try {
            const cart = JSON.parse(localStorage.getItem('cart') || '[]');
            return Array.isArray(cart) ? cart : [];
        } catch {
            return [];
        }
    }

    function updateCartCount() {
        if (!cartCountEl) return;

        const cart = getCart();
        const totalItems = cart.reduce((acc, item) => acc + Number(item.quantity || 0), 0);
        cartCountEl.textContent = String(totalItems);
    }

    function attachImageFallbacks(scope = document) {
        const images = scope.querySelectorAll('img.safe-image, img[data-fallback]');

        images.forEach((img) => {
            img.addEventListener(
                'error',
                () => {
                    const fallback = img.dataset.fallback || '/img/no-image.png';
                    if (img.src.endsWith(fallback)) return;
                    img.src = fallback;
                },
                { once: true }
            );
        });
    }

    function createEmptyState(message, ctaHref = '/products.html', ctaText = 'Ver productos') {
        const box = document.createElement('div');
        box.className = 'empty-state';

        const text = document.createElement('p');
        text.textContent = message;

        const link = document.createElement('a');
        link.href = ctaHref;
        link.className = 'btn-primary empty-state-btn';
        link.textContent = ctaText;

        box.appendChild(text);
        box.appendChild(link);

        return box;
    }

    function createProductCard(product) {
        const article = document.createElement('article');
        article.className = 'product-card';

        const link = document.createElement('a');
        link.href = `/product.html?id=${encodeURIComponent(product.id)}`;
        link.className = 'product-card-link';

        const image = document.createElement('img');
        image.src = safeImage(product?.images?.[0]?.url || product?.image_url || '/img/no-image.png');
        image.alt = product.name || 'Producto';
        image.className = 'product-card-image safe-image';
        image.dataset.fallback = '/img/no-image.png';
        image.loading = 'lazy';

        const body = document.createElement('div');
        body.className = 'product-card-body';

        const category = document.createElement('div');
        category.className = 'product-card-category';
        category.textContent = product.category_name || 'Colección';

        const title = document.createElement('h3');
        title.className = 'product-card-title';
        title.textContent = product.name || 'Producto';

        const meta = document.createElement('p');
        meta.className = 'product-card-meta';

        const genderText = product?.gender
            ? product.gender.charAt(0).toUpperCase() + product.gender.slice(1)
            : 'General';

        const metaParts = [genderText, product.material, product.model].filter(Boolean);
        meta.textContent = metaParts.join(' · ');

        const price = document.createElement('div');
        price.className = 'product-card-price';
        price.textContent = money(product.price);

        body.appendChild(category);
        body.appendChild(title);
        body.appendChild(meta);
        body.appendChild(price);

        link.appendChild(image);
        link.appendChild(body);
        article.appendChild(link);

        return article;
    }

    function renderFeatured(products) {
        if (!featuredContainer) return;

        clearElement(featuredContainer);

        if (!Array.isArray(products) || !products.length) {
            featuredContainer.appendChild(
                createEmptyState('No hay productos para mostrar en este momento.')
            );
            return;
        }

        const fragment = document.createDocumentFragment();

        products.forEach((product) => {
            fragment.appendChild(createProductCard(product));
        });

        featuredContainer.appendChild(fragment);
        attachImageFallbacks(featuredContainer);
    }

    async function loadFeaturedProducts() {
        try {
            const response = await fetch('/api/products', {
                headers: {
                    Accept: 'application/json'
                }
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'No se pudieron cargar productos');
            }

            const featured = Array.isArray(data) ? data.slice(0, 8) : [];
            renderFeatured(featured);
        } catch (error) {
            console.error('Error cargando destacados:', error);

            if (featuredContainer) {
                clearElement(featuredContainer);
                featuredContainer.appendChild(
                    createEmptyState('No se pudieron cargar los productos destacados.')
                );
            }
        }
    }

    function handleSearchSubmit(event) {
        event.preventDefault();

        const query = String(searchInput?.value || '').trim();

        if (!query) {
            window.location.href = '/products.html';
            return;
        }

        window.location.href = `/products.html?q=${encodeURIComponent(query)}`;
    }

    function initSearch() {
        if (!searchForm) return;
        searchForm.addEventListener('submit', handleSearchSubmit);
    }

    attachImageFallbacks(document);
    updateCartCount();
    loadFeaturedProducts();
    initSearch();

    window.addEventListener('storage', updateCartCount);
})();