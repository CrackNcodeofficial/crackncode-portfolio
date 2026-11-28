(function () {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var sec = null, canvas = null, ctx = null, tries = 0;
  var raf = 0, t0 = performance.now(), running = false;
  var W = 0, H = 0, m = { k: 1, ox: 0, oy: 0 };
  var glowRed = null, glowHot = null, glowStar = null;

  var IW = 1672, IH = 941;

  // City lights sampled from about-global-network.png: [x, y, intensity]
  var CITIES = [
    [1268, 296, 1.0], [824, 162, .98], [1567, 748, .98], [958, 349, .96],
    [1002, 384, .95], [1624, 825, .94], [812, 259, .93], [856, 223, .92],
    [1180, 415, .91], [937, 146, .91], [1441, 339, .91], [1608, 691, .91],
    [1259, 438, .90], [1480, 433, .90], [1077, 209, .89], [820, 212, .89],
    [920, 378, .88], [915, 223, .88], [1449, 275, .87], [1039, 398, .86],
    [1052, 441, .86], [902, 589, .86], [1390, 546, .86], [847, 289, .86],
    [885, 245, .85], [996, 347, .85], [1177, 501, .84], [1485, 355, .83],
    [844, 754, .83], [1372, 612, .83], [903, 191, .83], [1443, 458, .82],
    [748, 440, .82], [1386, 661, .82], [1301, 473, .82], [938, 311, .81],
    [1588, 881, .80], [1141, 413, .80], [1561, 388, .80], [1043, 358, .79],
    [796, 329, .79]
  ];
  var STARS = [
    [823, 148], [890, 207], [828, 217], [789, 268], [730, 296], [887, 127],
    [854, 61], [608, 355], [611, 519], [640, 228]
  ];
  var HUB = CITIES[0];
  // [start, control, end] — data pulses running from the hub across the network
  var ARCS = [
    [[1268, 296], [1560, 560], [1567, 748]],
    [[1268, 296], [1030, 168], [824, 162]],
    [[1268, 296], [1120, 300], [1002, 384]],
    [[1268, 296], [1000, 146], [856, 223]]
  ];

  function sprite(stops, size) {
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var g = c.getContext('2d');
    var rg = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (var i = 0; i < stops.length; i++) rg.addColorStop(stops[i][0], stops[i][1]);
    g.fillStyle = rg;
    g.fillRect(0, 0, size, size);
    return c;
  }

  function buildSprites() {
    glowRed = sprite([[0, 'rgba(255,110,80,1)'], [0.3, 'rgba(255,45,30,.5)'], [1, 'rgba(255,30,20,0)']], 64);
    glowHot = sprite([[0, 'rgba(255,240,220,1)'], [0.35, 'rgba(255,90,60,.45)'], [1, 'rgba(255,40,25,0)']], 64);
    glowStar = sprite([[0, 'rgba(220,235,255,1)'], [0.4, 'rgba(160,200,255,.35)'], [1, 'rgba(120,170,255,0)']], 32);
  }

  function posFrac(tok) {
    tok = (tok || '50%').toLowerCase();
    if (tok === 'left' || tok === 'top') return 0;
    if (tok === 'center') return 0.5;
    if (tok === 'right' || tok === 'bottom') return 1;
    var v = parseFloat(tok);
    return isNaN(v) ? 0.5 : v / 100;
  }

  function mapImage() {
    // layout offsets, not rects: the wrapper is animated, so its rect is transformed
    var img = sec.querySelector('img');
    var cs = img ? getComputedStyle(img) : null;
    var fit = cs ? (cs.objectFit || 'cover') : 'cover';
    var pos = cs ? (cs.objectPosition || '50% 50%').split(/\s+/) : ['50%', '50%'];
    var bx = 0, by = 0, bw = W, bh = H;
    if (img) { bx = img.offsetLeft; by = img.offsetTop; bw = img.offsetWidth; bh = img.offsetHeight; }
    var k = fit === 'contain' ? Math.min(bw / IW, bh / IH) : Math.max(bw / IW, bh / IH);
    var dw = IW * k, dh = IH * k;
    m = {
      k: k,
      ox: bx + (bw - dw) * posFrac(pos[0]),
      oy: by + (bh - dh) * posFrac(pos[1]),
      dw: dw,
      dh: dh
    };
  }

  // globe disc in image pixels; the rotation pivots here and the layer is scaled
  // just enough that the image edges never sweep across the globe
  var GLOBE = [1140, 490], GLOBE_R = 540;

  function fitRotation() {
    var stage = sec.querySelector('.vision-stage');
    var bg = sec.querySelector('.vision-background');
    if (!bg) return;
    var gx = m.ox + GLOBE[0] * m.k, gy = m.oy + GLOBE[1] * m.k;
    var minEdge = Math.min(gx - m.ox, m.ox + m.dw - gx, gy - m.oy, m.oy + m.dh - gy);
    var s = minEdge > 0 ? (GLOBE_R * m.k + 14) / minEdge : 1;
    s = Math.max(1, Math.min(2, s));
    var x = gx.toFixed(1) + 'px', y = gy.toFixed(1) + 'px';
    if (stage) {
      stage.style.setProperty('--vb-x', x);
      stage.style.setProperty('--vb-y', y);
      stage.style.setProperty('--vb-s', s.toFixed(3));
    }
    bg.style.setProperty('--vb-x', x);
    bg.style.setProperty('--vb-y', y);
  }

  function fadeX(ix) {
    // matches the dark left-to-right overlay so lights fade out where the copy is
    var f = (ix / IW - 0.16) / 0.46;
    f = f < 0 ? 0 : f > 1 ? 1 : f;
    return f * f * (3 - 2 * f);
  }

  function reset() {
    if (!sec || !canvas) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    W = sec.clientWidth;
    H = sec.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mapImage();
    fitRotation();
    if (running) frame(performance.now());
  }

  function loop(now) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    frame(now);
  }

  function frame(now) {
    var t = (now - t0) / 1000;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    var i, j, p, r, a;

    for (i = 0; i < STARS.length; i++) {
      var s = STARS[i];
      var sx = m.ox + s[0] * m.k, sy = m.oy + s[1] * m.k;
      a = (0.18 + 0.34 * (0.5 + 0.5 * Math.sin(t * (0.5 + (i % 5) * 0.11) + i * 1.7))) * (0.35 + 0.65 * fadeX(s[0]));
      r = 3.2 * m.k;
      ctx.globalAlpha = a;
      ctx.drawImage(glowStar, sx - r, sy - r, r * 2, r * 2);
    }

    for (i = 0; i < CITIES.length; i++) {
      var c = CITIES[i];
      var cxp = m.ox + c[0] * m.k, cyp = m.oy + c[1] * m.k;
      var tw = 0.5 + 0.5 * Math.sin(t * (0.55 + (i % 6) * 0.09) + i * 2.1);
      a = (0.16 + 0.34 * tw * tw) * c[2] * fadeX(c[0]);
      r = (3.4 + 4.6 * c[2]) * m.k;
      ctx.globalAlpha = a;
      ctx.drawImage(glowRed, cxp - r, cyp - r, r * 2, r * 2);
    }

    var hx = m.ox + HUB[0] * m.k, hy = m.oy + HUB[1] * m.k;
    a = (0.20 + 0.12 * Math.sin(t * 1.7)) * fadeX(HUB[0]);
    r = 12 * m.k;
    ctx.globalAlpha = a;
    ctx.drawImage(glowHot, hx - r, hy - r, r * 2, r * 2);

    for (i = 0; i < 3; i++) {
      p = ((t / 3.8) + i / 3) % 1;
      r = (5 + 78 * p) * m.k;
      ctx.globalAlpha = (1 - p) * (1 - p) * 0.42 * fadeX(HUB[0]);
      ctx.strokeStyle = 'rgba(255,96,74,1)';
      ctx.lineWidth = Math.max(0.8, 1.3 * m.k);
      ctx.beginPath();
      ctx.arc(hx, hy, r, 0, 6.2832);
      ctx.stroke();
    }

    for (i = 0; i < ARCS.length; i++) {
      var arc = ARCS[i], per = 4.8 + i * 0.9;
      p = ((t / per) + i * 0.29) % 1;
      var edge = p < 0.1 ? p / 0.1 : p > 0.9 ? (1 - p) / 0.1 : 1;
      for (j = 0; j < 12; j++) {
        var tt = p - j * 0.011;
        if (tt < 0 || tt > 1) continue;
        var x = (1 - tt) * (1 - tt) * arc[0][0] + 2 * (1 - tt) * tt * arc[1][0] + tt * tt * arc[2][0];
        var y = (1 - tt) * (1 - tt) * arc[0][1] + 2 * (1 - tt) * tt * arc[1][1] + tt * tt * arc[2][1];
        var px = m.ox + x * m.k, py = m.oy + y * m.k;
        var rr = (j === 0 ? 5.5 : 3.2 * (1 - j / 12)) * m.k + 0.6;
        ctx.globalAlpha = (j === 0 ? 0.95 : 0.4 * (1 - j / 12)) * edge * fadeX(x);
        ctx.drawImage(j === 0 ? glowHot : glowRed, px - rr, py - rr, rr * 2, rr * 2);
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function start() {
    if (running || !ctx) return;
    running = true;
    t0 = performance.now();
    frame(t0);
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function init() {
    sec = document.querySelector('.s7-vision');
    if (!sec) { if (++tries < 60) setTimeout(init, 100); return; }
    if (sec.querySelector('.s7-vision-fx')) return;

    canvas = document.createElement('canvas');
    canvas.className = 's7-vision-fx';
    canvas.setAttribute('aria-hidden', 'true');
    var host = sec.querySelector('.vision-background');
    if (host) host.appendChild(canvas);
    else sec.insertBefore(canvas, sec.querySelector('.shell') || null);
    ctx = canvas.getContext('2d');
    buildSprites();
    reset();

    window.addEventListener('resize', reset);
    if (window.ResizeObserver) new ResizeObserver(reset).observe(sec);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) start(); else stop();
      }, { rootMargin: '120px' }).observe(sec);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
    start();
  }

  init();
  window.addEventListener('hashchange', function () {
    if (!document.querySelector('.s7-vision-fx')) { tries = 0; setTimeout(init, 250); }
  });
})();
