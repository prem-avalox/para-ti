// ====================================================================
// LIRIO SECRETO — LÓGICA PRINCIPAL
// Puzzle PAN (Drag & Drop + Tap + Teclado) · Apertura del Lirio · Cartas
// ====================================================================

document.addEventListener('DOMContentLoaded', () => {
  const config = window.LILY_CONFIG;

  // Estado de la aplicación
  const state = {
    slots: [null, null, null], // Tiles colocados en las 3 cajas
    isUnlocked: false,
    activePetalIndex: 0,
    readPetals: new Set(),
    isAutoTime: false,
    autoTimerId: null,
    isWallpaperMode: false
  };

  // Referencias DOM - Pantalla 1 (Candado PAN)
  const lockScreen = document.getElementById('lock-screen');
  const codeSlotsEl = document.getElementById('code-slots');
  const slotEls = Array.from(document.querySelectorAll('.code-slot'));
  const tilesTrayEl = document.getElementById('tiles-tray');
  const lockFeedbackEl = document.getElementById('lock-feedback');

  // Referencias DOM - Pantalla 2 (Lirio 3D WebGL)
  const lilyScreen = document.getElementById('lily-screen');
  const lily3dCanvas = document.getElementById('lily-3d-canvas');
  const petalsProgressEl = document.getElementById('petals-progress');
  const controlsPanel = document.getElementById('lily-controls-panel');
  const toggleControlsBtn = document.getElementById('toggle-controls-btn');
  const replayBloomBtn = document.getElementById('replay-bloom-btn');
  const bloomCycleSlider = document.getElementById('bloom-cycle-slider');
  const timePills = Array.from(document.querySelectorAll('#time-cycle-pills .time-pill'));

  let lily3D = null;

  // Referencias DOM - Modal de Carta
  const letterModal = document.getElementById('letter-modal');
  const modalBackdrop = document.getElementById('modal-backdrop');
  const closeLetterBtn = document.getElementById('close-letter-btn');
  const modalSubtitle = document.getElementById('modal-subtitle');
  const modalDateNote = document.getElementById('modal-date-note');
  const modalTitle = document.getElementById('modal-title');
  const modalPhotoWrap = document.getElementById('modal-photo-wrap');
  const modalPhoto = document.getElementById('modal-photo');
  const modalBody = document.getElementById('modal-body');

  // ====================================================================
  // INICIALIZACIÓN
  // ====================================================================

  function init() {
    setupGlobalCursor();
    renderPuzzle();
    setupSlotEvents();
    setupKeyboardEvents();
    setupLilyEvents();

    // Atajos de URL: #wallpaper entra limpio sin UI para captura / fondo vivo; #dev entra directo al lirio
    const rawHash = window.location.hash || '';
    const searchParams = new URLSearchParams(window.location.search || '');
    const hashQueryIdx = rawHash.indexOf('?');
    const hashParams = hashQueryIdx !== -1 ? new URLSearchParams(rawHash.slice(hashQueryIdx + 1)) : null;

    if (rawHash.startsWith('#wallpaper')) {
      const requestedTime = (hashParams && hashParams.get('time')) || searchParams.get('time') || getTimeKeyForDate(new Date());
      const bloomParam = (hashParams && hashParams.get('bloom')) || searchParams.get('bloom');
      enterWallpaperMode(requestedTime, bloomParam);
      return;
    }

    if (rawHash === '#dev') {
      unlockAndShowLily(true);
    }
  }

  function setupGlobalCursor() {
    const cursorOrb = document.getElementById('petal-cursor-aura');
    if (!cursorOrb) return;

    document.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') {
        cursorOrb.classList.remove('is-visible');
        return;
      }
      cursorOrb.style.left = `${e.clientX}px`;
      cursorOrb.style.top = `${e.clientY}px`;
      cursorOrb.classList.add('is-visible');

      const isInteractive = Boolean(e.target.closest('button, input, .letter-tile, .code-slot'));
      if (isInteractive) {
        cursorOrb.classList.add('is-active');
      } else if (e.target.tagName !== 'CANVAS') {
        cursorOrb.classList.remove('is-active');
      }
    });

    document.addEventListener('pointerleave', () => {
      cursorOrb.classList.remove('is-visible', 'is-active');
    });
  }

  // ====================================================================
  // 1. LÓGICA DEL PUZZLE "PAN"
  // ====================================================================

  function createTileElement(tile, inSlot = false, sourceSlotIndex = null) {
    const el = document.createElement('div');
    el.className = `letter-tile${inSlot ? ' in-slot' : ''}`;
    el.setAttribute('draggable', 'true');
    el.dataset.tileId = tile.id;
    el.dataset.letter = tile.value;

    if (tile.image) {
      const img = document.createElement('img');
      img.src = tile.image;
      img.alt = tile.value;
      img.className = 'tile-img';
      el.appendChild(img);
    } else {
      const span = document.createElement('span');
      span.className = 'tile-char';
      span.textContent = tile.value;
      el.appendChild(span);
    }

    // Drag start (PC)
    el.addEventListener('dragstart', (e) => {
      if (state.isUnlocked) return;
      el.classList.add('is-dragging');
      e.dataTransfer.setData('text/plain', JSON.stringify({
        tileId: tile.id,
        fromSlot: sourceSlotIndex
      }));
      e.dataTransfer.effectAllowed = 'move';
    });

    el.addEventListener('dragend', () => {
      el.classList.remove('is-dragging');
    });

    // Tap / Click (Móvil y accesibilidad)
    if (!inSlot) {
      el.addEventListener('click', () => {
        if (state.isUnlocked) return;
        placeTileInNextEmptySlot(tile);
      });
    }

    return el;
  }

  function renderPuzzle() {
    // 1. Renderizar las 3 cajas
    slotEls.forEach((slotEl, index) => {
      slotEl.innerHTML = '';
      const placedTile = state.slots[index];
      slotEl.classList.toggle('is-filled', Boolean(placedTile));

      if (placedTile) {
        const tileEl = createTileElement(placedTile, true, index);
        slotEl.appendChild(tileEl);
      }
    });

    // 2. Renderizar piezas restantes en la bandeja
    const placedIds = new Set(state.slots.filter(Boolean).map(t => t.id));
    tilesTrayEl.innerHTML = '';

    config.puzzleTiles.forEach((tile) => {
      if (!placedIds.has(tile.id)) {
        tilesTrayEl.appendChild(createTileElement(tile, false, null));
      }
    });
  }

  function setupSlotEvents() {
    slotEls.forEach((slotEl, slotIndex) => {
      // Permitir drop
      slotEl.addEventListener('dragover', (e) => {
        if (state.isUnlocked) return;
        e.preventDefault();
        slotEl.classList.add('drag-over');
      });

      slotEl.addEventListener('dragleave', () => {
        slotEl.classList.remove('drag-over');
      });

      slotEl.addEventListener('drop', (e) => {
        e.preventDefault();
        slotEl.classList.remove('drag-over');
        if (state.isUnlocked) return;

        try {
          const payload = JSON.parse(e.dataTransfer.getData('text/plain'));
          const tile = config.puzzleTiles.find(t => t.id === payload.tileId);
          if (!tile) return;

          // Si venía de otro slot, intercambiar o limpiar origen
          if (payload.fromSlot !== null && payload.fromSlot !== undefined) {
            const existingInTarget = state.slots[slotIndex];
            state.slots[payload.fromSlot] = existingInTarget;
          }

          state.slots[slotIndex] = tile;
          lockFeedbackEl.textContent = '';
          renderPuzzle();
          checkSecretCode();
        } catch {
          // Ignorar drops inválidos
        }
      });

      // Clic en una caja llena devuelve la pieza a la bandeja
      slotEl.addEventListener('click', () => {
        if (state.isUnlocked) return;
        if (state.slots[slotIndex]) {
          state.slots[slotIndex] = null;
          lockFeedbackEl.textContent = '';
          renderPuzzle();
        }
      });
    });
  }

  function placeTileInNextEmptySlot(tile) {
    const emptyIdx = state.slots.findIndex(s => s === null);
    if (emptyIdx === -1) return;

    state.slots[emptyIdx] = tile;
    lockFeedbackEl.textContent = '';
    renderPuzzle();
    checkSecretCode();
  }

  function setupKeyboardEvents() {
    document.addEventListener('keydown', (e) => {
      // Cerrar modal con Escape
      if (e.key === 'Escape' && !letterModal.classList.contains('hidden-modal')) {
        closeLetterModal();
        return;
      }

      if (state.isUnlocked) return;

      if (e.key === 'Backspace') {
        for (let i = state.slots.length - 1; i >= 0; i--) {
          if (state.slots[i] !== null) {
            state.slots[i] = null;
            lockFeedbackEl.textContent = '';
            renderPuzzle();
            break;
          }
        }
        return;
      }

      const char = e.key.toUpperCase();
      if (/^[A-Z]$/.test(char)) {
        const placedIds = new Set(state.slots.filter(Boolean).map(t => t.id));
        const availableTile = config.puzzleTiles.find(
          t => t.value === char && !placedIds.has(t.id)
        );
        if (availableTile) {
          placeTileInNextEmptySlot(availableTile);
        }
      }
    });
  }

  function checkSecretCode() {
    if (state.slots.some(s => s === null)) return;

    const entered = state.slots.map(s => s.value).join('');
    const target = config.secretCode.join('');

    if (entered === target) {
      state.isUnlocked = true;
      slotEls.forEach(s => s.classList.add('is-correct'));
      lockFeedbackEl.style.color = '#8a6b29';
      lockFeedbackEl.textContent = 'Para ti...';

      setTimeout(() => {
        unlockAndShowLily(false);
      }, 650);
    } else {
      lockFeedbackEl.style.color = '#b85d68';
      lockFeedbackEl.textContent = 'Esa no es nuestra palabra...';
      codeSlotsEl.classList.add('shake');

      setTimeout(() => {
        codeSlotsEl.classList.remove('shake');
        state.slots = [null, null, null];
        renderPuzzle();
      }, 750);
    }
  }

  function unlockAndShowLily(instant = false) {
    state.isUnlocked = true;

    if (instant) {
      document.body.classList.add('is-meadow-active');
      lockScreen.classList.remove('active-screen');
      lockScreen.classList.add('hidden-screen');
      lilyScreen.classList.remove('hidden-screen');
      lilyScreen.classList.add('active-screen');
      lilyScreen.setAttribute('aria-hidden', 'false');
      triggerBloom();
      return;
    }

    document.body.classList.add('is-meadow-active');
    lockScreen.classList.add('is-leaving');
    setTimeout(() => {
      lockScreen.classList.remove('active-screen', 'is-leaving');
      lockScreen.classList.add('hidden-screen');

      lilyScreen.classList.remove('hidden-screen');
      lilyScreen.classList.add('active-screen');
      lilyScreen.setAttribute('aria-hidden', 'false');

      triggerBloom();
    }, 650);
  }

  function ensureLily3DInitialized() {
    if (!lily3D) {
      lily3D = new window.Lily3DController(
        lily3dCanvas,
        config.petals,
        (petalIdx) => openLetterModal(petalIdx)
      );
    } else {
      lily3D.handleResize();
    }
  }

  function getTimeKeyForDate(date = new Date()) {
    const mins = date.getHours() * 60 + date.getMinutes();
    if (mins >= 330 && mins < 510) return 'amanecer';   // 05:30 - 08:30
    if (mins >= 510 && mins < 990) return 'mediodia';   // 08:30 - 16:30
    if (mins >= 990 && mins < 1110) return 'atardecer'; // 16:30 - 18:30
    if (mins >= 1110 && mins < 1200) return 'anochecer'; // 18:30 - 20:00
    return 'noche';                                      // 20:00 - 05:30
  }

  function enterWallpaperMode(requestedTime, bloomParam) {
    state.isUnlocked = true;
    state.isWallpaperMode = true;
    document.body.classList.add('is-meadow-active', 'is-wallpaper-mode');
    lockScreen.classList.remove('active-screen');
    lockScreen.classList.add('hidden-screen');
    lilyScreen.classList.remove('hidden-screen');
    lilyScreen.classList.add('active-screen');
    lilyScreen.setAttribute('aria-hidden', 'false');

    ensureLily3DInitialized();
    const validTimes = ['noche', 'amanecer', 'mediodia', 'atardecer', 'anochecer'];
    const timeKey = validTimes.includes(requestedTime) ? requestedTime : getTimeKeyForDate(new Date());
    setActiveTimePill(timeKey);
    lily3D.setTimeOfDay(timeKey, {
      animate: false,
      syncBloom: true
    });
    if (bloomParam !== null && bloomParam !== '') {
      const parsedBloom = Number(bloomParam);
      if (!Number.isNaN(parsedBloom)) {
        lily3D.setProgress(Math.max(0, Math.min(1, parsedBloom)));
      }
    }
    window.__WALLPAPER_READY__ = true;
  }

  function syncAutoTime(animate = true) {
    if (!state.isAutoTime) return;
    ensureLily3DInitialized();
    const currentKey = getTimeKeyForDate(new Date());
    setActiveTimePill(currentKey, { isAuto: true });
    if (lily3D.activeTimeKey === currentKey && animate) return;
    lily3D.setTimeOfDay(currentKey, {
      animate,
      duration: animate ? 1200 : 0,
      syncBloom: true,
      onBloomUpdate: (p) => {
        if (bloomCycleSlider) {
          bloomCycleSlider.value = Math.round(p * 100);
        }
      }
    });
  }

  function startAutoTimeSync() {
    state.isAutoTime = true;
    if (controlsPanel) controlsPanel.classList.add('is-auto-synced');
    syncAutoTime(true);
    if (!state.autoTimerId) {
      state.autoTimerId = setInterval(() => syncAutoTime(true), 60000);
    }
  }

  function stopAutoTimeSync() {
    state.isAutoTime = false;
    if (controlsPanel) controlsPanel.classList.remove('is-auto-synced');
    if (state.autoTimerId) {
      clearInterval(state.autoTimerId);
      state.autoTimerId = null;
    }
  }

  function setActiveTimePill(timeKey, opts = {}) {
    const isAuto = Boolean(opts.isAuto);
    timePills.forEach((btn) => {
      if (btn.dataset.time === 'auto') {
        btn.classList.toggle('is-active', isAuto);
      } else {
        btn.classList.toggle('is-active', !isAuto && btn.dataset.time === timeKey);
        btn.classList.toggle('is-auto-current', isAuto && btn.dataset.time === timeKey);
      }
    });
  }

  function triggerBloom() {
    stopAutoTimeSync();
    ensureLily3DInitialized();
    if (bloomCycleSlider) bloomCycleSlider.value = 0;
    setActiveTimePill('noche');

    setTimeout(() => {
      lily3D.playBloom(
        (p) => {
          if (bloomCycleSlider) {
            bloomCycleSlider.value = Math.round(p * 100);
          }
        },
        null,
        (timeKey) => {
          if (!state.isAutoTime) setActiveTimePill(timeKey);
        }
      );
    }, 220);
  }

  function setupLilyEvents() {
    if (toggleControlsBtn && controlsPanel) {
      toggleControlsBtn.addEventListener('click', () => {
        const collapsed = controlsPanel.classList.toggle('is-collapsed');
        toggleControlsBtn.setAttribute('aria-expanded', String(!collapsed));
      });
    }

    replayBloomBtn.addEventListener('click', () => {
      triggerBloom();
    });

    timePills.forEach((btn) => {
      btn.addEventListener('click', () => {
        ensureLily3DInitialized();
        const timeKey = btn.dataset.time;
        if (timeKey === 'auto') {
          startAutoTimeSync();
          return;
        }
        stopAutoTimeSync();
        setActiveTimePill(timeKey);
        lily3D.setTimeOfDay(timeKey, {
          animate: true,
          duration: 900,
          syncBloom: true,
          onBloomUpdate: (p) => {
            if (bloomCycleSlider) {
              bloomCycleSlider.value = Math.round(p * 100);
            }
          }
        });
      });
    });

    if (bloomCycleSlider) {
      bloomCycleSlider.addEventListener('input', (e) => {
        ensureLily3DInitialized();
        const val = parseInt(e.target.value, 10) / 100;
        lily3D.setProgress(val);
      });
    }

    closeLetterBtn.addEventListener('click', closeLetterModal);
    modalBackdrop.addEventListener('click', closeLetterModal);
  }

  // ====================================================================
  // 3. MODAL DE CARTAS POR PÉTALO
  // ====================================================================

  function openLetterModal(petalIndex) {
    state.activePetalIndex = petalIndex;
    const petal = config.petals[petalIndex];
    if (!petal) return;

    // Marcar como leído
    state.readPetals.add(petal.id);
    updateReadStatusUI(petal.id);

    // Poblar contenido
    modalSubtitle.textContent = petal.subtitle;
    modalDateNote.textContent = petal.dateNote;
    modalTitle.textContent = petal.title;
    modalBody.textContent = petal.letter;

    if (petal.photo) {
      modalPhoto.src = petal.photo;
      modalPhotoWrap.classList.remove('hidden-photo');
    } else {
      modalPhoto.src = '';
      modalPhotoWrap.classList.add('hidden-photo');
    }

    letterModal.classList.remove('hidden-modal');
    closeLetterBtn.focus();
  }

  function closeLetterModal() {
    letterModal.classList.add('hidden-modal');
  }

  function updateReadStatusUI() {
    petalsProgressEl.textContent = `${state.readPetals.size} de ${config.petals.length} pétalos abiertos`;
  }

  // Arrancar aplicación
  init();
});
