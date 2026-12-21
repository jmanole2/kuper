/* MAP Admin · interacciones */
(function () {
    'use strict';

    // Menú lateral en móvil
    var btnMenu = document.querySelector('.adm-menu');
    var lado = document.getElementById('adm-lado');
    if (btnMenu && lado) {
        btnMenu.addEventListener('click', function () {
            var a = lado.classList.toggle('abierto');
            btnMenu.setAttribute('aria-expanded', a ? 'true' : 'false');
        });
    }

    // Confirmar acciones destructivas
    document.addEventListener('submit', function (e) {
        var f = e.target;
        if (f.dataset.confirmar && !window.confirm(f.dataset.confirmar)) e.preventDefault();
    }, true);

    // Listas repetibles: agregar, quitar, reordenar
    document.querySelectorAll('[data-items]').forEach(function (bloque) {
        var lista = bloque.querySelector('[data-lista]');
        var plantilla = bloque.querySelector('template[data-plantilla]');
        bloque.querySelector('[data-agregar]').addEventListener('click', function () {
            var id = 'n' + Date.now();
            var html = plantilla.innerHTML.replace(/__i__/g, id);
            lista.insertAdjacentHTML('beforeend', html);
            var nuevo = lista.lastElementChild;
            var primero = nuevo.querySelector('input:not([type=hidden]), textarea');
            if (primero) primero.focus();
            marcarCambios();
        });
        lista.addEventListener('click', function (e) {
            var item = e.target.closest('[data-item]');
            if (!item) return;
            if (e.target.matches('[data-quitar-item]')) {
                if (window.confirm('¿Quitar este elemento?')) { item.remove(); marcarCambios(); }
            } else if (e.target.matches('[data-subir]') && item.previousElementSibling) {
                lista.insertBefore(item, item.previousElementSibling); marcarCambios();
            } else if (e.target.matches('[data-bajar]') && item.nextElementSibling) {
                lista.insertBefore(item.nextElementSibling, item); marcarCambios();
            }
        });
    });

    // Restaurar texto original V04
    document.querySelectorAll('[data-restaurar]').forEach(function (b) {
        b.addEventListener('click', function () {
            var campo = document.querySelector('[name="' + b.dataset.restaurar + '"]');
            if (campo) { campo.value = b.dataset.defecto; campo.dispatchEvent(new Event('input', { bubbles: true })); }
        });
    });

    // Contador de caracteres (SEO, descripciones)
    document.querySelectorAll('[data-contador]').forEach(function (c) {
        var max = parseInt(c.getAttribute('maxlength'), 10);
        var s = document.createElement('span');
        s.className = 'contador';
        c.insertAdjacentElement('afterend', s);
        var act = function () { s.textContent = c.value.length + ' / ' + max; s.classList.toggle('excedido', c.value.length >= max); };
        c.addEventListener('input', act);
        act();
    });

    // Vista previa de la imagen elegida
    document.addEventListener('change', function (e) {
        var inp = e.target;
        if (inp.type !== 'file' || !inp.files || !inp.files[0] || !inp.files[0].type.startsWith('image/')) return;
        var cont = inp.closest('.campo__archivo');
        var prev = cont.querySelector('.campo__prev');
        if (!prev) { prev = document.createElement('img'); prev.className = 'campo__prev'; prev.alt = ''; cont.prepend(prev); }
        prev.src = URL.createObjectURL(inp.files[0]);
    });

    // Aviso al salir con cambios sin guardar
    var sucio = false;
    function marcarCambios() { sucio = true; }
    document.querySelectorAll('form[data-aviso-cambios]').forEach(function (f) {
        f.addEventListener('input', marcarCambios);
        f.addEventListener('change', marcarCambios);
        f.addEventListener('submit', function () { sucio = false; });
    });
    window.addEventListener('beforeunload', function (e) { if (sucio) { e.preventDefault(); e.returnValue = ''; } });
})();
