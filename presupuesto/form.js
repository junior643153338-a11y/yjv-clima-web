'use strict';

const endpoint = 'https://script.google.com/macros/s/AKfycbw7YUjUEttZK5YxTMnCH3TnHy1DdY6Kai2Fq9j_bgesMq1f194_Mke2-xqBSNOpF2k/exec';
const form = document.querySelector('form');
const steps = [...form.querySelectorAll('section')];
const indicators = document.querySelectorAll('li');
const byId = id => document.getElementById(id);
const fields = form.elements;
const next = byId('next');
const back = byId('back');
const statusLine = byId('status');
const photos = new Map();
let current = 0;
let busy = false;

function showStep(index) {
  current = index;
  steps.forEach((section, position) => {
    section.hidden = position !== index;
    indicators[position].removeAttribute('aria-current');
  });
  indicators[index].setAttribute('aria-current', 'step');
  statusLine.textContent = '';
  back.hidden = index === 0;
  next.textContent = index === 2 ? 'Enviar solicitud' : 'Continuar';
  byId('summary').textContent = fields.type.value + ' · ' + fields.service.value +
    ' · ' + photos.size + (photos.size === 1 ? ' foto' : ' fotos');
  steps[index].querySelector('h2').focus({preventScroll: true});
  window.scrollTo(0, 0);
}

function setBusy(value) {
  busy = value;
  for (const button of form.querySelectorAll('button')) button.disabled = value;
}

function roomCount() {
  return parseInt(fields.type.value, 10) || 1;
}

byId('systems').onchange = () => {
  const other = fields.type.value === 'Otros';
  fields.notes.required = other;
  byId('noteTitle').textContent = other ? 'Describe lo que necesitas' : 'Observaciones (opcional)';
  const areas = byId('areas');
  const previous = [...areas.querySelectorAll('input')].map(input => input.value);
  areas.replaceChildren();
  for (let room = 1; room <= roomCount(); room++) {
    const label = document.createElement('label');
    label.textContent = roomCount() === 1 ? 'Superficie a climatizar (m²)' : 'Estancia ' + room + ' (m²)';
    const input = document.createElement('input');
    input.name = 'room';
    input.placeholder = 'Ej. 15';
    input.inputMode = 'decimal';
    input.pattern = '[0-9]{1,4}([.,][0-9]{1,2})?';
    input.required = true;
    input.value = previous[room - 1] || '';
    label.append(input);
    areas.append(label);
  }
  byId('details').hidden = false;
};

async function compress(file) {
  const url = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1500 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.8, 0.65, 0.5, 0.35]) {
      const jpeg = canvas.toDataURL('image/jpeg', quality);
      if (jpeg.startsWith('data:image/jpeg;base64,') && jpeg.length < 980000) return jpeg;
    }
    throw Error('Imagen demasiado grande');
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}

function photoField(id, title, help) {
  const card = document.createElement('div');
  card.className = 'photo';
  card.innerHTML = '<strong></strong><p></p><div class="upload"><img hidden alt="Vista previa">' +
    '<button type="button">Cámara</button><button type="button">Galería</button>' +
    '<button type="button" hidden>Quitar</button></div><small role="status"></small>';
  card.querySelector('strong').textContent = title;
  card.querySelector('p').textContent = help;
  const preview = card.querySelector('img');
  const hint = card.querySelector('small');
  const [camera, library, remove] = card.querySelectorAll('button');
  function refresh() {
    preview.hidden = remove.hidden = !photos.has(id);
    if (photos.has(id)) preview.src = photos.get(id);
    else preview.removeAttribute('src');
    hint.textContent = photos.has(id) ? 'Foto añadida' : '';
  }
  remove.onclick = () => {
    photos.delete(id);
    refresh();
  };
  for (const button of [camera, library]) {
    button.setAttribute('aria-label', button.textContent + ' · ' + title);
    const input = document.createElement('input');
    input.type = 'file';
    input.hidden = true;
    input.accept = 'image/*';
    if (button === camera) input.setAttribute('capture', 'environment');
    card.append(input);
    button.onclick = () => input.click();
    input.onchange = async () => {
      const file = input.files[0];
      if (!file || busy) return;
      setBusy(true);
      statusLine.textContent = '';
      hint.textContent = 'Preparando foto…';
      try {
        photos.set(id, await compress(file));
        refresh();
      } catch {
        hint.textContent = 'No pudimos cargar la imagen. Prueba con una foto de la cámara o un JPG.';
      } finally {
        input.value = '';
        setBusy(false);
      }
    };
  }
  refresh();
  return card;
}

