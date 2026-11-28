(function () {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var sec = null, fx = null, copy = null, tries = 0;

  // Measured on home-journey-road-v2.png (1672x941): engine nozzle + exhaust axis
  var AX = 0.9163, AY = 0.2168;

  var natW = 1672, natH = 941;
  var img = new Image();
  img.onload = function () { natW = img.naturalWidth; natH = img.naturalHeight; place(); };
  img.src = '/assets/home-journey-road-v2.png';

  function lastLayer(list) {
    var parts = (list || '').split(',');
    return (parts[parts.length - 1] || '').trim();
  }

  function frac(token, base) {
    token = (token || 'center').toLowerCase();
    if (token === 'center') return 0.5;
    if (token === 'left' || token === 'top') return 0;
    if (token === 'right' || token === 'bottom') return 1;
    if (token.indexOf('%') > -1) return parseFloat(token) / 100;
    var n = parseFloat(token);
    return isNaN(n) ? 0.5 : n / base;
  }

  function imgRect(boxW, boxH) {
    var cs = getComputedStyle(sec);
    var size = lastLayer(cs.backgroundSize) || 'auto';
    var tokens = (lastLayer(cs.backgroundPosition) || 'center').split(/\s+/);
    var xTok = tokens[0] || 'center', yTok = tokens[1] || 'center';
    if (xTok === 'top' || xTok === 'bottom' || yTok === 'left' || yTok === 'right') {
      var t = xTok; xTok = yTok; yTok = t;
    }

    var rW, rH, p = size.split(/\s+/);
    var sw = p[0] || 'auto', sh = p[1] || 'auto';
    var pct = function (t) { return t.indexOf('%') > -1; };

    if (size === 'cover' || size === 'contain') {
      var k = (size === 'cover' ? Math.max : Math.min)(boxW / natW, boxH / natH);
      rW = natW * k; rH = natH * k;
    } else if (sw === 'auto' && sh === 'auto') {
      rW = natW; rH = natH;
    } else if (sw === 'auto') {
      rH = pct(sh) ? boxH * parseFloat(sh) / 100 : parseFloat(sh);
      rW = rH * natW / natH;
    } else {
      rW = pct(sw) ? boxW * parseFloat(sw) / 100 : parseFloat(sw);
      rH = (sh === 'auto') ? rW * natH / natW : (pct(sh) ? boxH * parseFloat(sh) / 100 : parseFloat(sh));
    }

    return { x: (boxW - rW) * frac(xTok, boxW), y: (boxH - rH) * frac(yTok, boxH), w: rW, h: rH };
  }

  function place() {
    if (!sec) return;
    var boxW = sec.clientWidth, boxH = sec.clientHeight;
    if (!boxW || !boxH) return;
    var r = imgRect(boxW, boxH);
    var ax = r.x + r.w * AX, ay = r.y + r.h * AY;
    var outside = ax < r.x + 40 || ax > boxW - 40 || ay > boxH - 20;
    fx.style.display = outside ? 'none' : '';
    copy.style.display = outside ? 'none' : '';
    if (outside) return;

    var s = Math.max(80, Math.min(260, r.w * 0.135));
    fx.style.setProperty('--s', s + 'px');
    fx.style.width = s + 'px';
    fx.style.height = s + 'px';
    fx.style.left = Math.round(ax - s / 2) + 'px';
    fx.style.top = Math.round(ay - s / 2) + 'px';

    var cs = getComputedStyle(sec);
    copy.style.backgroundImage = lastLayer(cs.backgroundImage);
    copy.style.backgroundSize = lastLayer(cs.backgroundSize);
    copy.style.backgroundPosition = lastLayer(cs.backgroundPosition);
    copy.style.setProperty('--mw', Math.round(r.w) + 'px');
    copy.style.setProperty('--mh', Math.round(r.h) + 'px');
    copy.style.setProperty('--mxp', Math.round(r.x) + 'px');
    copy.style.setProperty('--myp', Math.round(r.y) + 'px');
  }

  function init() {
    sec = document.querySelector('.s7-process');
    if (!sec) { if (++tries < 60) setTimeout(init, 100); return; }
    if (document.querySelector('.s7-jetfx')) return;

    fx = document.createElement('div');
    fx.className = 's7-jetfx';
    fx.setAttribute('aria-hidden', 'true');
    fx.innerHTML =
      '<span class="jet-bloom"></span>' +
      '<span class="jet-glow"></span>' +
      '<span class="jet-haze"></span>' +
      '<span class="jet-smoke"><span></span><span></span><span></span><span></span><span></span><span></span></span>' +
      '<span class="jet-flame"><i class="f-out"></i><i class="f-mid"></i><i class="f-core"></i></span>' +
      '<span class="jet-tongue"><i></i><i></i></span>' +
      '<span class="jet-sparks"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>';

    // Identical copy of the same background, masked to the rocket body.
    // It paints above the fire layer, so flame + smoke sit BEHIND the rocket.
    copy = document.createElement('div');
    copy.className = 's7-jetrocket';
    copy.setAttribute('aria-hidden', 'true');

    sec.insertBefore(fx, sec.firstChild);
    sec.insertBefore(copy, fx.nextSibling);

    place();
    window.addEventListener('resize', place);
    if (window.ResizeObserver) new ResizeObserver(place).observe(sec);

    // Pause the whole effect while the section is offscreen
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (entries) {
        fx.classList.toggle('is-idle', !entries[0].isIntersecting);
      }, { rootMargin: '180px' }).observe(sec);
    }
  }

  init();
  window.addEventListener('hashchange', function () {
    if (!document.querySelector('.s7-jetfx')) { tries = 0; setTimeout(init, 250); }
  });
})();
