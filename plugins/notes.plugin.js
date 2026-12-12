/**
 * Notes plugin — задачи/заметки на датах.
 *
 *  • СКМ (колесо) по дню      → окно создания задачи
 *  • ЛКМ по задаче            → редактирование
 *  • 2×клик по задаче         → открыть ссылку в браузере
 *  • ПКМ по задаче            → меню: отметить выполненной / вернуть / удалить
 *  • Поле "время" (минуты)    → оценка затрат
 *  • Вкладка "выполненные"    → суммарное время + фильтры по цвету и дню,
 *                               кнопка «всё время» показывает все дни сразу
 *                               (кнопки выбора дня при этом блокируются)
 *  • Хранение: ctx.store (localStorage) — переживает закрытие приложения
 */
CalendarPlugins.register({
  id: 'notes',
  name: 'Задачи',

  COLORS: [
    { id: 'red',    label: 'красный' },
    { id: 'accent', label: 'зелёный' },
    { id: 'blue',   label: 'синий' },
    { id: 'orange', label: 'оранжевый' },
  ],

  init(ctx) {
    this.ctx = ctx;
    this.notes = ctx.store.get('notes', {}); // 'YYYY-MM-DD' -> [{id,text,color,link,est,done}]
    this.tab = 'active';
    this.filter = 'all';
    this.dayFilter = null; // 'YYYY-MM-DD' — выбранный день завершения
    this.doneAllTime = false; // показывать все выполненные задачи без привязки к дню
    this.suppressClickUntil = 0;
    this.buildModal();
    this.buildMenu();
    this.bindGrid();
    this.bindDelegates();
    this.bindDragAndDrop();

    // live-синхронизация с окном виджета (общий localStorage)
    window.addEventListener('storage', (e) => {
      if (e.key === 'cal:notes') {
        try { this.notes = JSON.parse(e.newValue) || {}; } catch {}
        this.ctx.rerender();
      }
    });
  },

  isActive() { return this.enabled !== false; },

  newId() { return 'n' + Date.now() + Math.random().toString(36).slice(2, 6); },

  /** Полный снимок всех событий для экспорта / резерва */
  exportPayload() {
    const notes = {};
    for (const [date, list] of Object.entries(this.notes)) {
      if (!Array.isArray(list) || !list.length) continue;
      notes[date] = list.map(n => ({ ...n }));
    }
    return {
      app: 'varenik-calendar',
      type: 'events',
      version: 1,
      exportedAt: new Date().toISOString(),
      notes,
    };
  },

  /**
   * Импорт добавляет события к существующим, ничего не удаляя.
   * Совпадения по id+дата считаются уже добавленными и пропускаются.
   */
  importPayload(payload) {
    const source = payload && typeof payload === 'object' && payload.notes ? payload.notes : payload;
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      throw new Error('неверный формат файла');
    }

    const colors = new Set(this.COLORS.map(c => c.id));
    const allIds = new Set(this.all().map(n => n.id));
    const result = { added: 0, skipped: 0, invalid: 0 };

    const isValidDate = (k) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return false;
      const [yy, mm, dd] = k.split('-').map(Number);
      const d = new Date(yy, mm - 1, dd);
      return d.getFullYear() === yy && d.getMonth() === mm - 1 && d.getDate() === dd;
    };

    for (const [date, list] of Object.entries(source)) {
      if (!isValidDate(date) || !Array.isArray(list)) { result.invalid++; continue; }
      if (!list.length) continue;

      const target = this.notes[date] || (this.notes[date] = []);
      for (const raw of list) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { result.invalid++; continue; }

        const text = String(raw.text ?? '').trim().slice(0, 240);
        const link = typeof raw.link === 'string' ? raw.link.trim().slice(0, 2000) : '';
        if (!text && !link) { result.invalid++; continue; }

        const finalText = text || '•';
        const est = Math.max(0, Math.round(Number(raw.est) || 0));
        const color = colors.has(raw.color) ? raw.color : 'accent';
        const done = !!raw.done;

        let id = raw.id ? String(raw.id).slice(0, 80) : this.newId();
        if (target.some(n => n.id === id)) { result.skipped++; continue; }
        if (allIds.has(id)) {
          // id занят на другой дате: если событие уже есть здесь — не дублируем
          const same = target.some(n =>
            n.text === finalText && (n.link || '') === link &&
            (+n.est || 0) === est && (n.color || 'accent') === color && !!n.done === done);
          if (same) { result.skipped++; continue; }
          id = this.newId();
        }

        const note = {
          id,
          text: finalText,
          link,
          est,
          color,
          done,
        };
        if (note.done) {
          const doneAt = Number(raw.doneAt);
          note.doneAt = Number.isFinite(doneAt) && doneAt > 0 ? doneAt : Date.now();
        }

        target.push(note);
        allIds.add(id);
        result.added++;
      }

      if (!target.length) delete this.notes[date];
    }

    if (!result.added && !result.skipped && !result.invalid) {
      throw new Error('в файле не найдено событий');
    }

    this.save();
    if (this.ctx) this.ctx.rerender();
    return result;
  },

  onEnabledChange(enabled) {
    if (enabled) {
      if (this.statusHint) this.statusHint.hidden = false;
      return;
    }
    clearTimeout(this._clickTimer);
    this.drag = null;
    if (this.modal) this.closeModal();
    if (this.menu) this.closeMenu();
    if (this.statusHint) this.statusHint.hidden = true;
    document.querySelectorAll('.pin--dragging, .note-item--dragging, .cell--drop')
      .forEach(el => el.classList.remove('pin--dragging', 'note-item--dragging', 'cell--drop'));
  },

  save() { this.ctx.store.set('notes', this.notes); },

  key(d) {
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  },

  fmtMin(m) {
    m = +m || 0;
    const h = Math.floor(m / 60), mm = m % 60;
    return (h ? h + 'ч' : '') + (h && mm ? ' ' : '') + (mm ? mm + 'м' : '') || '—';
  },

  all() { // плоский список всех заметок
    const out = [];
    for (const [date, list] of Object.entries(this.notes))
      for (const n of list) out.push({ ...n, date });
    return out;
  },

  fromKey(k) {
    const [yy, mm, dd] = k.split('-').map(Number);
    return new Date(yy, mm - 1, dd);
  },

  // День завершения: doneAt, для старых записей — дата самой задачи
  doneKey(n) {
    return n.doneAt ? this.key(new Date(n.doneAt)) : (n.date || this.key(new Date()));
  },

  dayTitle(k) {
    return this.fromKey(k)
      .toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })
      .replace(/\s*г\.$/, '');
  },

  /* ---------- интеграция с сеткой ---------- */
  cell(date) {
    const list = this.notes[this.key(date)] || [];
    const planned = list.reduce((s, n) => s + (+n.est || 0), 0);
    // Активные задачи важнее выполненных: при переполнении ячейки
    // сначала показываем незакрытые, а «+N» прячет в первую очередь done.
    const ordered = [...list].sort((a, b) => Number(!!a.done) - Number(!!b.done));
    return {
      pins: ordered.map(n => ({
        id: 'note-' + n.id,
        text: (n.done ? '✓ ' : '') + (n.text.slice(0, 12) || '•'),
        color: n.color,
        draggable: true,
        attrs: {
          note: n.id, ndate: this.key(date),
          nlink: n.link || '', ndone: n.done ? '1' : '0',
        },
      })),
      badge: planned ? this.fmtMin(planned) : '',
    };
  },

  bindGrid() {
    const grid = document.getElementById('grid');

    grid.addEventListener('mousedown', (e) => {
      if (!this.isActive()) return;
      if (e.button === 1) e.preventDefault();
    });

    // СКМ — создать
    grid.addEventListener('auxclick', (e) => {
      if (!this.isActive()) return;
      if (e.button !== 1) return;
      e.preventDefault();
      const c = e.target.closest('.cell');
      if (c) this.openModal({ date: c.dataset.date });
    });

    // ЛКМ по пину — редактирование (с задержкой, чтобы не мешать dblclick)
    grid.addEventListener('click', (e) => {
      if (!this.isActive()) return;
      if (Date.now() < this.suppressClickUntil) return;
      const pin = e.target.closest('.pin[data-note]');
      if (!pin) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      clearTimeout(this._clickTimer);
      const d = pin.dataset.ndate, id = pin.dataset.note;
      this._clickTimer = setTimeout(() => this.openModal({ date: d, noteId: id }), 260);
    });

    // 2×клик по пину — открыть ссылку
    grid.addEventListener('dblclick', (e) => {
      if (!this.isActive()) return;
      if (Date.now() < this.suppressClickUntil) return;
      const pin = e.target.closest('.pin[data-note]');
      if (!pin) return;
      e.stopImmediatePropagation();
      clearTimeout(this._clickTimer);
      if (pin.dataset.nlink) this.openLink(pin.dataset.nlink);
    });

    // ПКМ по пину — контекстное меню
    grid.addEventListener('contextmenu', (e) => {
      if (!this.isActive()) return;
      const pin = e.target.closest('.pin[data-note]');
      if (!pin) return;
      e.preventDefault();
      e.stopPropagation();
      this.openMenu(e.clientX, e.clientY, pin.dataset.ndate, pin.dataset.note);
    });

    const st = document.getElementById('statusbar');
    if (st) {
      this.statusHint = document.createElement('span');
      this.statusHint.textContent = 'СКМ — задача · ПКМ — выполнено · 2×клик — ссылка · перетащи — перенос';
      this.statusHint.hidden = !this.isActive();
      st.appendChild(this.statusHint);
    }
  },

  /* ---------- drag-and-drop: перенос задачи на другой день ---------- */
  bindDragAndDrop() {
    const grid = document.getElementById('grid');

    document.addEventListener('dragstart', (e) => {
      if (!this.isActive()) return;
      const pin = e.target.closest('.pin[data-note]');
      const item = e.target.closest('.note-item[data-open-note]');
      const src = pin || item;
      if (!src) return;

      const id = pin ? pin.dataset.note : item.dataset.openNote;
      const date = pin ? pin.dataset.ndate : item.dataset.ndate;
      if (!id || !date) return;

      clearTimeout(this._clickTimer);
      this.drag = { id, date };
      this.suppressClickUntil = Date.now() + 400;

      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', id);
      }
      src.classList.add(pin ? 'pin--dragging' : 'note-item--dragging');
    });

    document.addEventListener('dragend', () => {
      this.drag = null;
      document.querySelectorAll('.pin--dragging, .note-item--dragging, .cell--drop')
        .forEach(el => el.classList.remove('pin--dragging', 'note-item--dragging', 'cell--drop'));
    });

    grid.addEventListener('dragover', (e) => {
      if (!this.isActive() || !this.drag) return;
      const cell = e.target.closest('.cell');
      if (!cell) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      grid.querySelectorAll('.cell--drop').forEach(c => {
        if (c !== cell) c.classList.remove('cell--drop');
      });
      cell.classList.add('cell--drop');
    });

    grid.addEventListener('dragleave', (e) => {
      if (!this.isActive()) return;
      const cell = e.target.closest('.cell');
      if (!cell) return;
      if (!cell.contains(e.relatedTarget)) cell.classList.remove('cell--drop');
    });

    grid.addEventListener('drop', (e) => {
      if (!this.isActive()) return;
      const cell = e.target.closest('.cell');
      if (!cell || !this.drag) return;
      e.preventDefault();
      const { id, date } = this.drag;
      this.drag = null;
      cell.classList.remove('cell--drop');
      this.moveNote(id, date, cell.dataset.date);
    });
  },

  moveNote(noteId, fromDate, toDate) {
    if (!noteId || !fromDate || !toDate || fromDate === toDate) return;
    const src = this.notes[fromDate];
    if (!src) return;
    const idx = src.findIndex(n => n.id === noteId);
    if (idx === -1) return;

    const [note] = src.splice(idx, 1);
    if (!src.length) delete this.notes[fromDate];
    (this.notes[toDate] || (this.notes[toDate] = [])).push(note);

    const [yy, mm, dd] = toDate.split('-').map(Number);
    this.ctx.state.selected = new Date(yy, mm - 1, dd);

    this.save();
    this.ctx.rerender();
  },

  openLink(url) {
    if (window.desktop && window.desktop.openExternal) window.desktop.openExternal(url);
    else window.open(url, '_blank', 'noopener');
  },

  /* ---------- контекстное меню ---------- */
  buildMenu() {
    const m = document.createElement('div');
    m.className = 'ctxmenu';
    m.id = 'note-ctxmenu';
    document.body.appendChild(m);
    this.menu = m;

    m.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action]');
      if (!item) return;
      const { date, noteId, action } = item.dataset;
      const n = (this.notes[date] || []).find(x => x.id === noteId);
      this.closeMenu();
      if (!n) return;
      if (action === 'toggle-done') {
        n.done = !n.done;
        if (n.done) n.doneAt = Date.now(); else delete n.doneAt;
        this.save(); this.ctx.rerender();
      } else if (action === 'edit') {
        this.openModal({ date, noteId });
      } else if (action === 'delete') {
        this.removeNote(date, noteId);
      }
    });

    document.addEventListener('click', () => this.closeMenu());
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.closeMenu(); });
    window.addEventListener('blur', () => this.closeMenu());
  },

  openMenu(x, y, date, noteId) {
    if (!this.isActive()) return;
    const n = (this.notes[date] || []).find(v => v.id === noteId);
    if (!n) return;
    this.menu.innerHTML = `
      <button class="ctxmenu__item" data-action="toggle-done" data-date="${date}" data-note-id="${noteId}">
        ${n.done ? '↩ вернуть в активные' : '✓ отметить выполненной'}
      </button>
      <button class="ctxmenu__item" data-action="edit" data-date="${date}" data-note-id="${noteId}">
        ✎ изменить
      </button>
      <button class="ctxmenu__item ctxmenu__item--danger" data-action="delete" data-date="${date}" data-note-id="${noteId}">
        ✕ удалить
      </button>`;
    this.menu.style.left = Math.min(x, window.innerWidth - 220) + 'px';
    this.menu.style.top = Math.min(y, window.innerHeight - 130) + 'px';
    this.menu.classList.add('is-open');
  },

  closeMenu() { this.menu.classList.remove('is-open'); },

  removeNote(date, noteId) {
    if (!this.notes[date]) return;
    this.notes[date] = this.notes[date].filter(n => n.id !== noteId);
    if (!this.notes[date].length) delete this.notes[date];
    this.save();
    this.ctx.rerender();
  },

  /* ---------- modal ---------- */
  buildModal() {
    const wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.id = 'note-modal';
    wrap.innerHTML = `
      <div class="modal__backdrop" data-close></div>
      <div class="modal__box">
        <div class="modal__title">// task · <span data-fmt-date></span></div>

        <label class="field">
          <span class="field__label">text</span>
          <textarea class="field__input" data-text rows="3" maxlength="240"
            placeholder="задача…" spellcheck="false"></textarea>
        </label>

        <div class="field__row">
          <label class="field" style="flex:2">
            <span class="field__label">время, мин</span>
            <input class="field__input" data-est type="number" min="0" step="15" placeholder="30" />
          </label>
          <div class="field" style="flex:2">
            <span class="field__label">color</span>
            <div class="swatches" data-swatches>
              ${this.COLORS.map(c => `<button class="swatch swatch--${c.id}" data-color="${c.id}" title="${c.label}"></button>`).join('')}
            </div>
          </div>
        </div>

        <label class="field">
          <span class="field__label">link</span>
          <input class="field__input" data-link type="url" placeholder="https://…" spellcheck="false" />
        </label>

        <div class="modal__actions">
          <button class="btn btn--danger" data-delete hidden>удалить</button>
          <span class="spacer"></span>
          <button class="btn" data-close>отмена</button>
          <button class="btn btn--primary" data-save>сохранить</button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    this.modal = wrap;
    this.$ = (sel) => wrap.querySelector(sel);

    wrap.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) this.closeModal();
      const sw = e.target.closest('[data-color]');
      if (sw) this.pickColor(sw.dataset.color);
      if (e.target.closest('[data-save]')) this.saveFromModal();
      if (e.target.closest('[data-delete]')) {
        this.removeNote(this.editing.date, this.editing.noteId);
        this.closeModal();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (!wrap.classList.contains('is-open')) return;
      if (e.key === 'Escape') this.closeModal();
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) this.saveFromModal();
    });
  },

  openModal({ date, noteId }) {
    if (!this.isActive()) return;
    this.editing = { date, noteId: noteId || null };
    const note = noteId ? (this.notes[date] || []).find(n => n.id === noteId) : null;

    const [yy, mm, dd] = date.split('-').map(Number);
    this.$('[data-fmt-date]').textContent =
      new Date(yy, mm - 1, dd).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

    this.$('[data-text]').value = note ? note.text : '';
    this.$('[data-link]').value = note && note.link ? note.link : '';
    this.$('[data-est]').value = note && note.est ? note.est : '';
    this.pickColor(note ? note.color : 'accent');
    this.$('[data-delete]').hidden = !note;

    this.modal.classList.add('is-open');
    this.$('[data-text]').focus();
  },

  closeModal() { this.modal.classList.remove('is-open'); this.editing = null; },

  pickColor(id) {
    this.color = id;
    this.modal.querySelectorAll('.swatch').forEach(s =>
      s.classList.toggle('is-active', s.dataset.color === id));
  },

  saveFromModal() {
    const text = this.$('[data-text]').value.trim();
    const link = this.$('[data-link]').value.trim();
    const est = parseInt(this.$('[data-est]').value, 10) || 0;
    if (!text && !link) return this.closeModal();

    const { date, noteId } = this.editing;
    const list = this.notes[date] || (this.notes[date] = []);

    if (noteId) {
      const n = list.find(x => x.id === noteId);
      if (n) { n.text = text || '•'; n.link = link; n.est = est; n.color = this.color; }
    } else {
      list.push({
        id: 'n' + Date.now() + Math.random().toString(36).slice(2, 6),
        text: text || '•', link, est, color: this.color, done: false,
      });
    }

    this.save();
    this.closeModal();
    this.ctx.rerender();
  },

  /* ---------- делегирование для сайдбара ---------- */
  bindDelegates() {
    document.addEventListener('click', (e) => {
      if (!this.isActive()) return;
      if (Date.now() < this.suppressClickUntil) return;
      const tab = e.target.closest('[data-notes-tab]');
      if (tab) { this.tab = tab.dataset.notesTab; this.ctx.rerender(); return; }
      const f = e.target.closest('[data-notes-filter]');
      if (f) { this.filter = f.dataset.notesFilter; this.ctx.rerender(); return; }
      const allTime = e.target.closest('[data-notes-alltime]');
      if (allTime) {
        this.doneAllTime = !this.doneAllTime;
        this.ctx.rerender();
        return;
      }
      const day = e.target.closest('[data-notes-day-step]');
      if (day) {
        if (day.disabled) return;
        const base = this.dayFilter ? this.fromKey(this.dayFilter) : new Date();
        base.setDate(base.getDate() + parseInt(day.dataset.notesDayStep, 10));
        this.dayFilter = this.key(base);
        this.ctx.rerender();
        return;
      }
      const add = e.target.closest('[data-add]');
      if (add) { this.openModal({ date: add.dataset.add }); return; }
      const open = e.target.closest('[data-open-note]');
      if (open) this.openModal({ date: open.dataset.ndate, noteId: open.dataset.openNote });
    });
  },

  /* ---------- sidebar: виджеты «Выбранная дата» и «Задачи» ---------- */
  sidebar(ctx) {
    return [this.widgetSelected(ctx), this.widgetTasks(ctx)];
  },

  widgetTasks(ctx) {
    const y = ctx.state.view.getFullYear(), m = ctx.state.view.getMonth();
    const inMonth = (n) => {
      const [yy, mm] = n.date.split('-').map(Number);
      return yy === y && mm === m + 1;
    };
    const byFilter = (n) => this.filter === 'all' || n.color === this.filter;

    const swatches = `<div class="filters">
      <button class="fbtn ${this.filter === 'all' ? 'is-active' : ''}" data-notes-filter="all">all</button>
      ${this.COLORS.map(c =>
        `<button class="fbtn fbtn--${c.id} ${this.filter === c.id ? 'is-active' : ''}" data-notes-filter="${c.id}"></button>`).join('')}
    </div>`;

    const tabDef = [['active', 'активные'], ['done', 'выполненные'], ['all', 'все']];
    const tabs = `<div class="tabs">
      ${tabDef.map(([id, label]) =>
        `<button class="tab ${this.tab === id ? 'is-active' : ''}" data-notes-tab="${id}">${label}</button>`).join('')}
    </div>`;

    let body = '';
    if (this.tab === 'active') {
      const items = this.all().filter(n => !n.done && inMonth(n) && byFilter(n))
        .sort((a, b) => a.date.localeCompare(b.date));
      body = items.length ? items.map(n => this.renderItem(n, false)).join('')
        : `<span style="color:var(--text-faint)">пусто · нажми колесо на дне</span>`;
    } else if (this.tab === 'all') {
      const items = this.all().filter(n => inMonth(n) && byFilter(n))
        .sort((a, b) => a.date.localeCompare(b.date));
      body = items.length ? items.map(n => this.renderItem(n, n.done)).join('')
        : `<span style="color:var(--text-faint)">в этом месяце пусто</span>`;
    } else {
      const doneAll = this.all().filter(n => n.done && byFilter(n));
      const days = [...new Set(doneAll.map(n => this.doneKey(n)))].sort().reverse();
      const todayK = CalendarApp.key(new Date());
      if (!this.dayFilter) this.dayFilter = days[0] || todayK;

      const done = this.doneAllTime
        ? [...doneAll]
          .sort((a, b) => this.doneKey(b).localeCompare(this.doneKey(a)) || (b.doneAt || 0) - (a.doneAt || 0))
        : doneAll
          .filter(n => this.doneKey(n) === this.dayFilter)
          .sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));

      const allTimeBtn = `<button class="daynav__btn daynav__btn--alltime ${this.doneAllTime ? 'is-active' : ''}"
        data-notes-alltime aria-pressed="${this.doneAllTime}"
        title="${this.doneAllTime ? 'показать по дням' : 'показать выполненные за всё время'}">всё время</button>`;

      const scope = `<div class="daynav">
        <button class="daynav__btn" data-notes-day-step="-1" title="на день назад"
          ${this.doneAllTime ? 'disabled' : ''}>−</button>
        <div class="daynav__date ${this.dayFilter === todayK ? 'is-today' : ''} ${this.doneAllTime ? 'is-disabled' : ''}"
          title="день завершения">${this.dayTitle(this.dayFilter)}</div>
        <button class="daynav__btn" data-notes-day-step="1" title="на день вперёд"
          ${this.doneAllTime || this.dayFilter >= todayK ? 'disabled' : ''}>+</button>
        ${allTimeBtn}
      </div>`;

      const total = done.reduce((s, n) => s + (+n.est || 0), 0);

      body = `${scope}
        <div class="total">
          <span class="total__label">Σ время · ${done.length} шт</span>
          <span class="total__value">${this.fmtMin(total)}</span>
        </div>
        ${done.length ? done.map(n => this.renderItem(n, true)).join('')
          : `<span style="color:var(--text-faint)">${this.doneAllTime ? 'выполненных задач нет' : 'в этот день ничего не выполнено'}</span>`}`;
    }

    const todayK = CalendarApp.key(new Date());
    return {
      title: `tasks <button class="wbtn" data-add="${todayK}" title="новая задача на сегодня">+</button>`,
      html: tabs + swatches + `<div class="notelist">${body}</div>`,
    };
  },

  widgetSelected(ctx) {
    const d = ctx.state.selected;
    if (!d) return { title: 'selected', html: `<div class="sel-empty">кликните по дате…</div>` };
    const k = CalendarApp.key(d);
    const items = (this.notes[k] || []).map(n => this.renderItem({ ...n, date: k }, !!n.done));
    const label = `${d.getDate()} <span class="muted">${d.toLocaleDateString('ru-RU', { month: 'long' })}, ${d.toLocaleDateString('ru-RU', { weekday: 'short' })}</span>`;
    return {
      title: 'selected',
      html: `
        <div class="sel-date">${label}</div>
        ${items.length ? `<div class="notelist" style="margin-bottom:12px">${items.join('')}</div>`
          : `<div class="sel-empty">на этот день задач нет</div>`}
        <button class="addbtn" data-add="${k}">+ Добавить задачу</button>`,
    };
  },

  renderItem(n, done) {
    return `<div class="note-item ${done ? 'note-item--done' : ''}" draggable="true"
      title="перетащите на другой день"
      data-open-note="${n.id}" data-ndate="${n.date}">
      <span class="note-dot note-dot--${n.color}"></span>
      <span class="note-item__text">${n.text}</span>
      <span class="note-item__meta">${done ? this.fromKey(this.doneKey(n)).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) : (+(n.date || '').slice(8)) + ' дн'}</span>
      ${n.est ? `<span class="note-item__est">${this.fmtMin(n.est)}</span>` : ''}
      ${n.link ? '<span class="note-item__link">↗</span>' : ''}
    </div>`;
  },
});
