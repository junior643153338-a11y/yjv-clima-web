const byId = id => document.getElementById(id);
const type = byId('type');
const brand = byId('brand');
const search = byId('search');
const sort = byId('sort');
const dialog = document.querySelector('dialog');
const money = new Intl.NumberFormat('es-ES', {style: 'currency', currency: 'EUR'});
const euros = cents => money.format(cents / 100);
const cart = new Map();
let products = [];

function priceLabel(low, high) {
  return low === high ? euros(low) : euros(low) + ' – ' + euros(high);
}

function specs(product) {
  const capacity = product.capacity
    ? product.capacity.toLocaleString('es-ES', {useGrouping: 'always'}) + ' frigorías/h'
    : (product.model.split(' + ').length - 1) + ' unidades interiores';
  return [product.type, capacity, product.wifi && 'Wi-Fi'].filter(Boolean).join(' · ');
}

const descriptions = {
  'Sensira': 'Puedes programar el aire por Wi-Fi antes de llegar a casa. La unidad se coloca en la pared y deja libre el suelo.',
  'Sky Air': 'Una sola unidad oculta en el falso techo distribuye el aire por rejillas. Conviene revisar el espacio disponible y el recorrido de los conductos.',
  'MSZ-HR': 'Permite regular la temperatura de una habitación desde el móvil. En invierno también puedes usarlo como bomba de calor.',
  'Serie Pro': 'Para climatizar varias zonas mediante una red de conductos. El aire vuelve a la unidad por una rejilla de retorno, que debe quedar despejada.',
  'Smart+': 'Split con control Wi-Fi para refrescar en verano y calentar en invierno. Puedes ajustar la temperatura sin tener el mando a mano.',
  'Smart': 'Se instala sobre el falso techo. Es una opción para sustituir un equipo centralizado aprovechando los conductos existentes, previa revisión del caudal.',
  'Geos': 'Con el control Wi-Fi puedes ajustar la temperatura antes de entrar en la habitación. La bomba de calor permite usarlo también en invierno.',
  'Media presión': 'El ventilador impulsa el aire a través de varios ramales. La longitud de los conductos y el número de rejillas influyen en el reparto del aire.',
  'Sakura': 'El modo Turbo ayuda a enfriar al llegar a casa. La función de autolimpieza facilita el mantenimiento de la unidad interior.',
  'Inspira': 'Incluye control por cable y bomba de condensados para evacuar el agua cuando el desagüe queda más alto que la unidad.',
  'Admira Plus': 'Equipo de gran capacidad para repartir el aire por conductos en espacios amplios. Antes de instalarlo se revisan el caudal y la alimentación eléctrica.',
  'EFI': 'Climatiza una estancia sin instalar conductos. La unidad interior va en la pared y se conecta a una unidad exterior.',
  'Sky': 'Split de pared con Wi-Fi para regular el ambiente de una estancia desde el móvil. También proporciona calefacción en invierno.'
};

function description(product) {
  if (product.capacity) return descriptions[product.series];
  const rooms = product.model.split(' + ').length - 1;
  return `Climatiza ${rooms === 2 ? 'dos' : 'tres'} estancias con una sola unidad exterior. Puedes ajustar la temperatura de cada habitación por separado. La potencia disponible se reparte entre las unidades encendidas.`;
}

function metric(value, unit) {
  const numbers = [value].flat().map(number => {
    return number.toLocaleString('es-ES', {useGrouping: 'always'});
  });
  return numbers.join(' – ') + (unit ? ' ' + unit : '');
}

function exampleCost(value, unit) {
  const centsPerKwh = 20;
  return [value].flat().map(number => {
    const kwh = unit === 'W' ? number / 1000 : number;
    return euros(kwh * centsPerKwh);
  }).join(' – ');
}

