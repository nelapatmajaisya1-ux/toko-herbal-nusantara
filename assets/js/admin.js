/**
 * ============================================================================
 * TOKO HERBAL NUSANTARA — ADMIN DASHBOARD & OPERATIONS CONTROLLER
 * ============================================================================
 */

const HerbalAdmin = (() => {
  let currentAdmin = null;
  let currentSection = 'dashboard';
  let editingProductVariants = [];

  /**
   * Inisialisasi halaman Admin & proteksi role
   */
  async function init() {
    await HerbalDB.init();
    currentAdmin = HerbalAuth.requireRole(['admin']);
    if (!currentAdmin) return;

    const nameEl = document.getElementById('admin-profile-name');
    if (nameEl) nameEl.textContent = currentAdmin.name;

    switchSection('dashboard');
  }

  /**
   * Navigasi antar menu sidebar Admin
   */
  function switchSection(sectionName) {
    currentSection = sectionName;

    document.querySelectorAll('[data-admin-section]').forEach(el => {
      el.classList.toggle('hidden', el.getAttribute('data-admin-section') !== sectionName);
    });

    document.querySelectorAll('[data-nav-target]').forEach(btn => {
      const isActive = btn.getAttribute('data-nav-target') === sectionName;
      btn.classList.toggle('bg-emerald-800', isActive);
      btn.classList.toggle('text-white', isActive);
      btn.classList.toggle('text-emerald-100/80', !isActive);
      btn.classList.toggle('hover:bg-emerald-800/60', !isActive);
    });

    const sidebar = document.getElementById('admin-sidebar');
    if (sidebar && window.innerWidth < 1024) {
      sidebar.classList.add('-translate-x-full');
    }

    const renderers = {
      dashboard: renderDashboard,
      products: renderProducts,
      categories: renderCategoriesAndBrands,
      stock: renderStockManagement,
      orders: renderOrders,
      customers: renderCustomers,
      promotions: renderPromotionsAndLogistics,
      reports: renderReports,
      logs: renderActivityLogs,
      settings: renderSettings
    };

    if (renderers[sectionName]) {
      renderers[sectionName]();
    }
  }

  // ==========================================================================
  // 1. DASHBOARD STATISTIK
  // ==========================================================================
  function renderDashboard() {
    const orders = HerbalDB.getTable(HerbalDB.TABLES.ORDERS);
    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
    const users = HerbalDB.getTable(HerbalDB.TABLES.USERS).filter(u => u.role === 'customer');

    const validOrders = orders.filter(o => !['Dibatalkan', 'Gagal'].includes(o.order_status));
    const totalRevenue = validOrders
      .filter(o => o.payment_status === 'Lunas' || o.order_status === 'Selesai')
      .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);

    const pendingOrders = orders.filter(o =>
      ['Menunggu Pembayaran', 'Pembayaran Diterima', 'Diproses', 'Dikemas'].includes(o.order_status)
    ).length;

    let lowStockCount = 0;
    const lowStockItems = [];
    products.forEach(p => {
      (p.variants || []).forEach(v => {
        if (Number(v.stock) <= 5) {
          lowStockCount++;
          lowStockItems.push({ product: p.name, variant: `${v.size} - ${v.flavor}`, stock: v.stock });
        }
      });
    });

    document.getElementById('stat-revenue').textContent = HerbalUtils.formatRupiah(totalRevenue);
    document.getElementById('stat-orders').textContent = orders.length;
    document.getElementById('stat-pending').textContent = pendingOrders;
    document.getElementById('stat-customers').textContent = users.length;
    document.getElementById('stat-low-stock').textContent = lowStockCount;

    // Tabel Pesanan Terbaru
    const recentTbody = document.getElementById('dashboard-recent-orders');
    const recentOrders = orders.slice(0, 6);
    if (recentOrders.length === 0) {
      recentTbody.innerHTML = `<tr><td colspan="5" class="py-8 text-center text-gray-400 text-sm">Belum ada transaksi masuk.</td></tr>`;
    } else {
      recentTbody.innerHTML = recentOrders.map(o => `
        <tr class="border-b border-gray-100 hover:bg-gray-50/70">
          <td class="py-3 px-4 font-bold text-emerald-900 text-xs">${HerbalUtils.escapeHTML(o.order_number)}</td>
          <td class="py-3 px-4 text-xs">${HerbalUtils.escapeHTML(o.customer_name)}</td>
          <td class="py-3 px-4 text-xs font-semibold">${HerbalUtils.formatRupiah(o.total_amount)}</td>
          <td class="py-3 px-4">${HerbalUtils.getOrderStatusBadge(o.order_status)}</td>
          <td class="py-3 px-4 text-right">
            <button onclick="HerbalAdmin.switchSection('orders'); HerbalAdmin.openOrderDetail('${o.id}')" class="text-xs font-semibold text-emerald-700 hover:underline">Kelola</button>
          </td>
        </tr>
      `).join('');
    }

    // Daftar Peringatan Stok Menipis
    const lowStockList = document.getElementById('dashboard-low-stock-list');
    if (lowStockItems.length === 0) {
      lowStockList.innerHTML = `<div class="p-4 text-center text-xs text-emerald-700 bg-emerald-50 rounded-xl">Semua stok varian herbal dalam kondisi aman (&gt; 5 unit).</div>`;
    } else {
      lowStockList.innerHTML = lowStockItems.slice(0, 6).map(item => `
        <div class="flex items-center justify-between p-3 rounded-xl bg-amber-50/80 border border-amber-200/70 text-xs">
          <div>
            <div class="font-bold text-gray-800">${HerbalUtils.escapeHTML(item.product)}</div>
            <div class="text-gray-500">${HerbalUtils.escapeHTML(item.variant)}</div>
          </div>
          <span class="px-2.5 py-1 rounded-lg font-extrabold ${Number(item.stock) === 0 ? 'bg-red-100 text-red-700' : 'bg-amber-200 text-amber-900'}">
            Sisa ${item.stock}
          </span>
        </div>
      `).join('');
    }
  }

  // ==========================================================================
  // 2. MANAJEMEN PRODUK & VARIAN
  // ==========================================================================
  function renderProducts() {
    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
    const categories = HerbalDB.getTable(HerbalDB.TABLES.CATEGORIES);
    const brands = HerbalDB.getTable(HerbalDB.TABLES.BRANDS);
    const query = (document.getElementById('admin-product-search')?.value || '').toLowerCase();

    const filtered = products.filter(p =>
      p.name.toLowerCase().includes(query) || p.sku.toLowerCase().includes(query)
    );

    const tbody = document.getElementById('admin-products-tbody');
    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-10 text-center text-gray-400 text-sm">Produk herbal tidak ditemukan.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(p => {
      const cat = categories.find(c => c.id === p.category_id)?.name || '-';
      const brd = brands.find(b => b.id === p.brand_id)?.name || '-';
      const totalStock = (p.variants || []).reduce((s, v) => s + Number(v.stock || 0), 0);
      const hasDiscount = Number(p.discount_price) > 0 && Number(p.discount_price) < Number(p.price);

      return `
        <tr class="border-b border-gray-100 hover:bg-emerald-50/30 transition">
          <td class="py-3 px-4">
            <div class="flex items-center gap-3">
              <img src="${p.image}" alt="${HerbalUtils.escapeHTML(p.name)}" class="w-12 h-12 rounded-xl object-cover border border-gray-200 shrink-0" />
              <div>
                <div class="font-bold text-gray-900 text-sm">${HerbalUtils.escapeHTML(p.name)}</div>
                <div class="text-xs text-gray-500">SKU: ${HerbalUtils.escapeHTML(p.sku)} • ${HerbalUtils.escapeHTML(brd)}</div>
              </div>
            </div>
          </td>
          <td class="py-3 px-4 text-xs text-gray-700">${HerbalUtils.escapeHTML(cat)}</td>
          <td class="py-3 px-4 text-xs">
            ${hasDiscount
              ? `<div class="font-bold text-emerald-800">${HerbalUtils.formatRupiah(p.discount_price)}</div>
                 <div class="line-through text-gray-400 text-[11px]">${HerbalUtils.formatRupiah(p.price)}</div>`
              : `<div class="font-bold text-gray-800">${HerbalUtils.formatRupiah(p.price)}</div>`
            }
          </td>
          <td class="py-3 px-4 text-xs">
            <span class="font-semibold">${(p.variants || []).length} Varian</span>
            <div class="text-[11px] text-gray-500">Total Stok: <strong class="${totalStock <= 5 ? 'text-red-600' : 'text-emerald-700'}">${totalStock}</strong></div>
          </td>
          <td class="py-3 px-4">
            <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold ${p.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'}">
              ${p.status === 'active' ? 'Aktif' : 'Nonaktif'}
            </span>
            ${p.is_featured ? '<span class="ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">Unggulan</span>' : ''}
          </td>
          <td class="py-3 px-4 text-xs text-gray-600">${p.sold_count || 0} terjual</td>
          <td class="py-3 px-4 text-right space-x-2">
            <button onclick="HerbalAdmin.openProductModal('${p.id}')" class="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold text-xs transition">Edit</button>
            <button onclick="HerbalAdmin.deleteProduct('${p.id}')" class="px-3 py-1.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 font-semibold text-xs transition">Hapus</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  function openProductModal(productId = null) {
    const categories = HerbalDB.getTable(HerbalDB.TABLES.CATEGORIES);
    const brands = HerbalDB.getTable(HerbalDB.TABLES.BRANDS);

    document.getElementById('prod-category').innerHTML = categories.map(c =>
      `<option value="${c.id}">${HerbalUtils.escapeHTML(c.name)}</option>`
    ).join('');

    document.getElementById('prod-brand').innerHTML = brands.map(b =>
      `<option value="${b.id}">${HerbalUtils.escapeHTML(b.name)}</option>`
    ).join('');

    const form = document.getElementById('form-product-modal');
    form.reset();
    document.getElementById('prod-id').value = '';
    document.getElementById('prod-image-base64').value = '';

    if (productId) {
      const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
      const p = products.find(item => item.id === productId);
      if (!p) return;

      document.getElementById('product-modal-title').textContent = 'Edit Produk Herbal';
      document.getElementById('prod-id').value = p.id;
      document.getElementById('prod-sku').value = p.sku;
      document.getElementById('prod-name').value = p.name;
      document.getElementById('prod-category').value = p.category_id;
      document.getElementById('prod-brand').value = p.brand_id;
      document.getElementById('prod-price').value = p.price;
      document.getElementById('prod-discount').value = p.discount_price || 0;
      document.getElementById('prod-weight').value = p.weight_gram || 250;
      document.getElementById('prod-status').value = p.status;
      document.getElementById('prod-featured').checked = Boolean(p.is_featured);
      document.getElementById('prod-short-desc').value = p.short_desc || '';
      document.getElementById('prod-desc').value = p.description || '';
      document.getElementById('prod-image-base64').value = p.image || '';
      document.getElementById('prod-image-preview').src = p.image || '';

      editingProductVariants = JSON.parse(JSON.stringify(p.variants || []));
    } else {
      document.getElementById('product-modal-title').textContent = 'Tambah Produk Herbal Baru';
      document.getElementById('prod-sku').value = 'HRB-' + Math.floor(1000 + Math.random() * 9000);
      document.getElementById('prod-image-preview').src =
        'data:image/svg+xml;charset=UTF-8,' +
        encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#065f46"/><text x="150" y="108" font-size="40" text-anchor="middle">🌿</text></svg>`);
      editingProductVariants = [
        { id: HerbalUtils.generateId('VAR'), size: '250 gram', flavor: 'Original', price: 50000, stock: 10 }
      ];
    }

    renderVariantInputs();
    document.getElementById('modal-product').classList.remove('hidden');
  }

  function renderVariantInputs() {
    const container = document.getElementById('variant-rows-container');
    container.innerHTML = editingProductVariants.map((v, idx) => `
      <div class="grid grid-cols-12 gap-2 items-center bg-gray-50 p-2.5 rounded-xl border border-gray-200">
        <div class="col-span-3">
          <input type="text" placeholder="Kemasan (250 ml)" value="${HerbalUtils.escapeHTML(v.size)}"
            onchange="HerbalAdmin.updateVariantField(${idx}, 'size', this.value)"
            class="w-full px-2.5 py-1.5 text-xs border rounded-lg" required />
        </div>
        <div class="col-span-3">
          <input type="text" placeholder="Varian/Bentuk" value="${HerbalUtils.escapeHTML(v.flavor)}"
            onchange="HerbalAdmin.updateVariantField(${idx}, 'flavor', this.value)"
            class="w-full px-2.5 py-1.5 text-xs border rounded-lg" required />
        </div>
        <div class="col-span-3">
          <input type="number" placeholder="Harga" value="${v.price}" min="0"
            onchange="HerbalAdmin.updateVariantField(${idx}, 'price', Number(this.value))"
            class="w-full px-2.5 py-1.5 text-xs border rounded-lg" required />
        </div>
        <div class="col-span-2">
          <input type="number" placeholder="Stok" value="${v.stock}" min="0"
            onchange="HerbalAdmin.updateVariantField(${idx}, 'stock', Number(this.value))"
            class="w-full px-2.5 py-1.5 text-xs border rounded-lg" required />
        </div>
        <div class="col-span-1 text-right">
          <button type="button" onclick="HerbalAdmin.removeVariantRow(${idx})" class="text-red-600 hover:text-red-800 font-bold text-sm px-1">&times;</button>
        </div>
      </div>
    `).join('');
  }

  function addVariantRow() {
    const defaultPrice = Number(document.getElementById('prod-discount').value) || Number(document.getElementById('prod-price').value) || 50000;
    editingProductVariants.push({
      id: HerbalUtils.generateId('VAR'),
      size: '500 gram',
      flavor: 'Kemasan Besar',
      price: defaultPrice,
      stock: 10
    });
    renderVariantInputs();
  }

  function updateVariantField(idx, field, value) {
    if (editingProductVariants[idx]) {
      editingProductVariants[idx][field] = value;
    }
  }

  function removeVariantRow(idx) {
    if (editingProductVariants.length <= 1) {
      HerbalUtils.showToast('Produk minimal harus memiliki 1 varian kemasan.', 'warning');
      return;
    }
    editingProductVariants.splice(idx, 1);
    renderVariantInputs();
  }

  async function handleProductImageChange(inputEl) {
    if (!inputEl.files || !inputEl.files[0]) return;
    try {
      const base64 = await HerbalUtils.processImageUpload(inputEl.files[0], 2, 700);
      document.getElementById('prod-image-base64').value = base64;
      document.getElementById('prod-image-preview').src = base64;
      HerbalUtils.showToast('Gambar produk siap disimpan.', 'success', 2000);
    } catch (err) {
      HerbalUtils.showToast(err.message, 'error');
      inputEl.value = '';
    }
  }

  function saveProductForm(e) {
    e.preventDefault();
    if (editingProductVariants.length === 0) {
      HerbalUtils.showToast('Tambahkan minimal satu varian produk.', 'error');
      return;
    }

    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
    const id = document.getElementById('prod-id').value;
    const name = document.getElementById('prod-name').value.trim();
    const sku = document.getElementById('prod-sku').value.trim();
    const price = Number(document.getElementById('prod-price').value);
    const discountPrice = Number(document.getElementById('prod-discount').value) || 0;
    const now = new Date().toISOString();

    if (discountPrice > 0 && discountPrice >= price) {
      HerbalUtils.showToast('Harga diskon harus lebih kecil dari harga normal.', 'error');
      return;
    }

    const payload = {
      id: id || HerbalUtils.generateId('PRD'),
      sku,
      name,
      slug: HerbalUtils.slugify(name),
      category_id: document.getElementById('prod-category').value,
      brand_id: document.getElementById('prod-brand').value,
      short_desc: document.getElementById('prod-short-desc').value.trim(),
      description: document.getElementById('prod-desc').value.trim(),
      price,
      discount_price: discountPrice,
      promo_end: discountPrice > 0 ? '2026-12-31' : '',
      weight_gram: Number(document.getElementById('prod-weight').value) || 250,
      status: document.getElementById('prod-status').value,
      is_featured: document.getElementById('prod-featured').checked,
      image: document.getElementById('prod-image-base64').value || document.getElementById('prod-image-preview').src,
      variants: editingProductVariants,
      updated_at: now
    };

    if (id) {
      const idx = products.findIndex(p => p.id === id);
      if (idx !== -1) {
        payload.sold_count = products[idx].sold_count || 0;
        payload.created_at = products[idx].created_at;
        products[idx] = payload;
        HerbalDB.logActivity(currentAdmin.id, currentAdmin.name, 'UPDATE_PRODUK', `Memperbarui produk: ${name}`);
      }
    } else {
      payload.sold_count = 0;
      payload.created_at = now;
      products.unshift(payload);
      HerbalDB.logActivity(currentAdmin.id, currentAdmin.name, 'TAMBAH_PRODUK', `Menambahkan produk baru: ${name}`);
    }

    HerbalDB.saveTable(HerbalDB.TABLES.PRODUCTS, products);
    document.getElementById('modal-product').classList.add('hidden');
    HerbalUtils.showToast('Data produk herbal berhasil disimpan.', 'success');
    renderProducts();
  }

  function deleteProduct(productId) {
    if (!confirm('Yakin ingin menghapus produk herbal ini secara permanen?')) return;
    let products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
    const target = products.find(p => p.id === productId);
    products = products.filter(p => p.id !== productId);
    HerbalDB.saveTable(HerbalDB.TABLES.PRODUCTS, products);
    if (target) {
      HerbalDB.logActivity(currentAdmin.id, currentAdmin.name, 'HAPUS_PRODUK', `Menghapus produk: ${target.name}`);
    }
    HerbalUtils.showToast('Produk dihapus.', 'info');
    renderProducts();
  }

  // ==========================================================================
  // 3. KATEGORI & MEREK HERBAL
  // ==========================================================================
  function renderCategoriesAndBrands() {
    const categories = HerbalDB.getTable(HerbalDB.TABLES.CATEGORIES);
    const brands = HerbalDB.getTable(HerbalDB.TABLES.BRANDS);

    document.getElementById('admin-categories-list').innerHTML = categories.map(c => `
      <div class="flex items-center justify-between p-3 bg-white border border-gray-200 rounded-xl">
        <div>
          <div class="font-bold text-sm text-gray-900">${HerbalUtils.escapeHTML(c.name)}</div>
          <div class="text-xs text-gray-500">${HerbalUtils.escapeHTML(c.description || '')}</div>
        </div>
        <button onclick="HerbalAdmin.deleteCategory('${c.id}')" class="text-xs font-semibold text-red-600 hover:underline">Hapus</button>
      </div>
    `).join('');

    document.getElementById('admin-brands-list').innerHTML = brands.map(b => `
      <div class="flex items-center justify-between p-3 bg-white border border-gray-200 rounded-xl">
        <div>
          <div class="font-bold text-sm text-gray-900">${HerbalUtils.escapeHTML(b.name)}</div>
          <div class="text-xs text-gray-500">Asal: ${HerbalUtils.escapeHTML(b.origin || 'Nusantara')}</div>
        </div>
        <button onclick="HerbalAdmin.deleteBrand('${b.id}')" class="text-xs font-semibold text-red-600 hover:underline">Hapus</button>
      </div>
    `).join('');
  }

  function addCategory(e) {
    e.preventDefault();
    const name = document.getElementById('new-cat-name').value.trim();
    const desc = document.getElementById('new-cat-desc').value.trim();
    if (!name) return;

    const categories = HerbalDB.getTable(HerbalDB.TABLES.CATEGORIES);
    categories.push({
      id: HerbalUtils.generateId('CAT'),
      name,
      slug: HerbalUtils.slugify(name),
      description: desc
    });
    HerbalDB.saveTable(HerbalDB.TABLES.CATEGORIES, categories);
    HerbalDB.logActivity(currentAdmin.id, currentAdmin.name, 'TAMBAH_KATEGORI', `Kategori baru: ${name}`);
    e.target.reset();
    HerbalUtils.showToast('Kategori herbal ditambahkan.', 'success');
    renderCategoriesAndBrands();
  }

  function deleteCategory(id) {
    if (!confirm('Hapus kategori ini?')) return;
    const categories = HerbalDB.getTable(HerbalDB.TABLES.CATEGORIES).filter(c => c.id !== id);
    HerbalDB.saveTable(HerbalDB.TABLES.CATEGORIES, categories);
    renderCategoriesAndBrands();
  }

  function addBrand(e) {
    e.preventDefault();
    const name = document.getElementById('new-brand-name').value.trim();
    const origin = document.getElementById('new-brand-origin').value.trim();
    if (!name) return;

    const brands = HerbalDB.getTable(HerbalDB.TABLES.BRANDS);
    brands.push({ id: HerbalUtils.generateId('BRD'), name, origin });
    HerbalDB.saveTable(HerbalDB.TABLES.BRANDS, brands);
    HerbalDB.logActivity(currentAdmin.id, currentAdmin.name, 'TAMBAH_MEREK', `Produsen/Merek baru: ${name}`);
    e.target.reset();
    HerbalUtils.showToast('Merek/Produsen herbal ditambahkan.', 'success');
    renderCategoriesAndBrands();
  }

  function deleteBrand(id) {
    if (!confirm('Hapus merek ini?')) return;
    const brands = HerbalDB.getTable(HerbalDB.TABLES.BRANDS).filter(b => b.id !== id);
    HerbalDB.saveTable(HerbalDB.TABLES.BRANDS, brands);
    renderCategoriesAndBrands();
  }

  // ==========================================================================
  // 4. MANAJEMEN STOK MASUK & KELUAR
  // ==========================================================================
  function renderStockManagement() {
    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
    const selectEl = document.getElementById('stock-variant-select');

    const options = [];
    products.forEach(p => {
      (p.variants || []).forEach(v => {
        options.push(`<option value="${p.id}::${v.id}">${HerbalUtils.escapeHTML(p.name)} — [${HerbalUtils.escapeHTML(v.size)} / ${HerbalUtils.escapeHTML(v.flavor)}] (Stok: ${v.stock})</option>`);
      });
    });
    selectEl.innerHTML = options.join('');

    const logs = HerbalDB.getTable(HerbalDB.TABLES.STOCK_LOGS);
    const tbody = document.getElementById('stock-logs-tbody');
    if (logs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-gray-400 text-sm">Belum ada catatan mutasi stok.</td></tr>`;
    } else {
      tbody.innerHTML = logs.slice(0, 50).map(l => `
        <tr class="border-b border-gray-100 text-xs">
          <td class="py-2.5 px-4 text-gray-500">${HerbalUtils.formatDate(l.created_at)}</td>
          <td class="py-2.5 px-4 font-bold text-gray-800">${HerbalUtils.escapeHTML(l.product_name)}</td>
          <td class="py-2.5 px-4 text-gray-600">${HerbalUtils.escapeHTML(l.variant_label)}</td>
          <td class="py-2.5 px-4">
            <span class="px-2 py-0.5 rounded font-bold ${l.type === 'IN' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}">
              ${l.type === 'IN' ? '+ MASUK' : '- KELUAR'} (${l.qty})
            </span>
          </td>
          <td class="py-2.5 px-4 text-gray-600">${HerbalUtils.escapeHTML(l.note)}</td>
          <td class="py-2.5 px-4 text-gray-500">${HerbalUtils.escapeHTML(l.actor_name)}</td>
        </tr>
      `).join('');
    }
  }

  function submitStockAdjustment(e) {
    e.preventDefault();
    const val = document.getElementById('stock-variant-select').value;
    const type = document.getElementById('stock-adjust-type').value;
    const qty = Number(document.getElementById('stock-adjust-qty').value);
    const note = document.getElementById('stock-adjust-note').value.trim();

    if (!val || qty <= 0) {
      HerbalUtils.showToast('Pilih varian dan masukkan jumlah stok valid (> 0).', 'error');
      return;
    }

    const [productId, variantId] = val.split('::');
    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
    const pIdx = products.findIndex(p => p.id === productId);
    if (pIdx === -1) return;

    const vIdx = products[pIdx].variants.findIndex(v => v.id === variantId);
    if (vIdx === -1) return;

    const variant = products[pIdx].variants[vIdx];
    if (type === 'OUT' && Number(variant.stock) < qty) {
      HerbalUtils.showToast(`Stok saat ini (${variant.stock}) tidak mencukupi untuk dikurangi ${qty}.`, 'error');
      return;
    }

    variant.stock = type === 'IN' ? Number(variant.stock) + qty : Number(variant.stock) - qty;
    products[pIdx].updated_at = new Date().toISOString();
    HerbalDB.saveTable(HerbalDB.TABLES.PRODUCTS, products);

    HerbalDB.recordStockLog({
      productId,
      productName: products[pIdx].name,
      variantId,
      variantLabel: `${variant.size} (${variant.flavor})`,
      type,
      qty,
      note: note || (type === 'IN' ? 'Restok Gudang' : 'Penyesuaian Stok'),
      actorName: currentAdmin.name
    });

    HerbalDB.logActivity(currentAdmin.id, currentAdmin.name, 'MUTASI_STOK', `${type === 'IN' ? 'Tambah' : 'Kurangi'} ${qty} stok ${products[pIdx].name}`);
    e.target.reset();
    HerbalUtils.showToast('Stok produk berhasil diperbarui.', 'success');
    renderStockManagement();
  }

  // ==========================================================================
  // 5. MANAJEMEN PESANAN & VERIFIKASI PEMBAYARAN
  // ==========================================================================
  function renderOrders() {
    const orders = HerbalDB.getTable(HerbalDB.TABLES.ORDERS);
    const statusFilter = document.getElementById('admin-order-filter')?.value || 'ALL';
    const search = (document.getElementById('admin-order-search')?.value || '').toLowerCase();

    const filtered = orders.filter(o => {
      const matchStatus = statusFilter === 'ALL' || o.order_status === statusFilter;
      const matchSearch = o.order_number.toLowerCase().includes(search) || o.customer_name.toLowerCase().includes(search);
      return matchStatus && matchSearch;
    });

    const tbody = document.getElementById('admin-orders-tbody');
    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-10 text-center text-gray-400 text-sm">Tidak ada pesanan sesuai filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(o => `
      <tr class="border-b border-gray-100 hover:bg-gray-50 text-xs">
        <td class="py-3 px-4 font-bold text-emerald-900">${HerbalUtils.escapeHTML(o.order_number)}</td>
        <td class="py-3 px-4 text-gray-500">${HerbalUtils.formatDate(o.created_at)}</td>
        <td class="py-3 px-4">
          <div class="font-semibold text-gray-800">${HerbalUtils.escapeHTML(o.customer_name)}</div>
          <div class="text-[11px] text-gray-500">${HerbalUtils.escapeHTML(o.shipping_courier)}</div>
        </td>
        <td class="py-3 px-4 font-bold text-gray-900">${HerbalUtils.formatRupiah(o.total_amount)}</td>
        <td class="py-3 px-4">
          <div class="font-semibold">${HerbalUtils.escapeHTML(o.payment_method)}</div>
          <span class="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold ${
            o.payment_status === 'Lunas' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
          }">${HerbalUtils.escapeHTML(o.payment_status)}</span>
        </td>
        <td class="py-3 px-4">${HerbalUtils.getOrderStatusBadge(o.order_status)}</td>
        <td class="py-3 px-4 text-right">
          <button onclick="HerbalAdmin.openOrderDetail('${o.id}')" class="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white font-semibold text-xs">
            Detail & Proses
          </button>
        </td>
      </tr>
    `).join('');
  }

  function openOrderDetail(orderId) {
    const orders = HerbalDB.getTable(HerbalDB.TABLES.ORDERS);
    const o = orders.find(item => item.id === orderId);
    if (!o) return;

    const modalBody = document.getElementById('admin-order-detail-body');
    modalBody.innerHTML = `
      <div class="space-y-5 text-sm">
        <div class="flex flex-wrap justify-between items-start gap-3 pb-4 border-b">
          <div>
            <div class="text-xs text-gray-500">Nomor Pesanan</div>
            <div class="text-lg font-extrabold text-emerald-900">${HerbalUtils.escapeHTML(o.order_number)}</div>
            <div class="text-xs text-gray-500 mt-0.5">${HerbalUtils.formatDate(o.created_at)}</div>
          </div>
          <div class="text-right">
            ${HerbalUtils.getOrderStatusBadge(o.order_status)}
            <div class="text-xs font-bold mt-1 text-gray-700">Pembayaran: ${HerbalUtils.escapeHTML(o.payment_status)}</div>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-2xl text-xs">
          <div>
            <div class="font-bold text-gray-700 uppercase mb-1">Informasi Pengiriman</div>
            <p class="font-semibold text-gray-900">${HerbalUtils.escapeHTML(o.shipping_address.recipient)} (${HerbalUtils.escapeHTML(o.shipping_address.phone)})</p>
            <p class="text-gray-600 mt-0.5">${HerbalUtils.escapeHTML(o.shipping_address.full_address)}, ${HerbalUtils.escapeHTML(o.shipping_address.city)}, ${HerbalUtils.escapeHTML(o.shipping_address.province)}</p>
            <p class="mt-1.5 font-semibold text-emerald-800">Kurir: ${HerbalUtils.escapeHTML(o.shipping_courier)}</p>
            ${o.tracking_number ? `<p class="mt-0.5 font-bold text-blue-700">No. Resi: ${HerbalUtils.escapeHTML(o.tracking_number)}</p>` : ''}
          </div>
          <div>
            <div class="font-bold text-gray-700 uppercase mb-1">Metode & Bukti Pembayaran</div>
            <p class="font-semibold text-gray-900">${HerbalUtils.escapeHTML(o.payment_method)}</p>
            ${o.customer_note ? `<p class="mt-1 text-amber-800 bg-amber-50 p-2 rounded-lg">Catatan Pelanggan: "${HerbalUtils.escapeHTML(o.customer_note)}"</p>` : ''}
            ${o.payment_proof
              ? `<div class="mt-2">
                   <div class="text-[11px] font-bold text-emerald-700 mb-1">Bukti Transfer Terunggah:</div>
                   <img src="${o.payment_proof}" alt="Bukti Bayar" class="max-h-40 rounded-xl border border-gray-300 cursor-pointer" onclick="window.open('${o.payment_proof}')" />
                 </div>`
              : `<p class="mt-2 text-gray-400 italic">Belum ada unggahan bukti transfer.</p>`
            }
          </div>
        </div>

        <div>
          <div class="font-bold text-xs text-gray-700 uppercase mb-2">Rincian Produk Herbal</div>
          <div class="border rounded-xl overflow-hidden">
            <table class="w-full text-xs">
              <thead class="bg-gray-100 text-gray-700">
                <tr>
                  <th class="py-2 px-3 text-left">Produk</th>
                  <th class="py-2 px-3 text-center">Qty</th>
                  <th class="py-2 px-3 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                ${o.items.map(it => `
                  <tr class="border-t">
                    <td class="py-2 px-3">
                      <div class="font-bold text-gray-800">${HerbalUtils.escapeHTML(it.product_name)}</div>
                      <div class="text-gray-500">${HerbalUtils.escapeHTML(it.variant_label)} @ ${HerbalUtils.formatRupiah(it.price)}</div>
                    </td>
                    <td class="py-2 px-3 text-center font-semibold">${it.qty}</td>
                    <td class="py-2 px-3 text-right font-bold">${HerbalUtils.formatRupiah(it.price * it.qty)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <div class="mt-3 text-right text-xs space-y-1">
            <div>Subtotal Produk: <strong>${HerbalUtils.formatRupiah(o.subtotal)}</strong></div>
            <div>Ongkos Kirim: <strong>${HerbalUtils.formatRupiah(o.shipping_cost)}</strong></div>
            ${o.discount_amount > 0 ? `<div class="text-emerald-700">Diskon Kupon: <strong>-${HerbalUtils.formatRupiah(o.discount_amount)}</strong></div>` : ''}
            <div class="text-base font-extrabold text-emerald-900 pt-1">Total Pembayaran: ${HerbalUtils.formatRupiah(o.total_amount)}</div>
          </div>
        </div>

        <!-- Form Update Status & Verifikasi Admin -->
        <form onsubmit="HerbalAdmin.updateOrderStatus(event, '${o.id}')" class="bg-emerald-50/70 border border-emerald-200 p-4 rounded-2xl space-y-3">
          <div class="font-bold text-emerald-900 text-xs uppercase">Tindakan Admin & Pembaruan Status</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold mb-1">Status Pembayaran</label>
              <select id="upd-payment-status" class="w-full px-3 py-2 text-xs rounded-xl border bg-white">
                <option value="Belum Dibayar" ${o.payment_status === 'Belum Dibayar' ? 'selected' : ''}>Belum Dibayar</option>
                <option value="Menunggu Verifikasi" ${o.payment_status === 'Menunggu Verifikasi' ? 'selected' : ''}>Menunggu Verifikasi</option>
                <option value="Lunas" ${o.payment_status === 'Lunas' ? 'selected' : ''}>Lunas (Terverifikasi)</option>
                <option value="Ditolak" ${o.payment_status === 'Ditolak' ? 'selected' : ''}>Ditolak</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Status Pesanan</label>
              <select id="upd-order-status" class="w-full px-3 py-2 text-xs rounded-xl border bg-white">
                ${['Menunggu Pembayaran', 'Pembayaran Diterima', 'Diproses', 'Dikemas', 'Dikirim', 'Selesai', 'Dibatalkan', 'Gagal']
                  .map(st => `<option value="${st}" ${o.order_status === st ? 'selected' : ''}>${st}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold mb-1">Nomor Resi Pengiriman</label>
              <input type="text" id="upd-tracking" value="${HerbalUtils.escapeHTML(o.tracking_number || '')}" placeholder="Contoh: JNE001928374" class="w-full px-3 py-2 text-xs rounded-xl border bg-white" />
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Catatan Admin</label>
              <input type="text" id="upd-admin-note" value="${HerbalUtils.escapeHTML(o.admin_note || '')}" placeholder="Catatan internal / info pengiriman" class="w-full px-3 py-2 text-xs rounded-xl border bg-white" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" onclick="document.getElementById('modal-order-detail').classList.add('hidden')" class="px-4 py-2 rounded-xl border bg-white text-xs font-semibold">Tutup</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold shadow">Simpan Perubahan Pesanan</button>
          </div>
        </form>

        <!-- Riwayat Status -->
        <div>
          <div class="font-bold text-xs text-gray-700 uppercase mb-2">Riwayat Status Pesanan</div>
          <div class="space-y-1.5 text-xs">
            ${(o.status_history || []).map(h => `
              <div class="flex justify-between p-2 bg-gray-50 rounded-lg border border-gray-100">
                <span><strong>${HerbalUtils.escapeHTML(h.status)}</strong> — ${HerbalUtils.escapeHTML(h.note || '')}</span>
                <span class="text-gray-400">${HerbalUtils.formatDate(h.timestamp)}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    document.getElementById('modal-order-detail').classList.remove('hidden');
  }

  function updateOrderStatus(e, orderId) {
    e.preventDefault();
    const orders = HerbalDB.getTable(HerbalDB.TABLES.ORDERS);
    const idx = orders.findIndex(o => o.id === orderId);
    if (idx === -1) return;

    const order = orders[idx];
    const prevStatus = order.order_status;
    const newPaymentStatus = document.getElementById('upd-payment-status').value;
    const newOrderStatus = document.getElementById('upd-order-status').value;
    const tracking = document.getElementById('upd-tracking').value.trim();
    const adminNote = document.getElementById('upd-admin-note').value.trim();

    // Kembalikan stok otomatis jika pesanan baru dibatalkan/gagal dari status aktif sebelumnya
    const isNowCancelled = ['Dibatalkan', 'Gagal'].includes(newOrderStatus);
    const wasCancelled = ['Dibatalkan', 'Gagal'].includes(prevStatus);

    if (isNowCancelled && !wasCancelled) {
      const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
      order.items.forEach(item => {
        const p = products.find(pr => pr.id === item.product_id);
        if (p) {
          const v = (p.variants || []).find(vr => vr.id === item.variant_id);
          if (v) {
            v.stock = Number(v.stock) + Number(item.qty);
            HerbalDB.recordStockLog({
              productId: p.id,
              productName: p.name,
              variantId: v.id,
              variantLabel: item.variant_label,
              type: 'IN',
              qty: item.qty,
              note: `Pengembalian stok otomatis (${newOrderStatus} #${order.order_number})`,
              actorName: currentAdmin.name
            });
          }
        }
      });
      HerbalDB.saveTable(HerbalDB.TABLES.PRODUCTS, products);
    }

    // Tambah sold_count jika pesanan selesai untuk pertama kalinya
    if (newOrderStatus === 'Selesai' && prevStatus !== 'Selesai') {
      const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
      order.items.forEach(item => {
        const p = products.find(pr => pr.id === item.product_id);
        if (p) {
          p.sold_count = Number(p.sold_count || 0) + Number(item.qty);
        }
      });
      HerbalDB.saveTable(HerbalDB.TABLES.PRODUCTS, products);
    }

    order.payment_status = newPaymentStatus;
    order.order_status = newOrderStatus;
    order.tracking_number = tracking;
    order.admin_note = adminNote;
    order.status_history = order.status_history || [];
    order.status_history.unshift({
      status: newOrderStatus,
      note: adminNote || `Status diperbarui oleh Admin (${newPaymentStatus})`,
      timestamp: new Date().toISOString()
    });

    orders[idx] = order;
    HerbalDB.saveTable(HerbalDB.TABLES.ORDERS, orders);
    HerbalDB.logActivity(currentAdmin.id, currentAdmin.name, 'UPDATE_PESANAN', `Pesanan ${order.order_number} -> ${newOrderStatus}`);

    document.getElementById('modal-order-detail').classList.add('hidden');
    HerbalUtils.showToast('Status pesanan berhasil diperbarui.', 'success');
    renderOrders();
  }

  // ==========================================================================
  // 6. MANAJEMEN PELANGGAN
  // ==========================================================================
  function renderCustomers() {
    const users = HerbalDB.getTable(HerbalDB.TABLES.USERS).filter(u => u.role === 'customer');
    const orders = HerbalDB.getTable(HerbalDB.TABLES.ORDERS);
    const tbody = document.getElementById('admin-customers-tbody');

    if (users.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-gray-400 text-sm">Belum ada pelanggan terdaftar.</td></tr>`;
      return;
    }

    tbody.innerHTML = users.map(u => {
      const userOrders = orders.filter(o => o.user_id === u.id);
      const totalSpent = userOrders
        .filter(o => !['Dibatalkan', 'Gagal'].includes(o.order_status))
        .reduce((s, o) => s + Number(o.total_amount || 0), 0);

      return `
        <tr class="border-b border-gray-100 text-xs">
          <td class="py-3 px-4 font-bold text-gray-900">${HerbalUtils.escapeHTML(u.name)}</td>
          <td class="py-3 px-4 text-gray-600">${HerbalUtils.escapeHTML(u.email)}<br/><span class="text-[11px]">${HerbalUtils.escapeHTML(u.phone)}</span></td>
          <td class="py-3 px-4">${userOrders.length} Pesanan</td>
          <td class="py-3 px-4 font-bold text-emerald-800">${HerbalUtils.formatRupiah(totalSpent)}</td>
          <td class="py-3 px-4">
            <span class="px-2.5 py-0.5 rounded-full font-bold ${u.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}">
              ${u.status === 'active' ? 'Aktif' : 'Nonaktif'}
            </span>
          </td>
          <td class="py-3 px-4 text-right">
            <button onclick="HerbalAdmin.toggleCustomerStatus('${u.id}')" class="px-3 py-1 rounded-lg border text-xs font-semibold hover:bg-gray-100">
              ${u.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  function toggleCustomerStatus(userId) {
    const users = HerbalDB.getTable(HerbalDB.TABLES.USERS);
    const idx = users.findIndex(u => u.id === userId);
    if (idx === -1) return;
    users[idx].status = users[idx].status === 'active' ? 'inactive' : 'active';
    HerbalDB.saveTable(HerbalDB.TABLES.USERS, users);
    HerbalDB.logActivity(currentAdmin.id, currentAdmin.name, 'STATUS_PELANGGAN', `Ubah status ${users[idx].email} menjadi ${users[idx].status}`);
    HerbalUtils.showToast(`Status akun ${users[idx].name} diperbarui.`, 'success');
    renderCustomers();
  }

  // ==========================================================================
  // 7. PROMOSI (KUPON), KURIR & PEMBAYARAN
  // ==========================================================================
  function renderPromotionsAndLogistics() {
    const coupons = HerbalDB.getTable(HerbalDB.TABLES.COUPONS);
    const couriers = HerbalDB.getTable(HerbalDB.TABLES.SHIPPING_METHODS);

    document.getElementById('admin-coupons-list').innerHTML = coupons.map(c => `
      <div class="flex items-center justify-between p-3 bg-white border rounded-xl text-xs">
        <div>
          <span class="font-extrabold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">${HerbalUtils.escapeHTML(c.code)}</span>
          <div class="mt-1 text-gray-700">
            Diskon: <strong>${c.type === 'percent' ? c.value + '%' : HerbalUtils.formatRupiah(c.value)}</strong> (Min. Belanja ${HerbalUtils.formatRupiah(c.min_purchase)})
          </div>
        </div>
        <button onclick="HerbalAdmin.deleteCoupon('${c.id}')" class="text-red-600 font-semibold hover:underline">Hapus</button>
      </div>
    `).join('');

    document.getElementById('admin-couriers-list').innerHTML = couriers.map(s => `
      <div class="flex items-center justify-between p-3 bg-white border rounded-xl text-xs">
        <div>
          <div class="font-bold text-gray-900">${HerbalUtils.escapeHTML(s.courier)} — ${HerbalUtils.escapeHTML(s.service)}</div>
          <div class="text-gray-500">Tarif: ${HerbalUtils.formatRupiah(s.cost_per_kg)}/kg • Estimasi: ${HerbalUtils.escapeHTML(s.etd)}</div>
        </div>
        <button onclick="HerbalAdmin.deleteCourier('${s.id}')" class="text-red-600 font-semibold hover:underline">Hapus</button>
      </div>
    `).join('');
  }

  function addCoupon(e) {
    e.preventDefault();
    const code = document.getElementById('cpn-code').value.trim().toUpperCase();
    const type = document.getElementById('cpn-type').value;
    const value = Number(document.getElementById('cpn-value').value);
    const minPurchase = Number(document.getElementById('cpn-min').value) || 0;

    if (!code || value <= 0) return;
    const coupons = HerbalDB.getTable(HerbalDB.TABLES.COUPONS);
    coupons.push({
      id: HerbalUtils.generateId('CPN'),
      code,
      type,
      value,
      min_purchase: minPurchase,
      max_discount: type === 'percent' ? 50000 : value,
      quota: 100,
      used: 0,
      active: true
    });
    HerbalDB.saveTable(HerbalDB.TABLES.COUPONS, coupons);
    e.target.reset();
    HerbalUtils.showToast('Kupon promo berhasil dibuat.', 'success');
    renderPromotionsAndLogistics();
  }

  function deleteCoupon(id) {
    const coupons = HerbalDB.getTable(HerbalDB.TABLES.COUPONS).filter(c => c.id !== id);
    HerbalDB.saveTable(HerbalDB.TABLES.COUPONS, coupons);
    renderPromotionsAndLogistics();
  }

  function addCourier(e) {
    e.preventDefault();
    const courier = document.getElementById('shp-courier').value.trim();
    const service = document.getElementById('shp-service').value.trim();
    const cost = Number(document.getElementById('shp-cost').value);
    const etd = document.getElementById('shp-etd').value.trim();

    if (!courier || !service || cost < 0) return;
    const couriers = HerbalDB.getTable(HerbalDB.TABLES.SHIPPING_METHODS);
    couriers.push({
      id: HerbalUtils.generateId('SHP'),
      courier,
      service,
      cost_per_kg: cost,
      etd: etd || '2-3 Hari',
      active: true
    });
    HerbalDB.saveTable(HerbalDB.TABLES.SHIPPING_METHODS, couriers);
    e.target.reset();
    HerbalUtils.showToast('Layanan pengiriman ditambahkan.', 'success');
    renderPromotionsAndLogistics();
  }

  function deleteCourier(id) {
    const couriers = HerbalDB.getTable(HerbalDB.TABLES.SHIPPING_METHODS).filter(s => s.id !== id);
    HerbalDB.saveTable(HerbalDB.TABLES.SHIPPING_METHODS, couriers);
    renderPromotionsAndLogistics();
  }

  // ==========================================================================
  // 8. LAPORAN PENJUALAN & STOK (FILTER, CETAK PDF, EKSPOR CSV)
  // ==========================================================================
  let lastFilteredReportOrders = [];

  function renderReports() {
    const orders = HerbalDB.getTable(HerbalDB.TABLES.ORDERS);
    const startDate = document.getElementById('rep-start-date')?.value || '';
    const endDate = document.getElementById('rep-end-date')?.value || '';
    const statusFilter = document.getElementById('rep-status-filter')?.value || 'ALL';

    const filtered = orders.filter(o => {
      const orderDate = HerbalUtils.toISODateOnly(o.created_at);
      if (startDate && orderDate < startDate) return false;
      if (endDate && orderDate > endDate) return false;
      if (statusFilter !== 'ALL' && o.order_status !== statusFilter) return false;
      return true;
    });

    lastFilteredReportOrders = filtered;

    const grossSales = filtered
      .filter(o => !['Dibatalkan', 'Gagal'].includes(o.order_status))
      .reduce((s, o) => s + Number(o.subtotal || 0), 0);
    const totalShipping = filtered
      .filter(o => !['Dibatalkan', 'Gagal'].includes(o.order_status))
      .reduce((s, o) => s + Number(o.shipping_cost || 0), 0);
    const totalDiscount = filtered
      .filter(o => !['Dibatalkan', 'Gagal'].includes(o.order_status))
      .reduce((s, o) => s + Number(o.discount_amount || 0), 0);
    const netTotal = filtered
      .filter(o => !['Dibatalkan', 'Gagal'].includes(o.order_status))
      .reduce((s, o) => s + Number(o.total_amount || 0), 0);

    document.getElementById('rep-sum-count').textContent = filtered.length;
    document.getElementById('rep-sum-gross').textContent = HerbalUtils.formatRupiah(grossSales);
    document.getElementById('rep-sum-shipping').textContent = HerbalUtils.formatRupiah(totalShipping);
    document.getElementById('rep-sum-discount').textContent = HerbalUtils.formatRupiah(totalDiscount);
    document.getElementById('rep-sum-net').textContent = HerbalUtils.formatRupiah(netTotal);

    const tbody = document.getElementById('admin-reports-tbody');
    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-gray-400 text-xs">Tidak ada data transaksi pada periode ini.</td></tr>`;
    } else {
      tbody.innerHTML = filtered.map(o => `
        <tr class="border-b border-gray-200 text-xs">
          <td class="py-2.5 px-3 font-bold">${HerbalUtils.escapeHTML(o.order_number)}</td>
          <td class="py-2.5 px-3">${HerbalUtils.formatDate(o.created_at, false)}</td>
          <td class="py-2.5 px-3">${HerbalUtils.escapeHTML(o.customer_name)}</td>
          <td class="py-2.5 px-3">${HerbalUtils.escapeHTML(o.payment_method)}</td>
          <td class="py-2.5 px-3">${HerbalUtils.escapeHTML(o.order_status)}</td>
          <td class="py-2.5 px-3 text-right">${HerbalUtils.formatRupiah(o.shipping_cost)}</td>
          <td class="py-2.5 px-3 text-right font-bold">${HerbalUtils.formatRupiah(o.total_amount)}</td>
        </tr>
      `).join('');
    }
  }

  function exportSalesReportCSV() {
    const headers = ['No Pesanan', 'Tanggal', 'Pelanggan', 'Metode Bayar', 'Status Bayar', 'Status Pesanan', 'Subtotal', 'Ongkir', 'Diskon', 'Total'];
    const rows = lastFilteredReportOrders.map(o => [
      o.order_number,
      HerbalUtils.formatDate(o.created_at, false),
      o.customer_name,
      o.payment_method,
      o.payment_status,
      o.order_status,
      o.subtotal,
      o.shipping_cost,
      o.discount_amount || 0,
      o.total_amount
    ]);
    HerbalUtils.exportToCSV(`Laporan_Penjualan_Herbal_Nusantara_${HerbalUtils.toISODateOnly(new Date().toISOString())}.csv`, headers, rows);
  }

  // ==========================================================================
  // 9. LOG AKTIVITAS & PENGATURAN TOKO
  // ==========================================================================
  function renderActivityLogs() {
    const logs = HerbalDB.getTable(HerbalDB.TABLES.ACTIVITY_LOGS);
    const tbody = document.getElementById('admin-logs-tbody');
    if (logs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" class="py-8 text-center text-gray-400 text-xs">Belum ada log aktivitas.</td></tr>`;
      return;
    }
    tbody.innerHTML = logs.map(l => `
      <tr class="border-b border-gray-100 text-xs">
        <td class="py-2.5 px-4 text-gray-500">${HerbalUtils.formatDate(l.created_at)}</td>
        <td class="py-2.5 px-4 font-bold text-gray-800">${HerbalUtils.escapeHTML(l.user_name)}</td>
        <td class="py-2.5 px-4"><span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[11px]">${HerbalUtils.escapeHTML(l.action)}</span></td>
        <td class="py-2.5 px-4 text-gray-700">${HerbalUtils.escapeHTML(l.detail)}</td>
      </tr>
    `).join('');
  }

  function renderSettings() {
    const settings = HerbalDB.getSettings();
    if (!settings) return;
    document.getElementById('set-store-name').value = settings.store_name || '';
    document.getElementById('set-tagline').value = settings.tagline || '';
    document.getElementById('set-email').value = settings.email || '';
    document.getElementById('set-phone').value = settings.phone || '';
    document.getElementById('set-whatsapp').value = settings.whatsapp || '';
    document.getElementById('set-address').value = settings.address || '';
    document.getElementById('set-hours').value = settings.operational_hours || '';
  }

  function saveStoreSettings(e) {
    e.preventDefault();
    const updated = {
      store_name: document.getElementById('set-store-name').value.trim(),
      tagline: document.getElementById('set-tagline').value.trim(),
      email: document.getElementById('set-email').value.trim(),
      phone: document.getElementById('set-phone').value.trim(),
      whatsapp: document.getElementById('set-whatsapp').value.trim(),
      address: document.getElementById('set-address').value.trim(),
      operational_hours: document.getElementById('set-hours').value.trim()
    };
    HerbalDB.saveSettings(updated);
    HerbalDB.logActivity(currentAdmin.id, currentAdmin.name, 'PENGATURAN_TOKO', 'Memperbarui profil & kontak toko.');
    HerbalUtils.showToast('Pengaturan toko berhasil disimpan.', 'success');
  }

  async function resetDemoData() {
    if (!confirm('PERINGATAN: Seluruh transaksi, produk tambahan, dan perubahan akan dikembalikan ke data awal Toko Herbal Nusantara. Lanjutkan?')) return;
    await HerbalDB.resetDatabase();
    HerbalUtils.showToast('Database dikembalikan ke pengaturan awal.', 'success');
    switchSection('dashboard');
  }

  return {
    init,
    switchSection,
    renderProducts,
    openProductModal,
    addVariantRow,
    updateVariantField,
    removeVariantRow,
    handleProductImageChange,
    saveProductForm,
    deleteProduct,
    addCategory,
    deleteCategory,
    addBrand,
    deleteBrand,
    submitStockAdjustment,
    renderOrders,
    openOrderDetail,
    updateOrderStatus,
    toggleCustomerStatus,
    addCoupon,
    deleteCoupon,
    addCourier,
    deleteCourier,
    renderReports,
    exportSalesReportCSV,
    saveStoreSettings,
    resetDemoData
  };
})();