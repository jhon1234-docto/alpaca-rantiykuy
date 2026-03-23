(function () {
    const productsGrid = document.getElementById('products-grid');
    const materialFilter = document.getElementById('material-filter');
    const modelFilter = document.getElementById('model-filter');
    const clearFiltersBtn = document.getElementById('clear-filters-btn');
    const searchInput = document.getElementById('search-input');
    const searchForm = document.getElementById('search-form');
    const sortSelect = document.getElementById('sort-select');

    const catalogTitle = document.getElementById('catalog-title');
    const catalogSubtitle = document.getElementById('catalog-subtitle');
    const resultsCount = document.getElementById('results-count');
    const activeFiltersContainer = document.getElementById('active-filters');

    let ALL_PRODUCTS = [];
    let SEARCH_RESULTS = null;

    const state = {
        q: '',
        gender: '',
        material: '',
        model: '',
        sort: 'recent'
    };

    function money(value) {
        return `S/ ${Number(value || 0).toFixed(2)}`;
    }

    function safeImage(url) {
        if (!url) return '/img/no-image.png';
        if (url.startsWith('http')) return url;
        return url.startsWith('/') ? url : `/${url}`;
    }

    function normalize(value) {
        return String(value || '').trim().toLowerCase();
    }

    function capitalize(value) {
        const text = String(value || '').trim();
        if (!text) return '';
        return text.charAt(0).toUpperCase() + text.slice(1);
    }

    function clearElement(el) {
        while (el && el.firstChild) {
            el.removeChild(el.firstChild);
        }
    }

    function getSearchParams() {
        return new URLSearchParams(window.location.search);
    }

    function getSelectedGender() {
        return document.querySelector("input[name='gender-filter']:checked")?.value || '';
    }

    function getBaseCollection() {
        if (Array.isArray(SEARCH_RESULTS)) return SEARCH_RESULTS;
        return ALL_PRODUCTS;
    }

    function getProductPrice(product) {
        const basePrice = Number(product?.price || 0);
        const variants = Array.isArray(product?.variants) ? product.variants : [];

        const overridePrices = variants
            .map((variant) => Number(variant?.price_override))
            .filter((price) => Number.isFinite(price) && price > 0);

        if (!overridePrices.length) return basePrice;
        return Math.min(basePrice, ...overridePrices);
    }

    function getProductStock(product) {
        return Number(product?.stock || 0);
    }

    function isNewProduct(product) {
        if (!product?.created_at) return false;

        const createdAt = new Date(product.created_at).getTime();
        if (!Number.isFinite(createdAt)) return false;

        const days = (Date.now() - createdAt) / (1000 * 60 * 60 * 24);
        return days <= 30;
    }

    function buildTitle() {
        const pieces = [];

        if (state.gender) {
            const map = {
                hombre: 'Hombre',
                mujer: 'Mujer',
                nino: 'Niño',
                niño: 'Niño'
            };
            pieces.push(map[state.gender] || capitalize(state.gender));
        }

        if (state.model) {
            pieces.push(capitalize(state.model));
        }

        if (state.material) {
            pieces.push(capitalize(state.material));
        }

        if (!pieces.length) return 'Todos los productos';
        return pieces.join(' · ');
    }

    function buildSubtitle(total) {
        if (state.q) {
            return `${total} resultado(s) para “${state.q}”`;
        }

        if (state.gender || state.material || state.model) {
            return `${total} producto(s) en esta selección`;
        }

        return `${total} producto(s) disponibles en la colección`;
    }

    function syncUrl() {
        const params = new URLSearchParams();

        if (state.q) params.set('q', state.q);
        if (state.gender) params.set('gender', state.gender);
        if (state.material) params.set('material', state.material);
        if (state.model) params.set('model', state.model);
        if (state.sort && state.sort !== 'recent') params.set('sort', state.sort);

        const nextUrl = `${window.location.pathname}${params.toString() ? `?${params}` : ''}`;
        window.history.replaceState({}, '', nextUrl);
    }

    function updateSummary(total) {
        if (catalogTitle) catalogTitle.textContent = buildTitle();
        if (catalogSubtitle) catalogSubtitle.textContent = buildSubtitle(total);
        if (resultsCount) resultsCount.textContent = String(total);
    }

    function updateActiveFilters() {
        if (!activeFiltersContainer) return;

        const filters = [];

        if (state.gender) filters.push(`Género: ${capitalize(state.gender)}`);
        if (state.material) filters.push(`Material: ${capitalize(state.material)}`);
        if (state.model) filters.push(`Modelo: ${capitalize(state.model)}`);
        if (state.q) filters.push(`Búsqueda: ${state.q}`);

        clearElement(activeFiltersContainer);

        if (!filters.length) {
            const chip = document.createElement('span');
            chip.className = 'filter-chip is-muted';
            chip.textContent = 'Sin filtros activos';
            activeFiltersContainer.appendChild(chip);
            return;
        }

        filters.forEach((label) => {
            const chip = document.createElement('span');
            chip.className = 'filter-chip';
            chip.textContent = label;
            activeFiltersContainer.appendChild(chip);
        });
    }

    function attachImageFallback(scope = document) {
        scope.querySelectorAll('.catalog-card-image').forEach((img) => {
            img.addEventListener(
                'error',
                () => {
                    img.src = '/img/no-image.png';
                },
                { once: true }
            );
        });
    }

    function renderEmpty(message) {
        clearElement(productsGrid);

        const box = document.createElement('div');
        box.className = 'empty-state';
        box.innerHTML = `
            <strong>No encontramos resultados</strong>
            <p>${message}</p>
        `;

        productsGrid.appendChild(box);
        updateSummary(0);
        updateActiveFilters();
    }

    function createBadge(label, modifier = '') {
        const span = document.createElement('span');
        span.className = `catalog-card-badge ${modifier}`.trim();
        span.textContent = label;
        return span;
    }

    function createProductCard(product) {
        const article = document.createElement('article');
        article.className = 'catalog-card';

        const link = document.createElement('a');
        link.href = `/product.html?id=${encodeURIComponent(product.id)}`;
        link.className = 'catalog-card-link';

        const media = document.createElement('div');
        media.className = 'catalog-card-media';

        const image = document.createElement('img');
        image.src = safeImage(product?.images?.[0]?.url || product?.image_url);
        image.className = 'catalog-card-image';
        image.alt = product?.name || 'Producto';

        const badgeWrap = document.createElement('div');
        badgeWrap.className = 'catalog-card-badges';

        if (isNewProduct(product)) {
            badgeWrap.appendChild(createBadge('Nuevo'));
        }

        const stock = getProductStock(product);
        if (stock <= 0) {
            badgeWrap.appendChild(createBadge('Agotado', 'is-dark'));
        } else if (stock <= 3) {
            badgeWrap.appendChild(createBadge('Últimas unidades', 'is-warn'));
        }

        media.appendChild(image);
        media.appendChild(badgeWrap);

        const body = document.createElement('div');
        body.className = 'catalog-card-body';

        const category = document.createElement('p');
        category.className = 'catalog-card-category';
        category.textContent = product?.category_name || 'Colección';

        const title = document.createElement('h3');
        title.className = 'catalog-card-title';
        title.textContent = product?.name || 'Producto sin nombre';

        const meta = document.createElement('p');
        meta.className = 'catalog-card-meta';

        const metaParts = [product?.gender, product?.material, product?.model]
            .filter(Boolean)
            .map(capitalize);

        meta.textContent = metaParts.length ? metaParts.join(' · ') : 'Selección textil';

        const footer = document.createElement('div');
        footer.className = 'catalog-card-footer';

        const priceWrap = document.createElement('div');
        priceWrap.className = 'catalog-card-price-wrap';

        const priceLabel = document.createElement('span');
        priceLabel.className = 'catalog-card-price-label';
        priceLabel.textContent = 'Desde';

        const price = document.createElement('strong');
        price.className = 'catalog-card-price';
        price.textContent = money(getProductPrice(product));

        priceWrap.appendChild(priceLabel);
        priceWrap.appendChild(price);

        const action = document.createElement('span');
        action.className = 'catalog-card-action';
        action.textContent = 'Ver detalle';

        footer.appendChild(priceWrap);
        footer.appendChild(action);

        body.appendChild(category);
        body.appendChild(title);
        body.appendChild(meta);
        body.appendChild(footer);

        link.appendChild(media);
        link.appendChild(body);
        article.appendChild(link);

        return article;
    }

    function sortProducts(products) {
        const sorted = [...products];

        switch (state.sort) {
            case 'price-asc':
                sorted.sort((a, b) => getProductPrice(a) - getProductPrice(b));
                break;
            case 'price-desc':
                sorted.sort((a, b) => getProductPrice(b) - getProductPrice(a));
                break;
            case 'name-asc':
                sorted.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es'));
                break;
            case 'recent':
            default:
                sorted.sort((a, b) => {
                    const dateA = new Date(a?.created_at || 0).getTime();
                    const dateB = new Date(b?.created_at || 0).getTime();
                    return dateB - dateA || Number(b.id || 0) - Number(a.id || 0);
                });
                break;
        }

        return sorted;
    }

    function matchNormalizedValue(sourceValue, selectedValue) {
        const source = normalize(sourceValue);
        const selected = normalize(selectedValue);

        if (!selected) return true;
        if (!source) return false;

        return source === selected || source.includes(selected) || selected.includes(source);
    }

    function filterProducts(products, filters = {}) {
        return products.filter((product) => {
            if (filters.gender && !matchNormalizedValue(product?.gender, filters.gender)) {
                return false;
            }

            if (filters.material && !matchNormalizedValue(product?.material, filters.material)) {
                return false;
            }

            if (filters.model && !matchNormalizedValue(product?.model, filters.model)) {
                return false;
            }

            return true;
        });
    }

    function populateSelect(select, values, selectedValue = '') {
        if (!select) return;

        select.innerHTML = `<option value="">Todos</option>`;

        values.forEach((value) => {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = capitalize(value);
            if (normalize(value) === normalize(selectedValue)) option.selected = true;
            select.appendChild(option);
        });
    }

    function updateFilterOptions(baseProducts) {
        const materialBase = filterProducts(baseProducts, {
            gender: state.gender,
            model: state.model
        });

        const modelBase = filterProducts(baseProducts, {
            gender: state.gender,
            material: state.material
        });

        const materials = [...new Set(
            materialBase.map((p) => normalize(p?.material)).filter(Boolean)
        )].sort();

        const models = [...new Set(
            modelBase.map((p) => normalize(p?.model)).filter(Boolean)
        )].sort();

        if (state.material && !materials.includes(normalize(state.material))) {
            state.material = '';
        }

        if (state.model && !models.includes(normalize(state.model))) {
            state.model = '';
        }

        populateSelect(materialFilter, materials, state.material);
        populateSelect(modelFilter, models, state.model);
    }

    function applyStateToControls() {
        if (searchInput) {
            searchInput.value = state.q || '';
        }

        const genderInput =
            document.querySelector(`input[name="gender-filter"][value="${state.gender}"]`) ||
            document.querySelector('input[name="gender-filter"][value=""]');

        if (genderInput) {
            genderInput.checked = true;
        }

        if (materialFilter) materialFilter.value = state.material || '';
        if (modelFilter) modelFilter.value = state.model || '';
        if (sortSelect) sortSelect.value = state.sort || 'recent';
    }

    function renderProducts(products) {
        if (!Array.isArray(products) || products.length === 0) {
            renderEmpty('Prueba con otro término o cambia los filtros del catálogo.');
            return;
        }

        clearElement(productsGrid);

        const fragment = document.createDocumentFragment();
        products.forEach((product) => {
            fragment.appendChild(createProductCard(product));
        });

        productsGrid.appendChild(fragment);
        attachImageFallback(productsGrid);
        updateSummary(products.length);
        updateActiveFilters();
    }

    function applyFilters({ sync = true } = {}) {
        state.gender = normalize(getSelectedGender());
        state.material = normalize(materialFilter?.value);
        state.model = normalize(modelFilter?.value);
        state.sort = sortSelect?.value || 'recent';
        state.q = searchInput?.value.trim() || state.q;

        const baseProducts = getBaseCollection();

        updateFilterOptions(baseProducts);
        applyStateToControls();

        const filteredProducts = filterProducts(baseProducts, {
            gender: state.gender,
            material: state.material,
            model: state.model
        });

        renderProducts(sortProducts(filteredProducts));

        if (sync) {
            syncUrl();
        }
    }

    function resetAllFilters() {
        state.q = '';
        state.gender = '';
        state.material = '';
        state.model = '';
        state.sort = 'recent';
        SEARCH_RESULTS = null;

        applyStateToControls();
        applyFilters();
    }

    function bindFilters() {
        document.querySelectorAll("input[name='gender-filter']").forEach((input) => {
            input.addEventListener('change', () => applyFilters());
        });

        materialFilter?.addEventListener('change', () => applyFilters());
        modelFilter?.addEventListener('change', () => applyFilters());
        sortSelect?.addEventListener('change', () => applyFilters());

        clearFiltersBtn?.addEventListener('click', resetAllFilters);
    }

    function bindSearch() {
        if (!searchInput) return;

        let timer;

        searchInput.addEventListener('input', () => {
            clearTimeout(timer);

            timer = setTimeout(async () => {
                const q = searchInput.value.trim();
                state.q = q;

                try {
                    if (!q) {
                        SEARCH_RESULTS = null;
                        applyFilters();
                        return;
                    }

                    const response = await fetch(`/api/products?q=${encodeURIComponent(q)}`);
                    const data = await response.json();

                    SEARCH_RESULTS = Array.isArray(data) ? data : [];
                    applyFilters();
                } catch (error) {
                    renderEmpty('Ocurrió un problema al buscar productos.');
                }
            }, 300);
        });

        searchForm?.addEventListener('submit', async (event) => {
            event.preventDefault();

            const q = searchInput.value.trim();
            state.q = q;

            try {
                if (!q) {
                    SEARCH_RESULTS = null;
                    applyFilters();
                    return;
                }

                const response = await fetch(`/api/products?q=${encodeURIComponent(q)}`);
                const data = await response.json();

                SEARCH_RESULTS = Array.isArray(data) ? data : [];
                applyFilters();
            } catch (error) {
                renderEmpty('Ocurrió un problema al buscar productos.');
            }
        });
    }

    function loadInitialStateFromUrl() {
        const params = getSearchParams();

        state.q = params.get('q')?.trim() || '';
        state.gender = normalize(params.get('gender'));
        state.material = normalize(params.get('material'));
        state.model = normalize(params.get('model'));
        state.sort = normalize(params.get('sort')) || 'recent';
    }

    async function loadProducts() {
        try {
            const response = await fetch('/api/products');
            const data = await response.json();

            ALL_PRODUCTS = Array.isArray(data) ? data : [];

            applyStateToControls();

            if (state.q) {
                const searchResponse = await fetch(`/api/products?q=${encodeURIComponent(state.q)}`);
                const searchData = await searchResponse.json();
                SEARCH_RESULTS = Array.isArray(searchData) ? searchData : [];
            }

            applyFilters({ sync: false });
            syncUrl();
        } catch (error) {
            renderEmpty('Error cargando productos.');
        }
    }

    loadInitialStateFromUrl();
    bindFilters();
    bindSearch();
    loadProducts();
})();