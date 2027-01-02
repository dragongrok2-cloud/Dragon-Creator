/**
 * Dragon-Creator — добрый дракон с седлом
 * Логика кузницы, стаи, полётов и сохранения.
 */

(function () {
  'use strict';

  const STORAGE_KEY = 'dragon-creator-flock';

  // --- DOM ---
  const form = document.getElementById('creator');
  const portraitEl = document.getElementById('portrait');
  const flockEl = document.getElementById('flock');
  const skyMap = document.getElementById('skyMap');
  const skyField = document.getElementById('skyField');
  const flightLog = document.getElementById('flightLog');
  const flyBtn = document.getElementById('flyBtn');
  const landBtn = document.getElementById('landBtn');
  const exportBtn = document.getElementById('exportBtn');
  const importFile = document.getElementById('importFile');
  const samplesBtn = document.getElementById('samplesBtn');

  // --- State ---
  let flock = loadFlock();
  let current = null; // currently selected / flying dragon

  // --- Helpers ---
  function saddleClass(saddle) {
    if (saddle === 'плетёное') return 'wicker';
    if (saddle === 'звёздное') return 'star';
    if (saddle === 'мягкое') return 'cloud';
    return ''; // кожаное — default
  }

  function kindLabel(kind) {
    const map = {
      'тёплый': 'тёплый небесный',
      'лесной': 'лесной хранитель',
      'речной': 'речной страж',
      'звёздный': 'звёздный странник'
    };
    return map[kind] || kind;
  }

  function readForm() {
    const data = new FormData(form);
    return {
      name: (data.get('name') || '').trim() || 'Безымянный',
      kind: data.get('kind') || 'тёплый',
      scale: data.get('scale') || '#c45c26',
      eyes: data.get('eyes') || '#f4e27a',
      saddle: data.get('saddle') || 'кожаное',
      nature: (data.get('nature') || '').trim()
    };
  }

  function fillForm(d) {
    form.name.value = d.name || '';
    form.kind.value = d.kind || 'тёплый';
    form.scale.value = d.scale || '#c45c26';
    form.eyes.value = d.eyes || '#f4e27a';
    form.saddle.value = d.saddle || 'кожаное';
    form.nature.value = d.nature || '';
  }

  // --- Portrait ---
  function renderPortrait(dragon, flying) {
    if (!dragon) {
      portraitEl.innerHTML = '<p class="caption">Создай дракона — и он появится здесь</p>';
      portraitEl.classList.remove('flying');
      return;
    }

    const sc = saddleClass(dragon.saddle);
    const style = `--eye: ${dragon.eyes}; background: ${dragon.scale};`;

    portraitEl.classList.toggle('flying', !!flying);
    portraitEl.innerHTML = `
      <div class="dragon" style="${style}">
        <div class="horn l"></div>
        <div class="horn r"></div>
        <div class="wing l"></div>
        <div class="wing r"></div>
        <div class="eye l"></div>
        <div class="eye r"></div>
        <div class="tail"></div>
        <div class="saddle ${sc}"></div>
      </div>
      <div class="caption">${escapeHtml(dragon.name)} · ${kindLabel(dragon.kind)}</div>
    `;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  // Live preview while editing
  function updatePreview() {
    const d = readForm();
    if (!d.name && !form.name.value) {
      // still show something soft
      renderPortrait({ ...d, name: '…' }, false);
    } else {
      renderPortrait(d, false);
    }
  }

  form.addEventListener('input', updatePreview);
  form.addEventListener('change', updatePreview);

  // --- Flock persistence ---
  function loadFlock() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveFlock() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(flock));
  }

  function renderFlock() {
    if (!flock.length) {
      flockEl.innerHTML = '<li style="opacity:0.7">Пока пусто. Прими первого дракона в стаю.</li>';
      return;
    }

    flockEl.innerHTML = flock.map((d, i) => `
      <li data-index="${i}">
        <div>
          <strong>${escapeHtml(d.name)}</strong>
          <div style="font-size:0.9rem;opacity:0.85">${kindLabel(d.kind)} · седло ${escapeHtml(d.saddle)}</div>
          ${d.nature ? `<div style="font-size:0.85rem;margin-top:0.25rem;opacity:0.75">${escapeHtml(d.nature)}</div>` : ''}
        </div>
        <div class="row-actions">
          <button type="button" data-action="select">Выбрать</button>
          <button type="button" data-action="fly">Взлететь</button>
          <button type="button" data-action="remove" style="background:#8b4a3a">Убрать</button>
        </div>
      </li>
    `).join('');
  }

  flockEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const li = btn.closest('li[data-index]');
    if (!li) return;
    const index = Number(li.dataset.index);
    const dragon = flock[index];
    if (!dragon) return;

    const action = btn.dataset.action;
    if (action === 'select') {
      current = dragon;
      fillForm(dragon);
      renderPortrait(dragon, false);
      skyMap.hidden = true;
    } else if (action === 'fly') {
      current = dragon;
      fillForm(dragon);
      startFlight(dragon);
    } else if (action === 'remove') {
      if (confirm(`Убрать ${dragon.name} из стаи?`)) {
        flock.splice(index, 1);
        saveFlock();
        renderFlock();
        if (current === dragon) {
          current = null;
          updatePreview();
          skyMap.hidden = true;
        }
      }
    }
  });

  // --- Form submit: accept into flock ---
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const dragon = readForm();
    if (!dragon.name || dragon.name === 'Безымянный') {
      form.name.focus();
      return;
    }

    // Avoid exact duplicates by name + scale
    const exists = flock.some(d => d.name === dragon.name && d.scale === dragon.scale);
    if (!exists) {
      flock.push(dragon);
      saveFlock();
      renderFlock();
    }

    current = dragon;
    renderPortrait(dragon, false);
  });

  // --- Flight ---
  const landmarksByKind = {
    'тёплый': [
      'солнечные лучи над цветущим лугом',
      'золотой закат над тихой долиной',
      'тёплый ветер над холмами',
      'утренний свет над росистыми лугами',
      'тихий закат над тёплыми холмами',
      'тихий вечер над спокойными холмами'
    ],
    'лесной': [
      'зелёные кроны над тихой долиной',
      'мшистые тропы под кронами',
      'шелест листьев на рассвете',
      'лесные поляны в полдень',
      'тихий ветер над спокойными лугами',
      'тихий лес в спокойной долине',
      'тихий холм в спокойной долине',
      'тихий луг в спокойной долине',
      'тихий сад в спокойной долине',
      'тихий склон в спокойной долине',
      'тихий овраг в спокойной долине'
    ],
    'речной': [
      'серебряные волны под лунным светом',
      'туманный мост над рекой',
      'тихие берега на закате',
      'отражения в спокойной воде',
      'тихий туман над росистыми долинами',
      'тихий дождь над спокойными холмами',
      'тихий ручей в спокойной долине',
      'тихий водопад в спокойной долине',
      'тихий родник в спокойной долине',
      'тихий пруд в спокойной долине',
      'тихий берег в спокойной долине',
      'тихий залив в спокойной долине',
      'тихий остров в спокойной долине',
      'тихий мост в спокойной долине',
      'тихий маяк в спокойной долине',
      'тихий камень в спокойной долине',
      'тихий утёс в спокойной долине'
    ],
    'звёздный': [
      'звёздный дождь над тихой долиной',
      'млечный путь над тихой долиной',
      'лунный свет над тихим озером',
      'хвосты комет над ночным небом',
      'северное сияние над долиной',
      'искрящиеся долины под звёздами',
      'тихая ночь над звёздными холмами',
      'тихий снег над спокойными холмами',
      'тихий иней над спокойными холмами',
      'тихий мороз над спокойными холмами'
    ]
  };

  function startFlight(dragon) {
    current = dragon;
    renderPortrait(dragon, true);
    skyMap.hidden = false;

    const landmarks = landmarksByKind[dragon.kind] || landmarksByKind['тёплый'];
    const chosen = landmarks[Math.floor(Math.random() * landmarks.length)];

    flightLog.textContent = `${dragon.name} мягко поднимается в небо… Летим к ориентиру: «${chosen}».`;

    // Build soft sky scene
    skyField.innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const cloud = document.createElement('div');
      cloud.className = 'cloud';
      cloud.style.setProperty('--i', i);
      cloud.textContent = ['☁', '☁', '✨', '🌙'][i] || '☁';
      skyField.appendChild(cloud);
    }

    const flyer = document.createElement('div');
    flyer.className = 'flyer';
    flyer.style.background = dragon.scale;
    flyer.title = dragon.name;
    skyField.appendChild(flyer);

    // Scroll into view gently
    skyMap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  flyBtn.addEventListener('click', () => {
    const dragon = current || readForm();
    if (!dragon.name || dragon.name === 'Безымянный' || dragon.name === '…') {
      form.name.focus();
      form.name.placeholder = 'Сначала дай имя…';
      return;
    }
    startFlight(dragon);
  });

  landBtn.addEventListener('click', () => {
    skyMap.hidden = true;
    if (current) renderPortrait(current, false);
    else updatePreview();
  });

  // --- Export / Import ---
  exportBtn.addEventListener('click', () => {
    const data = flock.length ? flock : [readForm()];
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'my-dragons.json';
    a.click();
    URL.revokeObjectURL(url);
  });

  importFile.addEventListener('change', async () => {
    const file = importFile.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const list = Array.isArray(data) ? data : [data];
      let added = 0;
      list.forEach(d => {
        if (d && d.name) {
          const exists = flock.some(f => f.name === d.name && f.scale === d.scale);
          if (!exists) {
            flock.push({
              name: String(d.name).slice(0, 32),
              kind: d.kind || 'тёплый',
              scale: d.scale || '#c45c26',
              eyes: d.eyes || '#f4e27a',
              saddle: d.saddle || 'кожаное',
              nature: (d.nature || '').slice(0, 240)
            });
            added++;
          }
        }
      });
      saveFlock();
      renderFlock();
      if (added) {
        current = flock[flock.length - 1];
        fillForm(current);
        renderPortrait(current, false);
      }
    } catch (err) {
      alert('Не удалось прочитать JSON. Проверь файл.');
    }
    importFile.value = '';
  });

  // --- Samples from den ---
  samplesBtn.addEventListener('click', async () => {
    try {
      const res = await fetch('sample-dragons.json');
      if (!res.ok) throw new Error('not found');
      const samples = await res.json();
      let added = 0;
      samples.forEach(d => {
        const exists = flock.some(f => f.name === d.name);
        if (!exists) {
          flock.push(d);
          added++;
        }
      });
      saveFlock();
      renderFlock();
      if (samples.length) {
        current = samples[0];
        fillForm(current);
        renderPortrait(current, false);
      }
      if (added === 0) {
        flightLog.textContent = 'Все примеры из логова уже в стае.';
      }
    } catch {
      alert('Не удалось загрузить примеры. Открой через локальный сервер (python -m http.server).');
    }
  });

  // --- Init ---
  renderFlock();
  if (flock.length) {
    current = flock[0];
    fillForm(current);
    renderPortrait(current, false);
  } else {
    updatePreview();
  }
})();
