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
  const response = await fetch('equipos.json');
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
