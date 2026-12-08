/**
 * ============================================================================
 * TOKO HERBAL NUSANTARA — DATABASE ENGINE & SEEDER (LocalStorage)
 * ============================================================================
 */

const HerbalDB = (() => {
  const DB_PREFIX = 'THN_DB_V1_';

  const TABLES = {
    USERS: 'users',
    CATEGORIES: 'categories',
    BRANDS: 'brands',
    PRODUCTS: 'products',
    STOCK_LOGS: 'stock_logs',
    CARTS: 'carts',
    WISHLISTS: 'wishlists',
    ORDERS: 'orders',
    REVIEWS: 'reviews',
    COUPONS: 'coupons',
    BANNERS: 'banners',
    SHIPPING_METHODS: 'shipping_methods',
    PAYMENT_METHODS: 'payment_methods',
    ACTIVITY_LOGS: 'activity_logs',
    SETTINGS: 'settings'
  };

  function getTable(tableName) {
    try {
      const raw = localStorage.getItem(DB_PREFIX + tableName);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      console.error(`Gagal membaca tabel ${tableName}:`, e);
      return [];
    }
  }

  function saveTable(tableName, data) {
    try {
      localStorage.setItem(DB_PREFIX + tableName, JSON.stringify(data));
      return true;
    } catch (e) {
      console.error(`Gagal menyimpan tabel ${tableName}:`, e);
      if (typeof HerbalUtils !== 'undefined') {
        HerbalUtils.showToast('Penyimpanan browser penuh. Hapus beberapa gambar atau reset data lama.', 'error');
      }
      return false;
    }
  }

  function getSettings() {
    try {
      const raw = localStorage.getItem(DB_PREFIX + TABLES.SETTINGS);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveSettings(obj) {
    localStorage.setItem(DB_PREFIX + TABLES.SETTINGS, JSON.stringify(obj));
  }

  /**
   * Mencatat log aktivitas penting (terutama aksi Admin)
   */
  function logActivity(userId, userName, action, detail) {
    const logs = getTable(TABLES.ACTIVITY_LOGS);
    logs.unshift({
      id: HerbalUtils.generateId('LOG'),
      user_id: userId,
      user_name: userName,
      action: action,
      detail: detail,
      created_at: new Date().toISOString()
    });
    if (logs.length > 300) logs.length = 300;
    saveTable(TABLES.ACTIVITY_LOGS, logs);
  }

  /**
   * Mencatat mutasi stok masuk/keluar
   */
  function recordStockLog({ productId, productName, variantId, variantLabel, type, qty, note, actorName }) {
    const logs = getTable(TABLES.STOCK_LOGS);
    logs.unshift({
      id: HerbalUtils.generateId('STK'),
      product_id: productId,
      product_name: productName,
      variant_id: variantId,
      variant_label: variantLabel,
      type: type, // 'IN' atau 'OUT'
      qty: Number(qty),
      note: note || '-',
      actor_name: actorName || 'Sistem',
      created_at: new Date().toISOString()
    });
    saveTable(TABLES.STOCK_LOGS, logs);
  }

  /**
   * Inisialisasi & Seeding Data Awal Toko Herbal Nusantara
   */
  async function init() {
    if (localStorage.getItem(DB_PREFIX + 'INITIALIZED') === 'true') {
      return;
    }

    const defaultPasswordHash = await HerbalUtils.hashPassword('password');
    const now = new Date().toISOString();

    // 1. Seed Users (Admin & Pelanggan Uji)
    const users = [
      {
        id: 'USR-ADMIN-001',
        name: 'Administrator Herbal Nusantara',
        email: 'admin@herbalnusantara.com',
        phone: '081234567890',
        password_hash: defaultPasswordHash,
        role: 'admin',
        status: 'active',
        addresses: [],
        created_at: now
      },
      {
        id: 'USR-CUST-001',
        name: 'Budi Santoso',
        email: 'pelanggan@herbalnusantara.com',
        phone: '081298765432',
        password_hash: defaultPasswordHash,
        role: 'customer',
        status: 'active',
        addresses: [
          {
            id: 'ADDR-001',
            label: 'Rumah Utama',
            recipient: 'Budi Santoso',
            phone: '081298765432',
            province: 'Sumatera Barat',
            city: 'Kota Padang',
            postal_code: '25121',
            full_address: 'Jl. Andalas No. 45, Kec. Padang Timur, Kota Padang',
            is_default: true
          }
        ],
        created_at: now
      }
    ];
    saveTable(TABLES.USERS, users);

    // 2. Seed Categories
    const categories = [
      { id: 'CAT-01', name: 'Jamu Tradisional', slug: 'jamu-tradisional', description: 'Racikan jamu warisan leluhur Nusantara alami tanpa pengawet.' },
      { id: 'CAT-02', name: 'Madu & Propolis', slug: 'madu-propolis', description: 'Madu hutan murni dan propolis alami kaya antioksidan.' },
      { id: 'CAT-03', name: 'Minyak Atsiri & Balur', slug: 'minyak-atsiri-balur', description: 'Minyak gosok, minyak kayu putih, dan minyak balur rempah.' },
      { id: 'CAT-04', name: 'Teh & Seduhan Rempah', slug: 'teh-seduhan-rempah', description: 'Seduhan rimpang pilihan seperti jahe merah, temulawak, dan rosella.' },
      { id: 'CAT-05', name: 'Kapsul Ekstrak Herbal', slug: 'kapsul-ekstrak-herbal', description: 'Ekstrak tanaman obat terstandar dalam kapsul praktis.' }
    ];
    saveTable(TABLES.CATEGORIES, categories);

    // 3. Seed Brands
    const brands = [
      { id: 'BRD-01', name: 'Sari Nusantara', origin: 'Yogyakarta' },
      { id: 'BRD-02', name: 'Madu Hutan Rimba', origin: 'Sumatera & Kalimantan' },
      { id: 'BRD-03', name: 'Jamu Warisan Leluhur', origin: 'Solo, Jawa Tengah' },
      { id: 'BRD-04', name: 'BioHerba Indonesia', origin: 'Bogor, Jawa Barat' }
    ];
    saveTable(TABLES.BRANDS, brands);

    // 4. Seed Products & Variants (SVG Data URI Ilustrasi Produk agar 100% offline/GitHub Pages ready tanpa broken image)
    const createHerbalThumb = (title, bg1, bg2, emoji) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450" viewBox="0 0 600 450">
        <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs>
        <rect width="600" height="450" fill="url(#g)"/>
        <circle cx="300" cy="195" r="95" fill="rgba(255,255,255,0.14)"/>
        <text x="300" y="218" font-size="78" text-anchor="middle">${emoji}</text>
        <text x="300" y="340" font-family="sans-serif" font-size="24" font-weight="bold" fill="#ffffff" text-anchor="middle">${title}</text>
        <text x="300" y="372" font-family="sans-serif" font-size="14" fill="rgba(255,255,255,0.85)" text-anchor="middle">100% Herbal Alami Nusantara</text>
      </svg>`;
      return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
    };

    const products = [
      {
        id: 'PRD-001',
        sku: 'HRB-MDH-001',
        name: 'Madu Hutan Sialang Murni Sumatera',
        slug: 'madu-hutan-sialang-murni-sumatera',
        category_id: 'CAT-02',
        brand_id: 'BRD-02',
        short_desc: 'Madu hutan liar murni dari lebah Apis dorsata tanpa proses pemanasan.',
        description: 'Madu Hutan Sialang dipanen secara lestari dari hutan pedalaman Sumatera. Kaya enzim alami, bee pollen, dan antioksidan untuk menjaga daya tahan tubuh keluarga setiap hari.',
        price: 125000,
        discount_price: 98000,
        promo_end: '2026-12-31',
        weight_gram: 550,
        status: 'active',
        is_featured: true,
        sold_count: 42,
        image: createHerbalThumb('Madu Hutan Sialang', '#065f46', '#047857', '🍯'),
        variants: [
          { id: 'VAR-001A', size: '350 gram', flavor: 'Botol Kaca', price: 98000, stock: 25 },
          { id: 'VAR-001B', size: '650 gram', flavor: 'Botol Kaca', price: 165000, stock: 14 },
          { id: 'VAR-001C', size: '1000 gram', flavor: 'Jerigen Food Grade', price: 235000, stock: 6 }
        ],
        created_at: now,
        updated_at: now
      },
      {
        id: 'PRD-002',
        sku: 'HRB-JMU-002',
        name: 'Jamu Kunyit Asam Sirih Keraton',
        slug: 'jamu-kunyit-asam-sirih-keraton',
        category_id: 'CAT-01',
        brand_id: 'BRD-03',
        short_desc: 'Minuman herbal segar penyegar badan, melancarkan pencernaan dan haid.',
        description: 'Diracik dari rimpang kunyit kuning tua pilihan, asam jawa matang, daun sirih segar, dan gula aren organik. Diproduksi higienis tanpa pemanis buatan maupun pengawet kimia.',
        price: 45000,
        discount_price: 38000,
        promo_end: '2026-12-31',
        weight_gram: 350,
        status: 'active',
        is_featured: true,
        sold_count: 68,
        image: createHerbalThumb('Jamu Kunyit Asam', '#b45309', '#d97706', '🌿'),
        variants: [
          { id: 'VAR-002A', size: '250 ml', flavor: 'Original Gula Aren', price: 38000, stock: 30 },
          { id: 'VAR-002B', size: '500 ml', flavor: 'Original Gula Aren', price: 68000, stock: 18 },
          { id: 'VAR-002C', size: '250 ml', flavor: 'Less Sugar', price: 40000, stock: 12 }
        ],
        created_at: now,
        updated_at: now
      },
      {
        id: 'PRD-003',
        sku: 'HRB-MYK-003',
        name: 'Minyak Balur Rempah Nusantara 108',
        slug: 'minyak-balur-rempah-nusantara-108',
        category_id: 'CAT-03',
        brand_id: 'BRD-01',
        short_desc: 'Minyak balur hangat untuk meredakan pegal linu, masuk angin, dan insomnia.',
        description: 'Mengandung ekstrak 108 tanaman obat Nusantara termasuk cengkeh, kayu manis, jahe merah, sereh wangi, dan minyak kelapa murni (VCO) yang cepat meresap ke pori-pori kulit.',
        price: 85000,
        discount_price: 0,
        promo_end: '',
        weight_gram: 180,
        status: 'active',
        is_featured: true,
        sold_count: 35,
        image: createHerbalThumb('Minyak Balur Rempah', '#115e59', '#0f766e', '🧴'),
        variants: [
          { id: 'VAR-003A', size: '100 ml', flavor: 'Hangat Klasik', price: 85000, stock: 22 },
          { id: 'VAR-003B', size: '100 ml', flavor: 'Extra Hot Jahe', price: 90000, stock: 4 }
        ],
        created_at: now,
        updated_at: now
      },
      {
        id: 'PRD-004',
        sku: 'HRB-TEH-004',
        name: 'Wedang Jahe Merah & Secang Instan',
        slug: 'wedang-jahe-merah-secang-instan',
        category_id: 'CAT-04',
        brand_id: 'BRD-01',
        short_desc: 'Serbuk seduhan jahe merah emprit, kayu secang, kapulaga, dan serai.',
        description: 'Praktis diseduh air hangat kapan saja. Menghangatkan tenggorokan, melancarkan peredaran darah, serta memberikan aroma rempah Nusantara yang menenangkan.',
        price: 55000,
        discount_price: 47500,
        promo_end: '2026-12-31',
        weight_gram: 250,
        status: 'active',
        is_featured: false,
        sold_count: 51,
        image: createHerbalThumb('Wedang Jahe Secang', '#991b1b', '#b91c1c', '🍵'),
        variants: [
          { id: 'VAR-004A', size: '200 gram', flavor: 'Pouch Stand', price: 47500, stock: 40 },
          { id: 'VAR-004B', size: '10 Sachet', flavor: 'Box Praktis', price: 52000, stock: 19 }
        ],
        created_at: now,
        updated_at: now
      },
      {
        id: 'PRD-005',
        sku: 'HRB-KPS-005',
        name: 'Kapsul Ekstrak Temulawak & Kunyit Putih',
        slug: 'kapsul-ekstrak-temulawak-kunyit-putih',
        category_id: 'CAT-05',
        brand_id: 'BRD-04',
        short_desc: 'Suplemen herbal pemelihara fungsi hati, lambung, dan nafsu makan.',
        description: 'Ekstrak terstandar Curcuma xanthorrhiza dan Curcuma zedoaria dalam cangkang kapsul halal bersertifikat BPOM. Cocok bagi Anda yang menginginkan khasiat jamu tanpa rasa pahit.',
        price: 75000,
        discount_price: 0,
        promo_end: '',
        weight_gram: 120,
        status: 'active',
        is_featured: true,
        sold_count: 29,
        image: createHerbalThumb('Kapsul Temulawak', '#166534', '#15803d', '💊'),
        variants: [
          { id: 'VAR-005A', size: '60 Kapsul', flavor: 'Botol Segel', price: 75000, stock: 32 },
          { id: 'VAR-005B', size: '120 Kapsul', flavor: 'Botol Hemat', price: 135000, stock: 10 }
        ],
        created_at: now,
        updated_at: now
      },
      {
        id: 'PRD-006',
        sku: 'HRB-MDH-006',
        name: 'Propolis Trigona Kelulut Murni',
        slug: 'propolis-trigona-kelulut-murni',
        category_id: 'CAT-02',
        brand_id: 'BRD-02',
        short_desc: 'Ekstrak propolis lebah tanpa sengat (Trigona sp.) konsentrasi tinggi.',
        description: 'Mengandung flavonoid dan polifenol tinggi sebagai antibakteri, antivirus alami, serta mempercepat pemulihan stamina tubuh.',
        price: 110000,
        discount_price: 95000,
        promo_end: '2026-12-31',
        weight_gram: 100,
        status: 'active',
        is_featured: false,
        sold_count: 19,
        image: createHerbalThumb('Propolis Trigona', '#78350f', '#92400e', '💧'),
        variants: [
          { id: 'VAR-006A', size: '10 ml', flavor: 'Botol Pipet', price: 95000, stock: 16 },
          { id: 'VAR-006B', size: '30 ml', flavor: 'Botol Pipet', price: 245000, stock: 3 }
        ],
        created_at: now,
        updated_at: now
      }
    ];
    saveTable(TABLES.PRODUCTS, products);

    // 5. Seed Shipping Methods
    const shippingMethods = [
      { id: 'SHP-01', courier: 'JNE', service: 'Reguler (2-3 Hari)', cost_per_kg: 18000, etd: '2-3 Hari', active: true },
      { id: 'SHP-02', courier: 'J&T Express', service: 'EZ (2-3 Hari)', cost_per_kg: 17000, etd: '2-3 Hari', active: true },
      { id: 'SHP-03', courier: 'SiCepat', service: 'BEST (Besok Sampai)', cost_per_kg: 28000, etd: '1 Hari', active: true },
      { id: 'SHP-04', courier: 'Kurir Toko', service: 'Instan Dalam Kota', cost_per_kg: 12000, etd: 'Hari Ini', active: true }
    ];
    saveTable(TABLES.SHIPPING_METHODS, shippingMethods);

    // 6. Seed Payment Methods
    const paymentMethods = [
      { id: 'PAY-01', name: 'Transfer Bank BSI', type: 'bank_transfer', account_number: '7123456789', account_holder: 'PT Herbal Nusantara Sejahtera', instructions: 'Transfer sesuai nominal total hingga 3 digit terakhir lalu unggah bukti transfer.', active: true },
      { id: 'PAY-02', name: 'Transfer Bank Mandiri', type: 'bank_transfer', account_number: '1110098765432', account_holder: 'PT Herbal Nusantara Sejahtera', instructions: 'Transfer ke rekening Mandiri di atas dan unggah struk/screenshot bukti transfer.', active: true },
      { id: 'PAY-03', name: 'QRIS / E-Wallet (GoPay, OVO, DANA)', type: 'ewallet', account_number: '081234567890', account_holder: 'Toko Herbal Nusantara', instructions: 'Kirim saldo E-Wallet ke nomor terdaftar dan unggah bukti transaksi berhasil.', active: true },
      { id: 'PAY-04', name: 'COD (Bayar di Tempat)', type: 'cod', account_number: '-', account_holder: 'Kurir Pengantar', instructions: 'Siapkan uang pas saat kurir mengantarkan paket herbal Anda.', active: true }
    ];
    saveTable(TABLES.PAYMENT_METHODS, paymentMethods);

    // 7. Seed Coupons
    const coupons = [
      { id: 'CPN-01', code: 'SEHATNUSANTARA', type: 'percent', value: 10, min_purchase: 100000, max_discount: 30000, quota: 100, used: 4, active: true },
      { id: 'CPN-02', code: 'HEMAT15RB', type: 'fixed', value: 15000, min_purchase: 120000, max_discount: 15000, quota: 50, used: 2, active: true }
    ];
    saveTable(TABLES.COUPONS, coupons);

    // 8. Seed Banners
    const banners = [
      {
        id: 'BNR-01',
        title: 'Warisan Kesehatan Alami dari Bumi Nusantara',
        subtitle: 'Racikan jamu tradisional, madu hutan murni, dan minyak rempah pilihan. Diskon 10% dengan kode SEHATNUSANTARA.',
        badge: '100% Herbal Alami & Bersertifikat',
        active: true
      }
    ];
    saveTable(TABLES.BANNERS, banners);

    // 9. Seed Reviews
    const reviews = [
      {
        id: 'REV-001',
        product_id: 'PRD-001',
        user_id: 'USR-CUST-001',
        user_name: 'Budi Santoso',
        rating: 5,
        comment: 'Madu hutannya asli kental dan aromanya khas hutan Sumatera. Pengemasan botol kaca sangat aman dengan bubble wrap tebal.',
        created_at: now
      },
      {
        id: 'REV-002',
        product_id: 'PRD-002',
        user_id: 'USR-CUST-001',
        user_name: 'Budi Santoso',
        rating: 5,
        comment: 'Kunyit asamnya segar banget, tidak terlalu manis dan terasa rempah aslinya.',
        created_at: now
      }
    ];
    saveTable(TABLES.REVIEWS, reviews);

    // 10. Seed Store Settings
    saveSettings({
      store_name: 'Toko Herbal Nusantara',
      tagline: 'Sehat Alami dengan Kekayaan Rempah & Jamu Tradisional Indonesia',
      email: 'halo@herbalnusantara.com',
      phone: '0812-3456-7890',
      whatsapp: '6281234567890',
      address: 'Jl. Khatib Sulaiman No. 88, Kec. Padang Utara, Kota Padang, Sumatera Barat',
      operational_hours: 'Senin - Sabtu, 08.00 - 20.00 WIB'
    });

    // Empty initial tables
    saveTable(TABLES.ORDERS, []);
    saveTable(TABLES.STOCK_LOGS, []);
    saveTable(TABLES.ACTIVITY_LOGS, []);

    localStorage.setItem(DB_PREFIX + 'INITIALIZED', 'true');
  }

  /**
   * Reset seluruh database kembali ke pengaturan awal (untuk keperluan pengujian)
   */
  async function resetDatabase() {
    Object.values(TABLES).forEach(tbl => localStorage.removeItem(DB_PREFIX + tbl));
    localStorage.removeItem(DB_PREFIX + 'INITIALIZED');
    await init();
  }

  return {
    TABLES,
    getTable,
    saveTable,
    getSettings,
    saveSettings,
    logActivity,
    recordStockLog,
    init,
    resetDatabase
  };
})();