function technicalDetails(product) {
  const energy = product.energy;
  const isMulti = product.type === 'Multisplit';
  const capacity = product.capacity
    ? metric(product.capacity, 'frigorías/h')
    : product.model.split(' + ').slice(1).join(' + ');
  const specs = [
    [isMulti ? 'Unidades interiores' : 'Capacidad de frío', capacity],
    [isMulti ? 'Unidad exterior' : 'Instalación', isMulti ? product.model.split(' + ')[0] : product.type],
  ];
  if (product.wifi) specs.push(['Control Wi-Fi', 'Sí']);
  if (energy) {
    if (energy.cooling) specs.push(['Consumo en frío', metric(energy.cooling, 'kWh/año')]);
    if (energy.heating) specs.push(['Consumo en calor', metric(energy.heating, 'kWh/año')]);
    if (energy.coolWatts) specs.push(['Potencia eléctrica en frío', metric(energy.coolWatts, 'W')]);
    if (energy.heatWatts) specs.push(['Potencia eléctrica en calor', metric(energy.heatWatts, 'W')]);
    if (energy.seer) specs.push(['Eficiencia en frío (SEER)', metric(energy.seer, '')]);
    if (energy.outdoorDb) specs.push(['Nivel sonoro exterior', metric(energy.outdoorDb, 'dB(A)')]);
  }
  let note;
  if (energy?.cooling) {
    note = `Con una tarifa de 0,20 €/kWh, el consumo de referencia en frío equivale a ${exampleCost(energy.cooling, 'kWh')} al año. El consumo anual se mide en condiciones de ensayo y varía según el clima, el aislamiento y el uso.`;
  } else if (energy?.coolWatts) {
    note = `Una hora a potencia nominal en frío costaría ${exampleCost(energy.coolWatts, 'W')} a 0,20 €/kWh. El equipo puede variar su potencia durante el uso.`;
  } else {
    const message = 'Hola YJV, ¿me enviáis la ficha energética y el consumo de ' + product.brand + ' ' + product.model + '?';
    note = `Consumo pendiente de confirmar con la referencia completa del conjunto. <a href="https://wa.me/34643153338?text=${encodeURIComponent(message)}" target="_blank" rel="noopener">Pedir ficha energética</a>`;
  }
  return `<p class="description">${description(product)}</p>
    <details>
      <summary>Consumo y características</summary>
      ${product.variant ? `<p>Datos de referencia para ${product.variant}. Confirma la versión al pedir.</p>` : ''}
      <dl>${specs.map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')}</dl>
      <p class="estimate">${note}</p>
      ${energy?.seer ? '<p>Un SEER más alto indica mayor eficiencia en refrigeración.</p>' : ''}
    </details>`;
}

function renderProducts() {
  const query = search.value.trim().toLowerCase().replaceAll('.', '');
  const selected = products.filter(product => {
    const text = [product.model, product.brand, product.series, product.capacity].join(' ').toLowerCase();
    return (!type.value || product.type === type.selectedOptions[0].text)
      && (!brand.value || product.brand === brand.value) && text.includes(query);
  });
  if (sort.value) {
    const direction = sort.value === 'asc' ? 1 : -1;
    selected.sort((a, b) => direction * (a.price - b.price));
  }
  byId('count').textContent = selected.length ? selected.length + ' resultados' : 'Sin resultados. Prueba otros filtros.';
  byId('products').replaceChildren(...selected.map(product => {
    const card = document.createElement('article');
    card.innerHTML = `
      <img loading="lazy" src="${product.image}.webp" alt="${product.brand} ${product.series}, imagen de referencia">
      <small>${specs(product)}</small>
      <h2>${product.brand} · ${product.series}</h2>
      <p class="model">${product.model}</p>
      ${technicalDetails(product)}
      ${product.high ? '<p>Precio pendiente de confirmación</p>' : ''}
      <div class="buy">
        <strong>${priceLabel(product.price, product.high ?? product.price)}</strong>
        <button class="button button-dark" aria-label="Añadir ${product.model} al carrito">Añadir</button>
      </div>`;
    card.querySelector('button').onclick = () => {
      adjust(product, 1);
      dialog.showModal();
    };
    return card;
  }));
}

