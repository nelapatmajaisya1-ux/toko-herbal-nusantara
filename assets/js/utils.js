/**
 * ============================================================================
 * TOKO HERBAL NUSANTARA — CORE UTILITIES & SECURITY HELPERS
 * ============================================================================
 */

const HerbalUtils = (() => {
  /**
   * Sanitasi string untuk mencegah serangan Cross-Site Scripting (XSS)
   * saat merender input pengguna ke dalam HTML.
   */
  function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /**
   * Format angka ke mata uang Rupiah (IDR)
   */
  function formatRupiah(amount) {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(num);
  }

  /**
   * Format tanggal ISO ke format Indonesia (contoh: 08 Des 2026, 14:30)
   */
  function formatDate(isoString, includeTime = true) {
    if (!isoString) return '-';
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return '-';

    const options = {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    };

    if (includeTime) {
      options.hour = '2-digit';
      options.minute = '2-digit';
    }

    return new Intl.DateTimeFormat('id-ID', options).format(date);
  }

  /**
   * Format tanggal singkat (YYYY-MM-DD) untuk filter input date
   */
  function toISODateOnly(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().split('T')[0];
  }

  /**
   * Membuat ID unik dengan prefix tertentu
   */
  function generateId(prefix = 'ID') {
    const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase();
    const timePart = Date.now().toString(36).toUpperCase();
    return `${prefix}-${timePart}-${randomPart}`;
  }

  /**
   * Membuat Nomor Pesanan Unik (contoh: HRB-20261208-8492)
   */
  function generateOrderNumber() {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `HRB-${yyyy}${mm}${dd}-${rand}`;
  }

  /**
   * Membuat Slug URL-friendly dari teks nama produk
   */
  function slugify(text) {
    return String(text || '')
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  /**
   * Hashing kata sandi menggunakan SHA-256 (Web Crypto API)
   * dengan fallback deterministik apabila dibuka lewat file:// non-secure context.
   */
  async function hashPassword(plainPassword) {
    const salted = `HERBAL_NUSANTARA_SALT_2026::${plainPassword}`;
    try {
      if (window.crypto && window.crypto.subtle) {
        const msgBuffer = new TextEncoder().encode(salted);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) {
      // Fallback jika crypto.subtle dibatasi browser pada protokol file://
    }

    let hash = 5381;
    for (let i = 0; i < salted.length; i++) {
      hash = ((hash << 5) + hash) + salted.charCodeAt(i);
      hash = hash & hash;
    }
    return `fb_${Math.abs(hash).toString(16)}`;
  }

  /**
   * Validasi format email standar
   */
  function isValidEmail(email) {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(String(email || '').trim());
  }

  /**
   * Validasi nomor telepon Indonesia
   */
  function isValidPhone(phone) {
    const cleaned = String(phone || '').replace(/[\s-]/g, '');
    return /^(\+62|62|0)8[1-9][0-9]{6,10}$/.test(cleaned);
  }

  /**
   * Konversi file gambar upload (Bukti Bayar / Foto Produk) ke Base64 terkompresi
   * dengan validasi tipe MIME dan batas ukuran maksimal.
   */
  function processImageUpload(file, maxSizeMB = 2, maxWidth = 800) {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error('File tidak ditemukan.'));
        return;
      }

      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
      if (!allowedTypes.includes(file.type)) {
        reject(new Error('Format gambar harus JPG, PNG, atau WEBP.'));
        return;
      }

      if (file.size > maxSizeMB * 1024 * 1024) {
        reject(new Error(`Ukuran file maksimal ${maxSizeMB}MB.`));
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.82);
          resolve(compressedDataUrl);
        };
        img.onerror = () => reject(new Error('Gagal memproses file gambar.'));
        img.src = event.target.result;
      };
      reader.onerror = () => reject(new Error('Gagal membaca file.'));
      reader.readAsDataURL(file);
    });
  }

  /**
   * Menampilkan notifikasi Toast yang informatif di pojok kanan bawah
   */
  function showToast(message, type = 'success', duration = 3500) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      document.body.appendChild(container);
    }

    const styles = {
      success: {
        bg: 'bg-emerald-800 border-emerald-600 text-white',
        icon: `<svg class="w-5 h-5 text-emerald-300 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>`
      },
      error: {
        bg: 'bg-red-800 border-red-600 text-white',
        icon: `<svg class="w-5 h-5 text-red-300 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>`
      },
      warning: {
        bg: 'bg-amber-700 border-amber-500 text-white',
        icon: `<svg class="w-5 h-5 text-amber-200 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>`
      },
      info: {
        bg: 'bg-slate-800 border-slate-600 text-white',
        icon: `<svg class="w-5 h-5 text-sky-300 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`
      }
    };

    const current = styles[type] || styles.info;
    const toast = document.createElement('div');
    toast.className = `toast-item flex items-center gap-3 px-4 py-3 rounded-xl border shadow-xl text-sm font-medium ${current.bg}`;
    toast.innerHTML = `
      ${current.icon}
      <span class="flex-1 leading-snug">${escapeHTML(message)}</span>
      <button type="button" class="text-white/70 hover:text-white ml-2" aria-label="Tutup">&times;</button>
    `;

    const closeBtn = toast.querySelector('button');
    const removeToast = () => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'all 0.2s ease';
      setTimeout(() => toast.remove(), 200);
    };

    closeBtn.addEventListener('click', removeToast);
    container.appendChild(toast);

    if (duration > 0) {
      setTimeout(removeToast, duration);
    }
  }

  /**
   * Ekspor array objek menjadi file CSV (dapat langsung dibuka di Microsoft Excel)
   */
  function exportToCSV(filename, headers, rows) {
    if (!rows || rows.length === 0) {
      showToast('Tidak ada data untuk diekspor.', 'warning');
      return;
    }

    const csvEscape = (val) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const csvLines = [
      headers.map(csvEscape).join(','),
      ...rows.map(row => row.map(csvEscape).join(','))
    ];

    const bom = '\uFEFF';
    const blob = new Blob([bom + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(`File ${filename} berhasil diunduh.`, 'success');
  }

  /**
   * Render badge warna berdasarkan status pesanan
   */
  function getOrderStatusBadge(status) {
    const map = {
      'Menunggu Pembayaran': 'bg-amber-100 text-amber-800 border-amber-200',
      'Pembayaran Diterima': 'bg-sky-100 text-sky-800 border-sky-200',
      'Diproses': 'bg-indigo-100 text-indigo-800 border-indigo-200',
      'Dikemas': 'bg-purple-100 text-purple-800 border-purple-200',
      'Dikirim': 'bg-blue-100 text-blue-800 border-blue-200',
      'Selesai': 'bg-emerald-100 text-emerald-800 border-emerald-200',
      'Dibatalkan': 'bg-red-100 text-red-800 border-red-200',
      'Gagal': 'bg-gray-200 text-gray-800 border-gray-300'
    };
    const cls = map[status] || 'bg-gray-100 text-gray-800 border-gray-200';
    return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}">${escapeHTML(status)}</span>`;
  }

  return {
    escapeHTML,
    formatRupiah,
    formatDate,
    toISODateOnly,
    generateId,
    generateOrderNumber,
    slugify,
    hashPassword,
    isValidEmail,
    isValidPhone,
    processImageUpload,
    showToast,
    exportToCSV,
    getOrderStatusBadge
  };
})();