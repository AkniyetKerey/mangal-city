(() => {
  const FALLBACK = window.MANGAL_DATA;

  const PRESET_PHOTOS = [
    ['assets/img/combo-platter.jpg', 'Комбо-сет на мангале'],
    ['assets/img/shashlik-lamb.jpg', 'Шашлык / Люля (баранина)'],
    ['assets/img/shashlik-chicken.jpg', 'Куриный шашлык / крылышки'],
    ['assets/img/eastern-plov.jpg', 'Плов Ташкентский'],
    ['assets/img/eastern-kuyrdak.jpg', 'Куырдак / Казан-кебаб'],
    ['assets/img/eastern-manty.jpg', 'Манты / Пельмени'],
    ['assets/img/soup-lagman.jpg', 'Лагман / Сорпа'],
    ['assets/img/soup-tomyum.jpg', 'Том Ям / Рамён'],
    ['assets/img/euro-pasta.jpg', 'Паста Фетучинни'],
    ['assets/img/salad-fresh.jpg', 'Салаты'],
    ['assets/img/pizza-artisan.jpg', 'Пицца'],
    ['assets/img/fastfood-combo.jpg', 'Фаст-фуд / Бургеры / Фри'],
    ['assets/img/drinks-lemonade.jpg', 'Лимонады / Напитки'],
    ['assets/img/tea-oriental.jpg', 'Чай Ташкентский / Казахский'],
  ];

  const state = {
    demo: false,
    categories: [],
    items: [],
    settings: null,
    search: '',
    catFilter: 'all',
    statusFilter: 'all',
  };

  /* ==================== ELEMENTS ==================== */
  const authScreen = document.querySelector('[data-auth-screen]');
  const adminApp = document.querySelector('[data-admin-app]');
  const loginForm = document.getElementById('login-form');
  const loginError = document.querySelector('[data-login-error]');
  const loginBtn = document.querySelector('[data-login-btn]');
  const demoBox = document.querySelector('[data-demo-box]');
  const demoBanner = document.querySelector('[data-demo-banner]');
  const adminStatus = document.querySelector('[data-admin-status]');
  const toastEl = document.querySelector('[data-toast]');

  const statTotal = document.querySelector('[data-stat-total]');
  const statActive = document.querySelector('[data-stat-active]');
  const statFrozen = document.querySelector('[data-stat-frozen]');
  const searchInput = document.getElementById('admin-search');
  const catFilterSelect = document.getElementById('admin-cat-filter');
  const itemsListEl = document.querySelector('[data-items-list]');
  const catsListEl = document.querySelector('[data-cats-list]');
  const settingsForm = document.getElementById('settings-form');

  const itemModal = document.getElementById('item-modal');
  const itemForm = document.getElementById('item-form');
  const itemModalTitle = document.querySelector('[data-item-modal-title]');
  const itemCatSelect = document.querySelector('[data-item-cat-select]');
  const itemPhotoPreview = document.querySelector('[data-item-photo-preview]');
  const itemPhotoFile = document.querySelector('[data-item-photo-file]');
  const itemPhotoPreset = document.querySelector('[data-item-photo-preset]');
  const variantsListEl = document.querySelector('[data-variants-list]');
  const deleteItemModalBtn = document.querySelector('[data-delete-item-modal]');

  const catModal = document.getElementById('cat-modal');
  const catForm = document.getElementById('cat-form');
  const catModalTitle = document.querySelector('[data-cat-modal-title]');
  const catPhotoPreset = document.querySelector('[data-cat-photo-preset]');
  const deleteCatModalBtn = document.querySelector('[data-delete-cat-modal]');

  let toastTimer;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2800);
  }

  function resolveImg(src) {
    if (!src) return '/assets/img/shashlik-lamb.jpg';
    if (/^(https?:|data:|\/)/.test(src)) return src;
    return `/${src.replace(/^\.\.\//, '')}`;
  }

  function fmtPrice(num) {
    return `${Number(num || 0).toLocaleString('ru-RU').replace(/,/g, ' ')} ₸`;
  }

  /* ==================== API / DEMO LAYER ==================== */
  async function apiCall(action, payload = null) {
    const url = `/api/admin${action ? `?action=${encodeURIComponent(action)}` : ''}`;
    const res = await fetch(url, payload !== null ? {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    } : { method: 'GET' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function loadDemoData() {
    state.demo = true;
    state.categories = FALLBACK.CATEGORIES.map((c, idx) => ({
      id: c.id,
      name_ru: c.name.ru,
      name_kz: c.name.kz,
      image_url: c.image,
      sort_order: (idx + 1) * 10,
      is_active: true,
    }));
    state.items = FALLBACK.ITEMS.map((i, idx) => ({
      id: i.id,
      category_id: i.category,
      name: i.name,
      description: i.desc || '',
      price: i.price,
      unit: i.unit || '',
      image_url: i.image,
      variants: i.variants || [],
      is_hit: Boolean(i.hit),
      is_available: true,
      sort_order: (idx + 1) * 10,
    }));
    state.settings = {
      whatsapp_phone: FALLBACK.CONFIG.whatsappPhone,
      phone_primary: FALLBACK.CONFIG.phones[0].display,
      phone_secondary: FALLBACK.CONFIG.phones[1].display,
      address_ru: FALLBACK.CONFIG.address.ru,
      address_kz: FALLBACK.CONFIG.address.kz,
      hours: FALLBACK.CONFIG.hours,
      delivery_threshold: FALLBACK.CONFIG.delivery.threshold,
      delivery_fee_standard: FALLBACK.CONFIG.delivery.feeStandard,
      delivery_fee_discounted: FALLBACK.CONFIG.delivery.feeDiscounted,
    };
    enterWorkspace('Демо-режим (локально)');
  }

  function enterWorkspace(statusText) {
    authScreen.hidden = true;
    adminApp.hidden = false;
    demoBanner.hidden = !state.demo;
    adminStatus.textContent = statusText;
    populatePhotoPresets();
    renderAll();
  }

  async function boot() {
    if (location.protocol === 'file:') {
      demoBox.hidden = false;
      return;
    }
    try {
      const data = await apiCall('data');
      state.demo = false;
      state.categories = data.categories || [];
      state.items = data.items || [];
      state.settings = data.settings || null;
      enterWorkspace(data.user?.email || 'Авторизован');
    } catch (err) {
      if (err.status === 503 || !err.status) {
        demoBox.hidden = false;
      }
    }
  }

  loginForm.addEventListener('submit', async e => {
    e.preventDefault();
    loginError.hidden = true;
    loginBtn.disabled = true;
    loginBtn.textContent = 'Входим...';
    const fd = new FormData(loginForm);
    try {
      await apiCall('login', {
        email: String(fd.get('email') || '').trim(),
        password: String(fd.get('password') || ''),
      });
      const data = await apiCall('data');
      state.demo = false;
      state.categories = data.categories || [];
      state.items = data.items || [];
      state.settings = data.settings || null;
      enterWorkspace(data.user?.email || 'Администратор');
    } catch (err) {
      loginError.textContent =
        err.status === 503
          ? 'Supabase ещё не подключён в Vercel. Используйте демо-режим или добавьте переменные окружения.'
          : 'Неверный e-mail или пароль (либо пользователь не указан в ADMIN_USER_ID).';
      loginError.hidden = false;
      if (err.status === 503) demoBox.hidden = false;
    } finally {
      loginBtn.disabled = false;
      loginBtn.textContent = 'Войти в админку';
    }
  });

  document.querySelector('[data-enter-demo]').addEventListener('click', loadDemoData);

  document.querySelector('[data-logout-btn]').addEventListener('click', async () => {
    if (!state.demo) {
      await apiCall('logout', {}).catch(() => {});
    }
    adminApp.hidden = true;
    authScreen.hidden = false;
    loginForm.reset();
  });

  /* ==================== TABS ==================== */
  document.querySelectorAll('.admin-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.admin-tab').forEach(b => b.classList.toggle('is-active', b === btn));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('is-active', p.dataset.panel === btn.dataset.tab));
    });
  });

  function populatePhotoPresets() {
    [itemPhotoPreset, catPhotoPreset].forEach(sel => {
      if (sel.options.length > 1) return;
      PRESET_PHOTOS.forEach(([path, label]) => {
        const opt = document.createElement('option');
        opt.value = path;
        opt.textContent = label;
        sel.append(opt);
      });
    });
  }

  /* ==================== RENDER ALL ==================== */
  function renderAll() {
    renderStats();
    renderCategorySelects();
    renderItems();
    renderCategories();
    renderSettings();
  }

  function renderStats() {
    const total = state.items.length;
    const frozen = state.items.filter(i => i.is_available === false).length;
    statTotal.textContent = String(total);
    statActive.textContent = String(total - frozen);
    statFrozen.textContent = String(frozen);
  }

  function renderCategorySelects() {
    const prevFilter = catFilterSelect.value;
    catFilterSelect.replaceChildren(new Option('Все категории', 'all'));
    itemCatSelect.replaceChildren();
    state.categories.forEach(c => {
      catFilterSelect.append(new Option(c.name_ru, c.id));
      itemCatSelect.append(new Option(c.name_ru, c.id));
    });
    if ([...catFilterSelect.options].some(o => o.value === prevFilter)) {
      catFilterSelect.value = prevFilter;
    }
  }

  function getCategoryName(catId) {
    return state.categories.find(c => c.id === catId)?.name_ru || catId;
  }

  function renderItems() {
    const q = state.search.trim().toLowerCase();
    const filtered = state.items.filter(item => {
      if (state.catFilter !== 'all' && item.category_id !== state.catFilter) return false;
      if (state.statusFilter === 'available' && item.is_available === false) return false;
      if (state.statusFilter === 'frozen' && item.is_available !== false) return false;
      if (state.statusFilter === 'hits' && !item.is_hit) return false;
      if (q && !`${item.name} ${item.description || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    if (!filtered.length) {
      itemsListEl.innerHTML = '<p style="text-align:center;color:var(--muted);padding:32px;">Ничего не найдено</p>';
      return;
    }

    itemsListEl.replaceChildren(
      ...filtered.map(item => {
        const isFrozen = item.is_available === false;
        const row = document.createElement('div');
        row.className = `item-row${isFrozen ? ' is-frozen' : ''}`;
        const varCount = Array.isArray(item.variants) && item.variants.length ? ` · ${item.variants.length} вар.` : '';
        row.innerHTML = `
          <img class="item-row__img" src="${resolveImg(item.image_url)}" alt="">
          <div class="item-row__meta">
            <div class="item-row__top">
              <span class="item-row__title">${escapeHtml(item.name)}</span>
              <span class="tag">${escapeHtml(getCategoryName(item.category_id))}</span>
              ${item.is_hit ? '<span class="tag tag--hit">Хит ★</span>' : ''}
              ${isFrozen ? '<span class="tag tag--frozen">Заморожено ❄️</span>' : ''}
            </div>
            <div class="item-row__sub">
              <span class="item-row__price">${varCount ? 'от ' : ''}${fmtPrice(item.price)}</span>
              <span>${escapeHtml(item.unit || '')}${varCount}</span>
            </div>
          </div>
          <div class="row-actions">
            <button type="button" class="freeze-btn${isFrozen ? ' is-frozen' : ''}" data-toggle-freeze>
              ${isFrozen ? '✓ Вернуть' : '❄️ Стоп-лист'}
            </button>
            <button type="button" class="btn-outline btn-sm" data-edit-item>Изменить</button>
          </div>
        `;

        row.querySelector('[data-toggle-freeze]').addEventListener('click', () => toggleFreeze(item));
        row.querySelector('[data-edit-item]').addEventListener('click', () => openItemModal(item));
        return row;
      })
    );
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  async function toggleFreeze(item) {
    const nextState = item.is_available === false;
    try {
      if (state.demo) {
        item.is_available = nextState;
      } else {
        const res = await apiCall('toggle-item', { id: item.id, is_available: nextState });
        Object.assign(item, res.item);
      }
      renderStats();
      renderItems();
      showToast(nextState ? `«${item.name}» возвращено в меню ✓` : `«${item.name}» заморожено (стоп-лист) ❄️`);
    } catch {
      showToast('Ошибка при обновлении статуса');
    }
  }

  /* ==================== ITEM MODAL ==================== */
  function addVariantRow(label = '', price = '') {
    const row = document.createElement('div');
    row.className = 'variant-row';
    row.innerHTML = `
      <input type="text" placeholder="Например: 1,0 л" value="${escapeHtml(label)}" data-v-label>
      <input type="number" min="0" step="10" placeholder="Цена ₸" value="${escapeHtml(price)}" data-v-price>
      <button type="button" class="btn-danger btn-xs" title="Удалить вариант">×</button>
    `;
    row.querySelector('button').addEventListener('click', () => row.remove());
    variantsListEl.append(row);
  }

  document.querySelector('[data-add-variant]').addEventListener('click', () => addVariantRow());

  function openItemModal(item = null) {
    itemForm.reset();
    variantsListEl.replaceChildren();
    itemPhotoPreset.value = '';

    if (item) {
      itemModalTitle.textContent = 'Редактировать блюдо';
      itemForm.elements.id.value = item.id;
      itemForm.elements.name.value = item.name;
      itemForm.elements.category_id.value = item.category_id;
      itemForm.elements.price.value = item.price;
      itemForm.elements.unit.value = item.unit || '';
      itemForm.elements.sort_order.value = item.sort_order ?? 100;
      itemForm.elements.description.value = item.description || '';
      itemForm.elements.image_url.value = item.image_url || '';
      itemForm.elements.is_available.checked = item.is_available !== false;
      itemForm.elements.is_hit.checked = Boolean(item.is_hit);
      itemPhotoPreview.src = resolveImg(item.image_url);
      (item.variants || []).forEach(v => addVariantRow(v.label, v.price));
      deleteItemModalBtn.hidden = false;
    } else {
      itemModalTitle.textContent = 'Новое блюдо';
      itemForm.elements.id.value = '';
      itemForm.elements.category_id.value = state.catFilter !== 'all' ? state.catFilter : (state.categories[0]?.id || '');
      itemForm.elements.image_url.value = 'assets/img/shashlik-lamb.jpg';
      itemPhotoPreview.src = resolveImg('assets/img/shashlik-lamb.jpg');
      itemForm.elements.is_available.checked = true;
      itemForm.elements.is_hit.checked = false;
      deleteItemModalBtn.hidden = true;
    }
    itemModal.showModal();
  }

  itemForm.elements.image_url.addEventListener('input', () => {
    itemPhotoPreview.src = resolveImg(itemForm.elements.image_url.value.trim());
  });

  itemPhotoPreset.addEventListener('change', () => {
    if (!itemPhotoPreset.value) return;
    itemForm.elements.image_url.value = itemPhotoPreset.value;
    itemPhotoPreview.src = resolveImg(itemPhotoPreset.value);
  });

  itemPhotoFile.addEventListener('change', async () => {
    const file = itemPhotoFile.files?.[0];
    if (!file) return;
    if (file.size > 4.5 * 1024 * 1024) {
      showToast('Фото слишком большое (макс. 4,5 МБ)');
      return;
    }
    if (state.demo) {
      const reader = new FileReader();
      reader.onload = () => {
        itemForm.elements.image_url.value = reader.result;
        itemPhotoPreview.src = reader.result;
        showToast('Фото загружено (демо)');
      };
      reader.readAsDataURL(file);
      return;
    }
    showToast('Загружаем фото...');
    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error();
      itemForm.elements.image_url.value = data.url;
      itemPhotoPreview.src = data.url;
      showToast('Фото загружено в облако ✓');
    } catch {
      showToast('Не удалось загрузить фото (проверьте Storage bucket)');
    } finally {
      itemPhotoFile.value = '';
    }
  });

  itemForm.addEventListener('submit', async e => {
    e.preventDefault();
    const variants = [...variantsListEl.querySelectorAll('.variant-row')]
      .map((row, idx) => ({
        id: `v-${idx + 1}`,
        label: row.querySelector('[data-v-label]').value.trim(),
        price: Number(row.querySelector('[data-v-price]').value) || 0,
      }))
      .filter(v => v.label);

    const payload = {
      id: itemForm.elements.id.value.trim() || undefined,
      category_id: itemForm.elements.category_id.value,
      name: itemForm.elements.name.value.trim(),
      description: itemForm.elements.description.value.trim(),
      price: Number(itemForm.elements.price.value) || 0,
      unit: itemForm.elements.unit.value.trim(),
      image_url: itemForm.elements.image_url.value.trim() || 'assets/img/shashlik-lamb.jpg',
      variants,
      is_hit: itemForm.elements.is_hit.checked,
      is_available: itemForm.elements.is_available.checked,
      sort_order: Number(itemForm.elements.sort_order.value) || 100,
    };

    try {
      let saved;
      if (state.demo) {
        saved = { ...payload, id: payload.id || `dish-${Date.now()}` };
      } else {
        const res = await apiCall('save-item', payload);
        saved = res.item;
      }
      const idx = state.items.findIndex(i => i.id === saved.id);
      if (idx >= 0) state.items[idx] = saved;
      else state.items.unshift(saved);

      itemModal.close();
      renderAll();
      showToast('Блюдо сохранено ✓');
    } catch {
      showToast('Ошибка при сохранении блюда');
    }
  });

  deleteItemModalBtn.addEventListener('click', async () => {
    const id = itemForm.elements.id.value;
    if (!id || !confirm('Удалить это блюдо безвозвратно?')) return;
    try {
      if (!state.demo) await apiCall('delete-item', { id });
      state.items = state.items.filter(i => i.id !== id);
      itemModal.close();
      renderAll();
      showToast('Блюдо удалено');
    } catch {
      showToast('Ошибка удаления');
    }
  });

  document.querySelector('[data-new-item]').addEventListener('click', () => openItemModal(null));
  document.querySelectorAll('[data-close-item-modal]').forEach(b => b.addEventListener('click', () => itemModal.close()));

  /* ==================== CATEGORIES ==================== */
  function renderCategories() {
    catsListEl.replaceChildren(
      ...state.categories.map(cat => {
        const count = state.items.filter(i => i.category_id === cat.id).length;
        const row = document.createElement('div');
        row.className = `cat-row${cat.is_active === false ? ' is-hidden' : ''}`;
        row.innerHTML = `
          <img class="cat-row__img" src="${resolveImg(cat.image_url)}" alt="">
          <div class="item-row__meta">
            <div class="item-row__top">
              <span class="item-row__title">${escapeHtml(cat.name_ru)}</span>
              <span class="tag">${escapeHtml(cat.name_kz)}</span>
              ${cat.is_active === false ? '<span class="tag tag--frozen">Скрыта</span>' : ''}
            </div>
            <div class="item-row__sub">Блюд: ${count} · Порядок: ${cat.sort_order}</div>
          </div>
          <div class="row-actions">
            <button type="button" class="btn-outline btn-sm" data-edit-cat>Изменить</button>
          </div>
        `;
        row.querySelector('[data-edit-cat]').addEventListener('click', () => openCatModal(cat));
        return row;
      })
    );
  }

  function openCatModal(cat = null) {
    catForm.reset();
    catPhotoPreset.value = '';
    if (cat) {
      catModalTitle.textContent = 'Редактировать категорию';
      catForm.elements.id.value = cat.id;
      catForm.elements.name_ru.value = cat.name_ru;
      catForm.elements.name_kz.value = cat.name_kz;
      catForm.elements.image_url.value = cat.image_url || '';
      catForm.elements.sort_order.value = cat.sort_order ?? 100;
      catForm.elements.is_active.checked = cat.is_active !== false;
      deleteCatModalBtn.hidden = false;
    } else {
      catModalTitle.textContent = 'Новая категория';
      catForm.elements.id.value = '';
      catForm.elements.image_url.value = 'assets/img/combo-platter.jpg';
      catForm.elements.sort_order.value = (state.categories.length + 1) * 10;
      catForm.elements.is_active.checked = true;
      deleteCatModalBtn.hidden = true;
    }
    catModal.showModal();
  }

  catPhotoPreset.addEventListener('change', () => {
    if (catPhotoPreset.value) catForm.elements.image_url.value = catPhotoPreset.value;
  });

  catForm.addEventListener('submit', async e => {
    e.preventDefault();
    const payload = {
      id: catForm.elements.id.value.trim() || undefined,
      name_ru: catForm.elements.name_ru.value.trim(),
      name_kz: catForm.elements.name_kz.value.trim() || catForm.elements.name_ru.value.trim(),
      image_url: catForm.elements.image_url.value.trim() || 'assets/img/combo-platter.jpg',
      sort_order: Number(catForm.elements.sort_order.value) || 100,
      is_active: catForm.elements.is_active.checked,
    };
    try {
      let saved;
      if (state.demo) {
        saved = { ...payload, id: payload.id || `cat-${Date.now()}` };
      } else {
        const res = await apiCall('save-category', payload);
        saved = res.category;
      }
      const idx = state.categories.findIndex(c => c.id === saved.id);
      if (idx >= 0) state.categories[idx] = saved;
      else state.categories.push(saved);
      state.categories.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      catModal.close();
      renderAll();
      showToast('Категория сохранена ✓');
    } catch {
      showToast('Ошибка при сохранении категории');
    }
  });

  deleteCatModalBtn.addEventListener('click', async () => {
    const id = catForm.elements.id.value;
    const count = state.items.filter(i => i.category_id === id).length;
    const msg = count
      ? `Удалить категорию вместе со всеми ${count} блюдами внутри?`
      : 'Удалить эту категорию?';
    if (!id || !confirm(msg)) return;
    try {
      if (!state.demo) await apiCall('delete-category', { id });
      state.categories = state.categories.filter(c => c.id !== id);
      state.items = state.items.filter(i => i.category_id !== id);
      catModal.close();
      renderAll();
      showToast('Категория удалена');
    } catch {
      showToast('Ошибка удаления категории');
    }
  });

  document.querySelector('[data-new-category]').addEventListener('click', () => openCatModal(null));
  document.querySelectorAll('[data-close-cat-modal]').forEach(b => b.addEventListener('click', () => catModal.close()));

  /* ==================== SETTINGS ==================== */
  function renderSettings() {
    if (!state.settings) return;
    Object.entries(state.settings).forEach(([k, v]) => {
      if (settingsForm.elements[k]) settingsForm.elements[k].value = v ?? '';
    });
  }

  settingsForm.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(settingsForm);
    const payload = {
      whatsapp_phone: String(fd.get('whatsapp_phone') || '').trim(),
      phone_primary: String(fd.get('phone_primary') || '').trim(),
      phone_secondary: String(fd.get('phone_secondary') || '').trim(),
      address_ru: String(fd.get('address_ru') || '').trim(),
      address_kz: String(fd.get('address_kz') || '').trim(),
      hours: String(fd.get('hours') || '').trim(),
      delivery_threshold: Number(fd.get('delivery_threshold')) || 5000,
      delivery_fee_standard: Number(fd.get('delivery_fee_standard')) || 800,
      delivery_fee_discounted: Number(fd.get('delivery_fee_discounted')) || 500,
    };
    try {
      if (state.demo) {
        state.settings = payload;
      } else {
        const res = await apiCall('save-settings', payload);
        state.settings = res.settings;
      }
      showToast('Настройки сохранены ✓');
    } catch {
      showToast('Ошибка сохранения настроек');
    }
  });

  /* ==================== FILTERS ==================== */
  searchInput.addEventListener('input', () => {
    state.search = searchInput.value;
    renderItems();
  });

  catFilterSelect.addEventListener('change', () => {
    state.catFilter = catFilterSelect.value;
    renderItems();
  });

  document.querySelectorAll('[data-status-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.statusFilter = btn.dataset.statusFilter;
      document.querySelectorAll('[data-status-filter]').forEach(b => b.classList.toggle('is-active', b === btn));
      renderItems();
    });
  });

  boot();
})();
