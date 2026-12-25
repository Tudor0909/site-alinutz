document.addEventListener('DOMContentLoaded', async () => {
    const setupNotice = document.getElementById('setupNotice');
    const loginSection = document.getElementById('loginSection');
    const dashboardSection = document.getElementById('dashboardSection');
    const logoutBtn = document.getElementById('logoutBtn');
    const loginForm = document.getElementById('loginForm');
    const loginError = document.getElementById('loginError');

    let supabaseClient = null;
    let accessToken = '';
    let cache = { orders: [], clients: [], parts: [], partIntakes: [], products: [] };

    function esc(value = '') {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    async function apiFetch(url, options = {}) {
        const res = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${accessToken}`,
                ...(options.headers || {}),
            },
        });
        const data = await res.json();
        if (!res.ok || data.success === false) {
            throw new Error(data.error || 'Eroare server');
        }
        return data;
    }

    async function init() {
        try {
            const cfgRes = await fetch('/api/public-config');
            const cfg = await cfgRes.json();
            if (!cfg.supabaseConfigured || !window.supabase) {
                setupNotice.style.display = 'flex';
                return;
            }

            supabaseClient = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
            const { data } = await supabaseClient.auth.getSession();
            if (data.session) {
                accessToken = data.session.access_token;
                showDashboard();
            } else {
                loginSection.style.display = 'flex';
            }
        } catch {
            setupNotice.style.display = 'flex';
        }
    }

    function showDashboard() {
        loginSection.style.display = 'none';
        dashboardSection.style.display = 'block';
        logoutBtn.style.display = 'inline-flex';
        loadAllData();
    }

    async function loadAllData() {
        try {
            const [ov, ord, cli, prt, intk, prd] = await Promise.all([
                apiFetch('/api/admin/data?resource=overview'),
                apiFetch('/api/admin/data?resource=orders'),
                apiFetch('/api/admin/data?resource=clients'),
                apiFetch('/api/admin/data?resource=parts'),
                apiFetch('/api/admin/data?resource=part_intakes'),
                apiFetch('/api/admin/data?resource=products'),
            ]);

            document.getElementById('kpiNewOrders').textContent = ov.stats.newOrders;
            document.getElementById('kpiTotalOrders').textContent = ov.stats.totalOrders;
            document.getElementById('kpiTotalClients').textContent = ov.stats.totalClients;
            document.getElementById('kpiLowStock').textContent = ov.stats.lowStockParts;
            document.getElementById('kpiAvailableProducts').textContent = ov.stats.availableProducts;

            cache.orders = ord.items || [];
            cache.clients = cli.items || [];
            cache.parts = prt.items || [];
            cache.partIntakes = (intk.items || []).filter((i) => i.status === 'pending');
            cache.products = prd.items || [];

            renderOrders();
            renderClients();
            renderPartIntakes();
            renderParts();
            renderProducts();
        } catch (err) {
            alert(err.message);
        }
    }

    function renderOrders() {
        const tbody = document.getElementById('ordersTableBody');
        const filter = document.getElementById('orderStatusFilter').value;
        const rows = filter === 'all' ? cache.orders : cache.orders.filter((o) => o.status === filter);

        tbody.innerHTML = rows.map((o) => `
            <tr>
                <td><strong>${esc(o.order_code)}</strong></td>
                <td>${esc(o.product_title)}<br><small class="muted">${o.product_price_lei ?? '-'} Lei</small></td>
                <td>${esc(o.client_name)}<br><small class="muted">${esc(o.client_phone)} · ${esc(o.client_email)}</small></td>
                <td>${esc(o.delivery_method)}</td>
                <td>
                    <select class="compact-input order-status-select" data-id="${esc(o.id)}" style="min-width: 130px; padding: 0.4rem;">
                        ${['noua', 'contactat', 'in_lucru', 'finalizata', 'anulata'].map((s) =>
                            `<option value="${s}" ${o.status === s ? 'selected' : ''}>${s}</option>`
                        ).join('')}
                    </select>
                </td>
                <td>
                    <div class="qty-controls">
                        ${o.client_id
                            ? '<span class="admin-pill" style="font-size:0.7rem;">Client ✓</span>'
                            : `<button type="button" class="btn-primary btn-sm btn-confirm-client" data-id="${esc(o.id)}" title="Confirmă și adaugă la Clienți"><i class="fa-solid fa-user-plus"></i> Client</button>`}
                        <button type="button" class="btn-danger btn-sm btn-del-item" data-res="orders" data-id="${esc(o.id)}"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </td>
            </tr>
        `).join('') || '<tr><td colspan="6" class="muted">Nicio comandă găsită.</td></tr>';
    }

    function renderClients() {
        const tbody = document.getElementById('clientsTableBody');
        const q = (document.getElementById('clientSearch').value || '').toLowerCase();
        const rows = cache.clients.filter((c) =>
            c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
        );

        tbody.innerHTML = rows.map((c) => `
            <tr>
                <td><strong>${esc(c.name)}</strong></td>
                <td>${esc(c.phone)}<br><small class="muted">${esc(c.email || '-')}</small></td>
                <td>${esc(c.device_history || '-')}<br><small class="muted">${esc(c.notes || '')}</small></td>
                <td>
                    <button type="button" class="btn-danger btn-sm btn-del-item" data-res="clients" data-id="${esc(c.id)}"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>
        `).join('') || '<tr><td colspan="4" class="muted">Niciun client găsit.</td></tr>';
    }

    function renderPartIntakes() {
        const card = document.getElementById('partIntakesCard');
        const listEl = document.getElementById('partIntakesList');
        if (!card || !listEl) return;

        if (!cache.partIntakes.length) {
            card.style.display = 'none';
            listEl.innerHTML = '';
            return;
        }

        card.style.display = 'block';
        listEl.innerHTML = cache.partIntakes.map((intake) => {
            const itemsHtml = (Array.isArray(intake.items) ? intake.items : [])
                .map((it) => `<li><strong>${Number(it.qty || 1)}x</strong> ${esc(it.name)} ${it.compatible_model ? `(${esc(it.compatible_model)})` : ''} — ${Number(it.buy_price_lei || 0)} Lei</li>`)
                .join('');
            return `
                <div style="padding: 1rem; border: var(--border); border-radius: 12px; margin-bottom: 0.75rem; background: rgba(5,11,20,0.55);">
                    <div class="panel-head" style="margin-bottom: 0.5rem;">
                        <div>
                            <strong>${esc(intake.supplier || intake.email_from)}</strong>
                            <br><small class="muted">${esc(intake.email_subject)}</small>
                        </div>
                        <div class="qty-controls">
                            <button type="button" class="btn-primary btn-sm btn-confirm-intake" data-id="${esc(intake.id)}">
                                <i class="fa-solid fa-check"></i> Confirmă comanda în stoc
                            </button>
                            <button type="button" class="btn-danger btn-sm btn-del-item" data-res="part_intakes" data-id="${esc(intake.id)}">
                                <i class="fa-solid fa-xmark"></i>
                            </button>
                        </div>
                    </div>
                    <ul style="padding-left: 1.2rem; color: var(--muted); font-size: 0.88rem; line-height: 1.6;">
                        ${itemsHtml}
                    </ul>
                </div>
            `;
        }).join('');
    }

    function renderParts() {
        const tbody = document.getElementById('partsTableBody');
        const q = (document.getElementById('partSearch').value || '').toLowerCase();
        const brandFilter = document.getElementById('partBrandFilter')?.value || 'all';
        const rows = cache.parts.filter((p) => {
            const matchesText =
                p.name.toLowerCase().includes(q) ||
                (p.compatible_model || '').toLowerCase().includes(q) ||
                (p.brand || '').toLowerCase().includes(q);
            const matchesBrand = brandFilter === 'all' || (p.brand || '') === brandFilter;
            return matchesText && matchesBrand;
        });

        tbody.innerHTML = rows.map((p) => {
            const isLow = p.stock_qty <= p.min_stock;
            const thumb = p.image_url
                ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}" class="part-thumb">`
                : `<div class="part-thumb-placeholder"><i class="fa-solid fa-microchip"></i></div>`;
            const modelMeta = [p.brand, p.compatible_model].filter(Boolean).map(esc).join(' · ') || '-';
            return `
                <tr>
                    <td>
                        <div class="part-cell">
                            ${thumb}
                            <div>
                                <strong>${esc(p.name)}</strong><br>
                                <small class="muted">${modelMeta}</small>
                            </div>
                        </div>
                    </td>
                    <td>${esc(p.supplier || '-')}</td>
                    <td>${p.buy_price_lei} / ${p.install_price_lei} Lei</td>
                    <td class="${isLow ? 'stock-low' : ''}">
                        <div class="qty-controls">
                            <button type="button" class="btn-ghost btn-sm btn-qty" data-id="${esc(p.id)}" data-qty="${Math.max(0, p.stock_qty - 1)}">-</button>
                            <span>${p.stock_qty} buc</span>
                            <button type="button" class="btn-ghost btn-sm btn-qty" data-id="${esc(p.id)}" data-qty="${p.stock_qty + 1}">+</button>
                        </div>
                    </td>
                    <td>
                        <button type="button" class="btn-danger btn-sm btn-del-item" data-res="parts" data-id="${esc(p.id)}"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `;
        }).join('') || '<tr><td colspan="5" class="muted">Nicio piesă în stoc.</td></tr>';
    }

    function renderProducts() {
        const tbody = document.getElementById('productsTableBody');
        tbody.innerHTML = cache.products.map((p) => `
            <tr>
                <td><strong>${esc(p.title)}</strong><br><small class="muted">${esc(p.category)} · ${esc(p.condition)}</small></td>
                <td>${p.price_lei} Lei</td>
                <td>
                    <select class="compact-input prod-status-select" data-id="${esc(p.id)}" style="min-width: 130px; padding: 0.4rem;">
                        ${['available', 'reserved', 'sold', 'hidden'].map((s) =>
                            `<option value="${s}" ${p.status === s ? 'selected' : ''}>${s}</option>`
                        ).join('')}
                    </select>
                </td>
                <td>
                    <button type="button" class="btn-danger btn-sm btn-del-item" data-res="products" data-id="${esc(p.id)}"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>
        `).join('') || '<tr><td colspan="4" class="muted">Niciun produs publicat.</td></tr>';
    }

    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            loginError.style.display = 'none';
            const email = document.getElementById('loginEmail').value.trim();
            const password = document.getElementById('loginPassword').value;

            const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
            if (error || !data.session) {
                loginError.textContent = error?.message || 'Date de autentificare invalide.';
                loginError.style.display = 'block';
                return;
            }
            accessToken = data.session.access_token;
            showDashboard();
        });
    }

    logoutBtn.addEventListener('click', async () => {
        if (supabaseClient) await supabaseClient.auth.signOut();
        accessToken = '';
        dashboardSection.style.display = 'none';
        logoutBtn.style.display = 'none';
        loginSection.style.display = 'flex';
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
            document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
        });
    });

    document.getElementById('orderStatusFilter').addEventListener('change', renderOrders);
    document.getElementById('clientSearch').addEventListener('input', renderClients);
    document.getElementById('partSearch').addEventListener('input', renderParts);
    document.getElementById('partBrandFilter').addEventListener('change', renderParts);

    document.addEventListener('change', async (e) => {
        if (e.target.classList.contains('order-status-select')) {
            await apiFetch('/api/admin/data?resource=orders', {
                method: 'PATCH',
                body: JSON.stringify({ id: e.target.dataset.id, status: e.target.value }),
            });
            loadAllData();
        }
        if (e.target.classList.contains('prod-status-select')) {
            await apiFetch('/api/admin/data?resource=products', {
                method: 'PATCH',
                body: JSON.stringify({ id: e.target.dataset.id, status: e.target.value }),
            });
            loadAllData();
        }
    });

    document.addEventListener('click', async (e) => {
        const delBtn = e.target.closest('.btn-del-item');
        if (delBtn && confirm('Sigur dorești să ștergi această înregistrare?')) {
            await apiFetch(`/api/admin/data?resource=${delBtn.dataset.res}&id=${delBtn.dataset.id}`, { method: 'DELETE' });
            loadAllData();
        }

        const qtyBtn = e.target.closest('.btn-qty');
        if (qtyBtn) {
            await apiFetch('/api/admin/data?resource=parts', {
                method: 'PATCH',
                body: JSON.stringify({ id: qtyBtn.dataset.id, stock_qty: Number(qtyBtn.dataset.qty) }),
            });
            loadAllData();
        }

        const confirmClientBtn = e.target.closest('.btn-confirm-client');
        if (confirmClientBtn) {
            confirmClientBtn.disabled = true;
            try {
                await apiFetch('/api/admin/data?resource=confirm-order-client', {
                    method: 'POST',
                    body: JSON.stringify({ orderId: confirmClientBtn.dataset.id }),
                });
                loadAllData();
            } catch (err) {
                alert(err.message);
                confirmClientBtn.disabled = false;
            }
        }

        const confirmIntakeBtn = e.target.closest('.btn-confirm-intake');
        if (confirmIntakeBtn) {
            confirmIntakeBtn.disabled = true;
            try {
                await apiFetch('/api/admin/data?resource=confirm-part-intake', {
                    method: 'POST',
                    body: JSON.stringify({ intakeId: confirmIntakeBtn.dataset.id }),
                });
                loadAllData();
            } catch (err) {
                alert(err.message);
                confirmIntakeBtn.disabled = false;
            }
        }
    });

    document.getElementById('clientForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        await apiFetch('/api/admin/data?resource=clients', {
            method: 'POST',
            body: JSON.stringify({
                name: document.getElementById('clientName').value,
                phone: document.getElementById('clientPhone').value,
                email: document.getElementById('clientEmail').value,
                device_history: document.getElementById('clientDevice').value,
                notes: document.getElementById('clientNotes').value,
            }),
        });
        e.target.reset();
        loadAllData();
    });

    document.getElementById('partForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('partSubmitBtn');
        btn.disabled = true;
        btn.textContent = 'Se salvează...';

        try {
            let imageUrl = '';
            const fileInput = document.getElementById('partImageFile');
            if (fileInput.files && fileInput.files[0]) {
                const file = fileInput.files[0];
                const base64Data = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = reject;
                    reader.readAsDataURL(file);
                });
                const up = await apiFetch('/api/admin/data?resource=upload-image', {
                    method: 'POST',
                    body: JSON.stringify({
                        fileName: file.name,
                        contentType: file.type || 'image/jpeg',
                        base64Data,
                    }),
                });
                imageUrl = up.url;
            }

            await apiFetch('/api/admin/data?resource=parts', {
                method: 'POST',
                body: JSON.stringify({
                    name: document.getElementById('partName').value,
                    brand: document.getElementById('partBrand').value,
                    compatible_model: document.getElementById('partModel').value,
                    supplier: document.getElementById('partSupplier').value,
                    buy_price_lei: document.getElementById('partBuyPrice').value,
                    install_price_lei: document.getElementById('partInstallPrice').value,
                    stock_qty: document.getElementById('partQty').value,
                    min_stock: document.getElementById('partMinStock').value,
                    image_url: imageUrl,
                }),
            });
            e.target.reset();
            loadAllData();
        } catch (err) {
            alert(err.message);
        } finally {
            btn.disabled = false;
            btn.textContent = 'Adaugă piesă';
        }
    });

    document.getElementById('productForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('prodSubmitBtn');
        btn.disabled = true;
        btn.textContent = 'Se publică...';

        try {
            let imageUrl = '';
            const fileInput = document.getElementById('prodImageFile');
            if (fileInput.files && fileInput.files[0]) {
                const file = fileInput.files[0];
                const base64Data = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = reject;
                    reader.readAsDataURL(file);
                });
                const up = await apiFetch('/api/admin/data?resource=upload-image', {
                    method: 'POST',
                    body: JSON.stringify({
                        fileName: file.name,
                        contentType: file.type || 'image/jpeg',
                        base64Data,
                    }),
                });
                imageUrl = up.url;
            }

            await apiFetch('/api/admin/data?resource=products', {
                method: 'POST',
                body: JSON.stringify({
                    title: document.getElementById('prodTitle').value,
                    category: document.getElementById('prodCategory').value,
                    condition: document.getElementById('prodCondition').value,
                    price_lei: document.getElementById('prodPrice').value,
                    warranty: document.getElementById('prodWarranty').value,
                    specs: document.getElementById('prodSpecs').value,
                    image_url: imageUrl,
                    status: 'available',
                }),
            });

            e.target.reset();
            loadAllData();
        } catch (err) {
            alert(err.message);
        } finally {
            btn.disabled = false;
            btn.textContent = 'Publică pe site';
        }
    });

    init();
});
