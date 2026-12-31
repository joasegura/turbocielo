// Instalación, uso sin conexión y progreso protegido.
(() => {
  const $ = i => document.getElementById(i), app = matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches || navigator.standalone === true, ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), movil = ios || /Android/.test(navigator.userAgent); let pide = null;
  const ver = t => { $('instTxt').textContent = t; $('instalar').hidden = false; };
  if (!app && ios) ver('Para instalarlo: tocá Compartir en Safari y elegí «Agregar a inicio».'); else if (!app && movil) ver('Para instalarlo: abrí el menú de Chrome y elegí «Instalar aplicación» o «Agregar a la pantalla principal».');
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); if (app) return; pide = e; ver('Instalalo para jugar a pantalla completa y sin internet.'); $('instBtn').hidden = false; });
  $('instBtn').onclick = async () => { if (!pide) return; pide.prompt(); await pide.userChoice; pide = null; $('instBtn').hidden = true; $('instalar').hidden = true; };
  addEventListener('appinstalled', () => { $('instalar').hidden = true; });
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
