// Общие функции фронтенда: API-клиент, авторизация, шапка, корзина, уведомления
const App = {
  _cart: {},
  _cartCount: 0,
  get token() { return localStorage.getItem('token'); },
  get user() { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } },
  setAuth(data) { localStorage.setItem('token', data.token); localStorage.setItem('user', JSON.stringify(data.user)); },
  logout() { localStorage.removeItem('token'); localStorage.removeItem('user'); location.href = '/'; },

  async api(method, url, body) {
    const res = await fetch('/api' + url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(this.token ? { Authorization: 'Bearer ' + this.token } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && this.token) { localStorage.removeItem('token'); localStorage.removeItem('user'); }
    if (!res.ok) { const e = new Error(data.error || 'Ошибка запроса'); e.status = res.status; throw e; }
    return data;
  },

  esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  money(n) { return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(n) + ' ₸'; },
  date(s) { return new Date(s.replace(' ', 'T') + 'Z').toLocaleString('ru-RU'); },
  statusName: { new: 'Новый', paid: 'Оплачен', shipped: 'Отправлен', delivered: 'Доставлен', cancelled: 'Отменён' },
  icon(p) { return p.image_url ? `<img src="${this.esc(p.image_url)}" alt="${this.esc(p.name)}" loading="lazy" onerror="this.remove()">`
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linejoin="round"><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z"/><path d="m3 7.5 9 4.5 9-4.5M12 12v9"/></svg>'; },

  // «★★★★☆» для оценки 1–5
  stars(n) { const v = Math.max(0, Math.min(5, Math.round(Number(n) || 0))); return '★'.repeat(v) + '☆'.repeat(5 - v); },
  plural(n, one, few, many) {
    const a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b > 1 && b < 5) return few;
    if (b === 1) return one;
    return many;
  },
  ratingLine(rating, count) {
    if (!count) return '<div class="rating"><span class="stars">☆☆☆☆☆</span><span class="muted">Нет отзывов</span></div>';
    const r = Number(rating).toFixed(1).replace('.', ',');
    return `<div class="rating"><span class="stars">${this.stars(rating)}</span><span class="muted">${r} · ${count} ${this.plural(count, 'отзыв', 'отзыва', 'отзывов')}</span></div>`;
  },

  toast(msg) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(this._t); this._t = setTimeout(() => t.classList.remove('show'), 2200);
  },

  // Требовать вход (и при необходимости роль admin)
  requireAuth(adminOnly = false) {
    if (!this.token || !this.user) { location.href = '/login.html?next=' + encodeURIComponent(location.pathname + location.search); return false; }
    if (adminOnly && this.user.role !== 'admin') { location.href = '/'; return false; }
    return true;
  },

  async renderHeader() {
    const u = this.user;
    document.querySelector('header').innerHTML = `<div class="container nav">
      <a class="logo" href="/">Магазин</a>
      <a class="link" href="/">Каталог</a>
      ${u ? `<a class="link" href="/cart.html">Корзина<span class="badge" id="cart-count">${this._cartCount}</span></a>
             <a class="link" href="/orders.html">Заказы</a>
             ${u.role === 'admin' ? '<a class="link" href="/admin.html">Админка</a>' : ''}
             <a class="link" href="/profile.html">Профиль</a>
             <a class="link" href="#" id="logout">Выйти</a>`
         : `<a class="link" href="/login.html">Вход</a><a class="btn small" href="/register.html">Регистрация</a>`}
    </div>`;
    document.getElementById('logout')?.addEventListener('click', e => { e.preventDefault(); this.logout(); });
    if (u) await this.loadCart();
  },

  async updateCartCount() {
    await this.loadCart();
  },

  // Загрузить корзину в память: { product_id: quantity }
  async loadCart() {
    if (!this.token) { this._cart = {}; this._cartCount = 0; return; }
    try {
      const c = await this.api('GET', '/cart');
      this._cart = {};
      for (const i of c.items) this._cart[i.product_id] = i.quantity;
      this._cartCount = c.items.reduce((s, i) => s + i.quantity, 0);
    } catch { this._cart = {}; this._cartCount = 0; }
    const el = document.getElementById('cart-count');
    if (el) el.textContent = this._cartCount;
    this.refreshCart();
  },
  cartQty(id) { return this._cart[Number(id)] || 0; },

  // Кнопка «В корзину» или счётчик «− 2 +» с надписью «В корзине»
  cartControlHTML(id, stock) {
    stock = Number(stock) || 0;
    if (!stock) return '<button class="btn" disabled>Нет в наличии</button>';
    const qty = this.cartQty(id);
    if (!qty) return `<button class="btn" data-add="${id}">В корзину</button>`;
    return `<div class="cart-control">
      <div class="stepper">
        <button type="button" data-dec="${id}" aria-label="Уменьшить количество">−</button>
        <span class="qty-val" data-qty="${id}">${qty}</span>
        <button type="button" data-inc="${id}" aria-label="Увеличить количество" ${qty >= stock ? 'disabled' : ''}>+</button>
      </div>
      <span class="in-cart">В корзине</span>
    </div>`;
  },

  refreshCart(root = document) {
    root.querySelectorAll('[data-cart-for]').forEach(el => {
      el.innerHTML = this.cartControlHTML(el.dataset.cartFor, el.dataset.stock);
    });
  },

  // Один обработчик на контейнер: добавление и изменение количества
  bindCart(root) {
    if (!root || root.dataset.cartBound) return;
    root.dataset.cartBound = '1';
    root.addEventListener('click', async e => {
      const btn = e.target.closest('[data-add], [data-inc], [data-dec]');
      if (!btn) return;
      e.preventDefault();
      if (!this.token) {
        location.href = '/login.html?next=' + encodeURIComponent(location.pathname + location.search);
        return;
      }
      const id = btn.dataset.add || btn.dataset.inc || btn.dataset.dec;
      const qty = this.cartQty(id);
      try {
        if (btn.dataset.add) await this.api('POST', '/cart', { product_id: Number(id), quantity: 1 });
        else if (btn.dataset.inc) await this.api('PUT', '/cart/' + id, { quantity: qty + 1 });
        else if (qty <= 1) await this.api('DELETE', '/cart/' + id);
        else await this.api('PUT', '/cart/' + id, { quantity: qty - 1 });
        await this.loadCart();
      } catch (err) { this.toast(err.message); }
    });
  },

  // Валидация формы: rules = { fieldName: value => 'текст ошибки' | '' }
  validate(form, rules) {
    let ok = true;
    for (const [name, rule] of Object.entries(rules)) {
      const input = form.elements[name]; const field = input.closest('.field');
      const msg = rule(input.value.trim());
      field.classList.toggle('invalid', !!msg);
      let err = field.querySelector('.err'); if (!err) { err = document.createElement('div'); err.className = 'err'; field.appendChild(err); }
      err.textContent = msg || ''; if (msg) ok = false;
    }
    return ok;
  },
  showAlert(el, msg, type = 'error') { el.className = 'alert ' + type; el.textContent = msg; el.hidden = !msg; },
};
document.addEventListener('DOMContentLoaded', () => App.renderHeader());
