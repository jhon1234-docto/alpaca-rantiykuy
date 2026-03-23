// ===============================
// CARRITO
// ===============================
function getCart() {
  return JSON.parse(localStorage.getItem('cart')) || [];
}

function saveCart(cart) {
  localStorage.setItem('cart', JSON.stringify(cart));
}

function updateCartCount() {
  const cart = getCart();
  const count = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cartCountElement = document.getElementById('cart-count');
  if (cartCountElement) {
    cartCountElement.textContent = count;
  }
}

function addToCart(product) {
  const cart = getCart();
  const existing = cart.find(p => p.id === product.id);

  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({
      id: product.id,
      name: product.name,
      price: product.price,
      image: product.images?.[0]?.url || '',
      quantity: 1
    });
  }

  saveCart(cart);
  updateCartCount();
  alert('Producto agregado al carrito');
}

// ===============================
// CARGAR PRODUCTOS DESDE BACKEND
// ===============================
async function loadProducts() {
  try {
    const response = await fetch('/api/products');

    if (!response.ok) {
      throw new Error('Error al obtener productos');
    }

    const products = await response.json();
    const container = document.getElementById('products-container');
    container.innerHTML = '';

    if (products.length === 0) {
      container.innerHTML = '<p>No hay productos disponibles</p>';
      return;
    }

    products.forEach(product => {
      const card = document.createElement('div');
      card.className = 'product-card';

      card.innerHTML = `
        <img src="${product.images?.[0]?.url || 'https://via.placeholder.com/200'}" alt="${product.name}">
        <h3>${product.name}</h3>
        <p class="price">S/ ${product.price}</p>
        <button>Agregar al carrito</button>
      `;

      card.querySelector('button').addEventListener('click', () => {
        addToCart(product);
      });

      container.appendChild(card);
    });

  } catch (error) {
    console.error(error);
    document.getElementById('products-container').innerHTML =
      '<p>Error cargando productos</p>';
  }
}

// ===============================
// INICIO
// ===============================
document.addEventListener('DOMContentLoaded', () => {
  updateCartCount();
  loadProducts();
});