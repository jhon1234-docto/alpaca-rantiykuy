document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('register-form');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = document.getElementById('reg-name')?.value.trim() || '';
    const email = (document.getElementById('reg-email')?.value || '').trim().toLowerCase();
    const password = document.getElementById('reg-password')?.value || '';

    if (!name || name.length < 2) {
      alert('Ingresa un nombre válido.');
      return;
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      alert('Ingresa un correo válido.');
      return;
    }

    if (!password || password.length < 6) {
      alert('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    try {
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: { name, email, password }
      });

      alert('¡Registro exitoso! Ahora puedes iniciar sesión.');
      window.location.href = '/login.html';
    } catch (err) {
      alert('Error: ' + (err.message || 'No se pudo registrar la cuenta'));
    }
  });
});
