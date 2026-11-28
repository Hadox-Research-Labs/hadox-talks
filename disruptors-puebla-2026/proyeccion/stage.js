const titles = [
  'La paradoja de la empresa perfecta', 'El recorrido de la charla', 'El Puente de Luz',
  '¿La empresa más inteligente del mundo?', 'Ford introduce la línea móvil de montaje',
  'Cinco tecnologías que dieron poder', 'La IA vuelve a aprender', 'Mejores relatos. Más parecidos.',
  'Una empresa perfecta para un mundo que deja de existir', 'Hadox Research Labs',
  'Dos inteligencias', '¿Qué pueden hacer juntos?', 'Preguntas'
];
const last = titles.length - 1;
const isRemote = new URLSearchParams(location.search).get('control') === '1';
const api = location.hostname === '127.0.0.1'
  ? 'http://127.0.0.1:8902/' : 'https://app.hadox.org/disruptors-control/';
const $ = id => document.getElementById(id);
const stage = $('stage');
const panel = isRemote ? $('remote-page') : $('stage-page');
const message = isRemote ? $('remote-status') : $('stage-status');
const arrowButtons = [...panel.querySelectorAll('[data-action]')];
let pairing;
let code = '';
let index = 0;
let version = -1;
let actionPending = false;
let connectionInProgress = false;

function feedback(text) { message.textContent = text; }

function show(next) {
  const previous = index;
  index = next;
  const count = (index + 1) + ' / ' + titles.length;
  arrowButtons.forEach(button => {
    const action = button.dataset.action;
    button.disabled = action === 'previous' ? index === 0 : index === last;
  });
  if (isRemote) {
    $('remote-title').textContent = titles[index];
    $('remote-count').textContent = count;
    return;
  }
  $('stage-title').textContent = titles[index];
  $('stage-count').textContent = count;
  const onQuestions = index === last;
  $('questions').hidden = !onQuestions;
  $('slide').hidden = onQuestions;
  if (onQuestions && !$('game-monitor').getAttribute('src')) {
    $('game-monitor').src = 'https://app.hadox.org/puente-de-luz/?tablero=1';
  }
  if (index === previous && $('poster').dataset.ready) return;
  const video = $('animation');
  video.hidden = true;
  video.pause();
  video.removeAttribute('src');
  video.load();
  if (onQuestions) return;
  const number = String(index + 1).padStart(2, '0');
  const poster = $('poster');
  poster.src = 'media/' + number + '.webp';
  poster.alt = titles[index];
  poster.dataset.ready = '1';
  if (index === 0 || index >= 3) {
    video.src = 'media/' + number + '.mp4';
    video.play().catch(() => {});
  }
  if (index + 1 < last) {
    const preload = new Image();
    preload.src = 'media/' + String(index + 2).padStart(2, '0') + '.webp';
  }
}

$('animation').addEventListener('playing', () => {
  if (!$('slide').hidden) $('animation').hidden = false;
});

async function request(path, data) {
  const response = await fetch(api + path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(4500)
  });
  const result = await response.json();
  if (!response.ok) {
    const err = new Error(result.error || 'No se pudo sincronizar.');
    err.status = response.status;
    throw err;
  }
  return result;
}

function accept(result) {
  if (result.version >= version) {
    version = result.version;
    show(result.slide);
  }
}

function showPairing() {
  $('pair-qr').src = pairing.qr;
  $('pair-code').textContent = pairing.code;
  $('pairing').hidden = false;
  $('pair').textContent = 'Ocultar código';
}

function clearConnection(text) {
  code = '';
  version = -1;
  if (isRemote) {
    $('connect').hidden = false;
    $('remote-controls').hidden = true;
  } else {
    pairing = null;
    $('pairing').hidden = true;
    $('pair').textContent = 'Control desde el celular';
    try { sessionStorage.removeItem('disruptors-stage'); } catch {}
  }
  feedback(text);
}

function localMove(action) {
  show(action === 'questions' ? last : Math.max(0, Math.min(last, index + (action === 'next' ? 1 : -1))));
}

async function move(action) {
  if (actionPending || connectionInProgress) return;
  if (!code) {
    if (!isRemote) localMove(action);
    return;
  }
  actionPending = true;
  try {
    accept(await request('move', {code, action}));
    feedback('');
  } catch (error) {
    if (isRemote) {
      if (error.status === 404) clearConnection(error.message);
      else feedback('Se perdió la conexión con la pantalla.');
    } else {
      clearConnection('Control desconectado. Puedes seguir con las flechas de esta computadora.');
      localMove(action);
    }
  } finally {
    actionPending = false;
  }
}

async function poll() {
  const key = code;
  if (key && !actionPending && !connectionInProgress) {
    try {
      const result = await request('state', {code:key});
      if (key === code && !actionPending) {
        accept(result);
        if (isRemote) feedback('Conectado');
      }
    } catch (error) {
      if (key === code && error.status === 404) clearConnection(error.message);
      else if (key === code && isRemote) feedback('Reconectando con la pantalla…');
    }
  }
  setTimeout(poll, 650);
}

arrowButtons.forEach(button => button.addEventListener('click', () => move(button.dataset.action)));
panel.hidden = false;
show(0);

if (isRemote) {
  const input = $('code');
  const fromLink = location.hash.slice(1).toUpperCase();
  if (/^[2-9A-HJ-NP-Z]{10}$/.test(fromLink)) {
    input.value = fromLink;
    history.replaceState(null, '', location.pathname + location.search);
  }
  $('connect').addEventListener('submit', async event => {
    event.preventDefault();
    if (connectionInProgress) return;
    connectionInProgress = true;
    const entered = input.value.trim().toUpperCase();
    try {
      const result = await request('state', {code:entered});
      code = entered;
      accept(result);
      $('connect').hidden = true;
      $('remote-controls').hidden = false;
      feedback('Conectado');
    } catch (error) {
      feedback(error.message || 'No se pudo conectar.');
    } finally { connectionInProgress = false; }
  });
  if (input.value) $('connect').requestSubmit();
} else {
  try {
    const saved = JSON.parse(sessionStorage.getItem('disruptors-stage'));
    if (saved?.code) {
      pairing = saved;
      code = saved.code;
    }
  } catch {}
  $('pair').addEventListener('click', async () => {
    if (!$('pairing').hidden) {
      $('pairing').hidden = true;
      $('pair').textContent = 'Control desde el celular';
      return;
    }
    if (pairing) {
      showPairing();
      return;
    }
    $('pair').disabled = true;
    try {
      pairing = await request('create', {slide:index});
      code = pairing.code;
      version = pairing.version;
      try { sessionStorage.setItem('disruptors-stage', JSON.stringify(pairing)); } catch {}
      showPairing();
      feedback('');
    } catch (error) {
      feedback(error.message || 'No se pudo abrir el control.');
    } finally { $('pair').disabled = false; }
  });
  $('copy-link').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(pairing.url);
      feedback('Enlace privado copiado.');
    } catch { feedback('Escanea el QR o introduce el código en el control remoto.'); }
  });
  $('fullscreen').addEventListener('click', async () => {
    $('pairing').hidden = true;
    $('pair').textContent = 'Control desde el celular';
    try {
      await stage.requestFullscreen();
    } catch {
      stage.classList.add('fullscreen-fallback');
    }
    stage.focus({preventScroll:true});
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') stage.classList.remove('fullscreen-fallback');
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.matches?.('input, button, a')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      move(['ArrowLeft', 'PageUp'].includes(event.key) ? 'previous' : 'next');
    }
  });
}
poll();
