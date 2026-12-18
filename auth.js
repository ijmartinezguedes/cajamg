// ─── SISTEMA INTEGRAL MG · INGRESO CON USUARIO Y CONTRASEÑA ─────────────────
// Lo usan todas las páginas (index.html, cargas.html). La seguridad real está en
// Supabase: sin una sesión válida, la base no devuelve ni guarda ningún dato.
// Cada página declara su módulo en <html data-modulo="caja|cargas">.
(function () {
  const SB_URL = 'https://vjoqoauhfmgwybynthqv.supabase.co';
  const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZqb3FvYXVoZm1nd3lieW50aHF2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY3OTc2NDgsImV4cCI6MjA5MjM3MzY0OH0.9Eg5rYrH1MWIaMdT6shyEkTd_JgpF6nAwCvoLau4B7g';
  const DOMINIO = '@sistema.martinezguedes.uy'; // los usuarios entran con "nacho", "carla", etc.
  const CLAVE = 'sistemamg-sesion';
  const PAGINAS = { caja: 'index.html', cargas: 'cargas.html' };
  const NOMBRE = 'Sistema Integral MG';

  let resolver;
  const MG = window.MG = { url: SB_URL, key: SB_KEY, usuario: null, listo: new Promise(r => (resolver = r)) };
  let ses = leer(), refrescando = null;

  function leer() { try { return JSON.parse(localStorage.getItem(CLAVE)); } catch (e) { return null; } }
  function guardar(s) { ses = s; try { s ? localStorage.setItem(CLAVE, JSON.stringify(s)) : localStorage.removeItem(CLAVE); } catch (e) {} }
  const ahora = () => Date.now() / 1000;
  const sesion = j => ({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(ahora()) + (j.expires_in || 3600), user: j.user });

  async function auth(path, body, token, method) {
    let r;
    try {
      r = await fetch(SB_URL + '/auth/v1/' + path, {
        method: method || 'POST', cache: 'no-store',
        headers: Object.assign({ apikey: SB_KEY, 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (e) { const x = new Error('Sin conexión a internet o con la base de datos.'); x.red = true; throw x; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const x = new Error(j.msg || j.error_description || j.message || ('Error ' + r.status)); x.status = r.status; x.code = j.error_code || j.error; throw x; }
    return j;
  }

  async function refrescar() {
    if (refrescando) return refrescando;
    refrescando = (async () => {
      const s = leer();
      if (!s) { guardar(null); location.reload(); throw new Error('Sesión cerrada'); }
      // Otra pestaña ya renovó la sesión
      if (s.expires_at - 60 > ahora()) { ses = s; return s; }
      try { guardar(sesion(await auth('token?grant_type=refresh_token', { refresh_token: s.refresh_token }))); return ses; }
      catch (e) {
        if (!e.red && e.status >= 400 && e.status < 500) { guardar(null); location.reload(); }
        throw e;
      }
    })();
    try { return await refrescando; } finally { refrescando = null; }
  }

  MG.token = async function () {
    const s = leer() || ses;
    if (!s) { location.reload(); throw new Error('Sesión cerrada'); }
    ses = s;
    if (s.expires_at - 60 <= ahora()) await refrescar();
    return ses.access_token;
  };

  // fetch a la base con la sesión del usuario; si el pase venció, lo renueva y reintenta una vez
  MG.fetch = async function (url, opciones) {
    const o = opciones || {};
    const pedir = async () => fetch(url, Object.assign({}, o, { cache: 'no-store', headers: Object.assign({}, o.headers || {}, { apikey: SB_KEY, Authorization: 'Bearer ' + await MG.token() }) }));
    let r = await pedir();
    if (r.status === 401) { guardar(Object.assign({}, ses, { expires_at: 0 })); await refrescar(); r = await pedir(); }
    return r;
  };

  MG.salir = async function () {
    try { if (ses) await auth('logout', null, ses.access_token); } catch (e) {}
    guardar(null); location.reload();
  };

  // ─── PANTALLAS ────────────────────────────────────────────────────────────
  const CSS = `
html:not(.mg-ok) body>*:not(#mg-login){visibility:hidden!important}
#mg-login{position:fixed;inset:0;z-index:99999;background:#2d3a4e;display:flex;align-items:center;justify-content:center;padding:20px;font-family:'IBM Plex Sans',system-ui,-apple-system,'Segoe UI',Arial,sans-serif;overflow:auto}
#mg-login .mg-c{background:#fff;border-radius:16px;padding:32px 28px;width:100%;max-width:380px;box-shadow:0 20px 60px rgba(0,0,0,.35);color:#1a2233}
#mg-login .mg-t{font-size:22px;font-weight:700;margin:0 0 4px}#mg-login .mg-s{font-size:12px;color:#5a6478;margin:0 0 24px;letter-spacing:.3px}
#mg-login label{display:block;font-size:12px;font-weight:600;color:#5a6478;margin:0 0 6px}
#mg-login input{width:100%;box-sizing:border-box;padding:12px 14px;border:1.5px solid #e2e6ec;border-radius:8px;font:inherit;font-size:15px;margin:0 0 16px;outline:none;color:#1a2233;background:#fff}
#mg-login input:focus{border-color:#5aacbf}
#mg-login button{width:100%;padding:13px;border:0;border-radius:10px;background:#1a2233;color:#fff;font:inherit;font-size:15px;font-weight:600;cursor:pointer}
#mg-login button:disabled{opacity:.6;cursor:default}#mg-login button.mg-2{background:transparent;color:#5a6478;border:1.5px solid #e2e6ec;margin-top:10px;font-size:13px;padding:10px}
#mg-login .mg-e{color:#c0392b;font-size:13px;min-height:18px;margin:-6px 0 12px}#mg-login .mg-n{font-size:13px;color:#5a6478;margin:0 0 18px;line-height:1.45}
#mg-login .mg-b{display:block;height:3px;width:44px;background:#5aacbf;border-radius:2px;margin:0 0 18px}`;
  const est = document.createElement('style'); est.textContent = CSS; document.head.appendChild(est);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function pantalla(html, alCerrar) {
    let el = document.getElementById('mg-login');
    if (!el) { el = document.createElement('div'); el.id = 'mg-login'; document.body.appendChild(el); }
    el.innerHTML = '<div class="mg-c" role="dialog" aria-modal="true"><span class="mg-b"></span>' + html + '</div>';
    el.onclick = e => { if (e.target === el && alCerrar) alCerrar(); };
    const f = el.querySelector('input'); if (f) setTimeout(() => f.focus(), 30);
    return el;
  }
  function cerrar() { const el = document.getElementById('mg-login'); if (el) el.remove(); }

  function mostrarIngreso(msg) {
    document.documentElement.classList.remove('mg-ok');
    const el = pantalla(`<p class="mg-t">${NOMBRE}</p><p class="mg-s">Martínez Guedes · Despachante de Aduanas</p>
      <form id="mg-f" autocomplete="on"><label for="mg-u">Usuario</label><input id="mg-u" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required>
      <label for="mg-p">Contraseña</label><input id="mg-p" name="password" type="password" autocomplete="current-password" required>
      <div class="mg-e" id="mg-e">${esc(msg || '')}</div><button id="mg-ok">Ingresar</button></form>`);
    el.querySelector('#mg-f').onsubmit = async e => {
      e.preventDefault();
      const b = el.querySelector('#mg-ok'), er = el.querySelector('#mg-e');
      const u = el.querySelector('#mg-u').value.trim().toLowerCase(), p = el.querySelector('#mg-p').value;
      if (!u || !p) { er.textContent = 'Completá usuario y contraseña.'; return; }
      b.disabled = true; b.textContent = 'Ingresando…'; er.textContent = '';
      try {
        guardar(sesion(await auth('token?grant_type=password', { email: u.includes('@') ? u : u + DOMINIO, password: p })));
        seguir();
      } catch (x) {
        er.textContent = x.red ? x.message : (x.code === 'invalid_credentials' || x.status === 400) ? 'Usuario o contraseña incorrectos.' : x.status === 429 ? 'Demasiados intentos. Esperá unos minutos.' : 'No se pudo ingresar: ' + x.message;
        b.disabled = false; b.textContent = 'Ingresar'; el.querySelector('#mg-p').select();
      }
    };
  }

  function mostrarCambio(obligatorio) {
    const el = pantalla(`<p class="mg-t">${obligatorio ? 'Elegí tu contraseña' : 'Cambiar contraseña'}</p>
      <p class="mg-n">${obligatorio ? 'Es tu primer ingreso. Cambiá la contraseña provisoria por una que solo sepas vos.' : 'Usuario: <b>' + esc(MG.usuario && MG.usuario.nombre) + '</b>'}</p>
      <form id="mg-f"><input type="text" name="username" autocomplete="username" value="${esc((ses.user.email || '').split('@')[0])}" hidden>
      <label for="mg-p1">Nueva contraseña (mínimo 8 caracteres)</label><input id="mg-p1" type="password" autocomplete="new-password" required>
      <label for="mg-p2">Repetila</label><input id="mg-p2" type="password" autocomplete="new-password" required>
      <div class="mg-e" id="mg-e"></div><button id="mg-ok">Guardar contraseña</button>
      ${obligatorio ? '<button type="button" class="mg-2" id="mg-x">Salir</button>' : '<button type="button" class="mg-2" id="mg-x">Cancelar</button>'}</form>`, obligatorio ? null : cerrar);
    el.querySelector('#mg-x').onclick = obligatorio ? MG.salir : cerrar;
    el.querySelector('#mg-f').onsubmit = async e => {
      e.preventDefault();
      const b = el.querySelector('#mg-ok'), er = el.querySelector('#mg-e'), p1 = el.querySelector('#mg-p1').value, p2 = el.querySelector('#mg-p2').value;
      if (p1.length < 8) { er.textContent = 'Tiene que tener al menos 8 caracteres.'; return; }
      if (p1 !== p2) { er.textContent = 'Las dos contraseñas no coinciden.'; return; }
      b.disabled = true; er.textContent = '';
      try {
        const u = await auth('user', { password: p1, data: { cambiar_clave: false } }, await MG.token(), 'PUT');
        guardar(Object.assign({}, ses, { user: u }));
        if (obligatorio) seguir(); else { cerrar(); aviso('✓ Contraseña cambiada'); }
      } catch (x) {
        er.textContent = x.code === 'same_password' ? 'Tiene que ser distinta de la anterior.' : x.code === 'weak_password' ? 'Es muy fácil de adivinar. Probá con otra.' : 'No se pudo cambiar: ' + x.message;
        b.disabled = false;
      }
    };
  }

  MG.cuenta = function () {
    if (!MG.usuario) return;
    const el = pantalla(`<p class="mg-t">${esc(MG.usuario.nombre)}</p><p class="mg-s">${NOMBRE}</p>
      <button id="mg-c">Cambiar contraseña</button><button class="mg-2" id="mg-s">Cerrar sesión</button><button class="mg-2" id="mg-x">Volver</button>`, cerrar);
    el.querySelector('#mg-c').onclick = () => mostrarCambio(false);
    el.querySelector('#mg-s').onclick = MG.salir;
    el.querySelector('#mg-x').onclick = cerrar;
  };

  function aviso(t) {
    const d = document.createElement('div'); d.textContent = t;
    d.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:99999;background:#eefaf4;color:#2c8a57;border:1px solid #3aaa6e;padding:10px 20px;border-radius:8px;font:600 13px system-ui,sans-serif';
    document.body.appendChild(d); setTimeout(() => d.remove(), 3000);
  }

  function seguir() {
    const u = ses.user || {}, md = u.user_metadata || {};
    if (md.cambiar_clave) { mostrarCambio(true); return; }
    const modulos = (u.app_metadata && u.app_metadata.modulos) || [];
    const usuario = md.usuario || (u.email || '').split('@')[0];
    MG.usuario = { id: usuario, nombre: md.nombre || (usuario.charAt(0).toUpperCase() + usuario.slice(1)), modulos };
    const req = document.documentElement.dataset.modulo;
    if (req && !modulos.includes(req)) {
      const otro = Object.keys(PAGINAS).find(m => modulos.includes(m));
      if (otro) { location.replace(PAGINAS[otro]); return; }
      const el = pantalla(`<p class="mg-t">Sin acceso</p><p class="mg-n">El usuario <b>${esc(usuario)}</b> todavía no tiene módulos habilitados. Pedile a Nacho que te dé acceso.</p><button id="mg-s">Cerrar sesión</button>`);
      el.querySelector('#mg-s').onclick = MG.salir; return;
    }
    document.querySelectorAll('[data-modulo-link]').forEach(a => { if (!modulos.includes(a.dataset.moduloLink)) a.style.display = 'none'; });
    cerrar();
    document.documentElement.classList.add('mg-ok');
    resolver(MG.usuario);
  }

  // Si se cierra la sesión en otra pestaña, esta también se cierra
  window.addEventListener('storage', e => { if (e.key === CLAVE && !e.newValue) location.reload(); });

  async function iniciar() {
    if (!ses || !ses.refresh_token) { mostrarIngreso(); return; }
    try { await MG.token(); } catch (e) { if (!e.red) return; } // sin conexión: sigue con la sesión guardada
    if (!leer()) return;
    seguir();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