function adjust(product, delta) {
  const quantity = (cart.get(product) || 0) + delta;
  if (quantity > 0) cart.set(product, quantity);
  else cart.delete(product);
  renderCart();
}

function renderCart() {
  let low = 0;
  let high = 0;
  let count = 0;
  const message = ['Hola YJV, quiero confirmar disponibilidad y entrega de estos equipos:'];
  const lines = byId('lines');
  lines.replaceChildren();
  for (const [product, quantity] of cart) {
    const amount = product.price * quantity;
    const maximum = (product.high ?? product.price) * quantity;
    const name = product.brand + ' ' + product.model;
    const subtotal = priceLabel(amount, maximum);
    low += amount;
    high += maximum;
    count += quantity;
    message.push(`${quantity} × ${name} · ${subtotal}`);
    const line = document.createElement('div');
    line.innerHTML = `<p class="model">${name}</p>
      <div class="bar">
        <button aria-label="Quitar una unidad de ${name}">−</button>
        <span>${quantity}</span>
        <button aria-label="Añadir una unidad de ${name}">+</button>
        <strong>${subtotal}</strong>
      </div>`;
    const [minus, plus] = line.querySelectorAll('button');
    minus.onclick = () => adjust(product, -1);
    plus.onclick = () => adjust(product, 1);
    lines.append(line);
  }
  byId('open').textContent = 'Carrito (' + count + ')';
  const total = 'Total equipos: ' + priceLabel(low, high);
  byId('total').textContent = count ? total : 'Tu carrito está vacío.';
  byId('order').hidden = !count;
  message.push(total + ' (IVA incluido).');
  byId('order').href = 'https://wa.me/34643153338?text=' + encodeURIComponent(message.join('\n'));
}

async function init() {
  const response = await fetch('equipos.json?v=2');
  if (!response.ok) throw new Error('Catálogo no disponible');
  products = await response.json();
  const featured = ['TXF25F', 'GEOS35+', 'MSZ-HR25VFK', 'SAKURA09', 'SKY-09BS3', 'EFI-25V-DK-WR'];
  products.sort((a, b) => Number(featured.includes(b.model)) - Number(featured.includes(a.model)));
  for (const name of [...new Set(products.map(p => p.brand))].sort()) {
    brand.add(new Option(name, name));
  }
  type.value = new URLSearchParams(location.search).get('tipo') || '';
  for (const filter of [type, brand, search, sort]) filter.oninput = renderProducts;
  byId('reset').onclick = () => {
    for (const filter of [type, brand, search, sort]) filter.value = '';
    renderProducts();
  };
  renderProducts();
}

byId('open').onclick = () => {
  renderCart();
  dialog.showModal();
};
byId('close').onclick = () => dialog.close();
init().catch(() => {
  byId('count').textContent = 'No se pudo cargar el catálogo. Recarga la página o llama al 643 153 338.';
});

const requestPanel = byId('solicitar');
function openRequest() {
  if (location.hash !== '#solicitar') return;
  requestPanel.open = true;
  requestPanel.scrollIntoView();
}
window.addEventListener('hashchange', openRequest);
openRequest();

const machine = byId('machine');
machine.oninput = () => machine.setCustomValidity('');
byId('request').onsubmit = event => {
  event.preventDefault();
  const model = machine.value.trim();
  if (!model) {
    machine.setCustomValidity('Indica un modelo o describe el equipo que buscas.');
    machine.reportValidity();
    return;
  }
  const town = byId('town').value.trim();
  const message = [
    'Hola YJV, quiero consultar el precio y la disponibilidad de este equipo.',
    'Equipo: ' + model,
    'Solicitud: ' + byId('service').value,
    town && 'Localidad: ' + town,
    byId('comment').value.trim()
  ].filter(Boolean).join('\r\n');
  const subject = encodeURIComponent('Solicitud de equipo · ' + model);
  const destination = byId('destination').href;
  window.location.href = destination + '?subject=' + subject + '&body=' + encodeURIComponent(message);
};
