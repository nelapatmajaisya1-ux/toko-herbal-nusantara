/**
 * ============================================================================
 * TOKO HERBAL NUSANTARA — CUSTOMER STOREFRONT & CHECKOUT CONTROLLER
 * ============================================================================
 */

const HerbalStore = (() => {
  let currentUser = null;
  let activeView = 'home';
  let selectedProduct = null;
  let selectedVariantId = null;
  let appliedCoupon = null;
  let isCheckingOut = false;

  /**
   * Inisialisasi Storefront Pelanggan
   */
  async function init() {
    await HerbalDB.init();
    currentUser = HerbalAuth.getSession();

    renderHeaderAuth();
    renderStoreFooterInfo();
    updateBadges();
    populateFilterDropdowns();
    renderHome();
    renderCatalog();
  }

  function getActiveUserId() {
    return currentUser ? currentUser.id : 'GUEST';
  }

  /**
   * Perbarui tampilan tombol akun di Navbar
   */
  function renderHeaderAuth() {
    const slot = document.getElementById('header-auth-slot');
    if (!slot) return;

    if (!currentUser) {
      slot.innerHTML = `
        <a href="login.html" class="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition">
          Masuk / Daftar
        </a>
      `;
      return;
    }

    if (currentUser.role === 'admin') {
      slot.innerHTML = `
        <div class="flex items-center gap-2">
          <a href="admin.html" class="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs transition">
            Dashboard Admin
          </a>
          <button type="button" onclick="HerbalAuth.logout('index.html')" class="px-3 py-2 rounded-xl border border-gray-300 hover:bg-gray-100 text-xs font-semibold">
            Keluar
          </button>
        </div>
      `;
      return;
    }

    slot.innerHTML = `
      <div class="flex items-center gap-2">
        <button type="button" onclick="HerbalStore.switchView('orders')" class="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-bold text-xs transition">
          📦 Pesanan Saya
        </button>
        <button type="button" onclick="HerbalStore.switchView('profile')" class="px-3 py-2 rounded-xl border border-emerald-200 hover:bg-emerald-50 text-emerald-950 font-bold text-xs transition">
          👤 ${HerbalUtils.escapeHTML(currentUser.name.split(' ')[0])}
        </button>
        <button type="button" onclick="HerbalAuth.logout('index.html')" class="px-2.5 py-2 rounded-xl text-red-600 hover:bg-red-50 text-xs font-semibold" title="Keluar">
          Keluar
        </button>
      </div>
    `;
  }

  /**
   * Navigasi antar tampilan halaman Pelanggan (SPA)
   */
  function switchView(viewName) {
    if (['orders', 'profile', 'checkout'].includes(viewName) && !currentUser) {
      HerbalUtils.showToast('Silakan masuk atau daftar akun terlebih dahulu.', 'warning');
      setTimeout(() => {
        window.location.href = 'login.html';
      }, 600);
      return;
    }

    activeView = viewName;
    document.querySelectorAll('[data-store-view]').forEach(el => {
      el.classList.toggle('hidden', el.getAttribute('data-store-view') !== viewName);
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (viewName === 'home') {
      renderHome();
      renderCatalog();
    } else if (viewName === 'catalog') {
      renderCatalog();
    } else if (viewName === 'wishlist') {
      renderWishlist();
    } else if (viewName === 'checkout') {
      renderCheckout();
    } else if (viewName === 'orders') {
      renderMyOrders();
    } else if (viewName === 'profile') {
      renderProfile();
    }
  }

  /**
   * Update angka badge keranjang dan wishlist
   */
  function updateBadges() {
    const uid = getActiveUserId();
    const carts = HerbalDB.getTable(HerbalDB.TABLES.CARTS).filter(c => c.user_id === uid);
    const totalQty = carts.reduce((sum, item) => sum + Number(item.qty || 0), 0);

    const cartBadge = document.getElementById('nav-cart-badge');
    if (cartBadge) {
      cartBadge.textContent = totalQty;
      cartBadge.classList.toggle('hidden', totalQty === 0);
    }

    const wishBadge = document.getElementById('nav-wish-badge');
    if (wishBadge) {
      const wishes = currentUser
        ? HerbalDB.getTable(HerbalDB.TABLES.WISHLISTS).filter(w => w.user_id === currentUser.id)
        : [];
      wishBadge.textContent = wishes.length;
      wishBadge.classList.toggle('hidden', wishes.length === 0);
    }
  }

  // ==========================================================================
  // 1. BERANDA & KATALOG PRODUK HERBAL
  // ==========================================================================
  function renderHome() {
    const banners = HerbalDB.getTable(HerbalDB.TABLES.BANNERS).filter(b => b.active);
    const banner = banners[0];
    if (banner) {
      const bBadge = document.getElementById('hero-badge');
      const bTitle = document.getElementById('hero-title');
      const bSub = document.getElementById('hero-subtitle');
      if (bBadge) bBadge.textContent = banner.badge;
      if (bTitle) bTitle.textContent = banner.title;
      if (bSub) bSub.textContent = banner.subtitle;
    }

    const categories = HerbalDB.getTable(HerbalDB.TABLES.CATEGORIES);
    const catContainer = document.getElementById('home-categories-grid');
    if (catContainer) {
      const icons = ['🌿', '🍯', '🧴', '🍵', '💊', '🌱'];
      catContainer.innerHTML = categories.map((c, idx) => `
        <button type="button" onclick="HerbalStore.filterByCategory('${c.id}')"
          class="bg-white hover:bg-emerald-50 border border-emerald-100 rounded-2xl p-4 text-left shadow-xs hover:shadow-md transition group">
          <div class="w-10 h-10 rounded-xl bg-emerald-100/80 text-xl flex items-center justify-center mb-2.5 group-hover:scale-105 transition">
            ${icons[idx % icons.length]}
          </div>
          <div class="font-bold text-sm text-emerald-950">${HerbalUtils.escapeHTML(c.name)}</div>
          <div class="text-xs text-gray-500 line-clamp-1 mt-0.5">${HerbalUtils.escapeHTML(c.description || '')}</div>
        </button>
      `).join('');
    }
  }

  function populateFilterDropdowns() {
    const categories = HerbalDB.getTable(HerbalDB.TABLES.CATEGORIES);
    const brands = HerbalDB.getTable(HerbalDB.TABLES.BRANDS);

    const catSelect = document.getElementById('filter-category');
    if (catSelect) {
      catSelect.innerHTML = `<option value="ALL">Semua Kategori</option>` +
        categories.map(c => `<option value="${c.id}">${HerbalUtils.escapeHTML(c.name)}</option>`).join('');
    }

    const brandSelect = document.getElementById('filter-brand');
    if (brandSelect) {
      brandSelect.innerHTML = `<option value="ALL">Semua Produsen</option>` +
        brands.map(b => `<option value="${b.id}">${HerbalUtils.escapeHTML(b.name)}</option>`).join('');
    }
  }

  function filterByCategory(categoryId) {
    const catSelect = document.getElementById('filter-category');
    if (catSelect) catSelect.value = categoryId;
    renderCatalog();
    document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
  }

  function renderCatalog() {
    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS).filter(p => p.status === 'active');
    const categories = HerbalDB.getTable(HerbalDB.TABLES.CATEGORIES);
    const brands = HerbalDB.getTable(HerbalDB.TABLES.BRANDS);
    const reviews = HerbalDB.getTable(HerbalDB.TABLES.REVIEWS);
    const wishes = currentUser
      ? HerbalDB.getTable(HerbalDB.TABLES.WISHLISTS).filter(w => w.user_id === currentUser.id).map(w => w.product_id)
      : [];

    const search = (document.getElementById('filter-search')?.value || '').toLowerCase().trim();
    const catId = document.getElementById('filter-category')?.value || 'ALL';
    const brandId = document.getElementById('filter-brand')?.value || 'ALL';
    const stockFilter = document.getElementById('filter-stock')?.value || 'ALL';
    const sortBy = document.getElementById('filter-sort')?.value || 'featured';

    let filtered = products.filter(p => {
      if (search && !p.name.toLowerCase().includes(search) && !(p.short_desc || '').toLowerCase().includes(search)) {
        return false;
      }
      if (catId !== 'ALL' && p.category_id !== catId) return false;
      if (brandId !== 'ALL' && p.brand_id !== brandId) return false;

      const totalStock = (p.variants || []).reduce((s, v) => s + Number(v.stock || 0), 0);
      if (stockFilter === 'IN_STOCK' && totalStock <= 0) return false;
      if (stockFilter === 'DISCOUNT' && !(Number(p.discount_price) > 0 && Number(p.discount_price) < Number(p.price))) return false;
      return true;
    });

    const getEffectivePrice = (p) => (Number(p.discount_price) > 0 && Number(p.discount_price) < Number(p.price))
      ? Number(p.discount_price)
      : Number(p.price);

    if (sortBy === 'price_asc') {
      filtered.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
    } else if (sortBy === 'price_desc') {
      filtered.sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
    } else if (sortBy === 'bestseller') {
      filtered.sort((a, b) => Number(b.sold_count || 0) - Number(a.sold_count || 0));
    } else {
      filtered.sort((a, b) => (b.is_featured ? 1 : 0) - (a.is_featured ? 1 : 0));
    }

    const countEl = document.getElementById('catalog-result-count');
    if (countEl) countEl.textContent = `Menampilkan ${filtered.length} produk herbal pilihan`;

    const grid = document.getElementById('catalog-grid');
    if (!grid) return;

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="col-span-full bg-white rounded-3xl border border-gray-200 p-12 text-center space-y-3">
          <div class="text-4xl">🍃</div>
          <h3 class="font-extrabold text-gray-800">Produk Herbal Tidak Ditemukan</h3>
          <p class="text-xs text-gray-500 max-w-md mx-auto">Coba ubah kata kunci pencarian atau reset filter kategori dan produsen.</p>
          <button type="button" onclick="HerbalStore.resetCatalogFilters()" class="px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold">
            Reset Semua Filter
          </button>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered.map(p => {
      const cat = categories.find(c => c.id === p.category_id)?.name || 'Herbal';
      const brd = brands.find(b => b.id === p.brand_id)?.name || 'Nusantara';
      const totalStock = (p.variants || []).reduce((s, v) => s + Number(v.stock || 0), 0);
      const hasDiscount = Number(p.discount_price) > 0 && Number(p.discount_price) < Number(p.price);
      const discountPct = hasDiscount ? Math.round(((p.price - p.discount_price) / p.price) * 100) : 0;

      const prodReviews = reviews.filter(r => r.product_id === p.id);
      const avgRating = prodReviews.length > 0
        ? (prodReviews.reduce((s, r) => s + Number(r.rating), 0) / prodReviews.length).toFixed(1)
        : '5.0';

      const isWished = wishes.includes(p.id);

      return `
        <article class="bg-white rounded-2xl border border-emerald-100/80 shadow-xs hover:shadow-lg transition overflow-hidden flex flex-col group">
          <div class="relative aspect-[4/3] bg-emerald-50 overflow-hidden cursor-pointer" onclick="HerbalStore.openProductDetail('${p.id}')">
            <img src="${p.image}" alt="${HerbalUtils.escapeHTML(p.name)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
            <div class="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
              ${totalStock <= 0
                ? `<span class="px-2.5 py-1 rounded-lg bg-gray-900/85 text-white text-[10px] font-bold">Stok Habis</span>`
                : hasDiscount
                  ? `<span class="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[10px] font-extrabold">Hemat ${discountPct}%</span>`
                  : ''
              }
              ${p.is_featured ? `<span class="px-2.5 py-1 rounded-lg bg-emerald-800/90 text-emerald-100 text-[10px] font-bold">Unggulan</span>` : ''}
            </div>
            <button type="button" onclick="event.stopPropagation(); HerbalStore.toggleWishlist('${p.id}')"
              class="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow text-sm transition"
              title="Simpan ke Wishlist">
              ${isWished ? '❤️' : '🤍'}
            </button>
          </div>

          <div class="p-4 flex-1 flex flex-col justify-between space-y-3">
            <div>
              <div class="flex items-center justify-between text-[11px] text-gray-500 mb-1">
                <span class="font-semibold text-emerald-700">${HerbalUtils.escapeHTML(cat)}</span>
                <span>⭐ ${avgRating} (${prodReviews.length})</span>
              </div>
              <h3 onclick="HerbalStore.openProductDetail('${p.id}')" class="font-extrabold text-gray-900 text-sm leading-snug line-clamp-2 cursor-pointer hover:text-emerald-800">
                ${HerbalUtils.escapeHTML(p.name)}
              </h3>
              <p class="text-xs text-gray-500 line-clamp-2 mt-1">${HerbalUtils.escapeHTML(p.short_desc || '')}</p>
            </div>

            <div class="pt-2 border-t border-gray-100 space-y-2.5">
              <div class="flex items-baseline justify-between">
                <div>
                  ${hasDiscount
                    ? `<div class="text-base font-extrabold text-emerald-800">${HerbalUtils.formatRupiah(p.discount_price)}</div>
                       <div class="text-[11px] line-through text-gray-400">${HerbalUtils.formatRupiah(p.price)}</div>`
                    : `<div class="text-base font-extrabold text-gray-900">${HerbalUtils.formatRupiah(p.price)}</div>`
                  }
                </div>
                <span class="text-[11px] text-gray-500">${p.sold_count || 0} terjual</span>
              </div>

              <div class="flex gap-2">
                <button type="button" onclick="HerbalStore.openProductDetail('${p.id}')"
                  class="flex-1 py-2 px-3 rounded-xl border border-emerald-700 text-emerald-800 hover:bg-emerald-50 font-bold text-xs transition">
                  Detail
                </button>
                <button type="button" ${totalStock <= 0 ? 'disabled' : ''} onclick="HerbalStore.quickAddToCart('${p.id}')"
                  class="flex-1 py-2 px-3 rounded-xl font-bold text-xs transition ${
                    totalStock <= 0
                      ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                      : 'bg-emerald-800 hover:bg-emerald-700 text-white shadow-xs'
                  }">
                  + Keranjang
                </button>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function resetCatalogFilters() {
    if (document.getElementById('filter-search')) document.getElementById('filter-search').value = '';
    if (document.getElementById('filter-category')) document.getElementById('filter-category').value = 'ALL';
    if (document.getElementById('filter-brand')) document.getElementById('filter-brand').value = 'ALL';
    if (document.getElementById('filter-stock')) document.getElementById('filter-stock').value = 'ALL';
    if (document.getElementById('filter-sort')) document.getElementById('filter-sort').value = 'featured';
    renderCatalog();
  }

  // ==========================================================================
  // 2. MODAL DETAIL PRODUK, PILIH VARIAN & ULASAN
  // ==========================================================================
  function openProductDetail(productId) {
    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
    const categories = HerbalDB.getTable(HerbalDB.TABLES.CATEGORIES);
    const brands = HerbalDB.getTable(HerbalDB.TABLES.BRANDS);
    const reviews = HerbalDB.getTable(HerbalDB.TABLES.REVIEWS).filter(r => r.product_id === productId);

    const p = products.find(item => item.id === productId);
    if (!p) return;

    selectedProduct = p;
    const availableVariant = (p.variants || []).find(v => Number(v.stock) > 0) || (p.variants || [])[0];
    selectedVariantId = availableVariant ? availableVariant.id : null;

    const cat = categories.find(c => c.id === p.category_id)?.name || '-';
    const brd = brands.find(b => b.id === p.brand_id)?.name || '-';

    const body = document.getElementById('product-detail-modal-body');
    body.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div class="md:col-span-5">
          <img src="${p.image}" alt="${HerbalUtils.escapeHTML(p.name)}" class="w-full rounded-2xl border border-gray-200 object-cover aspect-[4/3]" />
          <div class="mt-3 flex items-center justify-between text-xs text-gray-500 bg-emerald-50/70 p-3 rounded-xl">
            <span>SKU: <strong>${HerbalUtils.escapeHTML(p.sku)}</strong></span>
            <span>Berat: <strong>${p.weight_gram} gram</strong></span>
          </div>
        </div>

        <div class="md:col-span-7 space-y-4">
          <div>
            <div class="text-xs font-bold text-emerald-700">${HerbalUtils.escapeHTML(cat)} • Produsen: ${HerbalUtils.escapeHTML(brd)}</div>
            <h2 class="text-xl font-extrabold text-gray-900 mt-1">${HerbalUtils.escapeHTML(p.name)}</h2>
          </div>

          <div id="detail-price-box" class="bg-amber-50/70 border border-amber-200/70 p-3.5 rounded-2xl"></div>

          <div>
            <label class="block text-xs font-bold text-gray-700 uppercase mb-2">Pilih Kemasan / Varian:</label>
            <div id="detail-variants-list" class="flex flex-wrap gap-2"></div>
          </div>

          <div class="flex items-center gap-3 pt-1">
            <div class="flex items-center border border-gray-300 rounded-xl overflow-hidden">
              <button type="button" onclick="HerbalStore.stepDetailQty(-1)" class="px-3 py-2 bg-gray-50 hover:bg-gray-100 font-bold text-sm">-</button>
              <input type="number" id="detail-qty-input" value="1" min="1" class="w-12 text-center text-sm font-bold outline-none" />
              <button type="button" onclick="HerbalStore.stepDetailQty(1)" class="px-3 py-2 bg-gray-50 hover:bg-gray-100 font-bold text-sm">+</button>
            </div>
            <button type="button" id="detail-add-cart-btn" onclick="HerbalStore.addSelectedVariantToCart()"
              class="flex-1 py-2.5 px-5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-sm shadow transition">
              + Masukkan Keranjang
            </button>
          </div>

          <div class="pt-3 border-t text-xs text-gray-600 space-y-1.5 leading-relaxed">
            <div class="font-bold text-gray-800 uppercase">Khasiat & Komposisi Produk:</div>
            <p>${HerbalUtils.escapeHTML(p.description)}</p>
          </div>
        </div>
      </div>

      <!-- Ulasan Pembeli -->
      <div class="mt-6 pt-5 border-t space-y-3">
        <h3 class="font-extrabold text-sm text-gray-900">Ulasan Pelanggan (${reviews.length})</h3>
        ${reviews.length === 0
          ? `<p class="text-xs text-gray-400">Belum ada ulasan untuk produk herbal ini.</p>`
          : `<div class="space-y-2.5 max-h-48 overflow-y-auto pr-1">
              ${reviews.map(r => `
                <div class="p-3 rounded-xl bg-gray-50 border border-gray-100 text-xs">
                  <div class="flex justify-between items-center font-bold text-gray-800">
                    <span>${HerbalUtils.escapeHTML(r.user_name)} <span class="text-amber-500 ml-1">${'★'.repeat(r.rating)}</span></span>
                    <span class="text-[11px] font-normal text-gray-400">${HerbalUtils.formatDate(r.created_at, false)}</span>
                  </div>
                  <p class="text-gray-600 mt-1">${HerbalUtils.escapeHTML(r.comment)}</p>
                </div>
              `).join('')}
            </div>`
        }
      </div>
    `;

    updateDetailVariantUI();
    document.getElementById('modal-product-detail').classList.remove('hidden');
  }

  function selectDetailVariant(variantId) {
    selectedVariantId = variantId;
    document.getElementById('detail-qty-input').value = 1;
    updateDetailVariantUI();
  }

  function updateDetailVariantUI() {
    if (!selectedProduct) return;
    const variants = selectedProduct.variants || [];
    const activeVar = variants.find(v => v.id === selectedVariantId) || variants[0];

    const listEl = document.getElementById('detail-variants-list');
    listEl.innerHTML = variants.map(v => {
      const isSelected = v.id === activeVar.id;
      const out = Number(v.stock) <= 0;
      return `
        <button type="button" onclick="HerbalStore.selectDetailVariant('${v.id}')"
          class="px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
            isSelected
              ? 'border-emerald-700 bg-emerald-800 text-white'
              : out
                ? 'border-gray-200 bg-gray-100 text-gray-400'
                : 'border-gray-300 bg-white hover:border-emerald-600 text-gray-800'
          }">
          ${HerbalUtils.escapeHTML(v.size)} • ${HerbalUtils.escapeHTML(v.flavor)} (${out ? 'Habis' : 'Stok ' + v.stock})
        </button>
      `;
    }).join('');

    const priceBox = document.getElementById('detail-price-box');
    priceBox.innerHTML = `
      <div class="flex items-center justify-between">
        <div>
          <div class="text-xs text-gray-500">Harga Varian Terpilih</div>
          <div class="text-2xl font-extrabold text-emerald-900">${HerbalUtils.formatRupiah(activeVar.price)}</div>
        </div>
        <div class="text-right text-xs">
          <span class="px-2.5 py-1 rounded-full font-bold ${Number(activeVar.stock) > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}">
            ${Number(activeVar.stock) > 0 ? `Tersedia: ${activeVar.stock} unit` : 'Stok Habis'}
          </span>
        </div>
      </div>
    `;

    const addBtn = document.getElementById('detail-add-cart-btn');
    if (Number(activeVar.stock) <= 0) {
      addBtn.disabled = true;
      addBtn.className = 'flex-1 py-2.5 px-5 rounded-xl bg-gray-300 text-gray-500 font-bold text-sm cursor-not-allowed';
      addBtn.textContent = 'Stok Varian Habis';
    } else {
      addBtn.disabled = false;
      addBtn.className = 'flex-1 py-2.5 px-5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-sm shadow transition';
      addBtn.textContent = '+ Masukkan Keranjang';
    }
  }

  function stepDetailQty(delta) {
    if (!selectedProduct) return;
    const activeVar = (selectedProduct.variants || []).find(v => v.id === selectedVariantId);
    const maxStock = activeVar ? Number(activeVar.stock) : 1;
    const input = document.getElementById('detail-qty-input');
    let next = (Number(input.value) || 1) + delta;
    if (next < 1) next = 1;
    if (maxStock > 0 && next > maxStock) {
      next = maxStock;
      HerbalUtils.showToast(`Maksimal stok tersedia ${maxStock} unit.`, 'warning', 2000);
    }
    input.value = next;
  }

  function addSelectedVariantToCart() {
    if (!selectedProduct || !selectedVariantId) return;
    const qty = Number(document.getElementById('detail-qty-input').value) || 1;
    addToCart(selectedProduct.id, selectedVariantId, qty);
    document.getElementById('modal-product-detail').classList.add('hidden');
  }

  function quickAddToCart(productId) {
    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
    const p = products.find(item => item.id === productId);
    if (!p) return;
    const firstAvailable = (p.variants || []).find(v => Number(v.stock) > 0);
    if (!firstAvailable) {
      HerbalUtils.showToast('Maaf, stok produk ini sedang habis.', 'error');
      return;
    }
    addToCart(p.id, firstAvailable.id, 1);
  }

  // ==========================================================================
  // 3. KERANJANG BELANJA & WISHLIST
  // ==========================================================================
  function addToCart(productId, variantId, qty = 1) {
    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
    const p = products.find(item => item.id === productId);
    if (!p) return;
    const v = (p.variants || []).find(vr => vr.id === variantId);
    if (!v || Number(v.stock) <= 0) {
      HerbalUtils.showToast('Stok varian tidak tersedia.', 'error');
      return;
    }

    const uid = getActiveUserId();
    const carts = HerbalDB.getTable(HerbalDB.TABLES.CARTS);
    const existingIdx = carts.findIndex(c => c.user_id === uid && c.product_id === productId && c.variant_id === variantId);

    if (existingIdx !== -1) {
      const nextQty = Number(carts[existingIdx].qty) + Number(qty);
      if (nextQty > Number(v.stock)) {
        HerbalUtils.showToast(`Stok tidak mencukupi. Maksimal ${v.stock} unit di keranjang.`, 'warning');
        return;
      }
      carts[existingIdx].qty = nextQty;
    } else {
      if (qty > Number(v.stock)) {
        HerbalUtils.showToast(`Stok tersedia hanya ${v.stock} unit.`, 'warning');
        return;
      }
      carts.push({
        id: HerbalUtils.generateId('CRT'),
        user_id: uid,
        product_id: productId,
        variant_id: variantId,
        qty: Number(qty)
      });
    }

    HerbalDB.saveTable(HerbalDB.TABLES.CARTS, carts);
    updateBadges();
    HerbalUtils.showToast(`${p.name} (${v.size}) ditambahkan ke keranjang.`, 'success', 2500);
  }

  function openCartDrawer() {
    renderCartDrawer();
    document.getElementById('cart-drawer').classList.remove('hidden');
  }

  function closeCartDrawer() {
    document.getElementById('cart-drawer').classList.add('hidden');
  }

  function renderCartDrawer() {
    const uid = getActiveUserId();
    const carts = HerbalDB.getTable(HerbalDB.TABLES.CARTS).filter(c => c.user_id === uid);
    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);

    const listEl = document.getElementById('cart-items-container');
    const subtotalEl = document.getElementById('cart-drawer-subtotal');
    const checkoutBtn = document.getElementById('cart-checkout-btn');

    if (carts.length === 0) {
      listEl.innerHTML = `
        <div class="py-16 text-center space-y-3">
          <div class="text-4xl">🧺</div>
          <div class="font-bold text-gray-800 text-sm">Keranjang Belanja Kosong</div>
          <p class="text-xs text-gray-500">Pilih jamu, madu hutan, atau rempah Nusantara favorit Anda.</p>
        </div>
      `;
      subtotalEl.textContent = 'Rp 0';
      checkoutBtn.disabled = true;
      return;
    }

    let subtotal = 0;
    listEl.innerHTML = carts.map(item => {
      const p = products.find(pr => pr.id === item.product_id);
      const v = p ? (p.variants || []).find(vr => vr.id === item.variant_id) : null;
      if (!p || !v) return '';

      const lineTotal = Number(v.price) * Number(item.qty);
      subtotal += lineTotal;

      return `
        <div class="flex gap-3 p-3 bg-gray-50 rounded-2xl border border-gray-200/80">
          <img src="${p.image}" alt="${HerbalUtils.escapeHTML(p.name)}" class="w-16 h-16 rounded-xl object-cover border bg-white shrink-0" />
          <div class="flex-1 min-w-0">
            <div class="font-bold text-xs text-gray-900 line-clamp-1">${HerbalUtils.escapeHTML(p.name)}</div>
            <div class="text-[11px] text-gray-500">${HerbalUtils.escapeHTML(v.size)} • ${HerbalUtils.escapeHTML(v.flavor)}</div>
            <div class="font-extrabold text-xs text-emerald-800 mt-1">${HerbalUtils.formatRupiah(v.price)}</div>
            <div class="flex items-center justify-between mt-2">
              <div class="inline-flex items-center border rounded-lg bg-white">
                <button type="button" onclick="HerbalStore.updateCartQty('${item.id}', -1)" class="px-2 py-0.5 text-xs font-bold hover:bg-gray-100">-</button>
                <span class="px-2.5 text-xs font-bold">${item.qty}</span>
                <button type="button" onclick="HerbalStore.updateCartQty('${item.id}', 1)" class="px-2 py-0.5 text-xs font-bold hover:bg-gray-100">+</button>
              </div>
              <button type="button" onclick="HerbalStore.removeCartItem('${item.id}')" class="text-[11px] text-red-600 font-semibold hover:underline">Hapus</button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    subtotalEl.textContent = HerbalUtils.formatRupiah(subtotal);
    checkoutBtn.disabled = false;
  }

  function updateCartQty(cartId, delta) {
    const carts = HerbalDB.getTable(HerbalDB.TABLES.CARTS);
    const idx = carts.findIndex(c => c.id === cartId);
    if (idx === -1) return;

    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
    const p = products.find(pr => pr.id === carts[idx].product_id);
    const v = p ? (p.variants || []).find(vr => vr.id === carts[idx].variant_id) : null;
    const maxStock = v ? Number(v.stock) : 0;

    const nextQty = Number(carts[idx].qty) + delta;
    if (nextQty <= 0) {
      carts.splice(idx, 1);
    } else if (nextQty > maxStock) {
      HerbalUtils.showToast(`Stok maksimal tersisa ${maxStock} unit.`, 'warning', 2000);
      return;
    } else {
      carts[idx].qty = nextQty;
    }

    HerbalDB.saveTable(HerbalDB.TABLES.CARTS, carts);
    updateBadges();
    renderCartDrawer();
  }

  function removeCartItem(cartId) {
    const carts = HerbalDB.getTable(HerbalDB.TABLES.CARTS).filter(c => c.id !== cartId);
    HerbalDB.saveTable(HerbalDB.TABLES.CARTS, carts);
    updateBadges();
    renderCartDrawer();
  }

  function toggleWishlist(productId) {
    if (!currentUser) {
      HerbalUtils.showToast('Masuk terlebih dahulu untuk menyimpan ke Wishlist.', 'info');
      return;
    }
    let wishes = HerbalDB.getTable(HerbalDB.TABLES.WISHLISTS);
    const exists = wishes.some(w => w.user_id === currentUser.id && w.product_id === productId);
    if (exists) {
      wishes = wishes.filter(w => !(w.user_id === currentUser.id && w.product_id === productId));
      HerbalUtils.showToast('Dihapus dari Wishlist.', 'info', 2000);
    } else {
      wishes.push({ id: HerbalUtils.generateId('WSH'), user_id: currentUser.id, product_id: productId });
      HerbalUtils.showToast('Ditambahkan ke Wishlist.', 'success', 2000);
    }
    HerbalDB.saveTable(HerbalDB.TABLES.WISHLISTS, wishes);
    updateBadges();
    renderCatalog();
    if (activeView === 'wishlist') renderWishlist();
  }

  function renderWishlist() {
    if (!currentUser) return;
    const wishes = HerbalDB.getTable(HerbalDB.TABLES.WISHLISTS).filter(w => w.user_id === currentUser.id);
    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
    const container = document.getElementById('wishlist-grid');

    if (wishes.length === 0) {
      container.innerHTML = `<div class="col-span-full bg-white p-10 rounded-2xl border text-center text-sm text-gray-500">Belum ada produk herbal di daftar Wishlist Anda.</div>`;
      return;
    }

    container.innerHTML = wishes.map(w => {
      const p = products.find(pr => pr.id === w.product_id);
      if (!p) return '';
      return `
        <div class="bg-white rounded-2xl border p-4 flex gap-4 items-center">
          <img src="${p.image}" alt="${HerbalUtils.escapeHTML(p.name)}" class="w-20 h-20 rounded-xl object-cover border" />
          <div class="flex-1">
            <div class="font-bold text-sm text-gray-900">${HerbalUtils.escapeHTML(p.name)}</div>
            <div class="text-xs font-extrabold text-emerald-800 mt-1">${HerbalUtils.formatRupiah(p.discount_price || p.price)}</div>
            <div class="flex gap-2 mt-2.5">
              <button type="button" onclick="HerbalStore.openProductDetail('${p.id}')" class="px-3 py-1 rounded-lg bg-emerald-800 text-white text-xs font-bold">Pilih Varian</button>
              <button type="button" onclick="HerbalStore.toggleWishlist('${p.id}')" class="px-3 py-1 rounded-lg border text-xs text-red-600 font-semibold">Hapus</button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  // ==========================================================================
  // 4. CHECKOUT & PEMBUATAN PESANAN (VALIDASI STOK KETAT)
  // ==========================================================================
  function proceedToCheckout() {
    closeCartDrawer();
    appliedCoupon = null;
    switchView('checkout');
  }

  function renderCheckout() {
    if (!currentUser) return;
    const users = HerbalDB.getTable(HerbalDB.TABLES.USERS);
    const freshUser = users.find(u => u.id === currentUser.id) || currentUser;
    currentUser = freshUser;

    const carts = HerbalDB.getTable(HerbalDB.TABLES.CARTS).filter(c => c.user_id === currentUser.id);
    if (carts.length === 0) {
      switchView('home');
      return;
    }

    // Render pilihan alamat
    const addrSelect = document.getElementById('chk-address-select');
    const addresses = currentUser.addresses || [];
    if (addresses.length === 0) {
      addrSelect.innerHTML = `<option value="">-- Belum ada alamat tersimpan (Isi form alamat di bawah) --</option>`;
      document.getElementById('chk-new-address-box').classList.remove('hidden');
    } else {
      addrSelect.innerHTML = addresses.map(a =>
        `<option value="${a.id}">${HerbalUtils.escapeHTML(a.label)} — ${HerbalUtils.escapeHTML(a.recipient)} (${HerbalUtils.escapeHTML(a.city)})</option>`
      ).join('') + `<option value="NEW">+ Gunakan Alamat Baru</option>`;
      document.getElementById('chk-new-address-box').classList.add('hidden');
    }

    // Render kurir
    const couriers = HerbalDB.getTable(HerbalDB.TABLES.SHIPPING_METHODS).filter(s => s.active);
    document.getElementById('chk-courier-select').innerHTML = couriers.map(s =>
      `<option value="${s.id}" data-cost="${s.cost_per_kg}">${HerbalUtils.escapeHTML(s.courier)} - ${HerbalUtils.escapeHTML(s.service)} (${HerbalUtils.formatRupiah(s.cost_per_kg)}/kg)</option>`
    ).join('');

    // Render metode pembayaran
    const payments = HerbalDB.getTable(HerbalDB.TABLES.PAYMENT_METHODS).filter(pm => pm.active);
    document.getElementById('chk-payment-select').innerHTML = payments.map(pm =>
      `<option value="${pm.id}">${HerbalUtils.escapeHTML(pm.name)} ${pm.account_number !== '-' ? '(' + pm.account_number + ')' : ''}</option>`
    ).join('');

    recalculateCheckoutSummary();
  }

  function handleAddressSelectChange(val) {
    const box = document.getElementById('chk-new-address-box');
    box.classList.toggle('hidden', val !== 'NEW' && val !== '');
  }

  function applyCouponCode() {
    const code = (document.getElementById('chk-coupon-input')?.value || '').trim().toUpperCase();
    if (!code) {
      HerbalUtils.showToast('Masukkan kode kupon terlebih dahulu.', 'warning');
      return;
    }

    const coupons = HerbalDB.getTable(HerbalDB.TABLES.COUPONS).filter(c => c.active);
    const found = coupons.find(c => c.code.toUpperCase() === code);
    if (!found) {
      appliedCoupon = null;
      HerbalUtils.showToast('Kode kupon tidak valid atau sudah kedaluwarsa.', 'error');
      recalculateCheckoutSummary();
      return;
    }

    appliedCoupon = found;
    HerbalUtils.showToast(`Kupon ${found.code} berhasil diterapkan!`, 'success');
    recalculateCheckoutSummary();
  }

  function recalculateCheckoutSummary() {
    const carts = HerbalDB.getTable(HerbalDB.TABLES.CARTS).filter(c => c.user_id === currentUser.id);
    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
    const couriers = HerbalDB.getTable(HerbalDB.TABLES.SHIPPING_METHODS);

    let subtotal = 0;
    let totalWeightGram = 0;
    const itemRows = [];

    carts.forEach(item => {
      const p = products.find(pr => pr.id === item.product_id);
      const v = p ? (p.variants || []).find(vr => vr.id === item.variant_id) : null;
      if (!p || !v) return;
      const lineTotal = Number(v.price) * Number(item.qty);
      subtotal += lineTotal;
      totalWeightGram += Number(p.weight_gram || 250) * Number(item.qty);
      itemRows.push(`
        <div class="flex justify-between text-xs py-1.5 border-b border-gray-100">
          <span>${HerbalUtils.escapeHTML(p.name)} (${HerbalUtils.escapeHTML(v.size)}) x${item.qty}</span>
          <span class="font-bold">${HerbalUtils.formatRupiah(lineTotal)}</span>
        </div>
      `);
    });

    const weightKg = Math.max(1, Math.ceil(totalWeightGram / 1000));
    const selectedCourierId = document.getElementById('chk-courier-select')?.value;
    const courierObj = couriers.find(s => s.id === selectedCourierId) || couriers[0];
    const shippingCost = courierObj ? Number(courierObj.cost_per_kg) * weightKg : 0;

    let discountAmount = 0;
    if (appliedCoupon) {
      if (subtotal < Number(appliedCoupon.min_purchase)) {
        HerbalUtils.showToast(`Minimal belanja untuk kupon ${appliedCoupon.code} adalah ${HerbalUtils.formatRupiah(appliedCoupon.min_purchase)}.`, 'warning');
        appliedCoupon = null;
      } else if (appliedCoupon.type === 'percent') {
        discountAmount = Math.min(Math.round((subtotal * Number(appliedCoupon.value)) / 100), Number(appliedCoupon.max_discount || 9999999));
      } else {
        discountAmount = Number(appliedCoupon.value);
      }
    }

    const grandTotal = Math.max(0, subtotal + shippingCost - discountAmount);

    document.getElementById('chk-items-list').innerHTML = itemRows.join('');
    document.getElementById('chk-weight-label').textContent = `${totalWeightGram} gram (${weightKg} kg)`;
    document.getElementById('chk-subtotal').textContent = HerbalUtils.formatRupiah(subtotal);
    document.getElementById('chk-shipping').textContent = HerbalUtils.formatRupiah(shippingCost);
    document.getElementById('chk-discount').textContent = `-${HerbalUtils.formatRupiah(discountAmount)}`;
    document.getElementById('chk-grand-total').textContent = HerbalUtils.formatRupiah(grandTotal);

    return { subtotal, shippingCost, discountAmount, grandTotal, courierObj };
  }

  function submitCheckoutOrder(e) {
    e.preventDefault();
    if (isCheckingOut) return;
    isCheckingOut = true;

    try {
      const carts = HerbalDB.getTable(HerbalDB.TABLES.CARTS).filter(c => c.user_id === currentUser.id);
      if (carts.length === 0) {
        HerbalUtils.showToast('Keranjang belanja kosong.', 'error');
        return;
      }

      // 1. Validasi Alamat Pengiriman
      const addrChoice = document.getElementById('chk-address-select').value;
      let shippingAddress = null;

      if (addrChoice === 'NEW' || addrChoice === '') {
        const recipient = document.getElementById('chk-addr-recipient').value.trim();
        const phone = document.getElementById('chk-addr-phone').value.trim();
        const province = document.getElementById('chk-addr-province').value.trim();
        const city = document.getElementById('chk-addr-city').value.trim();
        const fullAddress = document.getElementById('chk-addr-full').value.trim();

        if (!recipient || !phone || !city || !fullAddress) {
          HerbalUtils.showToast('Lengkapi seluruh data alamat pengiriman.', 'error');
          return;
        }

        shippingAddress = {
          id: HerbalUtils.generateId('ADDR'),
          label: 'Alamat Pengiriman',
          recipient,
          phone,
          province: province || 'Indonesia',
          city,
          full_address: fullAddress
        };

        // Simpan ke buku alamat user
        const users = HerbalDB.getTable(HerbalDB.TABLES.USERS);
        const uIdx = users.findIndex(u => u.id === currentUser.id);
        if (uIdx !== -1) {
          users[uIdx].addresses = users[uIdx].addresses || [];
          users[uIdx].addresses.push(shippingAddress);
          HerbalDB.saveTable(HerbalDB.TABLES.USERS, users);
          currentUser = users[uIdx];
        }
      } else {
        shippingAddress = (currentUser.addresses || []).find(a => a.id === addrChoice);
      }

      if (!shippingAddress) {
        HerbalUtils.showToast('Alamat pengiriman tidak valid.', 'error');
        return;
      }

      // 2. Validasi Ulang Stok & Harga di Backend (Anti-Manipulasi)
      const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
      const orderItems = [];

      for (const item of carts) {
        const p = products.find(pr => pr.id === item.product_id);
        const v = p ? (p.variants || []).find(vr => vr.id === item.variant_id) : null;
        if (!p || !v || p.status !== 'active') {
          HerbalUtils.showToast(`Produk ${p ? p.name : ''} sudah tidak tersedia.`, 'error');
          return;
        }
        if (Number(v.stock) < Number(item.qty)) {
          HerbalUtils.showToast(`Stok ${p.name} (${v.size}) tersisa ${v.stock} unit. Sesuaikan keranjang Anda.`, 'error');
          return;
        }
        orderItems.push({
          product_id: p.id,
          product_name: p.name,
          variant_id: v.id,
          variant_label: `${v.size} - ${v.flavor}`,
          price: Number(v.price),
          qty: Number(item.qty)
        });
      }

      // 3. Kurangi Stok Varian & Catat Log Mutasi Stok
      for (const ordItem of orderItems) {
        const p = products.find(pr => pr.id === ordItem.product_id);
        const v = p.variants.find(vr => vr.id === ordItem.variant_id);
        v.stock = Number(v.stock) - Number(ordItem.qty);
        HerbalDB.recordStockLog({
          productId: p.id,
          productName: p.name,
          variantId: v.id,
          variantLabel: ordItem.variant_label,
          type: 'OUT',
          qty: ordItem.qty,
          note: 'Pesanan Pelanggan Baru',
          actorName: currentUser.name
        });
      }
      HerbalDB.saveTable(HerbalDB.TABLES.PRODUCTS, products);

      // 4. Hitung Final & Buat Pesanan
      const summary = recalculateCheckoutSummary();
      const payments = HerbalDB.getTable(HerbalDB.TABLES.PAYMENT_METHODS);
      const paymentId = document.getElementById('chk-payment-select').value;
      const paymentObj = payments.find(pm => pm.id === paymentId) || payments[0];

      const isCOD = paymentObj && paymentObj.type === 'cod';
      const now = new Date().toISOString();
      const orderNumber = HerbalUtils.generateOrderNumber();

      const newOrder = {
        id: HerbalUtils.generateId('ORD'),
        order_number: orderNumber,
        user_id: currentUser.id,
        customer_name: currentUser.name,
        customer_email: currentUser.email,
        items: orderItems,
        subtotal: summary.subtotal,
        shipping_cost: summary.shippingCost,
        discount_amount: summary.discountAmount,
        coupon_code: appliedCoupon ? appliedCoupon.code : '',
        total_amount: summary.grandTotal,
        shipping_address: shippingAddress,
        shipping_courier: summary.courierObj ? `${summary.courierObj.courier} - ${summary.courierObj.service}` : 'Reguler',
        payment_method: paymentObj ? paymentObj.name : 'Transfer Bank',
        payment_account: paymentObj ? `${paymentObj.account_number} a.n ${paymentObj.account_holder}` : '-',
        payment_instructions: paymentObj ? paymentObj.instructions : '',
        payment_status: isCOD ? 'COD (Bayar di Tempat)' : 'Belum Dibayar',
        order_status: isCOD ? 'Diproses' : 'Menunggu Pembayaran',
        payment_proof: '',
        tracking_number: '',
        customer_note: document.getElementById('chk-note').value.trim(),
        admin_note: '',
        status_history: [
          {
            status: isCOD ? 'Diproses' : 'Menunggu Pembayaran',
            note: 'Pesanan berhasil dibuat oleh pelanggan.',
            timestamp: now
          }
        ],
        created_at: now
      };

      const orders = HerbalDB.getTable(HerbalDB.TABLES.ORDERS);
      orders.unshift(newOrder);
      HerbalDB.saveTable(HerbalDB.TABLES.ORDERS, orders);

      // Kosongkan keranjang pelanggan
      const remainingCarts = HerbalDB.getTable(HerbalDB.TABLES.CARTS).filter(c => c.user_id !== currentUser.id);
      HerbalDB.saveTable(HerbalDB.TABLES.CARTS, remainingCarts);
      updateBadges();

      HerbalUtils.showToast(`Pesanan ${orderNumber} berhasil dibuat!`, 'success');
      switchView('orders');
    } finally {
      isCheckingOut = false;
    }
  }

  // ==========================================================================
  // 5. RIWAYAT PESANAN, UNGGAH BUKTI BAYAR, KONFIRMASI TERIMA & ULASAN
  // ==========================================================================
  function renderMyOrders() {
    if (!currentUser) return;
    const orders = HerbalDB.getTable(HerbalDB.TABLES.ORDERS).filter(o => o.user_id === currentUser.id);
    const container = document.getElementById('customer-orders-list');

    if (orders.length === 0) {
      container.innerHTML = `
        <div class="bg-white rounded-3xl border p-12 text-center space-y-3">
          <div class="text-4xl">📦</div>
          <h3 class="font-extrabold text-gray-800">Belum Ada Riwayat Pesanan</h3>
          <p class="text-xs text-gray-500">Anda belum pernah melakukan pemesanan produk herbal.</p>
          <button type="button" onclick="HerbalStore.switchView('home')" class="px-5 py-2.5 rounded-xl bg-emerald-800 text-white font-bold text-xs">
            Mulai Belanja Sekarang
          </button>
        </div>
      `;
      return;
    }

    container.innerHTML = orders.map(o => `
      <div class="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b">
          <div>
            <span class="font-extrabold text-emerald-900 text-sm">${HerbalUtils.escapeHTML(o.order_number)}</span>
            <span class="text-xs text-gray-400 ml-2">${HerbalUtils.formatDate(o.created_at)}</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-xs font-semibold text-gray-600">${HerbalUtils.escapeHTML(o.payment_status)}</span>
            ${HerbalUtils.getOrderStatusBadge(o.order_status)}
          </div>
        </div>

        <div class="space-y-2">
          ${o.items.map(it => `
            <div class="flex justify-between text-xs">
              <span><strong>${HerbalUtils.escapeHTML(it.product_name)}</strong> (${HerbalUtils.escapeHTML(it.variant_label)}) x${it.qty}</span>
              <span class="font-semibold">${HerbalUtils.formatRupiah(it.price * it.qty)}</span>
            </div>
          `).join('')}
        </div>

        <div class="bg-gray-50 p-3 rounded-xl text-xs flex flex-wrap justify-between gap-2">
          <div>
            <div>Kurir: <strong>${HerbalUtils.escapeHTML(o.shipping_courier)}</strong></div>
            ${o.tracking_number ? `<div class="text-blue-700 font-bold mt-0.5">No. Resi: ${HerbalUtils.escapeHTML(o.tracking_number)}</div>` : ''}
          </div>
          <div class="text-right">
            <div class="text-gray-500">Total Pembayaran</div>
            <div class="text-base font-extrabold text-emerald-900">${HerbalUtils.formatRupiah(o.total_amount)}</div>
          </div>
        </div>

        <!-- Instruksi & Upload Bukti Bayar -->
        ${o.order_status === 'Menunggu Pembayaran' ? `
          <div class="bg-amber-50 border border-amber-200 p-4 rounded-xl text-xs space-y-2.5">
            <div class="font-bold text-amber-900">Instruksi Pembayaran (${HerbalUtils.escapeHTML(o.payment_method)}):</div>
            <div>Rekening Tujuan: <strong>${HerbalUtils.escapeHTML(o.payment_account)}</strong></div>
            <p class="text-amber-800">${HerbalUtils.escapeHTML(o.payment_instructions)}</p>
            <div class="flex flex-wrap items-center gap-3 pt-1">
              <label class="cursor-pointer px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold inline-block">
                📤 Unggah Bukti Transfer
                <input type="file" accept="image/jpeg,image/png,image/webp" class="hidden" onchange="HerbalStore.uploadPaymentProof('${o.id}', this)" />
              </label>
              <button type="button" onclick="HerbalStore.cancelCustomerOrder('${o.id}')" class="px-4 py-2 rounded-xl border border-red-300 text-red-700 hover:bg-red-50 font-semibold">
                Batalkan Pesanan
              </button>
            </div>
          </div>
        ` : ''}

        ${o.payment_proof ? `
          <div class="text-xs text-emerald-700 font-semibold">
            ✓ Bukti pembayaran telah diunggah. <button type="button" onclick="window.open('${o.payment_proof}')" class="underline">Lihat Bukti</button>
          </div>
        ` : ''}

        <!-- Tombol Konfirmasi Terima / Ulasan -->
        <div class="flex flex-wrap justify-end gap-2 pt-1">
          ${o.order_status === 'Dikirim' ? `
            <button type="button" onclick="HerbalStore.confirmOrderReceived('${o.id}')" class="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-xs">
              ✓ Konfirmasi Pesanan Diterima
            </button>
          ` : ''}
          ${o.order_status === 'Selesai' ? `
            <button type="button" onclick="HerbalStore.openReviewModal('${o.id}')" class="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs">
              ⭐ Beri Ulasan & Rating
            </button>
          ` : ''}
        </div>
      </div>
    `).join('');
  }

  async function uploadPaymentProof(orderId, inputEl) {
    if (!inputEl.files || !inputEl.files[0]) return;
    try {
      const base64 = await HerbalUtils.processImageUpload(inputEl.files[0], 2, 800);
      const orders = HerbalDB.getTable(HerbalDB.TABLES.ORDERS);
      const idx = orders.findIndex(o => o.id === orderId);
      if (idx === -1) return;

      orders[idx].payment_proof = base64;
      orders[idx].payment_status = 'Menunggu Verifikasi';
      orders[idx].status_history.unshift({
        status: orders[idx].order_status,
        note: 'Pelanggan mengunggah bukti pembayaran.',
        timestamp: new Date().toISOString()
      });

      HerbalDB.saveTable(HerbalDB.TABLES.ORDERS, orders);
      HerbalUtils.showToast('Bukti pembayaran berhasil diunggah! Menunggu verifikasi Admin.', 'success');
      renderMyOrders();
    } catch (err) {
      HerbalUtils.showToast(err.message, 'error');
    }
  }

  function cancelCustomerOrder(orderId) {
    if (!confirm('Apakah Anda yakin ingin membatalkan pesanan ini?')) return;
    const orders = HerbalDB.getTable(HerbalDB.TABLES.ORDERS);
    const idx = orders.findIndex(o => o.id === orderId);
    if (idx === -1) return;

    const order = orders[idx];
    if (order.order_status !== 'Menunggu Pembayaran') {
      HerbalUtils.showToast('Pesanan yang sudah diproses tidak dapat dibatalkan langsung.', 'error');
      return;
    }

    // Kembalikan stok varian
    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
    order.items.forEach(item => {
      const p = products.find(pr => pr.id === item.product_id);
      const v = p ? (p.variants || []).find(vr => vr.id === item.variant_id) : null;
      if (v) {
        v.stock = Number(v.stock) + Number(item.qty);
        HerbalDB.recordStockLog({
          productId: p.id,
          productName: p.name,
          variantId: v.id,
          variantLabel: item.variant_label,
          type: 'IN',
          qty: item.qty,
          note: `Pembatalan pesanan oleh pelanggan (#${order.order_number})`,
          actorName: currentUser.name
        });
      }
    });
    HerbalDB.saveTable(HerbalDB.TABLES.PRODUCTS, products);

    order.order_status = 'Dibatalkan';
    order.status_history.unshift({
      status: 'Dibatalkan',
      note: 'Dibatalkan oleh pelanggan.',
      timestamp: new Date().toISOString()
    });
    orders[idx] = order;
    HerbalDB.saveTable(HerbalDB.TABLES.ORDERS, orders);

    HerbalUtils.showToast('Pesanan berhasil dibatalkan dan stok dikembalikan.', 'info');
    renderMyOrders();
  }

  function confirmOrderReceived(orderId) {
    if (!confirm('Konfirmasi bahwa paket herbal telah Anda terima dengan baik?')) return;
    const orders = HerbalDB.getTable(HerbalDB.TABLES.ORDERS);
    const idx = orders.findIndex(o => o.id === orderId);
    if (idx === -1) return;

    orders[idx].order_status = 'Selesai';
    orders[idx].payment_status = 'Lunas';
    orders[idx].status_history.unshift({
      status: 'Selesai',
      note: 'Pelanggan mengonfirmasi penerimaan paket.',
      timestamp: new Date().toISOString()
    });
    HerbalDB.saveTable(HerbalDB.TABLES.ORDERS, orders);

    // Tambah sold_count
    const products = HerbalDB.getTable(HerbalDB.TABLES.PRODUCTS);
    orders[idx].items.forEach(it => {
      const p = products.find(pr => pr.id === it.product_id);
      if (p) p.sold_count = Number(p.sold_count || 0) + Number(it.qty);
    });
    HerbalDB.saveTable(HerbalDB.TABLES.PRODUCTS, products);

    HerbalUtils.showToast('Terima kasih! Pesanan telah selesai.', 'success');
    renderMyOrders();
  }

  function openReviewModal(orderId) {
    const orders = HerbalDB.getTable(HerbalDB.TABLES.ORDERS);
    const order = orders.find(o => o.id === orderId);
    if (!order) return;

    const select = document.getElementById('rev-product-select');
    select.innerHTML = order.items.map(it =>
      `<option value="${it.product_id}">${HerbalUtils.escapeHTML(it.product_name)} (${HerbalUtils.escapeHTML(it.variant_label)})</option>`
    ).join('');

    document.getElementById('modal-review').classList.remove('hidden');
  }

  function submitProductReview(e) {
    e.preventDefault();
    if (!currentUser) return;
    const productId = document.getElementById('rev-product-select').value;
    const rating = Number(document.getElementById('rev-rating').value);
    const comment = document.getElementById('rev-comment').value.trim();

    if (!comment) return;
    const reviews = HerbalDB.getTable(HerbalDB.TABLES.REVIEWS);
    reviews.unshift({
      id: HerbalUtils.generateId('REV'),
      product_id: productId,
      user_id: currentUser.id,
      user_name: currentUser.name,
      rating,
      comment,
      created_at: new Date().toISOString()
    });
    HerbalDB.saveTable(HerbalDB.TABLES.REVIEWS, reviews);
    document.getElementById('modal-review').classList.add('hidden');
    e.target.reset();
    HerbalUtils.showToast('Ulasan Anda berhasil diterbitkan!', 'success');
    renderCatalog();
  }

  // ==========================================================================
  // 6. PROFIL PELANGGAN, BUKU ALAMAT & KONTAK TOKO
  // ==========================================================================
  function renderProfile() {
    if (!currentUser) return;
    const users = HerbalDB.getTable(HerbalDB.TABLES.USERS);
    currentUser = users.find(u => u.id === currentUser.id) || currentUser;

    document.getElementById('prof-name').value = currentUser.name;
    document.getElementById('prof-email').value = currentUser.email;
    document.getElementById('prof-phone').value = currentUser.phone;

    const addrList = document.getElementById('prof-addresses-list');
    const addresses = currentUser.addresses || [];
    if (addresses.length === 0) {
      addrList.innerHTML = `<p class="text-xs text-gray-400">Belum ada alamat tersimpan.</p>`;
    } else {
      addrList.innerHTML = addresses.map(a => `
        <div class="p-3.5 rounded-xl border bg-gray-50 flex justify-between items-start text-xs">
          <div>
            <span class="font-extrabold text-emerald-900">${HerbalUtils.escapeHTML(a.label)}</span>
            <div class="font-semibold mt-0.5">${HerbalUtils.escapeHTML(a.recipient)} (${HerbalUtils.escapeHTML(a.phone)})</div>
            <div class="text-gray-600 mt-0.5">${HerbalUtils.escapeHTML(a.full_address)}, ${HerbalUtils.escapeHTML(a.city)}, ${HerbalUtils.escapeHTML(a.province)}</div>
          </div>
          <button type="button" onclick="HerbalStore.deleteUserAddress('${a.id}')" class="text-red-600 font-semibold hover:underline">Hapus</button>
        </div>
      `).join('');
    }
  }

  function updateCustomerProfile(e) {
    e.preventDefault();
    const users = HerbalDB.getTable(HerbalDB.TABLES.USERS);
    const idx = users.findIndex(u => u.id === currentUser.id);
    if (idx === -1) return;

    users[idx].name = document.getElementById('prof-name').value.trim();
    users[idx].phone = document.getElementById('prof-phone').value.trim();
    HerbalDB.saveTable(HerbalDB.TABLES.USERS, users);
    currentUser = users[idx];
    renderHeaderAuth();
    HerbalUtils.showToast('Profil berhasil diperbarui.', 'success');
  }

  function addCustomerAddress(e) {
    e.preventDefault();
    const users = HerbalDB.getTable(HerbalDB.TABLES.USERS);
    const idx = users.findIndex(u => u.id === currentUser.id);
    if (idx === -1) return;

    users[idx].addresses = users[idx].addresses || [];
    users[idx].addresses.push({
      id: HerbalUtils.generateId('ADDR'),
      label: document.getElementById('addr-label').value.trim() || 'Rumah',
      recipient: document.getElementById('addr-recipient').value.trim(),
      phone: document.getElementById('addr-phone').value.trim(),
      province: document.getElementById('addr-province').value.trim(),
      city: document.getElementById('addr-city').value.trim(),
      full_address: document.getElementById('addr-full').value.trim()
    });
    HerbalDB.saveTable(HerbalDB.TABLES.USERS, users);
    currentUser = users[idx];
    e.target.reset();
    HerbalUtils.showToast('Alamat baru ditambahkan.', 'success');
    renderProfile();
  }

  function deleteUserAddress(addrId) {
    const users = HerbalDB.getTable(HerbalDB.TABLES.USERS);
    const idx = users.findIndex(u => u.id === currentUser.id);
    if (idx === -1) return;
    users[idx].addresses = (users[idx].addresses || []).filter(a => a.id !== addrId);
    HerbalDB.saveTable(HerbalDB.TABLES.USERS, users);
    currentUser = users[idx];
    renderProfile();
  }

  function renderStoreFooterInfo() {
    const s = HerbalDB.getSettings();
    if (!s) return;
    const addrEl = document.getElementById('footer-store-address');
    const contactEl = document.getElementById('footer-store-contact');
    const hoursEl = document.getElementById('footer-store-hours');
    if (addrEl) addrEl.textContent = s.address;
    if (contactEl) contactEl.textContent = `${s.phone} • ${s.email}`;
    if (hoursEl) hoursEl.textContent = s.operational_hours;
  }

  return {
    init,
    switchView,
    filterByCategory,
    renderCatalog,
    resetCatalogFilters,
    openProductDetail,
    selectDetailVariant,
    stepDetailQty,
    addSelectedVariantToCart,
    quickAddToCart,
    openCartDrawer,
    closeCartDrawer,
    updateCartQty,
    removeCartItem,
    toggleWishlist,
    proceedToCheckout,
    handleAddressSelectChange,
    applyCouponCode,
    recalculateCheckoutSummary,
    submitCheckoutOrder,
    uploadPaymentProof,
    cancelCustomerOrder,
    confirmOrderReceived,
    openReviewModal,
    submitProductReview,
    updateCustomerProfile,
    addCustomerAddress,
    deleteUserAddress
  };
})();