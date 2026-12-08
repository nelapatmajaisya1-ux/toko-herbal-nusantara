/**
 * ============================================================================
 * TOKO HERBAL NUSANTARA — AUTHENTICATION & RBAC SECURITY MODULE
 * ============================================================================
 */

const HerbalAuth = (() => {
  const SESSION_KEY = 'THN_ACTIVE_SESSION_V1';
  const RATE_LIMIT_KEY = 'THN_LOGIN_ATTEMPTS_V1';
  const MAX_ATTEMPTS = 5;
  const LOCKOUT_MS = 60 * 1000; // 1 menit kunci sementara

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const session = JSON.parse(raw);
      // Verifikasi status akun terbaru di DB
      const users = HerbalDB.getTable(HerbalDB.TABLES.USERS);
      const user = users.find(u => u.id === session.userId);
      if (!user || user.status !== 'active') {
        clearSession();
        return null;
      }
      return user;
    } catch (e) {
      return null;
    }
  }

  function setSession(user) {
    const payload = {
      userId: user.id,
      role: user.role,
      loginAt: new Date().toISOString()
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(payload));
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  function checkRateLimit(email) {
    try {
      const raw = localStorage.getItem(RATE_LIMIT_KEY);
      const map = raw ? JSON.parse(raw) : {};
      const record = map[email.toLowerCase()];
      if (!record) return { allowed: true };

      if (record.lockedUntil && Date.now() < record.lockedUntil) {
        const secLeft = Math.ceil((record.lockedUntil - Date.now()) / 1000);
        return {
          allowed: false,
          message: `Terlalu banyak percobaan gagal. Coba lagi dalam ${secLeft} detik.`
        };
      }
      return { allowed: true };
    } catch (e) {
      return { allowed: true };
    }
  }

  function recordFailedAttempt(email) {
    const key = email.toLowerCase();
    const raw = localStorage.getItem(RATE_LIMIT_KEY);
    const map = raw ? JSON.parse(raw) : {};
    const current = map[key] || { count: 0, lockedUntil: 0 };

    if (current.lockedUntil && Date.now() >= current.lockedUntil) {
      current.count = 0;
      current.lockedUntil = 0;
    }

    current.count += 1;
    if (current.count >= MAX_ATTEMPTS) {
      current.lockedUntil = Date.now() + LOCKOUT_MS;
    }
    map[key] = current;
    localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(map));
  }

  function clearFailedAttempts(email) {
    const raw = localStorage.getItem(RATE_LIMIT_KEY);
    if (!raw) return;
    const map = JSON.parse(raw);
    delete map[email.toLowerCase()];
    localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(map));
  }

  /**
   * Login Multiuser (Admin & Pelanggan)
   */
  async function login(email, password) {
    await HerbalDB.init();
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanEmail || !password) {
      return { ok: false, message: 'Email dan kata sandi wajib diisi.' };
    }

    const rate = checkRateLimit(cleanEmail);
    if (!rate.allowed) {
      return { ok: false, message: rate.message };
    }

    const users = HerbalDB.getTable(HerbalDB.TABLES.USERS);
    const user = users.find(u => u.email.toLowerCase() === cleanEmail);

    if (!user) {
      recordFailedAttempt(cleanEmail);
      return { ok: false, message: 'Email atau kata sandi tidak valid.' };
    }

    if (user.status !== 'active') {
      return { ok: false, message: 'Akun Anda sedang dinonaktifkan oleh Admin. Hubungi layanan pelanggan.' };
    }

    const inputHash = await HerbalUtils.hashPassword(password);
    if (inputHash !== user.password_hash) {
      recordFailedAttempt(cleanEmail);
      return { ok: false, message: 'Email atau kata sandi tidak valid.' };
    }

    clearFailedAttempts(cleanEmail);
    setSession(user);

    // Sinkronisasi keranjang tamu ke keranjang akun pelanggan jika ada
    if (user.role === 'customer') {
      mergeGuestCart(user.id);
    } else if (user.role === 'admin') {
      HerbalDB.logActivity(user.id, user.name, 'LOGIN_ADMIN', 'Admin masuk ke dashboard sistem.');
    }

    return { ok: true, user };
  }

  /**
   * Registrasi Akun Pelanggan Baru
   */
  async function register({ name, email, phone, password, confirmPassword }) {
    await HerbalDB.init();
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPhone = String(phone || '').trim();

    if (cleanName.length < 3) {
      return { ok: false, message: 'Nama lengkap minimal 3 karakter.' };
    }
    if (!HerbalUtils.isValidEmail(cleanEmail)) {
      return { ok: false, message: 'Format alamat email tidak valid.' };
    }
    if (!HerbalUtils.isValidPhone(cleanPhone)) {
      return { ok: false, message: 'Nomor WhatsApp/HP tidak valid (contoh: 08123456789).' };
    }
    if (!password || password.length < 6) {
      return { ok: false, message: 'Kata sandi minimal 6 karakter.' };
    }
    if (password !== confirmPassword) {
      return { ok: false, message: 'Konfirmasi kata sandi tidak cocok.' };
    }

    const users = HerbalDB.getTable(HerbalDB.TABLES.USERS);
    if (users.some(u => u.email.toLowerCase() === cleanEmail)) {
      return { ok: false, message: 'Email sudah terdaftar. Silakan login.' };
    }

    const passwordHash = await HerbalUtils.hashPassword(password);
    const newUser = {
      id: HerbalUtils.generateId('USR'),
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      password_hash: passwordHash,
      role: 'customer',
      status: 'active',
      addresses: [],
      created_at: new Date().toISOString()
    };

    users.push(newUser);
    HerbalDB.saveTable(HerbalDB.TABLES.USERS, users);
    setSession(newUser);
    mergeGuestCart(newUser.id);

    return { ok: true, user: newUser };
  }

  /**
   * Reset Kata Sandi berdasarkan Email & Nomor HP Terdaftar
   */
  async function resetPassword({ email, phone, newPassword }) {
    await HerbalDB.init();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPhone = String(phone || '').trim();

    if (!cleanEmail || !cleanPhone || !newPassword) {
      return { ok: false, message: 'Semua kolom verifikasi wajib diisi.' };
    }
    if (newPassword.length < 6) {
      return { ok: false, message: 'Kata sandi baru minimal 6 karakter.' };
    }

    const users = HerbalDB.getTable(HerbalDB.TABLES.USERS);
    const idx = users.findIndex(
      u => u.email.toLowerCase() === cleanEmail && u.phone.replace(/[\s-]/g, '') === cleanPhone.replace(/[\s-]/g, '')
    );

    if (idx === -1) {
      return { ok: false, message: 'Kombinasi email dan nomor telepon tidak cocok dengan data akun.' };
    }

    users[idx].password_hash = await HerbalUtils.hashPassword(newPassword);
    HerbalDB.saveTable(HerbalDB.TABLES.USERS, users);
    clearFailedAttempts(cleanEmail);

    return { ok: true, message: 'Kata sandi berhasil diperbarui. Silakan login dengan kata sandi baru.' };
  }

  /**
   * Gabungkan keranjang tamu (GUEST) ke akun pelanggan saat login
   */
  function mergeGuestCart(userId) {
    const carts = HerbalDB.getTable(HerbalDB.TABLES.CARTS);
    const guestItems = carts.filter(c => c.user_id === 'GUEST');
    if (guestItems.length === 0) return;

    const remainingCarts = carts.filter(c => c.user_id !== 'GUEST');
    guestItems.forEach(gItem => {
      const existing = remainingCarts.find(
        c => c.user_id === userId && c.product_id === gItem.product_id && c.variant_id === gItem.variant_id
      );
      if (existing) {
        existing.qty += gItem.qty;
      } else {
        remainingCarts.push({ ...gItem, user_id: userId });
      }
    });

    HerbalDB.saveTable(HerbalDB.TABLES.CARTS, remainingCarts);
  }

  /**
   * Logout & arahkan kembali ke halaman login atau beranda
   */
  function logout(redirectUrl = 'login.html') {
    const user = getSession();
    if (user && user.role === 'admin') {
      HerbalDB.logActivity(user.id, user.name, 'LOGOUT_ADMIN', 'Admin keluar dari sistem.');
    }
    clearSession();
    window.location.href = redirectUrl;
  }

  /**
   * Proteksi Halaman (Middleware Role-Based Access Control)
   */
  function requireRole(allowedRoles = []) {
    const user = getSession();
    if (!user) {
      window.location.href = 'login.html';
      return null;
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      window.location.href = user.role === 'admin' ? 'admin.html' : 'index.html';
      return null;
    }
    return user;
  }

  return {
    getSession,
    login,
    register,
    resetPassword,
    logout,
    requireRole
  };
})();