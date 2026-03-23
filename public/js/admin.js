(function () {
  const user = JSON.parse(localStorage.getItem('user') || 'null');
  const token = localStorage.getItem('token');

  if (!user || !token) {
    window.location.replace('/login.html');
    return;
  }

  let PRODUCTS_CACHE = [];
  let CUSTOMERS_CACHE = [];

  const adminNameEl = document.getElementById('admin-name');

  const productsTableEl = document.getElementById('products-table');
  const customersTableEl = document.getElementById('customers-table');

  const productIdEl = document.getElementById('product-id');
  const productNameEl = document.getElementById('product-name');
  const productPriceEl = document.getElementById('product-price');
  const productGenderEl = document.getElementById('product-gender');
  const productMaterialEl = document.getElementById('product-material');
  const productModelEl = document.getElementById('product-model');
  const productStockEl = document.getElementById('product-stock');
  const productCategoryEl = document.getElementById('product-category');
  const productDescriptionEl = document.getElementById('product-description');
  const productImageEl = document.getElementById('product-image');
  const productImagesEl = document.getElementById('product-images');
  const productImageVariantEl = document.getElementById('product-image-variant');

  const imagePreviewEl = document.getElementById('image-preview');
  const multipleImagePreviewEl = document.getElementById('multiple-image-preview');
  const variantsContainerEl = document.getElementById('variants-container');
  const productGalleryListEl = document.getElementById('product-gallery-list');

  const uploadProgressEl = document.getElementById('upload-progress');
  const uploadProgressTextEl = document.getElementById('upload-progress-text');

  const productsSearchEl = document.getElementById('products-search');
  const productsCategoryFilterEl = document.getElementById('products-category-filter');
  const customersSearchEl = document.getElementById('customers-search');

  const logoutBtn = document.getElementById('logout-btn');
  const addVariantBtn = document.getElementById('add-variant-btn');
  const saveProductBtn = document.getElementById('save-product-btn');
  const resetProductBtn = document.getElementById('reset-product-btn');
  const deleteProductBtn = document.getElementById('btn-delete');
  const uploadGalleryBtn = document.getElementById('upload-gallery-btn');

  const statProductsEl = document.getElementById('stat-products');
  const statCustomersEl = document.getElementById('stat-customers');
  const editingProductBannerEl = document.getElementById('editing-product-banner');
  const editingProductNameEl = document.getElementById('editing-product-name');
  const editingProductIdLabelEl = document.getElementById('editing-product-id');

  function getToken() {
    return localStorage.getItem('token');
  }

  function logout() {
    localStorage.clear();
    window.location.replace('/login.html');
  }

  window.logout = logout;

  async function apiFetchAuth(url, options = {}) {
    const tokenValue = getToken();

    const headers = {
      ...(options.headers || {})
    };

    if (!(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    if (tokenValue) {
      headers['Authorization'] = `Bearer ${tokenValue}`;
    }

    const finalOptions = {
      method: options.method || 'GET',
      ...options,
      headers
    };

    if (
      finalOptions.body &&
      !(finalOptions.body instanceof FormData) &&
      typeof finalOptions.body !== 'string'
    ) {
      finalOptions.body = JSON.stringify(finalOptions.body);
    }

    const res = await fetch(url, finalOptions);

    const contentType = res.headers.get('content-type') || '';
    let data = null;

    if (contentType.includes('application/json')) {
      data = await res.json();
    } else {
      data = await res.text();
    }

    if (res.status === 401) {
      logout();
      throw new Error('Sesión expirada o no autorizada');
    }

    if (!res.ok) {
      const msg = data && data.error ? data.error : 'Error en la petición';
      const err = new Error(msg);
      err.status = res.status;
      err.payload = data;
      throw err;
    }

    return data;
  }

  window.apiFetchAuth = apiFetchAuth;

  function showElementAsBlock(el) {
    if (!el) return;
    el.classList.remove('is-hidden', 'is-grid');
    el.classList.add('is-block');
  }

  function showElementAsGrid(el) {
    if (!el) return;
    el.classList.remove('is-hidden', 'is-block');
    el.classList.add('is-grid');
  }

  function hideElement(el) {
    if (!el) return;
    el.classList.remove('is-block', 'is-grid');
    el.classList.add('is-hidden');
  }

  function escapeHtml(value) {
    return (value || '')
      .toString()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeImage(url) {
    if (!url || typeof url !== 'string') return '/img/no-image.png';
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return url.startsWith('/') ? url : `/${url}`;
  }

  function showMessage(id, text, type = 'success') {
    const el = document.getElementById(id);
    if (!el) return;

    el.textContent = text;
    el.className = `admin-feedback ${type}`;
    showElementAsBlock(el);

    setTimeout(() => {
      hideElement(el);
    }, 4500);
  }

  function activateSafeImages(scope = document) {
    const images = scope.querySelectorAll('.safe-img');

    images.forEach((img) => {
      img.addEventListener(
        'error',
        () => {
          img.src = '/img/no-image.png';
        },
        { once: true }
      );
    });
  }

  function money(value) {
    return `S/ ${Number(value || 0).toFixed(2)}`;
  }

  function getProductMainImage(product) {
    const url = product?.images?.[0]?.url || product?.image_url || '';
    return normalizeImage(url);
  }

  function translateStatus(status) {
    const map = {
      PENDING: 'Pendiente',
      PAID: 'Pagado',
      SHIPPED: 'Enviado',
      DELIVERED: 'Entregado',
      CANCELLED: 'Cancelado'
    };
    return map[String(status || '').toUpperCase()] || status || '—';
  }

  function getStatusClass(status) {
    const normalized = String(status || '').toLowerCase();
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

  function switchTab(tabName) {
    document.querySelectorAll('.tab').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.tab === tabName);
    });

    document.querySelectorAll('.panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `panel-${tabName}`);
    });

    if (tabName === 'clientes') loadCustomers();
    if (tabName === 'estadisticas') loadDashboard();

    if (tabName === 'pedidos' && typeof window.loadOrders === 'function') {
      window.loadOrders();
    }

    if (tabName === 'usuarios' && typeof window.loadUsers === 'function') {
      window.loadUsers();
    }
  }

  window.switchTab = switchTab;

  function createVariantElement(data = { id: '', color: '', size: 'Única', stock: 0, sku: '' }) {
    const div = document.createElement('div');
    div.className = 'variant-row';

    div.innerHTML = `
    <input class="v-id" type="hidden" value="${escapeHtml(String(data.id || ''))}">
    <input class="v-color" type="text" placeholder="Color (ej: Beige)" value="${escapeHtml(data.color)}">
    <select class="v-size">
      <option ${data.size === 'Única' ? 'selected' : ''}>Única</option>
      <option ${data.size === 'S' ? 'selected' : ''}>S</option>
      <option ${data.size === 'M' ? 'selected' : ''}>M</option>
      <option ${data.size === 'L' ? 'selected' : ''}>L</option>
      <option ${data.size === 'XL' ? 'selected' : ''}>XL</option>
    </select>
    <input class="v-stock" type="number" min="0" placeholder="Stock" value="${Number(data.stock) || 0}">
    <button type="button" class="admin-btn danger small btn-remove-variant">Quitar</button>
  `;

    div.querySelector('.btn-remove-variant').addEventListener('click', () => {
      div.remove();
      syncMainStockToSingleVariant();
      populateImageVariantSelectFromForm();
    });

    div.querySelector('.v-color').addEventListener('input', populateImageVariantSelectFromForm);
    div.querySelector('.v-size').addEventListener('change', populateImageVariantSelectFromForm);

    return div;
  }

  function addVariantRow(data) {
    if (!variantsContainerEl) return;
    variantsContainerEl.appendChild(createVariantElement(data));
    syncMainStockToSingleVariant();
    populateImageVariantSelectFromForm();
  }

  window.addVariantRow = addVariantRow;

  function getVariantsFromForm() {
    const rows = document.querySelectorAll('.variant-row');
    const mainStock = Number(productStockEl?.value) || 0;

    const variants = Array.from(rows)
      .map((row) => {
        const id = row.querySelector('.v-id')?.value || '';
        const color = row.querySelector('.v-color')?.value.trim();
        const size = row.querySelector('.v-size')?.value || 'Única';
        const rawStock = row.querySelector('.v-stock')?.value;

        return {
          id: id ? Number(id) : undefined,
          color,
          size,
          stock: rawStock === '' ? mainStock : Number(rawStock)
        };
      })
      .filter((v) => v.color);

    if (!variants.length) return [];

    return variants.map((v) => ({
      ...v,
      stock: Number.isNaN(v.stock) ? mainStock : v.stock
    }));
  }

  function syncMainStockToSingleVariant() {
    const rows = document.querySelectorAll('.variant-row');

    if (!productStockEl || rows.length !== 1) return;

    const colorInput = rows[0].querySelector('.v-color');
    const stockInput = rows[0].querySelector('.v-stock');

    if (stockInput && (!colorInput || colorInput.value.trim() === '')) {
      stockInput.value = productStockEl.value || 0;
    }
  }

  function previewImage(input) {
    if (!imagePreviewEl) return;

    if (input.files && input.files[0]) {
      const reader = new FileReader();

      reader.onload = (e) => {
        imagePreviewEl.src = e.target.result;
        showElementAsBlock(imagePreviewEl);
      };

      reader.readAsDataURL(input.files[0]);
    } else {
      hideElement(imagePreviewEl);
      imagePreviewEl.src = '';
    }
  }

  function previewMultipleImages(input) {
    if (!multipleImagePreviewEl) return;

    multipleImagePreviewEl.innerHTML = '';

    const files = Array.from(input.files || []);
    if (!files.length) return;

    files.forEach((file) => {
      const reader = new FileReader();

      reader.onload = (e) => {
        const img = document.createElement('img');
        img.src = e.target.result;
        img.className = 'preview-thumb';
        multipleImagePreviewEl.appendChild(img);
      };

      reader.readAsDataURL(file);
    });
  }

  async function uploadProductImage(productId, file) {
    const formData = new FormData();
    formData.append('image', file);

    showElementAsBlock(uploadProgressEl);
    if (uploadProgressTextEl) uploadProgressTextEl.textContent = 'Subiendo imagen...';

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/products/${productId}/images/upload`);

      const tokenValue = getToken();
      if (tokenValue) xhr.setRequestHeader('Authorization', `Bearer ${tokenValue}`);

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && uploadProgressTextEl) {
          const pct = Math.round((e.loaded / e.total) * 100);
          uploadProgressTextEl.textContent = `Subiendo imagen: ${pct}%`;
        }
      };

      xhr.onload = () => {
        hideElement(uploadProgressEl);

        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            resolve({});
          }
        } else {
          try {
            const err = JSON.parse(xhr.responseText);
            reject(new Error(err.error || 'Error subiendo imagen'));
          } catch {
            reject(new Error('Error subiendo imagen'));
          }
        }
      };

      xhr.onerror = () => {
        hideElement(uploadProgressEl);
        reject(new Error('Error de conexión al subir imagen'));
      };

      xhr.send(formData);
    });
  }

  async function uploadGalleryImages() {
    const productId = productIdEl?.value;
    const variantId = productImageVariantEl?.value || '';
    const files = Array.from(productImagesEl?.files || []);

    if (!productId) {
      showMessage('msg-producto', 'Primero guarda el producto antes de subir varias imágenes', 'error');
      return;
    }

    if (!files.length) {
      showMessage('msg-producto', 'Selecciona una o más imágenes', 'error');
      return;
    }

    try {
      const formData = new FormData();

      files.forEach((file) => formData.append('images', file));

      if (variantId) {
        formData.append('variant_id', variantId);
      }

      await apiFetchAuth(`/api/products/${productId}/images/upload-multiple`, {
        method: 'POST',
        body: formData,
        headers: {}
      });

      showMessage('msg-producto', 'Imágenes subidas correctamente', 'success');

      if (productImagesEl) productImagesEl.value = '';
      if (multipleImagePreviewEl) multipleImagePreviewEl.innerHTML = '';

      await loadProducts();
      await editProduct(productId);
      await loadDashboard();
    } catch (err) {
      console.error('uploadGalleryImages', err);
      showMessage('msg-producto', err.message || 'Error al subir imágenes', 'error');
    }
  }
  window.uploadGalleryImages = uploadGalleryImages;

  async function loadCategories() {
    try {
      const cats = await apiFetchAuth('/api/categories');

      if (productCategoryEl) {
        productCategoryEl.innerHTML = '<option value="">Sin categoría</option>';
      }

      if (productsCategoryFilterEl) {
        productsCategoryFilterEl.innerHTML = '<option value="">Todas</option>';
      }

      (cats || []).forEach((c) => {
        if (productCategoryEl) {
          const opt1 = document.createElement('option');
          opt1.value = c.id;
          opt1.textContent = c.name;
          productCategoryEl.appendChild(opt1);
        }

        if (productsCategoryFilterEl) {
          const opt2 = document.createElement('option');
          opt2.value = String(c.name || '').toLowerCase();
          opt2.textContent = c.name;
          productsCategoryFilterEl.appendChild(opt2);
        }
      });
    } catch (err) {
      console.error('loadCategories', err);
    }
  }

  function populateImageVariantSelect(variants = []) {
    if (!productImageVariantEl) return;

    productImageVariantEl.innerHTML = '<option value="">General / sin variante</option>';

    variants.forEach((variant) => {
      if (!variant || !variant.id) return;

      const color = String(variant.color || '').trim() || 'Sin color';
      const size = String(variant.size || '').trim() || 'Única';
      const sku = String(variant.sku || '').trim();

      const option = document.createElement('option');
      option.value = variant.id;
      option.textContent = sku
        ? `${color} · ${size} · ${sku}`
        : `${color} · ${size}`;

      productImageVariantEl.appendChild(option);
    });
  }

  function populateImageVariantSelectFromForm() {
    if (!productImageVariantEl) return;

    productImageVariantEl.innerHTML = '<option value="">General / sin variante</option>';

    const rows = document.querySelectorAll('.variant-row');

    rows.forEach((row) => {
      const color = row.querySelector('.v-color')?.value.trim();
      const size = row.querySelector('.v-size')?.value || 'Única';

      if (!color) return;

      const option = document.createElement('option');
      option.value = '';
      option.disabled = true;
      option.textContent = `${color} · ${size} · (guarda para habilitar)`;

      productImageVariantEl.appendChild(option);
    });
  }

  
  function getVariantMapById(product) {
    const map = new Map();
    (product?.variants || []).forEach((v) => {
      map.set(Number(v.id), v);
    });
    return map;
  }

  function bindGalleryDeleteButtons() {
    document.querySelectorAll('.btn-delete-image').forEach((btn) => {
      btn.addEventListener('click', () => {
        const imageId = btn.dataset.imageId;
        const productId = btn.dataset.productId;
        deleteProductImage(imageId, productId);
      });
    });
  }

  function renderGalleryList(product) {
    if (!productGalleryListEl) return;

    const images = Array.isArray(product?.images) ? product.images : [];
    const variantMap = getVariantMapById(product);

    if (!images.length) {
      productGalleryListEl.innerHTML = '<div class="empty-msg">Este producto aún no tiene imágenes cargadas.</div>';
      return;
    }

    productGalleryListEl.innerHTML = images.map((img) => {
      const variant = img.variant_id ? variantMap.get(Number(img.variant_id)) : null;
      const color = variant?.color || 'General';
      const size = variant?.size || '—';

      return `
        <div class="admin-card gallery-card">
          <img
            src="${escapeHtml(normalizeImage(img.url))}"
            alt="Imagen producto"
            class="safe-img gallery-image"
          >

          <div class="gallery-meta">
            <div><strong>Color:</strong> ${escapeHtml(color)}</div>
            <div><strong>Talla:</strong> ${escapeHtml(size)}</div>

            <button
              type="button"
              class="admin-btn danger small btn-delete-image"
              data-image-id="${img.id}"
              data-product-id="${product.id}"
            >
              Eliminar imagen
            </button>
          </div>
        </div>
      `;
    }).join('');

    activateSafeImages(productGalleryListEl);
    bindGalleryDeleteButtons();
  }

  async function deleteProductImage(imageId, productId) {
    if (!confirm('¿Eliminar esta imagen?')) return;

    try {
      await apiFetchAuth(`/api/products/images/${imageId}`, {
        method: 'DELETE'
      });

      showMessage('msg-producto', 'Imagen eliminada correctamente', 'success');

      if (productId) {
        await editProduct(productId);
      } else {
        await loadProducts();
      }

      await loadDashboard();
    } catch (err) {
      console.error('deleteProductImage', err);
      showMessage('msg-producto', err.message || 'Error al eliminar imagen', 'error');
    }
  }

  window.deleteProductImage = deleteProductImage;

  function renderProductsTable(products) {
    if (!productsTableEl) return;

    productsTableEl.innerHTML = '';

    if (!Array.isArray(products) || products.length === 0) {
      productsTableEl.innerHTML = '<tr><td colspan="9" class="empty-msg">No se encontraron productos</td></tr>';
      return;
    }

    products.forEach((product) => {
      const imgUrl = getProductMainImage(product);
      const variantsCount = Array.isArray(product.variants) ? product.variants.length : '-';

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>
          ${imgUrl
          ? `<img src="${escapeHtml(imgUrl)}" class="product-thumb safe-img" alt="${escapeHtml(product.name)}">`
          : `<div class="no-img">📦</div>`}
        </td>
        <td><strong>${escapeHtml(product.name)}</strong></td>
        <td>${escapeHtml(product.model || '—')}</td>
        <td>${escapeHtml(product.material || '—')}</td>
        <td>${money(product.price || 0)}</td>
        <td>${product.stock ?? '-'}</td>
        <td>${escapeHtml(product.category_name || '—')}</td>
        <td>${variantsCount}</td>
        <td class="actions">
          <button class="admin-btn secondary small btn-edit">Editar</button>
          <button class="admin-btn danger small btn-delete">Eliminar</button>
        </td>
      `;

      tr.querySelector('.btn-edit').addEventListener('click', () => editProduct(product.id));
      tr.querySelector('.btn-delete').addEventListener('click', () => deleteProductConfirm(product.id, product.name));

      productsTableEl.appendChild(tr);
    });

    activateSafeImages(productsTableEl);
  }

  async function loadProducts() {
    try {
      PRODUCTS_CACHE = await apiFetchAuth('/api/products');
      renderProductsTable(PRODUCTS_CACHE);

      if (statProductsEl) {
        statProductsEl.textContent = Array.isArray(PRODUCTS_CACHE) ? PRODUCTS_CACHE.length : 0;
      }
    } catch (err) {
      console.error('loadProducts', err);
      if (productsTableEl) {
        productsTableEl.innerHTML = '<tr><td colspan="9" class="error-msg">Error cargando productos</td></tr>';
      }
    }
  }

  function filterProducts() {
    const search = String(productsSearchEl?.value || '').trim().toLowerCase();
    const category = String(productsCategoryFilterEl?.value || '').trim().toLowerCase();

    const filtered = PRODUCTS_CACHE.filter((product) => {
      const text = `${product.name || ''} ${product.model || ''} ${product.material || ''}`.toLowerCase();
      const productCategory = String(product.category_name || '').toLowerCase();

      const matchesSearch = !search || text.includes(search);
      const matchesCategory = !category || productCategory === category;

      return matchesSearch && matchesCategory;
    });

    renderProductsTable(filtered);
  }

  window.filterProducts = filterProducts;

  async function saveProduct() {
    const id = productIdEl?.value;
    const name = productNameEl?.value.trim();
    const price = Number(productPriceEl?.value) || 0;
    const stock = Number(productStockEl?.value) || 0;
    const category_id = productCategoryEl?.value || null;
    const gender = productGenderEl?.value || '';
    const model = productModelEl?.value || '';
    const material = productMaterialEl?.value || '';
    const description = productDescriptionEl?.value.trim() || '';
    const imageFile = productImageEl?.files?.[0] || null;
    const variants = getVariantsFromForm();

    if (!name || price <= 0) {
      showMessage('msg-producto', 'Nombre y precio son obligatorios', 'error');
      return;
    }

    const body = {
      name,
      price,
      stock,
      category_id,
      gender,
      model,
      material,
      description,
      variants
    };

    try {
      let productId = id;

      if (id) {
        const updated = await apiFetchAuth(`/api/products/${id}`, {
          method: 'PUT',
          body
        });

        showMessage(
          'msg-producto',
          updated.warning || 'Producto actualizado correctamente',
          'success'
        );
      } else {
        const created = await apiFetchAuth('/api/products', {
          method: 'POST',
          body
        });

        productId = created.id;
        showMessage('msg-producto', 'Producto creado correctamente', 'success');
      }

      if (imageFile && productId) {
        await uploadProductImage(productId, imageFile);
      }

      await loadProducts();
      await loadDashboard();
      await editProduct(productId);
    } catch (err) {
      console.error('saveProduct', err);
      showMessage('msg-producto', err.message || 'Error en la operación', 'error');
    }
  }

  window.saveProduct = saveProduct;

  async function editProduct(id) {
    try {
      const product = await apiFetchAuth(`/api/products/${id}`);

      if (productIdEl) productIdEl.value = product.id || '';
      if (productNameEl) productNameEl.value = product.name || '';
      if (productPriceEl) productPriceEl.value = product.price || '';
      if (productStockEl) productStockEl.value = product.stock ?? 0;
      if (productCategoryEl) productCategoryEl.value = product.category_id ?? '';
      if (productGenderEl) productGenderEl.value = product.gender || '';
      if (productModelEl) productModelEl.value = product.model || '';
      if (productMaterialEl) productMaterialEl.value = product.material || '';
      if (productDescriptionEl) productDescriptionEl.value = product.description || '';

      showElementAsBlock(deleteProductBtn);

      const imgUrl = getProductMainImage(product);
      if (imagePreviewEl && imgUrl) {
        imagePreviewEl.src = imgUrl;
        showElementAsBlock(imagePreviewEl);
      } else if (imagePreviewEl) {
        hideElement(imagePreviewEl);
        imagePreviewEl.src = '';
      }

      if (variantsContainerEl) variantsContainerEl.innerHTML = '';

      if (product.variants && product.variants.length) {
        product.variants.forEach((v) => addVariantRow(v));
      } else {
        addVariantRow();
      }

      populateImageVariantSelect(product.variants || []);
      renderGalleryList(product);
      syncMainStockToSingleVariant();

      if (editingProductNameEl) {
        editingProductNameEl.textContent = product.name || 'Producto actual';
      }

      if (editingProductIdLabelEl) {
        editingProductIdLabelEl.textContent = `ID: ${product.id || '—'}`;
      }

      showElementAsBlock(editingProductBannerEl);

      switchTab('productos');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('editProduct', err);
      showMessage('msg-producto', err.message || 'Error al cargar producto', 'error');
    }
  }

  window.editProduct = editProduct;

  function deleteProductConfirm(id = null, name = null) {
    const productId = id || productIdEl?.value;

    if (!productId) {
      showMessage('msg-producto', 'Seleccione un producto para eliminar', 'error');
      return;
    }

    if (!confirm(`¿Eliminar el producto "${name || productId}"? Esta acción no se puede deshacer.`)) {
      return;
    }

    deleteProduct(productId);
  }

  window.deleteProductConfirm = deleteProductConfirm;

  async function deleteProduct(id) {
    try {
      const result = await apiFetchAuth(`/api/products/${id}`, { method: 'DELETE' });
      showMessage('msg-producto', result.message || 'Producto eliminado', 'success');
      resetForm();
      await loadProducts();
      await loadDashboard();
    } catch (err) {
      console.error('deleteProduct', err);
      showMessage('msg-producto', err.message || 'Error al eliminar', 'error');
    }
  }

  function resetForm() {
    if (productIdEl) productIdEl.value = '';
    if (productNameEl) productNameEl.value = '';
    if (productPriceEl) productPriceEl.value = '';
    if (productStockEl) productStockEl.value = '';
    if (productDescriptionEl) productDescriptionEl.value = '';
    if (productCategoryEl) productCategoryEl.value = '';
    if (productGenderEl) productGenderEl.value = '';
    if (productModelEl) productModelEl.value = '';
    if (productMaterialEl) productMaterialEl.value = '';
    if (productImageEl) productImageEl.value = '';

    if (imagePreviewEl) {
      hideElement(imagePreviewEl);
      imagePreviewEl.src = '';
    }

    if (multipleImagePreviewEl) multipleImagePreviewEl.innerHTML = '';
    if (productImagesEl) productImagesEl.value = '';

    if (productImageVariantEl) {
      productImageVariantEl.innerHTML = '<option value="">General / sin variante</option>';
    }

    if (productGalleryListEl) {
      productGalleryListEl.innerHTML = '<div class="empty-msg">Aún no hay imágenes cargadas.</div>';
    }

    if (variantsContainerEl) variantsContainerEl.innerHTML = '';

    addVariantRow();
    syncMainStockToSingleVariant();

    hideElement(deleteProductBtn);
    hideElement(editingProductBannerEl);
    hideElement(uploadProgressEl);

    if (editingProductNameEl) {
      editingProductNameEl.textContent = 'Producto actual';
    }

    if (editingProductIdLabelEl) {
      editingProductIdLabelEl.textContent = 'ID: —';
    }
  }

  window.resetForm = resetForm;

  function renderCustomersTable(customers) {
    if (!customersTableEl) return;

    customersTableEl.innerHTML = '';

    if (!customers || customers.length === 0) {
      customersTableEl.innerHTML = '<tr><td colspan="8" class="empty-msg">No hay clientes registrados</td></tr>';
      return;
    }

    customers.forEach((customer, index) => {
      const tr = document.createElement('tr');

      tr.innerHTML = `
        <td>${index + 1}</td>
        <td>${escapeHtml(customer.name || '—')}</td>
        <td>${escapeHtml(customer.email || '—')}</td>
        <td>${escapeHtml(customer.phone || '—')}</td>
        <td>${escapeHtml(customer.address || '—')}</td>
        <td>${Number(customer.total_orders || 0)}</td>
        <td>${money(customer.total_spent || 0)}</td>
        <td>${customer.created_at ? new Date(customer.created_at).toLocaleDateString('es-PE') : '—'}</td>
      `;

      customersTableEl.appendChild(tr);
    });
  }

  async function loadCustomers() {
    if (!customersTableEl) return;

    try {
      CUSTOMERS_CACHE = await apiFetchAuth('/api/customers');
      renderCustomersTable(CUSTOMERS_CACHE);

      if (statCustomersEl) statCustomersEl.textContent = CUSTOMERS_CACHE.length;
    } catch (err) {
      console.error('loadCustomers', err);
      customersTableEl.innerHTML = '<tr><td colspan="8" class="error-msg">Error cargando clientes</td></tr>';
    }
  }

  function filterCustomers() {
    const search = String(customersSearchEl?.value || '').trim().toLowerCase();

    const filtered = CUSTOMERS_CACHE.filter((customer) => {
      const text = `${customer.name || ''} ${customer.email || ''} ${customer.phone || ''}`.toLowerCase();
      return !search || text.includes(search);
    });

    renderCustomersTable(filtered);
  }

  window.filterCustomers = filterCustomers;

  async function loadDashboard() {
    try {
      const data = await apiFetchAuth('/api/dashboard');
      const summary = data.summary || {};

      const setText = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
      };

      setText('stat-sales', money(summary.sales));
      setText('stat-products', summary.products ?? 0);
      setText('stat-customers', summary.customers ?? 0);
      setText('stat-pending-orders', summary.pending_orders ?? 0);
      setText('stat-paid-orders', summary.paid_orders ?? 0);
      setText('stat-shipped-orders', summary.shipped_orders ?? 0);
      setText('stat-delivered-orders', summary.delivered_orders ?? 0);
      setText('stat-cancelled-orders', summary.cancelled_orders ?? 0);
      setText('stat-out-of-stock-count', summary.out_of_stock_count ?? 0);
      setText('stat-low-stock-count', summary.low_stock_count ?? 0);

      renderRecentOrders(data.recent_orders || []);
      renderRecentCustomers(data.recent_customers || []);
      renderOutOfStock(data.out_of_stock || []);
      renderLowStock(data.low_stock || []);
    } catch (error) {
      console.error('Error cargando dashboard:', error);

      const outOfStock = document.getElementById('out-of-stock-list');
      const lowStock = document.getElementById('low-stock-list');
      const recentOrders = document.getElementById('recent-orders-table');
      const recentCustomers = document.getElementById('recent-customers-table');

      if (outOfStock) outOfStock.innerHTML = 'No se pudo cargar la información.';
      if (lowStock) lowStock.innerHTML = 'No se pudo cargar la información.';
      if (recentOrders) recentOrders.innerHTML = '<tr><td colspan="5">No se pudo cargar la información.</td></tr>';
      if (recentCustomers) recentCustomers.innerHTML = '<tr><td colspan="3">No se pudo cargar la información.</td></tr>';
    }
  }

  window.loadDashboard = loadDashboard;

  function renderRecentOrders(orders) {
    const tbody = document.getElementById('recent-orders-table');
    if (!tbody) return;

    if (!orders.length) {
      tbody.innerHTML = '<tr><td colspan="5">No hay pedidos recientes.</td></tr>';
      return;
    }

    tbody.innerHTML = orders.map((order) => `
      <tr>
        <td><strong>#${order.id}</strong></td>
        <td>${escapeHtml(order.customer_name || '—')}</td>
        <td>${money(order.total || 0)}</td>
        <td>
          <span class="badge-status ${getStatusClass(order.status)}">
            ${escapeHtml(translateStatus(order.status))}
          </span>
        </td>
        <td>${formatDate(order.created_at)}</td>
      </tr>
    `).join('');
  }

  function renderRecentCustomers(customers) {
    const tbody = document.getElementById('recent-customers-table');
    if (!tbody) return;

    if (!customers.length) {
      tbody.innerHTML = '<tr><td colspan="3">No hay clientes recientes.</td></tr>';
      return;
    }

    tbody.innerHTML = customers.map((customer) => `
      <tr>
        <td>${escapeHtml(customer.name || '—')}</td>
        <td>${escapeHtml(customer.email || '—')}</td>
        <td>${escapeHtml(customer.phone || '—')}</td>
      </tr>
    `).join('');
  }

  function renderOutOfStock(items) {
    const container = document.getElementById('out-of-stock-list');
    if (!container) return;

    if (!items.length) {
      container.innerHTML = '<div class="empty-msg">No hay productos agotados.</div>';
      return;
    }

    container.innerHTML = items.map((item) => `
      <div class="stock-alert-item danger">
        <div class="stock-alert-main">
          <div class="stock-alert-name">${escapeHtml(item.name || 'Producto')}</div>
          <div class="stock-alert-variant">Color: ${escapeHtml(item.color || '—')} | Talla: ${escapeHtml(item.size || '—')}</div>
        </div>
        <div class="stock-alert-value danger">Stock: ${Number(item.stock || 0)}</div>
      </div>
    `).join('');
  }

  function renderLowStock(items) {
    const container = document.getElementById('low-stock-list');
    if (!container) return;

    if (!items.length) {
      container.innerHTML = '<div class="empty-msg">No hay productos con stock bajo.</div>';
      return;
    }

    container.innerHTML = items.map((item) => `
      <div class="stock-alert-item warning">
        <div class="stock-alert-main">
          <div class="stock-alert-name">${escapeHtml(item.name || 'Producto')}</div>
          <div class="stock-alert-variant">Color: ${escapeHtml(item.color || '—')} | Talla: ${escapeHtml(item.size || '—')}</div>
        </div>
        <div class="stock-alert-value warning">Stock: ${Number(item.stock || 0)}</div>
      </div>
    `).join('');
  }

  async function initAdminGuard() {
    try {
      const data = await apiFetchAuth('/api/me');
      const serverRole = String(data.user?.role || '').trim().toUpperCase();

      if (serverRole !== 'ADMIN' && serverRole !== 'SUPERADMIN') {
        window.location.replace('/');
        return false;
      }

      localStorage.setItem('user', JSON.stringify({
        ...(user || {}),
        ...(data.user || {}),
        role: serverRole
      }));
      localStorage.setItem('userRole', serverRole);

      if (adminNameEl) {
        adminNameEl.textContent = data.user?.name || data.user?.email || 'Admin';
      }

      const superAdminTabBtn = document.getElementById('superadmin-users-tab');
      if (superAdminTabBtn) {
        superAdminTabBtn.classList.toggle('is-hidden', serverRole !== 'SUPERADMIN');
      }

      return true;
    } catch (err) {
      console.error('Guard admin error:', err);
      logout();
      return false;
    }
  }

  function bindEvents() {
    document.querySelectorAll('.tab').forEach((tab) => {
      tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    logoutBtn?.addEventListener('click', logout);
    addVariantBtn?.addEventListener('click', () => addVariantRow());
    saveProductBtn?.addEventListener('click', saveProduct);
    resetProductBtn?.addEventListener('click', resetForm);
    deleteProductBtn?.addEventListener('click', () => deleteProductConfirm());

    productsSearchEl?.addEventListener('input', filterProducts);
    productsCategoryFilterEl?.addEventListener('change', filterProducts);
    customersSearchEl?.addEventListener('input', filterCustomers);

    productImageEl?.addEventListener('change', (e) => previewImage(e.target));
    productImagesEl?.addEventListener('change', (e) => previewMultipleImages(e.target));
    uploadGalleryBtn?.addEventListener('click', uploadGalleryImages);
    productStockEl?.addEventListener('input', syncMainStockToSingleVariant);
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const ok = await initAdminGuard();
    if (!ok) return;

    bindEvents();
    addVariantRow();
    syncMainStockToSingleVariant();

    hideElement(deleteProductBtn);
    hideElement(uploadProgressEl);
    hideElement(editingProductBannerEl);

    await loadCategories();
    await loadProducts();
    await loadDashboard();

    activateSafeImages(document);
  });
})();