// Aplicación web de Apps Script, ejecutada por el propietario. Solo requiere MailApp.
function reply(ok) {
  return ContentService.createTextOutput(JSON.stringify({ok: ok}))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    if (!e.postData || e.postData.length > 8000000) return reply(false);
    const data = JSON.parse(e.postData.contents);
    if (data.website !== '' || data.consent !== true) return reply(false);
    const fields = {
      name: 'Nombre', phone: 'Teléfono', address: 'Dirección', zip: 'Código postal',
      type: 'Sistema', service: 'Servicio', area: 'Superficie (m²)',
      pre: 'Preinstalación', distance: 'Distancia', location: 'Unidad exterior',
      remove: 'Desmontaje', notes: 'Observaciones'
    };
    const lines = Object.keys(fields).map(key => {
      const value = data[key];
      if (typeof value !== 'string' || value.length > (key === 'notes' ? 800 : 180)
          || (key !== 'notes' && !value.trim())) throw Error('Campo incorrecto');
      return fields[key] + ': ' + (value || '—');
    });
    if (!/^\d{5}$/.test(data.zip) || !/^\+?\d{9,15}$/.test(data.phone)) return reply(false);
    if (!Array.isArray(data.photos) || !data.photos.length || data.photos.length > 7) return reply(false);
    const attachments = data.photos.map(photo => {
      if (!/^(interior[123]|exterior|recorrido|preinstalacion|acceso)$/.test(photo.id)
          || !/^\/9j\/[A-Za-z0-9+/]+=*$/.test(photo.image) || photo.image.length > 1000000) {
        throw Error('Foto incorrecta');
      }
      return Utilities.newBlob(Utilities.base64Decode(photo.image), 'image/jpeg', photo.id + '.jpg');
    });
    const message = lines.join('\n') + '\nFotos: ' + attachments.map(file => file.getName()).join(', ');
    // Guardar solo huellas y fechas. Serializar reintentos simultáneos.
    const key = Utilities.base64EncodeWebSafe(Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256, message + JSON.stringify(data.photos), Utilities.Charset.UTF_8));
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const store = PropertiesService.getScriptProperties();
      const recent = JSON.parse(store.getProperty('recent') || '{}');
      const now = Date.now();
      for (const id in recent) {
        if (now - recent[id] >= 86400000) delete recent[id];
      }
      if (recent[key]) return reply(true);
      if (Object.keys(recent).length >= 85 || MailApp.getRemainingDailyQuota() < 1) return reply(false);
      MailApp.sendEmail({
        to: 'junior643153338+maquinas@gmail.com',
        subject: 'Nueva solicitud de presupuesto web – YJV',
        body: message + '\nConsentimiento de privacidad aceptado el ' + new Date(now).toISOString(),
        attachments: attachments,
        name: 'Presupuestos YJV'
      });
      recent[key] = now;
      store.setProperty('recent', JSON.stringify(recent));
      return reply(true);
    } finally {
      lock.releaseLock();
    }
  } catch (error) {
    return reply(false);
  }
}
