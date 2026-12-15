(() => {
  let { CONFIG, HERO_SLIDES, CATEGORIES, ITEMS, UI } = window.MANGAL_DATA;

  const state = {
    lang: 'ru',
    view: 'home',
    mode: 'delivery',
    timeMode: 'asap',
    payment: 'Kaspi QR / Перевод',
    heroIdx: 0,
    searchQuery: '',
    activeCategory: CATEGORIES[0].id,
    sheetItemId: null,
    sheetVariantId: null,
    cart: loadCart(), // { [cartKey]: { itemId, variantId, label, price, qty } }
  };

  function loadCart() {
    try {
      const raw = localStorage.getItem('mangal_city_cart_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveCart() {
    try {
      localStorage.setItem('mangal_city_cart_v1', JSON.stringify(state.cart));
    } catch {
      // ignore storage errors on restricted contexts
    }
  }

  function fmtPrice(num) {
    return `${Number(num).toLocaleString('ru-RU').replace(/,/g, ' ')} ₸`;
  }

  function getItem(id) {
    return ITEMS.find(i => i.id === id);
  }

  function getCategory(id) {
    return CATEGORIES.find(c => c.id === id);
  }

  function getCartKey(itemId, variantId) {
    return variantId ? `${itemId}__${variantId}` : itemId;
  }

  function getItemTotalQty(itemId) {
    return Object.values(state.cart)
      .filter(entry => entry.itemId === itemId)
      .reduce((sum, entry) => sum + entry.qty, 0);
  }

  function getCartStats() {
    const entries = Object.values(state.cart);
    const count = entries.reduce((sum, e) => sum + e.qty, 0);
    const total = entries.reduce((sum, e) => sum + e.price * e.qty, 0);
    const { threshold, feeStandard, feeDiscounted } = CONFIG.delivery;
    const isDiscounted = total >= threshold;
    const remaining = Math.max(0, threshold - total);
    const deliveryFee = isDiscounted ? feeDiscounted : feeStandard;
    const saved = isDiscounted ? feeStandard - feeDiscounted : 0;
    return { entries, count, total, isDiscounted, remaining, deliveryFee, saved, threshold };
  }

  const promoToastEl = document.querySelector('[data-promo-toast]');
  let promoToastTimer;
  let wasPromoUnlocked = getCartStats().isDiscounted;

  function showPromoToast(text) {
    if (!promoToastEl) return;
    promoToastEl.textContent = text;
    promoToastEl.hidden = false;
    clearTimeout(promoToastTimer);
    promoToastTimer = setTimeout(() => { promoToastEl.hidden = true; }, 3800);
  }

  function addToCart(itemId, variantId = null) {
    const item = getItem(itemId);
    if (!item || item.available === false) return;
    let vId = variantId;
    let label = item.unit || '';
    let price = item.price;

    if (item.variants?.length) {
      const variant = item.variants.find(v => v.id === vId) || item.variants[0];
      vId = variant.id;
      label = variant.label;
      price = variant.price;
    }

    const key = getCartKey(itemId, vId);
    if (state.cart[key]) {
      state.cart[key].qty += 1;
    } else {
      state.cart[key] = { itemId, variantId: vId, label, price, qty: 1 };
    }
    saveCart();
    syncAllCartUI();
    const nowUnlocked = getCartStats().isDiscounted;
    if (!wasPromoUnlocked && nowUnlocked) {
      showPromoToast(`🎉 ${UI[state.lang].promoUnlocked}`);
    }
    wasPromoUnlocked = nowUnlocked;
  }

  function updateQty(key, delta) {
    const entry = state.cart[key];
    if (!entry) return;
    entry.qty += delta;
    if (entry.qty <= 0) {
      delete state.cart[key];
    }
    saveCart();
    syncAllCartUI();
    const nowUnlocked = getCartStats().isDiscounted;
    if (!wasPromoUnlocked && nowUnlocked) {
      showPromoToast(`🎉 ${UI[state.lang].promoUnlocked}`);
    }
    wasPromoUnlocked = nowUnlocked;
  }

  function decrementItemSimple(itemId) {
    const keys = Object.keys(state.cart).filter(k => state.cart[k].itemId === itemId);
    if (!keys.length) return;
    updateQty(keys[keys.length - 1], -1);
  }

  /* ==================== HERO CAROUSEL ==================== */
  const heroTrack = document.querySelector('[data-hero-track]');
  const heroDots = document.querySelector('[data-hero-dots]');
  let heroTimer;

  function renderHero() {
    heroTrack.replaceChildren(
      ...HERO_SLIDES.map((slide, idx) => {
        const el = document.createElement('div');
        el.className = `hero-slide${idx === state.heroIdx ? ' is-active' : ''}`;
        const img = document.createElement('img');
        img.src = slide.image;
        img.alt = slide.title[state.lang];
        if (idx === 0) img.setAttribute('fetchpriority', 'high');
        el.append(img);
        return el;
      })
    );

    heroDots.replaceChildren(
      ...HERO_SLIDES.map((_, idx) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = `hero-dot${idx === state.heroIdx ? ' is-active' : ''}`;
        dot.setAttribute('aria-label', `Слайд ${idx + 1}`);
        dot.addEventListener('click', () => {
          setHeroSlide(idx);
          restartHeroTimer();
        });
        return dot;
      })
    );
  }

  function setHeroSlide(idx) {
    state.heroIdx = idx % HERO_SLIDES.length;
    heroTrack.querySelectorAll('.hero-slide').forEach((s, i) => s.classList.toggle('is-active', i === state.heroIdx));
    heroDots.querySelectorAll('.hero-dot').forEach((d, i) => d.classList.toggle('is-active', i === state.heroIdx));
  }

  function restartHeroTimer() {
    clearInterval(heroTimer);
    heroTimer = setInterval(() => setHeroSlide(state.heroIdx + 1), 5000);
  }

  /* ==================== RENDER HELPERS ==================== */
  function createCategoryTile(cat, onClick) {
    const count = ITEMS.filter(i => i.category === cat.id).length;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-tile';
    btn.innerHTML = `
      <div class="cat-tile__media">
        <img src="${cat.image}" alt="${cat.name[state.lang]}" loading="lazy">
        <span class="cat-tile__count">${count}</span>
      </div>
      <span class="cat-tile__name">${cat.name[state.lang]}</span>
    `;
    btn.addEventListener('click', onClick);
    return btn;
  }

  function renderCardAction(container, item) {
    const qty = getItemTotalQty(item.id);
    container.replaceChildren();

    if (qty > 0 && !item.variants?.length) {
      const key = getCartKey(item.id, null);
      const stepper = document.createElement('div');
      stepper.className = 'pill-stepper';
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.textContent = '−';
      minus.setAttribute('aria-label', 'Уменьшить');
      minus.addEventListener('click', e => {
        e.stopPropagation();
        updateQty(key, -1);
      });
      const num = document.createElement('span');
      num.textContent = String(qty);
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.textContent = '+';
      plus.setAttribute('aria-label', 'Увеличить');
      plus.addEventListener('click', e => {
        e.stopPropagation();
        addToCart(item.id);
      });
      stepper.append(minus, num, plus);
      container.append(stepper);
      return;
    }

    if (qty > 0 && item.variants?.length) {
      const stepper = document.createElement('div');
      stepper.className = 'pill-stepper';
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.textContent = '−';
      minus.addEventListener('click', e => {
        e.stopPropagation();
        decrementItemSimple(item.id);
      });
      const num = document.createElement('span');
      num.textContent = String(qty);
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.textContent = '+';
      plus.addEventListener('click', e => {
        e.stopPropagation();
        openDishSheet(item.id);
      });
      stepper.append(minus, num, plus);
      container.append(stepper);
      return;
    }

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'add-circle';
    addBtn.textContent = '+';
    addBtn.setAttribute('aria-label', `Добавить ${item.name}`);
    addBtn.addEventListener('click', e => {
      e.stopPropagation();
      if (item.variants?.length) {
        openDishSheet(item.id);
      } else {
        addToCart(item.id);
      }
    });
    container.append(addBtn);
  }

  function createDishCard(item) {
    const isFrozen = item.available === false;
    const card = document.createElement('article');
    card.className = `dish-card${isFrozen ? ' is-frozen' : ''}`;
    card.dataset.itemId = item.id;
    const pricePrefix = item.variants?.length ? 'от ' : '';
    const t = UI[state.lang];
    card.innerHTML = `
      <div class="dish-media">
        <img src="${item.image}" alt="${item.name}" loading="lazy">
        ${item.hit && !isFrozen ? '<span class="dish-badge">Хит</span>' : ''}
        ${isFrozen ? `<div class="dish-frozen-overlay"><span class="dish-frozen-pill">${t.unavailableBadge}</span></div>` : `<div class="card-action" data-card-action="${item.id}"></div>`}
      </div>
      <h4 class="dish-title">${item.name}</h4>
      <div class="dish-meta-row">
        <span class="dish-price">${pricePrefix}${fmtPrice(item.price)}</span>
        ${item.unit ? `<span class="dish-unit">${item.unit}</span>` : ''}
      </div>
    `;
    const actionSlot = card.querySelector('[data-card-action]');
    if (actionSlot) renderCardAction(actionSlot, item);
    card.addEventListener('click', () => openDishSheet(item.id));
    return card;
  }

  /* ==================== HOME, CATALOG & MENU RENDER ==================== */
  const homeCatsEl = document.querySelector('[data-home-cats]');
  const homeHitsEl = document.querySelector('[data-home-hits]');
  const catalogCatsEl = document.querySelector('[data-catalog-cats]');
  const menuSectionsEl = document.querySelector('[data-menu-sections]');
  const menuCatPillsEl = document.querySelector('[data-menu-cat-pills]');
  const menuCatBarEl = document.querySelector('[data-menu-cat-bar]');

  function jumpToCategory(catId) {
    switchView('menu');
    requestAnimationFrame(() => {
      const target = document.getElementById(`cat-${catId}`);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveCategoryPill(catId);
    });
  }

  function renderHome() {
    homeCatsEl.replaceChildren(
      ...CATEGORIES.map(cat => createCategoryTile(cat, () => jumpToCategory(cat.id)))
    );

    const hits = ITEMS.filter(i => i.hit && i.available !== false);
    homeHitsEl.replaceChildren(...hits.map(createDishCard));
  }

  function renderMenu() {
    const t = UI[state.lang];
    menuSectionsEl.replaceChildren(
      ...CATEGORIES.map(cat => {
        const list = ITEMS.filter(i => i.category === cat.id);
        const sec = document.createElement('section');
        sec.className = 'menu-section';
        sec.id = `cat-${cat.id}`;
        sec.dataset.catSection = cat.id;

        const head = document.createElement('div');
        head.className = 'menu-section__head';
        head.innerHTML = `<h3>${cat.name[state.lang]}</h3><span class="menu-section__count">${t.itemsCount(list.length)}</span>`;

        const grid = document.createElement('div');
        grid.className = 'dish-grid';
        grid.append(...list.map(createDishCard));

        sec.append(head, grid);
        return sec;
      })
    );

    menuCatPillsEl.replaceChildren(
      ...CATEGORIES.map(cat => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `cat-pill${cat.id === state.activeCategory ? ' is-active' : ''}`;
        btn.dataset.catPill = cat.id;
        btn.textContent = cat.name[state.lang];
        btn.addEventListener('click', () => {
          const sec = document.getElementById(`cat-${cat.id}`);
          sec?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          setActiveCategoryPill(cat.id);
        });
        return btn;
      })
    );
  }

  function setActiveCategoryPill(catId) {
    state.activeCategory = catId;
    menuCatPillsEl.querySelectorAll('.cat-pill').forEach(pill => {
      const active = pill.dataset.catPill === catId;
      pill.classList.toggle('is-active', active);
      if (active) pill.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
  }

  // Scroll-spy for bottom category pills when in Menu view
  let scrollSpyRaf = 0;
  window.addEventListener('scroll', () => {
    if (state.view !== 'menu' || scrollSpyRaf) return;
    scrollSpyRaf = requestAnimationFrame(() => {
      scrollSpyRaf = 0;
      const sections = document.querySelectorAll('[data-cat-section]');
      let current = CATEGORIES[0].id;
      for (const sec of sections) {
        if (sec.getBoundingClientRect().top <= 125) {
          current = sec.dataset.catSection;
        }
      }
      if (current !== state.activeCategory) setActiveCategoryPill(current);
    });
  }, { passive: true });

  /* ==================== CATALOG & LIVE SEARCH ==================== */
  const searchInput = document.getElementById('catalog-search');
  const clearSearchBtn = document.querySelector('[data-clear-search]');
  const searchResultsWrap = document.querySelector('[data-search-results-wrap]');
  const searchResultsEl = document.querySelector('[data-search-results]');
  const searchCountEl = document.querySelector('[data-search-count]');
  const searchEmptyEl = document.querySelector('[data-search-empty]');

  function renderCatalog() {
    const q = state.searchQuery.trim().toLowerCase();
    clearSearchBtn.hidden = !q;

    const matchingCats = q
      ? CATEGORIES.filter(c => c.name.ru.toLowerCase().includes(q) || c.name.kz.toLowerCase().includes(q))
      : CATEGORIES;

    catalogCatsEl.replaceChildren(
      ...matchingCats.map(cat => createCategoryTile(cat, () => jumpToCategory(cat.id)))
    );

    if (!q) {
      searchResultsWrap.hidden = true;
      searchEmptyEl.hidden = true;
      return;
    }

    const matchingItems = ITEMS.filter(i => {
      const cat = getCategory(i.category);
      const hay = `${i.name} ${i.desc || ''} ${cat?.name.ru || ''} ${cat?.name.kz || ''}`.toLowerCase();
      return hay.includes(q);
    });

    if (matchingItems.length) {
      searchResultsWrap.hidden = false;
      searchEmptyEl.hidden = true;
      searchCountEl.textContent = state.lang === 'kz' ? `Табылды: ${matchingItems.length}` : `Найдено блюд: ${matchingItems.length}`;
      searchResultsEl.replaceChildren(...matchingItems.map(createDishCard));
    } else {
      searchResultsWrap.hidden = true;
      searchEmptyEl.hidden = matchingCats.length > 0;
    }
  }

  searchInput?.addEventListener('input', () => {
    state.searchQuery = searchInput.value;
    renderCatalog();
  });

  clearSearchBtn?.addEventListener('click', () => {
    state.searchQuery = '';
    searchInput.value = '';
    renderCatalog();
    searchInput.focus();
  });

  /* ==================== DISH DETAIL BOTTOM-SHEET ==================== */
  const dishSheet = document.getElementById('dish-sheet');
  const sheetImg = dishSheet.querySelector('[data-sheet-img]');
  const sheetUnit = dishSheet.querySelector('[data-sheet-unit]');
  const sheetCat = dishSheet.querySelector('[data-sheet-cat]');
  const sheetTitle = dishSheet.querySelector('[data-sheet-title]');
  const sheetDesc = dishSheet.querySelector('[data-sheet-desc]');
  const sheetVariantsWrap = dishSheet.querySelector('[data-sheet-variants-wrap]');
  const sheetVariantsEl = dishSheet.querySelector('[data-sheet-variants]');
  const sheetPrice = dishSheet.querySelector('[data-sheet-price]');
  const sheetCtaSlot = dishSheet.querySelector('[data-sheet-cta-slot]');
  const sheetCartCount = dishSheet.querySelector('[data-sheet-cart-count]');

  function openDishSheet(itemId) {
    const item = getItem(itemId);
    if (!item) return;
    state.sheetItemId = itemId;
    state.sheetVariantId = item.variants?.length ? item.variants[0].id : null;

    const cat = getCategory(item.category);
    sheetImg.src = item.image;
    sheetImg.alt = item.name;
    sheetUnit.textContent = item.unit || '';
    sheetUnit.hidden = !item.unit;
    sheetCat.textContent = cat ? cat.name[state.lang] : '';
    sheetTitle.textContent = item.name;
    sheetDesc.textContent = item.desc || '';

    renderSheetVariants(item);
    renderSheetFooter(item);
    dishSheet.showModal();
  }

  function renderSheetVariants(item) {
    if (!item.variants?.length) {
      sheetVariantsWrap.hidden = true;
      return;
    }
    sheetVariantsWrap.hidden = false;
    sheetVariantsEl.replaceChildren(
      ...item.variants.map(v => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `variant-pill${v.id === state.sheetVariantId ? ' is-active' : ''}`;
        btn.textContent = `${v.label} · ${fmtPrice(v.price)}`;
        btn.addEventListener('click', () => {
          state.sheetVariantId = v.id;
          renderSheetVariants(item);
          renderSheetFooter(item);
        });
        return btn;
      })
    );
  }

  function renderSheetFooter(item) {
    const t = UI[state.lang];
    const variant = item.variants?.find(v => v.id === state.sheetVariantId);
    const activePrice = variant ? variant.price : item.price;
    const key = getCartKey(item.id, state.sheetVariantId);
    const entry = state.cart[key];

    sheetPrice.textContent = fmtPrice(activePrice);
    sheetCtaSlot.replaceChildren();

    if (item.available === false) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sheet-add-btn sheet-add-btn--disabled';
      btn.disabled = true;
      btn.textContent = t.unavailableBadge;
      sheetCtaSlot.append(btn);
      return;
    }

    if (entry && entry.qty > 0) {
      const stepper = document.createElement('div');
      stepper.className = 'sheet-stepper';
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.textContent = '−';
      minus.addEventListener('click', () => updateQty(key, -1));
      const num = document.createElement('span');
      num.textContent = String(entry.qty);
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.textContent = '+';
      plus.addEventListener('click', () => addToCart(item.id, state.sheetVariantId));
      stepper.append(minus, num, plus);
      sheetCtaSlot.append(stepper);
    } else {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sheet-add-btn';
      btn.textContent = `+ ${t.addToCart}`;
      btn.addEventListener('click', () => addToCart(item.id, state.sheetVariantId));
      sheetCtaSlot.append(btn);
    }
  }

  dishSheet.querySelector('[data-close-sheet]').addEventListener('click', () => dishSheet.close());
  dishSheet.addEventListener('click', e => {
    if (e.target === dishSheet) dishSheet.close();
  });
  dishSheet.querySelector('[data-sheet-goto-cart]').addEventListener('click', () => {
    dishSheet.close();
    switchView('cart');
  });

  /* ==================== CART & CHECKOUT ==================== */
  const cartEmptyEl = document.querySelector('[data-cart-empty]');
  const cartFilledEl = document.querySelector('[data-cart-filled]');
  const cartListEl = document.querySelector('[data-cart-list]');
  const cartUpsellEl = document.querySelector('[data-cart-upsell]');
  const cartSubtotalEl = document.querySelector('[data-cart-subtotal]');
  const cartDeliveryFeeEl = document.querySelector('[data-cart-delivery-fee]');
  const cartGrandTotalEl = document.querySelector('[data-cart-grand-total]');
  const cartCtaTotalEl = document.querySelector('[data-cart-cta-total]');
  const clearCartBtn = document.querySelector('[data-clear-cart]');
  const navCartCountEl = document.querySelector('[data-nav-cart-count]');
  const navCartTotalEl = document.querySelector('[data-nav-cart-total]');
  const navCartTabBtn = document.querySelector('.tab-btn--cart');
  const checkoutSubtotalEl = document.querySelector('[data-checkout-subtotal]');
  const checkoutDeliveryFeeEl = document.querySelector('[data-checkout-delivery-fee]');
  const checkoutGrandTotalEl = document.querySelector('[data-checkout-grand-total]');
  const checkoutTotalEl = document.querySelector('[data-checkout-total]');

  const UPSELL_IDS = ['sauce-shashlik', 'dr-saryagash', 'lem-mango-passion', 'tea-tashkent', 'side-fries'];

  function renderDeliveryFeeHtml(stats, isDeliveryMode) {
    const t = UI[state.lang];
    if (!isDeliveryMode) {
      return `<span class="fee-new">${t.pickupFreeLabel} (0 ₸)</span>`;
    }
    if (stats.isDiscounted) {
      return `<span class="fee-old">${fmtPrice(CONFIG.delivery.feeStandard)}</span><span class="fee-new">${fmtPrice(stats.deliveryFee)}</span><span class="fee-badge">−${fmtPrice(stats.saved)}</span>`;
    }
    return fmtPrice(stats.deliveryFee);
  }

  function updatePromoCards(stats) {
    const t = UI[state.lang];
    const pct = Math.min(100, Math.round((stats.total / stats.threshold) * 100));
    document.querySelectorAll('[data-promo-card]').forEach(card => {
      card.classList.toggle('is-unlocked', stats.isDiscounted);
      const iconEl = card.querySelector('[data-promo-icon]');
      const titleEl = card.querySelector('[data-promo-title]');
      const subEl = card.querySelector('[data-promo-sub]');
      const fillEl = card.querySelector('[data-promo-fill]');
      const statusEl = card.querySelector('[data-promo-status]');

      if (iconEl) iconEl.textContent = stats.isDiscounted ? '🎉' : '🚚';
      if (titleEl) titleEl.textContent = stats.isDiscounted ? t.promoUnlocked : t.promoNeed(fmtPrice(stats.remaining));
      if (subEl) subEl.textContent = stats.isDiscounted ? t.promoUnlockedSub : t.promoNeedSub;
      if (fillEl) fillEl.style.width = `${pct}%`;
      if (statusEl) {
        statusEl.textContent = stats.isDiscounted
          ? '−300 ₸ ✓'
          : `${fmtPrice(stats.total)} / ${fmtPrice(stats.threshold)}`;
      }
    });
  }

  function updateCheckoutTotals() {
    const stats = getCartStats();
    const isDelivery = state.mode === 'delivery';
    const grand = stats.total + (isDelivery ? stats.deliveryFee : 0);
    if (checkoutSubtotalEl) checkoutSubtotalEl.textContent = fmtPrice(stats.total);
    if (checkoutDeliveryFeeEl) checkoutDeliveryFeeEl.innerHTML = renderDeliveryFeeHtml(stats, isDelivery);
    if (checkoutGrandTotalEl) checkoutGrandTotalEl.textContent = fmtPrice(grand);
    if (checkoutTotalEl) checkoutTotalEl.textContent = fmtPrice(grand);
  }

  function renderCart() {
    const stats = getCartStats();
    const { entries, count, total, deliveryFee } = stats;
    const isEmpty = count === 0;
    cartEmptyEl.hidden = !isEmpty;
    cartFilledEl.hidden = isEmpty;
    clearCartBtn.hidden = isEmpty;

    const cartGrand = total + deliveryFee;
    cartSubtotalEl.textContent = fmtPrice(total);
    if (cartDeliveryFeeEl) cartDeliveryFeeEl.innerHTML = renderDeliveryFeeHtml(stats, true);
    if (cartGrandTotalEl) cartGrandTotalEl.textContent = fmtPrice(cartGrand);
    cartCtaTotalEl.textContent = fmtPrice(total);
    updatePromoCards(stats);
    updateCheckoutTotals();

    if (isEmpty) return;

    cartListEl.replaceChildren(
      ...entries.map(entry => {
        const item = getItem(entry.itemId);
        if (!item) return document.createTextNode('');
        const key = getCartKey(entry.itemId, entry.variantId);
        const row = document.createElement('div');
        row.className = 'cart-item';
        row.innerHTML = `
          <img class="cart-item__img" src="${item.image}" alt="${item.name}">
          <div>
            <h4 class="cart-item__title">${item.name}</h4>
            ${entry.label ? `<span class="cart-item__variant">${entry.label}</span>` : ''}
            <span class="cart-item__price">${fmtPrice(entry.price * entry.qty)}</span>
          </div>
          <div class="pill-stepper">
            <button type="button" data-dec aria-label="Уменьшить">−</button>
            <span>${entry.qty}</span>
            <button type="button" data-inc aria-label="Увеличить">+</button>
          </div>
        `;
        row.querySelector('[data-dec]').addEventListener('click', () => updateQty(key, -1));
        row.querySelector('[data-inc]').addEventListener('click', () => updateQty(key, 1));
        return row;
      })
    );

    cartUpsellEl.replaceChildren(
      ...UPSELL_IDS.map(id => {
        const item = getItem(id);
        if (!item) return document.createTextNode('');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'upsell-card';
        btn.innerHTML = `
          <img src="${item.image}" alt="${item.name}">
          <div>
            <span class="upsell-card__name">${item.name}</span>
            <span class="upsell-card__price">+ ${fmtPrice(item.price)}</span>
          </div>
        `;
        btn.addEventListener('click', () => addToCart(item.id));
        return btn;
      })
    );
  }

  function syncAllCartUI() {
    const { count, total } = getCartStats();

    // Update bottom nav cart tab
    navCartCountEl.textContent = String(count);
    navCartCountEl.hidden = count === 0;
    navCartTotalEl.textContent = count > 0 ? fmtPrice(total) : UI[state.lang].navCart;
    navCartTabBtn.classList.toggle('has-items', count > 0);

    // Update dish sheet badge & CTA if open
    sheetCartCount.textContent = String(count);
    sheetCartCount.hidden = count === 0;
    if (dishSheet.open && state.sheetItemId) {
      const item = getItem(state.sheetItemId);
      if (item) renderSheetFooter(item);
    }

    // Update all dish card floating buttons across views
    document.querySelectorAll('[data-card-action]').forEach(el => {
      const item = getItem(el.dataset.cardAction);
      if (item) renderCardAction(el, item);
    });

    renderCart();
  }

  clearCartBtn?.addEventListener('click', () => {
    state.cart = {};
    wasPromoUnlocked = false;
    saveCart();
    syncAllCartUI();
  });

  document.querySelector('[data-open-checkout]')?.addEventListener('click', () => {
    if (getCartStats().count === 0) return;
    switchView('checkout');
  });

  /* ==================== CHECKOUT 3-WAY MODE + TIME + WHATSAPP ==================== */
  const segBtns = document.querySelectorAll('.seg-btn');
  const modeBlocks = document.querySelectorAll('[data-mode-block]');
  const timeModeBtns = document.querySelectorAll('[data-time-mode]');
  const exactTimeWrap = document.querySelector('[data-exact-time-wrap]');
  const desiredTimeInput = document.querySelector('input[name="desiredTime"]');
  const paymentBtns = document.querySelectorAll('[data-payment]');
  const formErrorEl = document.querySelector('[data-form-error]');
  const checkoutSubmitLabel = document.querySelector('[data-checkout-submit-label]');
  const checkoutForm = document.getElementById('checkout-form');
  const orderSheet = document.getElementById('order-sheet');
  const orderPreviewEl = document.querySelector('[data-order-preview]');
  const waSendLink = document.querySelector('[data-wa-send-link]');
  const copyOrderBtn = document.querySelector('[data-copy-order]');

  function setFulfillmentMode(mode) {
    state.mode = mode;
    segBtns.forEach(b => b.classList.toggle('is-active', b.dataset.mode === mode));
    modeBlocks.forEach(blk => {
      blk.hidden = blk.dataset.modeBlock !== mode;
    });
    if (formErrorEl) formErrorEl.hidden = true;
    const t = UI[state.lang];
    checkoutSubmitLabel.textContent =
      mode === 'delivery' ? t.submitDelivery : mode === 'pickup' ? t.submitPickup : t.submitDinein;
    updateCheckoutTotals();
  }

  function setTimeMode(tMode) {
    state.timeMode = tMode;
    timeModeBtns.forEach(b => b.classList.toggle('is-active', b.dataset.timeMode === tMode));
    if (exactTimeWrap) exactTimeWrap.hidden = tMode !== 'exact';
    if (formErrorEl) formErrorEl.hidden = true;
  }

  segBtns.forEach(btn => btn.addEventListener('click', () => setFulfillmentMode(btn.dataset.mode)));
  timeModeBtns.forEach(btn => btn.addEventListener('click', () => setTimeMode(btn.dataset.timeMode)));
  paymentBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      state.payment = btn.dataset.payment;
      paymentBtns.forEach(b => b.classList.toggle('is-active', b === btn));
    });
  });

  function isWithinWorkingHours(timeStr) {
    if (!/^\d{2}:\d{2}$/.test(timeStr)) return false;
    const [h, m] = timeStr.split(':').map(Number);
    const mins = h * 60 + m;
    return mins >= 11 * 60 && mins <= 23 * 60;
  }

  checkoutForm?.addEventListener('submit', e => {
    e.preventDefault();
    const { entries, total } = getCartStats();
    if (!entries.length) return;

    const t = UI[state.lang];
    const fd = new FormData(checkoutForm);
    const name = String(fd.get('name') || '').trim();
    const phone = String(fd.get('phone') || '').trim();
    const street = String(fd.get('street') || '').trim();
    const house = String(fd.get('house') || '').trim();
    const tableInfo = String(fd.get('table') || '').trim();
    const desiredTime = String(fd.get('desiredTime') || '').trim();
    const comment = String(fd.get('comment') || '').trim();

    if (!name || !phone || (state.mode === 'delivery' && (!street || !house))) {
      formErrorEl.textContent = t.errRequired;
      formErrorEl.hidden = false;
      formErrorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (state.timeMode === 'exact' && !isWithinWorkingHours(desiredTime)) {
      formErrorEl.textContent = t.errTimeRange;
      formErrorEl.hidden = false;
      formErrorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    formErrorEl.hidden = true;

    const modeTitle =
      state.mode === 'delivery' ? 'Доставка' : state.mode === 'pickup' ? 'Самовывоз (27 мкр, 71)' : 'На месте в зале (27 мкр, 71)';

    const timeText = state.timeMode === 'exact' ? `к ${desiredTime}` : 'Как можно быстрее';

    const lines = [
      `🔥 *Новый заказ — MANGAL CITY*`,
      `📌 *Формат:* ${modeTitle}`,
      `🕒 *Время:* ${timeText}`,
      `👤 *Клиент:* ${name}`,
      `📞 *Телефон:* ${phone}`,
    ];

    if (state.mode === 'delivery') {
      const addr = [
        street,
        house ? `д. ${house}` : '',
        fd.get('apt') ? `кв. ${String(fd.get('apt')).trim()}` : '',
        fd.get('entrance') ? `подъезд ${String(fd.get('entrance')).trim()}` : '',
        fd.get('floor') ? `этаж ${String(fd.get('floor')).trim()}` : '',
      ].filter(Boolean).join(', ');
      lines.push(`📍 *Адрес:* ${addr}`);
    } else if (state.mode === 'dinein' && tableInfo) {
      lines.push(`🪑 *Столик / гости:* ${tableInfo}`);
    }

    lines.push(`💳 *Оплата:* ${state.payment}`, '', '🍽 *Состав заказа:*');
    entries.forEach((entry, idx) => {
      const item = getItem(entry.itemId);
      const vText = entry.label ? ` (${entry.label})` : '';
      lines.push(`${idx + 1}. ${item?.name || entry.itemId}${vText} × ${entry.qty} — ${fmtPrice(entry.price * entry.qty)}`);
    });

    const stats = getCartStats();
    if (state.mode === 'delivery') {
      const deliveryNote = stats.isDiscounted
        ? `${fmtPrice(stats.deliveryFee)} (акция от 5 000 ₸, экономия 300 ₸)`
        : fmtPrice(stats.deliveryFee);
      lines.push(
        '',
        `Сумма блюд: ${fmtPrice(stats.total)}`,
        `🚚 Доставка: ${deliveryNote}`,
        `💰 *Итого к оплате:* ${fmtPrice(stats.total + stats.deliveryFee)}`
      );
    } else {
      lines.push('', `💰 *Итого к оплате:* ${fmtPrice(stats.total)}`);
    }
    if (comment) lines.push(`💬 *Комментарий:* ${comment}`);

    const messageText = lines.join('\n');
    const waUrl = `https://wa.me/${CONFIG.whatsappPhone}?text=${encodeURIComponent(messageText)}`;

    orderPreviewEl.textContent = messageText;
    waSendLink.href = waUrl;
    orderSheet.showModal();
  });

  orderSheet.querySelector('[data-close-order]').addEventListener('click', () => orderSheet.close());
  orderSheet.addEventListener('click', e => {
    if (e.target === orderSheet) orderSheet.close();
  });
  copyOrderBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(orderPreviewEl.textContent);
      const prev = copyOrderBtn.textContent;
      copyOrderBtn.textContent = 'Скопировано ✓';
      setTimeout(() => { copyOrderBtn.textContent = prev; }, 2000);
    } catch {
      // ignore
    }
  });

  /* ==================== ABOUT SHEET ==================== */
  const aboutSheet = document.getElementById('about-sheet');
  document.querySelector('[data-open-about]')?.addEventListener('click', () => aboutSheet.showModal());
  aboutSheet.querySelector('[data-close-about]')?.addEventListener('click', () => aboutSheet.close());
  aboutSheet.addEventListener('click', e => {
    if (e.target === aboutSheet) aboutSheet.close();
  });

  /* ==================== VIEW SWITCHING & LANGUAGE ==================== */
  const views = document.querySelectorAll('.view');
  const tabBtns = document.querySelectorAll('.bottom-nav .tab-btn');

  function switchView(viewName) {
    state.view = viewName;
    views.forEach(v => v.classList.toggle('is-active', v.dataset.view === viewName));
    const navMatch = viewName === 'checkout' ? 'cart' : viewName;
    tabBtns.forEach(b => b.classList.toggle('is-active', b.dataset.switchView === navMatch));
    menuCatBarEl.hidden = viewName !== 'menu';
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  document.querySelectorAll('[data-switch-view]').forEach(el => {
    el.addEventListener('click', () => switchView(el.dataset.switchView));
  });

  document.querySelectorAll('[data-goto-search]').forEach(el => {
    el.addEventListener('click', () => {
      switchView('catalog');
      setTimeout(() => searchInput?.focus(), 60);
    });
  });

  function applyLanguage(lang) {
    state.lang = lang;
    document.documentElement.lang = lang === 'kz' ? 'kk' : 'ru';
    const t = UI[lang];
    document.querySelectorAll('.lang-btn').forEach(b => b.classList.toggle('is-active', b.dataset.lang === lang));
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.dataset.i18n;
      if (typeof t[key] === 'string') el.textContent = t[key];
    });
    if (searchInput) searchInput.placeholder = t.searchPlaceholder;
    const commentArea = checkoutForm?.querySelector('textarea[name="comment"]');
    if (commentArea) commentArea.placeholder = t.commentPlaceholder;

    renderHome();
    renderCatalog();
    renderMenu();
    setFulfillmentMode(state.mode);
    syncAllCartUI();
  }

  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.addEventListener('click', () => applyLanguage(btn.dataset.lang));
  });

  /* ==================== LIVE SUPABASE HYDRATION ==================== */
  async function hydrateLiveMenu() {
    if (location.protocol === 'file:') return;
    try {
      const res = await fetch('/api/menu', { headers: { Accept: 'application/json' } });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.categories) && data.categories.length) {
        CATEGORIES = data.categories;
        if (!CATEGORIES.some(c => c.id === state.activeCategory)) {
          state.activeCategory = CATEGORIES[0].id;
        }
      }
      if (Array.isArray(data.items) && data.items.length) {
        ITEMS = data.items;
        // Remove any items from cart that were deleted or frozen in admin
        let cartChanged = false;
        Object.keys(state.cart).forEach(key => {
          const item = getItem(state.cart[key].itemId);
          if (!item || item.available === false) {
            delete state.cart[key];
            cartChanged = true;
          }
        });
        if (cartChanged) saveCart();
      }
      if (data.settings) {
        const s = data.settings;
        CONFIG = {
          ...CONFIG,
          whatsappPhone: s.whatsappPhone || CONFIG.whatsappPhone,
          address: s.address || CONFIG.address,
          hours: s.hours || CONFIG.hours,
          delivery: s.delivery || CONFIG.delivery,
        };
        const d = CONFIG.delivery;
        const savedAmt = Math.max(0, d.feeStandard - d.feeDiscounted);
        UI.ru.address = CONFIG.address.ru;
        UI.kz.address = CONFIG.address.kz;
        UI.ru.hours = CONFIG.hours;
        UI.kz.hours = CONFIG.hours;
        UI.ru.promoHomeBanner = `Акция: заказ от ${fmtPrice(d.threshold)} — доставка ${fmtPrice(d.feeDiscounted)} вместо ${fmtPrice(d.feeStandard)}`;
        UI.kz.promoHomeBanner = `Акция: ${fmtPrice(d.threshold)}-ден бастап жеткізу ${fmtPrice(d.feeStandard)} орнына ${fmtPrice(d.feeDiscounted)}`;
        UI.ru.promoUnlocked = `Поздравляем! Вы сэкономили на доставке ${fmtPrice(savedAmt)}!`;
        UI.kz.promoUnlocked = `Құттықтаймыз! Жеткізуден ${fmtPrice(savedAmt)} үнемдедіңіз!`;
      }
      applyLanguage(state.lang);
    } catch {
      // keep static fallback silently
    }
  }

  /* ==================== INIT ==================== */
  renderHero();
  restartHeroTimer();
  applyLanguage('ru');
  hydrateLiveMenu();
})();
