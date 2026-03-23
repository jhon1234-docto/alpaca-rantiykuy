document.addEventListener('DOMContentLoaded', () => {

    const form = document.getElementById('login-form');
    const submitBtn = document.getElementById('login-submit');
    const messageBox = document.getElementById('login-message');

    if (!form) return;

    function showMessage(message, type = 'error') {

        if (!messageBox) return;

        messageBox.textContent = message;
        messageBox.className = `login-message ${type}`;
    }

    function setLoading(isLoading) {

        if (!submitBtn) return;

        submitBtn.disabled = isLoading;
        submitBtn.textContent = isLoading ? 'Ingresando...' : 'Entrar';
    }

    form.addEventListener('submit', async (e) => {

        e.preventDefault();

        showMessage('');
        setLoading(true);

        const email = document.getElementById('email')?.value.trim();
        const password = document.getElementById('password')?.value || '';

        if (!email || !password) {

            showMessage('Debes completar el correo y la contraseña.');
            setLoading(false);

            return;
        }

        try {

            const data = await apiFetch('/api/auth/login', {
                method: 'POST',
                body: { email, password }
            });

            if (!data?.token || !data?.user) {

                throw new Error('La respuesta del servidor no es válida');
            }

            const role = String(data.user?.role || '').trim().toUpperCase();

            if (role !== 'ADMIN' && role !== 'SUPERADMIN') {
                showMessage('Acceso permitido solo para administradores.', 'error');
                return;
            }

            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            localStorage.setItem('userRole', role);

            showMessage('Inicio de sesión correcto.', 'success');

            window.location.href = '/admin.html';

        } catch (err) {

            console.error('Error de login:', err);

            showMessage(err.message || 'No se pudo iniciar sesión.');

        } finally {

            setLoading(false);
        }
    });

});