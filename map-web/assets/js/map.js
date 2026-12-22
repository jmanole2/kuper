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

    // ---------- Galería: aparición, filtro por empresa y visor ----------
    var galeria = document.querySelector('[data-galeria]');
    var calma = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (galeria) {
        var stks = Array.prototype.slice.call(galeria.querySelectorAll('.stk'));

        if (!calma && 'IntersectionObserver' in window) {
            galeria.classList.add('js-anim');
            var io = new IntersectionObserver(function (ents) {
                ents.forEach(function (en, i) {
                    if (!en.isIntersecting) return;
                    en.target.style.animationDelay = (i * 70) + 'ms, ' + ((i * 70 + 700) / 1000) + 's';
                    en.target.classList.add('visto');
                    io.unobserve(en.target);
                });
            }, { rootMargin: '0px 0px -8% 0px' });
            stks.forEach(function (s) { io.observe(s); });
        }

        var filtro = document.querySelector('[data-filtro-galeria]');
        if (filtro) filtro.addEventListener('click', function (e) {
            var b = e.target.closest('[data-filtro]');
            if (!b) return;
            filtro.querySelectorAll('[data-filtro]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
            stks.forEach(function (s) {
                var ver = !b.dataset.filtro || s.dataset.empresa === b.dataset.filtro;
                s.classList.toggle('js-oculto', !ver);
                if (ver && !calma) { s.classList.remove('visto'); void s.offsetWidth; s.classList.add('visto'); }
            });
            evento('filtro_galeria', { empresa: b.dataset.filtro || 'todas' });
        });

        var dlg = document.querySelector('[data-visor-dialogo]');
        if (dlg && typeof dlg.showModal === 'function') {
            var vImg = dlg.querySelector('[data-visor-img]'), vEmp = dlg.querySelector('[data-visor-empresa]'),
                vTit = dlg.querySelector('[data-visor-titulo]'), vFicha = dlg.querySelector('[data-visor-ficha]'), actual = 0;
            var enVista = function () { return stks.filter(function (s) { return !s.classList.contains('js-oculto'); }); };
            var mostrar = function (i) {
                var lista = enVista(); if (!lista.length) return;
                actual = (i + lista.length) % lista.length;
                var b = lista[actual].querySelector('[data-visor]');
                vImg.style.animation = 'none'; void vImg.offsetWidth; vImg.style.animation = '';
                vImg.src = b.dataset.src; vImg.alt = b.dataset.titulo;
                vEmp.textContent = b.dataset.empresaNombre || ''; vTit.textContent = b.dataset.titulo || '';
                if (b.dataset.ficha) { vFicha.href = b.dataset.ficha; vFicha.hidden = false; } else vFicha.hidden = true;
            };
            galeria.addEventListener('click', function (e) {
                var b = e.target.closest('[data-visor]'); if (!b) return;
                mostrar(enVista().indexOf(b.closest('.stk')));
                dlg.showModal();
                evento('ver_imagen_galeria', { empresa: b.dataset.empresaNombre || '' });
            });
            dlg.querySelector('[data-visor-cerrar]').addEventListener('click', function () { dlg.close(); });
            dlg.querySelector('[data-visor-ant]').addEventListener('click', function () { mostrar(actual - 1); });
            dlg.querySelector('[data-visor-sig]').addEventListener('click', function () { mostrar(actual + 1); });
            dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
            dlg.addEventListener('keydown', function (e) {
                if (e.key === 'ArrowLeft') mostrar(actual - 1);
                if (e.key === 'ArrowRight') mostrar(actual + 1);
            });
        }
    }

    // Aviso si el formulario se envió sin JavaScript (?enviado=1)
    var qs = new URLSearchParams(location.search);
    if (qs.has('enviado') || qs.has('error')) {
        var m = document.querySelector('.form-msg');
        if (m) { m.className = 'form-msg ' + (qs.has('enviado') ? 'ok' : 'error'); m.textContent = qs.has('enviado') ? m.dataset.ok : m.dataset.error; }
    }
})();
