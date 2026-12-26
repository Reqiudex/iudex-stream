// Paso por TikTok antes de GitHub. TikTok no permite comprobar si alguien sigue una cuenta:
// se abre el perfil, se espera unos segundos y se recuerda en este navegador.
(function () {
    'use strict';
    var ESPERA = 8;
    var CLAVE = 'iudex_paso_tiktok';
    var espera = document.getElementById('espera');
    var fin = 0;

    function paso2() {
        document.getElementById('paso1').hidden = true;
        document.getElementById('paso2').hidden = false;
    }

    function contar() {
        var quedan = Math.ceil((fin - Date.now()) / 1000);
        if (quedan > 0) {
            espera.textContent = 'Un momento… ' + quedan;
            setTimeout(contar, 250);
            return;
        }
        try { localStorage.setItem(CLAVE, '1'); } catch (e) {}
        paso2();
    }

    try {
        if (localStorage.getItem(CLAVE)) { paso2(); return; }
    } catch (e) {}

    document.getElementById('seguir').addEventListener('click', function () {
        if (fin) return;
        fin = Date.now() + ESPERA * 1000;
        espera.hidden = false;
        contar();
    });
})();
