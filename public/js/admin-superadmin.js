(function () {
    let USERS_CACHE = [];

    const usersTableEl = document.getElementById('users-table');
    const usersSearchEl = document.getElementById('users-search');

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

    function setUsersMessage(text, type = 'success') {
        const el = document.getElementById('msg-users');
        if (!el) return;

        el.textContent = text;
        el.className = `admin-feedback ${type}`;
        el.style.display = 'block';

        setTimeout(() => {
            el.style.display = 'none';
        }, 4500);
    }

    function getCurrentLoggedUser() {
        try {
            return JSON.parse(localStorage.getItem('user') || 'null');
        } catch {
            return null;
        }
    }

    function renderUsersTable(users) {
        if (!usersTableEl) return;

        usersTableEl.innerHTML = '';

        if (!Array.isArray(users) || users.length === 0) {
            usersTableEl.innerHTML = '<tr><td colspan="6" class="empty-msg">No se encontraron usuarios</td></tr>';
            return;
        }

        const currentUser = getCurrentLoggedUser();
        const currentUserId = Number(currentUser?.id || 0);

        users.forEach((user) => {
            const tr = document.createElement('tr');
            const currentRole = normalizeUpper(user.role);
            const isSelf = Number(user.id) === currentUserId;

            tr.innerHTML = `
        <td>${Number(user.id || 0)}</td>
        <td>${escapeHtml(user.name || '—')}</td>
        <td>${escapeHtml(user.email || '—')}</td>
        <td><strong>${escapeHtml(currentRole)}</strong></td>
        <td>
          <select class="user-role-select">
            <option value="CLIENT" ${currentRole === 'CLIENT' ? 'selected' : ''}>CLIENT</option>
            <option value="ADMIN" ${currentRole === 'ADMIN' ? 'selected' : ''}>ADMIN</option>
            <option value="SUPERADMIN" ${currentRole === 'SUPERADMIN' ? 'selected' : ''}>SUPERADMIN</option>
          </select>
        </td>
        <td>
          <button type="button" class="admin-btn primary small btn-save-user-role">
            Guardar rol
          </button>
        </td>
      `;

            const selectEl = tr.querySelector('.user-role-select');
            const saveBtn = tr.querySelector('.btn-save-user-role');

            if (isSelf) {
                saveBtn.title = 'No puedes quitarte el rol de SUPERADMIN desde aquí';
            }

            saveBtn.addEventListener('click', async () => {
                const nextRole = normalizeUpper(selectEl.value);

                if (nextRole === currentRole) {
                    setUsersMessage('Ese usuario ya tiene ese rol', 'error');
                    return;
                }

                try {
                    saveBtn.disabled = true;

                    const response = await window.apiFetchAuth(`/api/users/${user.id}/role`, {
                        method: 'PUT',
                        body: { role: nextRole }
                    });

                    setUsersMessage(response.message || 'Rol actualizado correctamente', 'success');
                    await loadUsers();
                } catch (err) {
                    console.error('save user role error:', err);
                    setUsersMessage(err.message || 'No se pudo actualizar el rol', 'error');
                } finally {
                    saveBtn.disabled = false;
                }
            });

            usersTableEl.appendChild(tr);
        });
    }

    function filterUsers() {
        const search = String(usersSearchEl?.value || '').trim().toLowerCase();

        const filtered = USERS_CACHE.filter((user) => {
            const text = [
                user.id,
                user.name,
                user.email,
                user.role
            ]
                .map((v) => String(v || '').toLowerCase())
                .join(' ');

            return !search || text.includes(search);
        });

        renderUsersTable(filtered);
    }

    async function loadUsers() {
        if (!usersTableEl) return;

        try {
            USERS_CACHE = await window.apiFetchAuth('/api/users');
            renderUsersTable(USERS_CACHE);
        } catch (err) {
            console.error('loadUsers error:', err);
            usersTableEl.innerHTML = '<tr><td colspan="6" class="error-msg">Error cargando usuarios</td></tr>';
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        usersSearchEl?.addEventListener('input', filterUsers);
    });

    window.loadUsers = loadUsers;
})();