function preparePhotos() {
  const slots = [];
  const ducts = fields.type.value === 'Conductos';
  for (let n = 1; n <= roomCount(); n++) {
    slots.push(['interior' + n, roomCount() > 1 ? 'Interior · Estancia ' + n : 'Unidad interior',
      ducts ? 'Fotografía el falso techo o el registro donde iría la máquina.' :
        'Incluye la pared completa, el techo y los obstáculos cercanos.']);
  }
  slots.push(['exterior', 'Unidad exterior', 'Enseña el espacio disponible y los laterales.']);
  slots.push(['recorrido', 'Recorrido de las tuberías', 'Muestra por dónde se podrían unir las dos zonas.']);
  if (fields.pre.value === 'Sí') {
    slots.push(['preinstalacion', 'Preinstalación', 'Enseña las tomas o la caja existente sin desmontarla.']);
  }
  slots.push(['acceso', 'Acceso al exterior', 'Muestra el acceso desde la vivienda, sin asomarte.']);
  for (const id of photos.keys()) {
    if (!slots.some(slot => slot[0] === id)) photos.delete(id);
  }
  byId('photos').replaceChildren(...slots.map(slot => photoField(...slot)));
}

function phoneNumber() {
  return fields.phone.value.replace(/[\s().-]/g, '');
}

function validate() {
  if (current === 1 && !photos.size) {
    statusLine.textContent = 'Añade al menos una foto para continuar.';
    return false;
  }
  if (current === 2) {
    fields.phone.setCustomValidity(/^\+?\d{9,15}$/.test(phoneNumber()) ? '' : 'Revisa el teléfono, con al menos 9 números.');
  }
  for (const input of steps[current].querySelectorAll('input,select,textarea')) {
    if (input.name === 'room') {
      input.setCustomValidity(Number(input.value.replace(',', '.')) > 0 ? '' : 'Indica los metros cuadrados aproximados.');
    }
    if (input.name === 'distance' || input.name === 'notes') {
      input.setCustomValidity(input.required && !input.value.trim() ? 'Completa este campo.' : '');
    }
    if (!input.reportValidity()) return false;
  }
  return true;
}

async function sendRequest() {
  const values = new FormData(form);
  const data = Object.fromEntries(values);
  data.area = values.getAll('room').join(' / ');
  delete data.room;
  data.phone = phoneNumber();
  data.consent = fields.consent.checked;
  data.photos = Array.from(photos, ([id, url]) => ({id, image: url.split(',')[1]}));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST', credentials: 'omit', body: JSON.stringify(data), signal: controller.signal
    });
    if (!response.ok || (await response.json()).ok !== true) throw Error('Envío sin confirmar');
  } finally {
    clearTimeout(timeout);
  }
}

back.onclick = () => showStep(current - 1);
form.onsubmit = async event => {
  event.preventDefault();
  if (busy || !validate()) return;
  if (current < 2) {
    if (current === 0) preparePhotos();
    showStep(current + 1);
    return;
  }
  setBusy(true);
  form.inert = true;
  next.textContent = 'Enviando…';
  statusLine.textContent = '';
  try {
    await sendRequest();
  } catch {
    form.inert = false;
    setBusy(false);
    statusLine.textContent = 'No hemos podido confirmar el envío. Vuelve a intentarlo o llama al 643 153 338.';
    next.textContent = 'Reintentar';
    return;
  }
  photos.clear();
  form.reset();
  form.hidden = true;
  byId('photos').replaceChildren();
  byId('thanks').hidden = false;
  byId('thanks').focus();
};
next.disabled = false;
