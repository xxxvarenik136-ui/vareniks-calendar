/**
 * Notes plugin — задачи на датах.
 *
 *  • СКМ (колесо) по дню      → окно создания задачи
 *  • ЛКМ по задаче            → редактирование
 *  • 2×клик по задаче         → открыть ссылку в браузере
 *  • ПКМ по задаче            → меню: выполнить / изменить / удалить
 *  • Кружок в списке          → выполнить / вернуть
 *  • Вкладки и цветные фильтры в сайдбаре, сумма времени по выполненным
 *  • Хранение: ctx.store (localStorage 'cal:notes') — общее с виджетом на столе
 */
CalendarPlugins.register({
  id: 'notes',

  COLORS: [
    { id: 'red', label: 'красный' },
    { id: 'accent', label: 'зелёный' },
    { id: 'blue', label: 'синий' },
    { id: 'orange', label: 'оранжевый' },
  ],

  init(ctx) {
    this.ctx = ctx;
    this.notes = ctx.store.get('notes', {}); // 'YYYY-MM-DD' -> [{id,text,color,link,est,done,doneAt}]
    this.tab = 'active';
    this.filter = 'all';
    this.buildModal();
    this.buildMenu();
    this.bindGrid();
    this.bindDelegates();

    window.addEventListener('storage', (e) => {
      if (e.key === 'cal:notes') {
        try { this.notes = JSON.parse(e.newValue) || {}; } catch {}
        this.ctx.rerender();
      }
    });
  },

  save() { this.ctx.store.set('notes', this.notes); },

  esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  },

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

  all() {
    const out = [];
    for (const [date, list] of Object.entries(this.notes))
      for (const n of list) out.push({ ...n, date });
    return out;
  },

  /* ---------- интеграция с сеткой ---------- */
  cell(date) {
    const list = this.notes[this.key(date)] || [];
    return {
      pins: list.map(n => ({
        id: 'note-' + n.id,
        text: (n.done ? '✓ ' : '') + (n.text.slice(0, 14) || '•'),
        color: n.color,
        attrs: {
          note: n.id, ndate: this.key(date),
          nlink: n.link || '', ndone: n.done ? '1' : '0',
        },
      })),
    };
  },

  bindGrid() {
    const grid = document.getElementById('grid');

    grid.addEventListener('mousedown', (e) => {
      if (e.button === 1) e.preventDefault();
    });

    // СКМ — создать
    grid.addEventListener('auxclick', (e) => {
      if (e.button !== 1) return;
      e.preventDefault();
      const c = e.target.closest('.cell');
      if (c) this.openModal({ date: c.dataset.date });
    });

    let clickTimer = null;
    // ЛКМ по пину — редактирование (с задержкой, чтобы не мешать dblclick)
    grid.addEventListener('click', (e) => {
      const pin = e.target.closest('.pin[data-note]');
      if (!pin) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      clearTimeout(clickTimer);
      const d = pin.dataset.ndate, id = pin.dataset.note;
      clickTimer = setTimeout(() => this.openModal({ date: d, noteId: id }), 260);
    });

    // 2×клик — открыть ссылку
    grid.addEventListener('dblclick', (e) => {
      const pin = e.target.closest('.pin[data-note]');
      if (!pin) return;
      e.stopImmediatePropagation();
      clearTimeout(clickTimer);
      if (pin.dataset.nlink) this.openLink(pin.dataset.nlink);
    });

    // ПКМ — контекстное меню
    grid.addEventListener('contextmenu', (e) => {
      const pin = e.target.closest('.pin[data-note]');
      if (!pin) return;
      e.preventDefault();
      e.stopPropagation();
      this.openMenu(e.clientX, e.clientY, pin.dataset.ndate, pin.dataset.note);
    });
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
      this.closeMenu();
      if (action === 'toggle-done') this.toggleDone(noteId, date);
      else if (action === 'edit') this.openModal({ date, noteId });
      else if (action === 'delete') this.removeNote(date, noteId);
    });

    document.addEventListener('click', () => this.closeMenu());
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.closeMenu(); });
    window.addEventListener('blur', () => this.closeMenu());
  },

  openMenu(x, y, date, noteId) {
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

  toggleDone(id, date) {
    const n = (this.notes[date] || []).find(x => x.id === id);
    if (!n) return;
    n.done = !n.done;
    if (n.done) n.doneAt = Date.now(); else delete n.doneAt;
    this.save();
    this.ctx.rerender();
  },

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
        <div class="modal__title">task · <span data-fmt-date></span></div>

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

  /* ---------- делегирование кликов в сайдбаре ---------- */
  bindDelegates() {
    document.addEventListener('click', (e) => {
      const tg = e.target.closest('[data-toggle]');
      if (tg) { this.toggleDone(tg.dataset.toggle, tg.dataset.tdate); return; }
      const tab = e.target.closest('[data-notes-tab]');
      if (tab) { this.tab = tab.dataset.notesTab; this.ctx.rerender(); return; }
      const f = e.target.closest('[data-notes-filter]');
      if (f) { this.filter = f.dataset.notesFilter; this.ctx.rerender(); return; }
      const add = e.target.closest('[data-add]');
      if (add) { this.openModal({ date: add.dataset.add }); return; }
      const open = e.target.closest('[data-open-note]');
      if (open) this.openModal({ date: open.dataset.ndate, noteId: open.dataset.openNote });
    });
  },

  /* ---------- сводка в футере: задачи на неделе ---------- */
  summary(ctx) {
    const anchor = ctx.state.mode === 'month'
      ? (ctx.state.selected && ctx.state.selected.getMonth() === ctx.state.view.getMonth()
          ? ctx.state.selected : new Date())
      : ctx.state.view;
    const wStart = CalendarApp.mondayOf(anchor);
    let count = 0;
    for (let i = 0; i < 7; i++) {
      const k = CalendarApp.key(CalendarApp.addDays(wStart, i));
      count += (this.notes[k] || []).filter(n => !n.done).length;
    }
    const word = count === 1 ? 'задача' : (count >= 2 && count <= 4 ? 'задачи' : 'задач');
    return `${count} ${word} на этой неделе`;
  },

  /* ---------- sidebar: «Задачи» и «Выбранная дата» ---------- */
  sidebar(ctx) {
    return [this.widgetTasks(ctx), this.widgetSelected(ctx)];
  },

  widgetTasks(ctx) {
    const y = ctx.state.view.getFullYear(), m = ctx.state.view.getMonth();
    const inMonth = (n) => {
      const [yy, mm] = n.date.split('-').map(Number);
      return yy === y && mm === m + 1;
    };
    const byFilter = (n) => this.filter === 'all' || n.color === this.filter;

    const filters = `<div class="filters">
      <button class="fbtn ${this.filter === 'all' ? 'is-active' : ''}" data-notes-filter="all">all</button>
      ${this.COLORS.map(c =>
        `<button class="fbtn fbtn--${c.id} ${this.filter === c.id ? 'is-active' : ''}" data-notes-filter="${c.id}" title="${c.label}"></button>`).join('')}
    </div>`;

    const tabDef = [['active', 'Активные'], ['done', 'Выполненные'], ['all', 'Все']];
    const tabs = `<div class="tabs">
      ${tabDef.map(([id, label]) =>
        `<button class="tab ${this.tab === id ? 'is-active' : ''}" data-notes-tab="${id}">${label}</button>`).join('')}
    </div>`;

    let body = '';
    if (this.tab === 'active') {
      const items = this.all().filter(n => !n.done && inMonth(n) && byFilter(n))
        .sort((a, b) => a.date.localeCompare(b.date));
      body = items.length ? items.map(n => this.renderRow(n, false)).join('')
        : `<span class="sel-empty">пусто · колесо по дню — новая задача</span>`;
    } else if (this.tab === 'all') {
      const items = this.all().filter(n => inMonth(n) && byFilter(n))
        .sort((a, b) => a.date.localeCompare(b.date));
      body = items.length ? items.map(n => this.renderRow(n, n.done)).join('')
        : `<span class="sel-empty">в этом месяце пусто</span>`;
    } else {
      const done = this.all().filter(n => n.done && byFilter(n))
        .sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
      const total = done.reduce((s, n) => s + (+n.est || 0), 0);
      body = `
        <div class="total">
          <span class="total__label">Σ время · ${done.length} шт</span>
          <span class="total__value">${this.fmtMin(total)}</span>
        </div>
        ${done.length ? done.map(n => this.renderRow(n, true)).join('')
          : `<span class="sel-empty">нет выполненных задач</span>`}`;
    }

    const todayK = CalendarApp.key(new Date());
    return {
      title: `Задачи <button class="wbtn" data-add="${todayK}" title="новая задача на сегодня">+</button>`,
      html: tabs + filters + `<div class="notelist">${body}</div>`,
    };
  },

  widgetSelected(ctx) {
    const d = ctx.state.selected || new Date();
    const k = CalendarApp.key(d);
    const wd = d.toLocaleDateString('ru-RU', { weekday: 'short' }).replace('.', '');
    const label = `${d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}, ${wd.charAt(0).toUpperCase() + wd.slice(1)}`;
    const list = this.notes[k] || [];
    return {
      title: 'Выбранная дата',
      html: `
        <div class="sel-date">${label}</div>
        ${list.length ? `<div class="cards">${list.map(n => this.renderCard(n)).join('')}</div>`
          : `<div class="sel-empty">на этот день задач нет</div>`}
        <button class="addbtn" data-add="${k}">+ Добавить задачу</button>`,
    };
  },

  renderRow(n, done) {
    return `<div class="note-item ${done ? 'note-item--done' : ''}" data-open-note="${n.id}" data-ndate="${n.date}">
      <button class="note-item__check" data-toggle="${n.id}" data-tdate="${n.date}" title="${done ? 'вернуть' : 'выполнено'}">${done ? '✓' : ''}</button>
      <span class="note-item__text">${this.esc(n.text)}</span>
      ${n.est ? `<span class="note-item__est">${this.fmtMin(n.est)}</span>` : ''}
      ${n.link ? '<span class="note-item__link">↗</span>' : ''}
    </div>`;
  },

  renderCard(n) {
    const sub = n.est ? this.fmtMin(n.est) : 'в течение дня';
    return `<div class="task-card ${n.done ? 'task-card--done' : ''}" data-open-note="${n.id}" data-ndate="${n.date}">
      <span class="task-card__icon task-card__icon--${n.color}">●</span>
      <div class="task-card__body">
        <div class="task-card__title">${this.esc(n.text)}</div>
        <div class="task-card__sub">${sub}${n.link ? ' · ↗' : ''}</div>
      </div>
      <span class="task-card__more">⋮</span>
    </div>`;
  },
});
