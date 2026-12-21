/* MAP · interacciones del sitio (sin dependencias) */
(function () {
    'use strict';

    // Menú móvil
    var toggle = document.querySelector('.cab__toggle');
    var nav = document.getElementById('menu-principal');
    if (toggle && nav) {
        toggle.addEventListener('click', function () {
            var abierto = nav.classList.toggle('abierto');
            toggle.setAttribute('aria-expanded', abierto ? 'true' : 'false');
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && nav.classList.contains('abierto')) {
                nav.classList.remove('abierto');
                toggle.setAttribute('aria-expanded', 'false');
                toggle.focus();
            }
        });
    }

    // Formularios públicos por fetch (sin recargar)
    document.querySelectorAll('form[data-form]').forEach(function (form) {
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var msg = form.querySelector('.form-msg');
            var btn = form.querySelector('[type=submit]');
            if (btn) btn.disabled = true;
            fetch(form.action, { method: 'POST', body: new FormData(form), headers: { 'X-Requested-With': 'fetch' }, credentials: 'same-origin' })
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    if (msg) {
                        msg.className = 'form-msg ' + (data.ok ? 'ok' : 'error');
                        msg.textContent = data.ok ? msg.dataset.ok : (data.mensaje || msg.dataset.error);
                    }
                    if (data.ok) {
                        form.reset();
                        evento('formulario_enviado', { tipo: (form.querySelector('[name=tipo]') || {}).value });
                    }
                })
                .catch(function () { if (msg) { msg.className = 'form-msg error'; msg.textContent = msg.dataset.error; } })
                .finally(function () { if (btn) btn.disabled = false; });
        });
    });

    // Botones que preseleccionan el motivo del formulario de alianzas
    document.querySelectorAll('[data-motivo]').forEach(function (a) {
        a.addEventListener('click', function () {
            var sel = document.querySelector('#conversemos select[name=motivo]');
            if (sel) sel.value = a.dataset.motivo;
        });
    });

    // Filtros del directorio: enviar al cambiar un select
    var filtros = document.querySelector('form[data-filtros]');
    if (filtros) {
        filtros.querySelectorAll('select').forEach(function (s) {
            s.addEventListener('change', function () { filtros.submit(); });
        });
    }

    // Videos de YouTube: cargar el iframe solo al hacer clic
    document.querySelectorAll('.video[data-yt]').forEach(function (v) {
        v.addEventListener('click', function () {
            var f = document.createElement('iframe');
            f.src = 'https://www.youtube-nocookie.com/embed/' + v.dataset.yt + '?autoplay=1&rel=0';
            f.title = (v.querySelector('img') || {}).alt || 'Video';
            f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
            f.allowFullscreen = true;
            v.innerHTML = '';
            v.appendChild(f);
        }, { once: true });
    });

    // Enlace "Newsletter" del pie: ir al bloque si existe en la página
    document.querySelectorAll('[data-ir-newsletter]').forEach(function (a) {
        if (!document.getElementById('newsletter')) a.setAttribute('href', '/#newsletter');
    });

    // Barra fija "Postúlate": se oculta cuando hay otro CTA de postulación a la vista
    var barra = document.querySelector('[data-barra-postula]');
    if (barra && 'IntersectionObserver' in window) {
        var visibles = new Set();
        var io = new IntersectionObserver(function (entradas) {
            entradas.forEach(function (en) { en.isIntersecting ? visibles.add(en.target) : visibles.delete(en.target); });
            barra.classList.toggle('oculta', visibles.size > 0);
        });
        document.querySelectorAll('[data-evento="cta_convocatoria"], .pie').forEach(function (el) { io.observe(el); });
    }

    // Medición GA4 de clics en CTA de convocatoria
    function evento(nombre, params) { if (typeof window.gtag === 'function') window.gtag('event', nombre, params || {}); }
    document.addEventListener('click', function (e) {
        var a = e.target.closest('[data-evento]');
        if (a) evento(a.dataset.evento, { origen: a.dataset.origen || '' });
    });

    // Aviso si el formulario se envió sin JavaScript (?enviado=1)
    var qs = new URLSearchParams(location.search);
    if (qs.has('enviado') || qs.has('error')) {
        var m = document.querySelector('.form-msg');
        if (m) { m.className = 'form-msg ' + (qs.has('enviado') ? 'ok' : 'error'); m.textContent = qs.has('enviado') ? m.dataset.ok : m.dataset.error; }
    }
})();
