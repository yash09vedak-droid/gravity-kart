// Runs before the game, as a plain script, on / and /bridge (v1.39.1).
// 1. No WebGL in this browser: replace the stuck loader with a short "how to fix it" message.
// 2. The loader still showing after 25 s: say so and offer a Refresh button.
(function () {
  var L = document.getElementById('load');
  if (!L) return;

  function hasWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }

  function show(html) {
    L.innerHTML = '<div style="max-width:520px;margin:20px;padding:22px 24px;border-radius:16px;background:rgba(0,0,0,.35);'
      + 'font:400 16px/1.45 Barlow,system-ui,sans-serif;color:#fff;text-align:left">' + html + '</div>';
  }

  var btn = '<button type="button" onclick="location.reload()" style="margin-top:14px;padding:9px 18px;border:0;border-radius:10px;'
    + 'background:#f5c400;color:#222;font:600 16px Barlow,system-ui,sans-serif;cursor:pointer">Refresh</button>';
  var inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\//i.test(navigator.userAgent);

  if (!hasWebGL()) {
    window.__noWebGL = true;
    show('<div style="font:400 22px Bungee,sans-serif;color:#f5c400;margin-bottom:8px">Chaos Club can\'t start</div>'
      + 'Your browser has <b>3D graphics (WebGL) turned off</b>, so the game can\'t draw anything. Here\'s how to fix it:'
      + '<ol style="margin:10px 0 0 20px;padding:0">'
      + (inApp ? '<li><b>You\'re inside WhatsApp or Instagram.</b> Tap ⋮ and choose <b>Open in Chrome</b> (or Safari).</li>' : '')
      + '<li><b>Chrome or Edge on a PC:</b> open Settings → System, turn on <b>Use graphics acceleration when available</b>, then press <b>Relaunch</b>.</li>'
      + '<li>Still stuck? <b>Update your browser</b>, or try another one (Chrome, Edge or Firefox).</li>'
      + '<li><b>Work laptop?</b> Your company may block it. Use a personal browser profile, or play on your phone.</li>'
      + (inApp ? '' : '<li><b>Phone:</b> open the link in Chrome or Safari, not inside WhatsApp or Instagram.</li>')
      + '</ol>'
      + '<div style="margin-top:10px;opacity:.8">To test: <b>get.webgl.org</b> should show a spinning cube.</div>' + btn);
    return;
  }

  setTimeout(function () {
    if (L.style.display === 'none' || L.textContent.indexOf('Could not') >= 0) return;
    show('<div style="font:400 20px Bungee,sans-serif;color:#f5c400;margin-bottom:6px">Still loading…</div>'
      + 'This can take a while on slow mobile data. Wait a little longer, or try again.' + btn);
  }, 25000);
})();
