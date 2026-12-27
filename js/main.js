(function () {
  var doc = document.documentElement;
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia && window.matchMedia("(pointer: fine)").matches;
  var vh = function () { return window.innerHeight || doc.clientHeight; };
  var vw = function () { return window.innerWidth || doc.clientWidth; };
  var clamp = function (n, a, b) { return Math.max(a, Math.min(b, n)); };
  var smooth = function (a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  var ease = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var $ = function (id) { return document.getElementById(id); };
  var maxScroll = function () { return Math.max(0, doc.scrollHeight - vh()); };

  var colors = { fg: "#f4f4f2", accent: "#ffc21a" };
  function readColors() {
    try {
      var cs = getComputedStyle(doc);
      colors.fg = cs.getPropertyValue("--fg").trim() || colors.fg;
      colors.accent = cs.getPropertyValue("--accent").trim() || colors.accent;
    } catch (e) {}
  }
  readColors();

  var loaderActive = true;

  /* ========================================================
     IMPROVED SOUND EFFECTS ENGINE (no BG music — pure UI SFX)
     ======================================================== */
  var sfx = (function () {
    var S = {
      on: true, ctx: null, master: null, filter: null, ok: false,
      lastT: 0, lastEl: null, scrollT: 0, step: 0,
      ptX: -999, ptY: -999, ptT: 0
    };
    try { if (localStorage.getItem("jp-sound") === "off") S.on = false; } catch (e) {}

    var scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

    function ctxGet() {
      if (!S.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          S.ctx = new AC();
          S.filter = S.ctx.createBiquadFilter();
          S.filter.type = "lowpass";
          S.filter.frequency.value = 3400;
          S.filter.Q.value = 0.7;

          S.master = S.ctx.createGain();
          S.master.gain.value = 0.55;

          S.filter.connect(S.master);
          S.master.connect(S.ctx.destination);
        } catch (e) { return null; }
      }
      if (S.ctx.state === "suspended") { try { S.ctx.resume(); } catch (e) {} }
      return S.ctx;
    }

    function tone(f, dur, type, vol, slide, when) {
      if (!S.on || !S.ok) return;
      var a = ctxGet(); if (!a || !S.filter) return;
      var t0 = a.currentTime + (when || 0);
      var o = a.createOscillator(), g = a.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(f, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(S.filter);
      o.start(t0); o.stop(t0 + dur + 0.03);
    }

    function clickNoise(vol, when) {
      if (!S.on || !S.ok) return;
      var a = ctxGet(); if (!a || !S.filter) return;
      var t0 = a.currentTime + (when || 0);
      var len = Math.max(1, Math.floor(a.sampleRate * 0.012));
      var buf = a.createBuffer(1, len, a.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
      }
      var src = a.createBufferSource(), bp = a.createBiquadFilter(), g = a.createGain();
      src.buffer = buf;
      bp.type = "bandpass"; bp.frequency.value = 2200; bp.Q.value = 1.6;
      g.gain.setValueAtTime(vol, t0);
      src.connect(bp); bp.connect(g); g.connect(S.master);
      src.start(t0);
    }

    var hint = $("sndHint"), hintT = 0;
    function hideHint() { if (hint) hint.classList.remove("show"); clearInterval(hintT); }
    function unlock() {
      if (S.ok) return;
      S.ok = true;
      ctxGet();
      hideHint();
    }
    if (hint && fine) {
      hintT = setInterval(function () {
        if (doc.classList.contains("ready") && S.on && !S.ok) {
          hint.classList.add("show");
          clearInterval(hintT);
          setTimeout(hideHint, 8000);
        }
      }, 450);
    }
    ["pointerdown", "keydown", "touchend"].forEach(function (n) {
      window.addEventListener(n, unlock, { capture: true, passive: true });
    });
    window.addEventListener("scroll", function () { S.scrollT = performance.now(); }, { passive: true });

    /* Subtle crystalline micro-ticks as cursor glides */
    window.addEventListener("pointermove", function (e) {
      if (!S.on || !S.ok || e.pointerType === "touch" || loaderActive) return;
      var now = performance.now();
      if (now - S.scrollT < 120 || now - S.ptT < 70) return;
      if (S.ptX < -500) { S.ptX = e.clientX; S.ptY = e.clientY; return; }
      var dist = Math.hypot(e.clientX - S.ptX, e.clientY - S.ptY);
      if (dist < 76) return;
      S.ptX = e.clientX; S.ptY = e.clientY; S.ptT = now;
      var norm = clamp(1 - (e.clientY / (vh() || 1)) * 0.65 - (e.clientX / (vw() || 1)) * 0.25, 0, 1);
      var noteIdx = Math.min(scale.length - 1, Math.floor(norm * scale.length));
      var freq = scale[noteIdx] * 1.5;
      var v = clamp(0.013 + (dist / 520) * 0.015, 0.013, 0.028);
      tone(freq, 0.036, "sine", v, freq * 1.03);
    }, { passive: true });

    /* Interactive hover tones */
    var SEL = "a, button, .row, .tl-item, .cert, .skills li, .closing h2 .w, .frame, .tags li, .fcols li, .facts > div, .scrub .hl";
    document.addEventListener("pointerover", function (e) {
      if (!S.on || !S.ok || e.pointerType === "touch") return;
      var el = e.target.closest && e.target.closest(SEL);
      if (!el || el === S.lastEl) return;
      var now = performance.now(); S.lastEl = el;
      if (now - S.scrollT < 140 || now - S.lastT < 55) return;
      var card = el.classList && el.classList.contains("card");
      if (card && now - S.lastT < 190) return;
      S.lastT = now;
      S.step = (S.step + 1 + Math.floor(Math.random() * 2)) % scale.length;
      var f = scale[S.step];
      if (card) {
        tone(f * 0.5, 0.11, "triangle", 0.045, f * 0.46);
      } else if (el.closest && el.closest(".skills")) {
        tone(f, 0.15, "sine", 0.065, f * 1.02);
        tone(f * 2, 0.09, "sine", 0.02, 0, 0.012);
      } else if (el.tagName === "A" || el.tagName === "BUTTON") {
        tone(f, 0.075, "sine", 0.055, f * 1.08);
        clickNoise(0.035);
      } else {
        tone(f, 0.08, "sine", 0.048, f * 1.05);
      }
    }, true);
    document.addEventListener("pointerout", function (e) { if (!e.relatedTarget) S.lastEl = null; }, true);

    /* Tactile click sound */
    document.addEventListener("pointerdown", function (e) {
      if (!S.on || !S.ok || e.pointerType === "touch") return;
      pulseCursorRing();
      var el = e.target.closest && e.target.closest("a, button, .row, .cert, .card");
      if (el && el.id === "sndBtn") return;
      if (el) {
        clickNoise(0.09);
        tone(290, 0.075, "triangle", 0.085, 155);
        tone(1120, 0.045, "sine", 0.032, 980, 0.005);
      } else {
        tone(640, 0.04, "sine", 0.025, 490);
      }
    }, true);

    var btn = $("sndBtn");
    function paint() {
      if (btn) {
        btn.setAttribute("aria-pressed", S.on ? "true" : "false");
        btn.title = S.on ? "Sound effects on" : "Sound effects off";
      }
    }
    paint();
    if (btn) btn.addEventListener("click", function () {
      S.on = !S.on; paint();
      try { localStorage.setItem("jp-sound", S.on ? "on" : "off"); } catch (e) {}
      S.ok = true;
      if (S.on) {
        tone(659.25, 0.085, "sine", 0.07);
        tone(987.77, 0.12, "sine", 0.07, 0, 0.075);
      }
    });

    return {
      tick: function () { tone(1280, 0.032, "sine", 0.032); },
      chirp: function () {
        tone(620, 0.075, "sine", 0.065);
        tone(930, 0.095, "sine", 0.065, 0, 0.065);
      },
      copyOk: function () {
        tone(587.33, 0.07, "sine", 0.07);
        tone(880, 0.08, "sine", 0.07, 0, 0.06);
        tone(1174.66, 0.13, "sine", 0.065, 0, 0.12);
      },
      lbOpen: function () { tone(440, 0.09, "sine", 0.055, 660); },
      lbStep: function () { clickNoise(0.05); tone(784, 0.045, "sine", 0.045, 840); },
      lbClose: function () { tone(520, 0.08, "sine", 0.05, 340); },
      agentTick: function (i) {
        var f = scale[(i || 0) % scale.length] * 1.25;
        clickNoise(0.045);
        tone(f, 0.04, "triangle", 0.038, f * 1.06);
      },
      agentSnap: function (i) {
        var f = scale[(i || 0) % scale.length];
        clickNoise(0.075);
        tone(f, 0.065, "sine", 0.055, f * 1.15);
        tone(f * 1.5, 0.07, "sine", 0.03, 0, 0.03);
      },
      buildDone: function () {
        tone(523.25, 0.1, "sine", 0.065);
        tone(659.25, 0.11, "sine", 0.065, 0, 0.07);
        tone(783.99, 0.12, "sine", 0.065, 0, 0.14);
        tone(1046.5, 0.22, "sine", 0.07, 0, 0.21);
      }
    };
  })();

  /* theme */
  var segBtns = Array.prototype.slice.call(document.querySelectorAll(".seg button"));
  function applyTheme(mode) {
    if (mode === "light") doc.setAttribute("data-theme", "light");
    else doc.removeAttribute("data-theme");
    segBtns.forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-set") === (mode === "light" ? "light" : "dark") ? "true" : "false");
    });
    readColors();
    drawStatic();
  }
  var savedMode = "dark";
  try { if (localStorage.getItem("jp-theme") === "light") savedMode = "light"; } catch (e) {}
  segBtns.forEach(function (b) {
    b.addEventListener("click", function () {
      var m = b.getAttribute("data-set");
      try { localStorage.setItem("jp-theme", m); } catch (e) {}
      applyTheme(m);
      sfx.chirp();
    });
  });

  /* reuse certificate images in the wall */
  Array.prototype.forEach.call(document.querySelectorAll("img[data-use]"), function (im) {
    var src = $("img-" + im.getAttribute("data-use"));
    if (src) im.src = src.src;
  });

  /* hero headline: split words for smooth rise (if present) */
  var wi = 0;
  Array.prototype.forEach.call(document.querySelectorAll("#headline .ln"), function (ln) {
    var ws = ln.textContent.trim().split(/\s+/);
    ln.textContent = "";
    ln.setAttribute("aria-hidden", "true");
    ws.forEach(function (w, i) {
      var o = document.createElement("span"); o.className = "hw";
      var inn = document.createElement("span"); inn.className = "hwi"; inn.style.setProperty("--i", wi++); inn.textContent = w;
      o.appendChild(inn); ln.appendChild(o);
      if (i < ws.length - 1) ln.appendChild(document.createTextNode(" "));
    });
  });

  /* scrubbed intro words */
  var scrub = $("scrub"), words = [];
  (function () {
    function walk(node, hl) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            var w = document.createElement("span"); w.className = "w" + (hl ? " hl" : ""); w.textContent = p;
            frag.appendChild(w); words.push(w);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1) { walk(n, hl || n.classList.contains("hl")); }
      });
    }
    if (scrub) walk(scrub, false);
  })();

  /* closing words */
  var cta = $("cta");
  if (cta) {
    var parts = cta.textContent.split(" "); cta.textContent = "";
    parts.forEach(function (p, i) {
      var w = document.createElement("span"); w.className = "w"; w.textContent = p; cta.appendChild(w);
      if (i < parts.length - 1) cta.appendChild(document.createTextNode(" "));
    });
  }

  /* reveal */
  var reveals = document.querySelectorAll(".reveal, #frame");
  if ("IntersectionObserver" in window && !reduced) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    Array.prototype.forEach.call(reveals, function (el) { io.observe(el); });
  } else {
    Array.prototype.forEach.call(reveals, function (el) { el.classList.add("in"); });
  }

  /* active nav pill highlighting */
  var navPills = Array.prototype.slice.call(document.querySelectorAll('.pill-group a[href^="#"]'));
  if ("IntersectionObserver" in window && navPills.length) {
    var secMap = {};
    navPills.forEach(function (a) {
      var id = a.getAttribute("href").slice(1);
      var sec = $(id);
      if (sec) secMap[id] = { el: sec, link: a };
    });
    var navIo = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var entry = secMap[en.target.id];
        if (!entry) return;
        if (en.isIntersecting) {
          navPills.forEach(function (p) { p.classList.remove("active"); });
          entry.link.classList.add("active");
        }
      });
    }, { rootMargin: "-35% 0px -55% 0px" });
    Object.keys(secMap).forEach(function (k) { navIo.observe(secMap[k].el); });
  }

  /* ========================================================
     AGENTIC SWARM BUILD (tiny AI cursors assembling the UI)
     ======================================================== */
  var swarm = (function () {
    var layer = $("swarmLayer"), hud = $("swarmHud"), statusEl = $("swarmStatus"), btn = $("swarmBtn");
    var running = false, timers = [], rafId = null;

    var agentDefs = [
      { name: "architect", color: "#ffc21a", role: "grid",   elId: "navPills", verb: "pinning nav",      pad: 4  },
      { name: "meta-bot",  color: "#38bdf8", role: "meta",   elId: "heroMeta", verb: "binding stamp",    pad: 6  },
      { name: "copy-dev",  color: "#34d399", role: "copy",   elId: "heroSub",  verb: "hydrating copy",   pad: 8  },
      { name: "ui-agent",  color: "#fb7185", role: "cta",    elId: "heroCtas", verb: "wiring actions",   pad: 8  },
      { name: "dither-qa", color: "#fb923c", role: "shader", elId: "hero",     verb: "verifying canvas", pad: -24, boxInset: true }
    ];

    function clearTimers() {
      timers.forEach(clearTimeout);
      timers.length = 0;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    }

    function later(fn, ms) {
      var id = setTimeout(fn, ms);
      timers.push(id);
      return id;
    }

    function spawnPing(x, y, color) {
      var p = document.createElement("div");
      p.className = "swarm-ping";
      p.style.setProperty("--sc", color);
      p.style.left = x + "px";
      p.style.top = y + "px";
      layer.appendChild(p);
      later(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 520);
    }

    function makeCursorEl(def) {
      var el = document.createElement("div");
      el.className = "swarm-agent";
      el.style.setProperty("--sc", def.color);
      el.innerHTML =
        '<svg viewBox="0 0 18 18" fill="none">' +
          '<path d="M2 1.5L15.5 8.5L9.5 10.5L7 16.5L2 1.5Z" fill="' + def.color + '" stroke="#000" stroke-width="1.3" stroke-linejoin="round"/>' +
        '</svg>' +
        '<span class="swarm-tag"><b>' + def.name + '</b><span class="st-act">' + def.verb + '</span></span>';
      return el;
    }

    function makeBoxEl(def, rect) {
      var b = document.createElement("div");
      b.className = "swarm-box";
      b.style.setProperty("--sc", def.color);
      var pad = def.pad || 6;
      var bx, by, bw, bh;
      if (def.boxInset) {
        bx = clamp(vw() * 0.56, 20, vw() - 180);
        by = clamp(vh() * 0.16, 72, vh() * 0.45);
        bw = clamp(vw() * 0.34, 140, 420);
        bh = clamp(vh() * 0.24, 90, 210);
      } else {
        bx = clamp(rect.left - pad, 6, vw() - 40);
        by = clamp(rect.top - pad, 6, vh() - 40);
        bw = clamp(rect.width + pad * 2, 48, vw() - bx - 6);
        bh = clamp(rect.height + pad * 2, 24, vh() - by - 6);
      }
      b.style.left = bx.toFixed(1) + "px";
      b.style.top = by.toFixed(1) + "px";
      b.style.width = bw.toFixed(1) + "px";
      b.style.height = bh.toFixed(1) + "px";
      b.innerHTML =
        '<span class="sb-dim">' + Math.round(bw) + '×' + Math.round(bh) + 'px</span>' +
        '<i class="sb-corner tl"></i><i class="sb-corner tr"></i><i class="sb-corner bl"></i><i class="sb-corner br"></i>';
      return { el: b, x: bx, y: by, w: bw, h: bh };
    }

    function run(isReplay) {
      if (reduced || !layer) return;
      if (running) cleanup();
      running = true;
      if (btn) btn.classList.add("running");

      layer.innerHTML = "";
      if (hud && statusEl) {
        hud.classList.remove("done");
        hud.classList.add("show");
        statusEl.textContent = "Swarm build · 0/" + agentDefs.length;
      }

      var W = vw(), H = vh();
      var builtCount = 0;

      var agents = agentDefs.map(function (def, idx) {
        var targetEl = $(def.elId);
        var rect = targetEl ? targetEl.getBoundingClientRect() : { left: W * 0.2, top: H * 0.3, width: 220, height: 60 };
        if (targetEl && !def.boxInset && isReplay) {
          targetEl.removeAttribute("data-swarm-built");
          targetEl.setAttribute("data-swarm-wait", "1");
        }

        var box = makeBoxEl(def, rect);
        layer.appendChild(box.el);

        var angle = (idx / agentDefs.length) * Math.PI * 2 + 0.45;
        var sx = clamp(W * 0.5 + Math.cos(angle) * (W * 0.62), -60, W + 60);
        var sy = clamp(H * 0.5 + Math.sin(angle) * (H * 0.62), -60, H + 60);

        var curEl = makeCursorEl(def);
        layer.appendChild(curEl);

        var p1x = clamp(box.x + 2, 10, W - 90);
        var p1y = clamp(box.y + 2, 10, H - 36);
        var p2x = clamp(box.x + box.w - 4, 16, W - 95);
        var p2y = clamp(box.y + box.h - 4, 16, H - 36);
        var p3x = clamp(box.x + box.w * 0.52, 16, W - 95);
        var p3y = clamp(box.y + box.h * 0.5, 16, H - 36);

        return {
          def: def,
          idx: idx,
          el: curEl,
          actEl: curEl.querySelector(".st-act"),
          box: box,
          targetEl: targetEl,
          x: sx, y: sy,
          tx: sx, ty: sy,
          sx: sx, sy: sy,
          p1x: p1x, p1y: p1y,
          p2x: p2x, p2y: p2y,
          p3x: p3x, p3y: p3y,
          speed: 0.13 + (idx % 3) * 0.025,
          phase: idx * 1.1
        };
      });

      var tStart = performance.now();
      function tick(now) {
        if (!running) return;
        var dt = (now - tStart) / 1000;
        for (var i = 0; i < agents.length; i++) {
          var a = agents[i];
          a.x += (a.tx - a.x) * a.speed;
          a.y += (a.ty - a.y) * a.speed;
          var jx = Math.sin(dt * 5.2 + a.phase) * 1.2;
          var jy = Math.cos(dt * 4.7 + a.phase) * 1.2;
          a.el.style.transform = "translate3d(" + (a.x + jx).toFixed(1) + "px," + (a.y + jy).toFixed(1) + "px,0)";
        }
        rafId = requestAnimationFrame(tick);
      }
      rafId = requestAnimationFrame(tick);

      agents.forEach(function (a, i) {
        var stagger = i * 170;

        later(function () {
          a.el.classList.add("on");
          a.tx = a.p1x; a.ty = a.p1y;
          sfx.agentTick(i);
        }, 60 + stagger);

        later(function () {
          a.el.classList.add("click");
          later(function () { a.el.classList.remove("click"); }, 120);
          spawnPing(a.p1x, a.p1y, a.def.color);
          a.box.el.classList.add("active");
          a.tx = a.p2x; a.ty = a.p2y;
          sfx.agentTick(i + 2);
        }, 460 + stagger);

        later(function () {
          a.el.classList.add("click");
          later(function () { a.el.classList.remove("click"); }, 130);
          spawnPing(a.p2x, a.p2y, a.def.color);
          a.box.el.classList.add("snapped");
          if (a.actEl) a.actEl.textContent = "verified ✓";
          if (a.targetEl && !a.def.boxInset) {
            a.targetEl.removeAttribute("data-swarm-wait");
            a.targetEl.setAttribute("data-swarm-built", "1");
          }
          a.tx = a.p3x; a.ty = a.p3y;
          builtCount++;
          if (statusEl) statusEl.textContent = "Swarm build · " + builtCount + "/" + agents.length;
          sfx.agentSnap(i);
        }, 980 + stagger);

        later(function () {
          a.box.el.classList.add("fade");
        }, 1450 + stagger);

        later(function () {
          a.tx = a.sx; a.ty = a.sy;
          a.el.classList.remove("on");
        }, 1820 + stagger);
      });

      var totalMs = 1820 + (agents.length - 1) * 170;

      later(function () {
        if (hud && statusEl) {
          hud.classList.add("done");
          statusEl.textContent = "Build verified · " + agents.length + "/" + agents.length + " ready";
        }
        sfx.buildDone();
      }, 1150 + (agents.length - 1) * 170);

      later(function () {
        if (hud) hud.classList.remove("show");
        cleanup();
      }, totalMs + 850);
    }

    function cleanup() {
      clearTimers();
      running = false;
      if (btn) btn.classList.remove("running");
      if (layer) layer.innerHTML = "";
      Array.prototype.forEach.call(document.querySelectorAll("[data-swarm-wait], [data-swarm-built]"), function (el) {
        el.removeAttribute("data-swarm-wait");
        el.removeAttribute("data-swarm-built");
      });
    }

    if (btn) {
      btn.addEventListener("click", function () {
        if (window.scrollY > 40) {
          window.scrollTo({ top: 0, behavior: "smooth" });
          setTimeout(function () { run(true); }, 420);
        } else {
          run(true);
        }
      });
    }

    return { run: run, cleanup: cleanup };
  })();

  var lastY = window.scrollY, vel = 0;

  /* canvases */
  var cv = [
    { el: $("heroCanvas"), kind: "hero", vis: true, stat: false },
    { el: $("gridCanvas"), kind: "grid", vis: false, sp: 14, gx: -1, gy: -1, px: 0, py: 0, zone: -1, pw: 0 },
    { el: $("eyeCanvas"), kind: "eye", vis: false },
    { el: $("mountCanvas"), kind: "mount", vis: false, sp: 9 }
  ];
  var mouse = { x: -9999, y: -9999 };
  window.addEventListener("pointermove", function (e) { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  cv.forEach(function (c) { if (c.el) c.ctx = c.el.getContext("2d"); });

  function sizeCanvas(c) {
    if (!c.el || !c.ctx) return;
    var r = c.el.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    c.w = Math.max(1, r.width); c.h = Math.max(1, r.height);
    c.el.width = Math.round(c.w * dpr); c.el.height = Math.round(c.h * dpr);
    c.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (c.kind === "hero") c.sp = c.w < 700 ? 9 : 7;
  }

  /* custom graphic cursor */
  var cDot = $("cDot"), cRing = $("cRing");
  var curState = { x: -100, y: -100, rx: -100, ry: -100, on: false };
  if (fine && !reduced && cDot && cRing) {
    window.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      curState.x = e.clientX; curState.y = e.clientY;
      if (!curState.on) {
        curState.rx = curState.x; curState.ry = curState.y;
        curState.on = true;
        cDot.classList.add("on"); cRing.classList.add("on");
      }
      cDot.style.transform = "translate3d(" + curState.x + "px," + curState.y + "px,0)";
    }, { passive: true });
    document.addEventListener("pointerleave", function () {
      curState.on = false;
      cDot.classList.remove("on"); cRing.classList.remove("on");
    });
    document.addEventListener("pointerover", function (e) {
      var hit = e.target.closest && e.target.closest("a, button, .cert, .card, .skills li, .frame");
      cRing.classList.toggle("hover", !!hit);
    }, true);
  }
  function pulseCursorRing() {
    if (!cRing || !curState.on) return;
    cRing.classList.add("pulse");
    clearTimeout(pulseCursorRing._t);
    pulseCursorRing._t = setTimeout(function () { cRing.classList.remove("pulse"); }, 140);
  }

  /* hero: live 4x4 Bayer ordered-dithered pixel blobs & cursor trail */
  var himg = $("heroSharp");
  var bayer4 = [
     0,  8,  2, 10,
    12,  4, 14,  6,
     3, 11,  1,  9,
    15,  7, 13,  5
  ];
  var hd = { cell: 5, trail: [], pmx: -999, pmy: -999, lastAdd: 0 };
  function drawHeroPix(c, t) {
    var ctx = c.ctx, w = c.w, h = c.h;
    var light = doc.getAttribute("data-theme") === "light";
    var cell = w < 700 ? 6 : 5;
    var box = cell - 1;
    var cols = Math.ceil(w / cell), rows = Math.ceil(h / cell);
    ctx.clearRect(0, 0, w, h);

    var rect = c.el.getBoundingClientRect();
    var mx = mouse.x - rect.left, my = mouse.y - rect.top;
    var inHero = fine && !reduced && mx >= 0 && mx <= w && my >= 0 && my <= h;
    if (inHero) {
      var dist = hd.pmx < -500 ? 999 : Math.hypot(mx - hd.pmx, my - hd.pmy);
      if (dist > 12 || t - hd.lastAdd > 0.055) {
        hd.trail.push({ x: mx, y: my, t0: t, r: 115 + Math.min(55, dist * 0.65) });
        if (hd.trail.length > 28) hd.trail.shift();
        hd.pmx = mx; hd.pmy = my; hd.lastAdd = t;
      }
    } else {
      hd.pmx = -999; hd.pmy = -999;
    }

    var trailLife = 1.5;
    while (hd.trail.length && (t - hd.trail[0].t0) > trailLife) hd.trail.shift();

    var tt = reduced ? 2.4 : t;
    var minDim = Math.min(w, h);
    var blobs = [
      { x: w * (0.28 + 0.14 * Math.sin(tt * 0.34 + 0.4)), y: h * (0.34 + 0.15 * Math.cos(tt * 0.27 + 1.1)), rx: minDim * 0.27, ry: minDim * 0.36, ang: 0.35 + Math.sin(tt * 0.2) * 0.25 },
      { x: w * (0.74 + 0.13 * Math.cos(tt * 0.31 + 2.2)), y: h * (0.52 + 0.16 * Math.sin(tt * 0.25 + 0.6)), rx: minDim * 0.23, ry: minDim * 0.32, ang: -0.45 + Math.cos(tt * 0.18) * 0.3 },
      { x: w * (0.50 + 0.18 * Math.sin(tt * 0.22 + 3.7)), y: h * (0.62 + 0.12 * Math.cos(tt * 0.29 + 2.5)), rx: minDim * 0.19, ry: minDim * 0.24, ang: 0.7 + Math.sin(tt * 0.24) * 0.2 },
      { x: w * (0.22 + 0.11 * Math.cos(tt * 0.26 + 4.9)), y: h * (0.58 + 0.13 * Math.sin(tt * 0.33 + 1.8)), rx: minDim * 0.16, ry: minDim * 0.21, ang: -0.25 + Math.sin(tt * 0.19) * 0.3 }
    ];
    for (var b = 0; b < blobs.length; b++) {
      blobs[b].ca = Math.cos(blobs[b].ang);
      blobs[b].sa = Math.sin(blobs[b].ang);
      blobs[b].irx2 = 1 / (blobs[b].rx * blobs[b].rx);
      blobs[b].iry2 = 1 / (blobs[b].ry * blobs[b].ry);
    }

    var tData = [];
    for (var k = 0; k < hd.trail.length; k++) {
      var tp = hd.trail[k];
      var age = 1 - (t - tp.t0) / trailLife;
      if (age <= 0) continue;
      var tr = tp.r * (0.75 + 0.45 * (1 - age));
      tData.push(tp.x, tp.y, 1 / (tr * tr), age * age);
    }

    var path = new Path2D(), accentPath = new Path2D();
    var y, x, py, px, by;

    for (y = 0; y < rows; y++) {
      py = y * cell;
      by = (y & 3) << 2;
      for (x = 0; x < cols; x++) {
        px = x * cell;
        var field = 0;

        for (b = 0; b < blobs.length; b++) {
          var bl = blobs[b];
          var ddx = px - bl.x, ddy = py - bl.y;
          var lx = ddx * bl.ca - ddy * bl.sa;
          var ly = ddx * bl.sa + ddy * bl.ca;
          var d2 = lx * lx * bl.irx2 + ly * ly * bl.iry2;
          if (d2 < 2.2) field += Math.exp(-d2 * 1.42);
        }

        if (field > 0.08) {
          var warp = Math.sin(px * 0.013 + tt * 0.9) * Math.cos(py * 0.012 - tt * 0.75) * 0.18
                   + Math.sin((px - py) * 0.008 + tt * 0.55) * 0.12;
          field += warp;
        }

        for (var j = 0; j < tData.length; j += 4) {
          var tdx = px - tData[j], tdy = py - tData[j + 1];
          var td2 = (tdx * tdx + tdy * tdy) * tData[j + 2];
          if (td2 < 1.85) field += Math.exp(-td2 * 1.65) * tData[j + 3] * 1.15;
        }

        if (field <= 0.17) continue;

        var val = clamp((field - 0.17) / 0.9, 0, 1);
        var thresh = (bayer4[by | (x & 3)] + 0.5) / 16;
        if (val > thresh) {
          if (val > 0.85 && ((x * 31 + y * 17) & 47) === 0) accentPath.rect(px, py, box, box);
          else path.rect(px, py, box, box);
        }
      }
    }

    ctx.fillStyle = light ? "rgba(17, 17, 17, 0.28)" : "rgba(235, 240, 246, 0.34)";
    ctx.fill(path);
    ctx.fillStyle = colors.accent;
    ctx.globalAlpha = light ? 0.6 : 0.78;
    ctx.fill(accentPath);
    ctx.globalAlpha = 1;
  }
  if (himg) himg.addEventListener("load", function () { drawStatic(); });

  /* dot grid: swirl ripple + label pill */
  var dgPill = $("dgPill");
  var dgWords = [
    ["web development", "UX design", "documentation", "research"],
    ["student leadership", "event planning", "AWS community", "cybersecurity"],
    ["peace advocacy", "youth leadership", "community projects", "practical tools"]
  ];
  function drawGrid(c, t, mx, my) {
    var ctx = c.ctx, w = c.w, h = c.h, sp = c.sp, x, y, tx, ty;
    if (mx > 0 && mx < w && my > 0 && my < h) { tx = mx; ty = my; }
    else { tx = w * (0.5 + 0.3 * Math.sin(t * 0.4)); ty = h * (0.5 + 0.24 * Math.sin(t * 0.53 + 1)); }
    if (c.gx < 0) { c.gx = tx; c.gy = ty; c.px = tx; c.py = ty; }
    c.gx += (tx - c.gx) * 0.1; c.gy += (ty - c.gy) * 0.1;
    c.px += (tx - c.px) * 0.22; c.py += (ty - c.py) * 0.22;
    var base = sp * 0.4, R = 210;
    var i0 = Math.floor(clamp(c.gx / w, 0, 0.999) * 4), j0 = Math.floor(clamp(c.gy / h, 0, 0.999) * 3);
    ctx.fillStyle = colors.accent; ctx.beginPath();
    for (y = sp / 2; y < h; y += sp) {
      for (x = sp / 2; x < w; x += sp) {
        var dx = x - c.gx, dy = y - c.gy, dd = Math.sqrt(dx * dx + dy * dy), r = base;
        if (dd < R) {
          var fall = 1 - dd / R; fall = fall * fall * (3 - 2 * fall);
          r = base * (1 + 0.95 * fall * Math.sin(dd * 0.065 - t * 2.2 + Math.atan2(dy, dx) * 2));
          if (r < base * 0.22) r = base * 0.22;
        }
        if (x < sp && y < sp) continue;
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832);
      }
    }
    ctx.fill();
    ctx.fillStyle = colors.fg; ctx.beginPath(); ctx.arc(sp / 2, sp / 2, base, 0, 6.2832); ctx.fill();
    if (dgPill) {
      var z = j0 * 4 + i0;
      if (z !== c.zone) {
        c.zone = z; dgPill.textContent = dgWords[j0][i0]; c.pw = dgPill.offsetWidth;
        if (c.zoneSet) sfx.tick();
        c.zoneSet = true;
      }
      var px = clamp(c.px + 20, 0, Math.max(0, w - (c.pw || 120)));
      var py = clamp(c.py - 36, 0, h - 26);
      dgPill.style.transform = "translate3d(" + px.toFixed(1) + "px," + py.toFixed(1) + "px,0)";
    }
  }

  /* skills eye */
  var eyeList = $("skillList"), eyeLook = null, eyeSeed = [], eyeBuf = [];
  (function () { var a = 7919; for (var i = 0; i < 80; i++) { a = (a * 16807) % 2147483647; eyeSeed.push(a / 2147483647); } })();
  function hs(n) { var v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
  function glyph(P, F, type, x, y, s) {
    if (type === 0) { P.moveTo(x - s, y); P.lineTo(x + s, y); P.moveTo(x, y - s); P.lineTo(x, y + s); }
    else if (type === 1) { var d = s * 0.78; P.moveTo(x - d, y - d); P.lineTo(x + d, y + d); P.moveTo(x + d, y - d); P.lineTo(x - d, y + d); }
    else if (type === 2) { var e = s * 0.78; P.moveTo(x - s, y); P.lineTo(x + s, y); P.moveTo(x, y - s); P.lineTo(x, y + s); P.moveTo(x - e, y - e); P.lineTo(x + e, y + e); P.moveTo(x + e, y - e); P.lineTo(x - e, y + e); }
    else if (type === 3) { P.moveTo(x + s * 0.8, y); P.arc(x, y, s * 0.8, 0, 6.2832); }
    else { F.moveTo(x + s * 0.42, y); F.arc(x, y, s * 0.42, 0, 6.2832); }
  }
  var gl = { key: "", pts: null, n: 0, ax: 0, ay: 0 };
  function drawEye(c, t) {
    var ctx = c.ctx, w = c.w, h = c.h, small = w < 860, i, j;
    ctx.clearRect(0, 0, w, h);
    var rect = c.el.getBoundingClientRect(), cx = w / 2, cy = h / 2;
    var s = small ? 3.1 : Math.max(3.6, Math.min(5.4, w / 340));
    var R = Math.min(w * (small ? 0.27 : 0.2), h * 0.34);
    var key = Math.round(R) + "|" + s.toFixed(1);
    if (gl.key !== key) {
      var n = Math.min(1500, Math.round(4 * Math.PI * R * R / Math.pow(s * 5.6, 2))), pts = new Float32Array(n * 4), ga = Math.PI * (3 - Math.sqrt(5));
      for (i = 0; i < n; i++) {
        var y0 = 1 - 2 * (i + 0.5) / n, rr = Math.sqrt(1 - y0 * y0), th = ga * i, x0 = Math.cos(th) * rr, z0 = Math.sin(th) * rr;
        var v = Math.sin(3.2 * x0 + 1.3) + Math.sin(4.1 * y0 - 0.7) + Math.sin(3.6 * z0 + 2.1) + Math.sin(5 * x0 * z0 + 2 * y0);
        pts[i * 4] = x0; pts[i * 4 + 1] = y0; pts[i * 4 + 2] = z0; pts[i * 4 + 3] = v > 0.55 ? 1 : 0;
      }
      gl.pts = pts; gl.n = n; gl.key = key;
    }
    var tx, ty;
    if (eyeLook) { tx = clamp((eyeLook.x - cx) / (w / 2), -1, 1); ty = clamp((eyeLook.y - cy) / (h / 2), -1, 1); }
    else if (mouse.x > -999 && fine) { tx = clamp((mouse.x - rect.left - cx) / (w / 2), -1, 1); ty = clamp((mouse.y - rect.top - cy) / (h / 2), -1, 1); }
    else { tx = Math.sin(t * 0.4) * 0.5; ty = Math.sin(t * 0.55) * 0.4; }
    gl.ax += (tx - gl.ax) * 0.05; gl.ay += (ty - gl.ay) * 0.05;
    var yaw = t * 0.2 + gl.ax * 0.9, pitch = 0.3 + gl.ay * 0.4, cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var items = eyeBuf; items.length = 0; var pts2 = gl.pts;
    for (i = 0; i < gl.n; i++) {
      var X = pts2[i * 4], Y = pts2[i * 4 + 1], Z = pts2[i * 4 + 2], land = pts2[i * 4 + 3];
      var x1 = X * cyw + Z * syw, z1 = -X * syw + Z * cyw, y2 = Y * cp - z1 * sp, z2 = Y * sp + z1 * cp;
      var hh = hs(i * 1.7 + 3);
      if (z2 > 0) {
        var ty2 = land ? (hh < 0.5 ? 0 : hh < 0.82 ? 1 : 2) : (hh < 0.12 ? 3 : 4);
        items.push(ty2, cx + x1 * R, cy - y2 * R, s * (land ? 0.7 + 0.35 * z2 : 0.5 + 0.35 * z2), z2 > 0.55 ? 0 : 1);
      } else if (i % 2 === 0) items.push(4, cx + x1 * R, cy - y2 * R, s * 0.5, 2);
    }
    var nl = Math.round(R * 6.283 / (s * 6.5));
    for (i = 0; i < nl; i++) { var a = i / nl * 6.2832 + t * 0.05; items.push(i % 3 === 0 ? 0 : 4, cx + Math.cos(a) * R * 1.07, cy + Math.sin(a) * R * 1.07, s * 0.6, 1); }
    var rings = [[1.6, 0.3, -0.28, 0.1, 6.2], [2.05, 0.22, 0.2, -0.07, 8.5]];
    rings.forEach(function (rg, ri) {
      var rho = rg[0] * (small && ri ? 0.9 : 1), step = s * rg[4], cnt = Math.max(24, Math.round(6.283 * rho * R / step));
      var ct = Math.cos(rg[1] + gl.ay * 0.12), st = Math.sin(rg[1] + gl.ay * 0.12), cr = Math.cos(rg[2]), sr = Math.sin(rg[2]);
      for (j = 0; j < cnt; j++) {
        var th2 = j / cnt * 6.2832 + t * rg[3], px = rho * Math.cos(th2), pz = rho * Math.sin(th2), py = pz * st, dz = pz * ct;
        var qx = px * cr - py * sr, qy = px * sr + py * cr, X2 = cx + qx * R, Y2 = cy + qy * R;
        if (dz < 0 && Math.hypot(X2 - cx, Y2 - cy) < R * 1.02) continue;
        var pt = ri ? (j % 2 ? 4 : 0) : [0, 1, 0, 2][j % 4];
        items.push(pt, X2, Y2, s * (ri ? 0.6 : 0.8) * (0.85 + 0.15 * (dz > 0 ? 1 : 0)), ri ? 2 : (dz > 0 ? 0 : 1));
      }
    });
    (function () {
      var rho = 1.6, ct = Math.cos(0.3 + gl.ay * 0.12), st = Math.sin(0.3 + gl.ay * 0.12), cr = Math.cos(-0.28), sr = Math.sin(-0.28);
      for (var q = 0; q < 9; q++) {
        var th3 = t * 0.55 - q * 0.075, px = rho * Math.cos(th3), pz = rho * Math.sin(th3), py = pz * st;
        var qx = px * cr - py * sr, qy = px * sr + py * cr, X3 = cx + qx * R, Y3 = cy + qy * R;
        if (pz * ct < 0 && Math.hypot(X3 - cx, Y3 - cy) < R * 1.02) continue;
        items.push(q === 0 ? 2 : 4, X3, Y3, q === 0 ? s * 1.9 : s * (0.9 - q * 0.08), q === 0 ? 0 : (q < 4 ? 1 : 2));
      }
    })();
    var cnt2 = small ? 24 : 54;
    for (i = 0; i < cnt2; i++) {
      var sx = eyeSeed[(i * 3) % 80] * w, sy = eyeSeed[(i * 3 + 1) % 80] * h, st2 = Math.floor(eyeSeed[(i * 3 + 2) % 80] * 5);
      if (Math.hypot(sx - cx, (sy - cy) * 1.4) < R * 2.1) continue;
      items.push(st2, sx, sy, s * 0.6, 3);
    }
    ctx.strokeStyle = colors.fg; ctx.fillStyle = colors.fg; ctx.lineWidth = small ? 1.1 : 1.35; ctx.lineCap = "round";
    var al = [0.98, 0.7, 0.34, 0.28];
    for (var bk = 0; bk < 4; bk++) {
      var P = new Path2D(), F = new Path2D();
      for (i = 0; i < items.length; i += 5) if (items[i + 4] === bk) glyph(P, F, items[i], items[i + 1], items[i + 2], items[i + 3]);
      var tw = bk === 3 ? 0.55 + 0.45 * Math.sin(t * 1.4 + 1.7) : 1;
      ctx.globalAlpha = al[bk] * tw; ctx.stroke(P); ctx.fill(F);
    }
    if (!small) {
      var sp2 = [[w * 0.8, h * 0.22], [w * 0.07, h * 0.84]];
      ctx.beginPath();
      sp2.forEach(function (q2, n2) {
        var r0 = s * 7.5, stp = s * 1.9, yy, xx;
        for (yy = -r0; yy <= r0; yy += stp) for (xx = -r0; xx <= r0; xx += stp) {
          var dd = Math.sqrt(xx * xx + yy * yy); if (dd > r0) continue;
          var rad = s * 0.62 * (1 - dd / r0 * 0.85) * (0.8 + 0.2 * Math.sin(t * 1.2 + n2));
          ctx.moveTo(q2[0] + xx + rad, q2[1] + yy); ctx.arc(q2[0] + xx, q2[1] + yy, rad, 0, 6.2832);
        }
      });
      ctx.globalAlpha = 0.8; ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (eyeList) {
    var eyeCv = $("eyeCanvas");
    function eyeTarget(li) {
      if (!li) { eyeLook = null; Array.prototype.forEach.call(eyeList.children, function (n) { n.classList.remove("look"); }); return; }
      var r = li.getBoundingClientRect(), cr = eyeCv.getBoundingClientRect();
      eyeLook = { x: r.left + r.width / 2 - cr.left, y: r.top + r.height / 2 - cr.top };
      li.classList.add("look");
    }
    eyeList.addEventListener("pointerover", function (e) {
      var li = e.target.closest && e.target.closest("li");
      if (li) { Array.prototype.forEach.call(eyeList.children, function (n) { n.classList.remove("look"); }); eyeTarget(li); }
    });
    eyeList.addEventListener("pointerout", function (e) {
      var li = e.target.closest && e.target.closest("li");
      if (li && !(e.relatedTarget && li.contains(e.relatedTarget))) eyeTarget(null);
    });
  }

  function drawCanvas(c, t) {
    if (!c.ctx) return;
    var ctx = c.ctx, w = c.w, h = c.h, sp = c.sp, x, y, nx, ny, r;
    ctx.clearRect(0, 0, w, h);
    var rect = c.el.getBoundingClientRect(), mx = mouse.x - rect.left, my = mouse.y - rect.top;
    if (c.kind === "hero") {
      drawHeroPix(c, t);
    } else if (c.kind === "grid") {
      drawGrid(c, t, mx, my);
    } else if (c.kind === "eye") {
      drawEye(c, t);
    } else {
      ctx.fillStyle = colors.accent; ctx.globalAlpha = 0.92; ctx.beginPath();
      for (y = sp / 2; y < h; y += sp) {
        ny = y / h;
        for (x = sp / 2; x < w; x += sp) {
          nx = x / w;
          var surf = 0.42 + 0.2 * Math.sin(nx * 4.2 + 0.6) + 0.1 * Math.sin(nx * 9.1 + t * 0.15) + 0.05 * Math.sin(nx * 17 + t * 0.3);
          surf = clamp(surf, 0.1, 0.85);
          r = sp * 0.5 * smooth(0, 0.2, ny - surf);
          if (r > 0.45) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832); }
        }
      }
      ctx.fill(); ctx.globalAlpha = 1;
    }
  }
  function drawStatic() { cv.forEach(function (c) { if (c.w) drawCanvas(c, 3); }); }
  function sizeAll() { cv.forEach(sizeCanvas); drawStatic(); }
  sizeAll();
  window.addEventListener("resize", function () { sizeAll(); onScroll(); });
  if ("IntersectionObserver" in window) {
    var vio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { cv.forEach(function (c) { if (c.el === en.target) c.vis = en.isIntersecting; }); });
    });
    cv.forEach(function (c) { if (c.el) vio.observe(c.el); });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(sizeAll);

  /* pixelated portrait */
  var pix = $("pix"), photoEl = $("photo"), pctx = pix.getContext("2d"), off = document.createElement("canvas"), octx = off.getContext("2d");
  var pimg = new Image();
  var pixCur = 14, pixTarget = 14, pixDrawn = -1;
  function drawPix(p) {
    if (!pimg.naturalWidth) return;
    var W = pix.width, H = pix.height, sw = Math.max(4, Math.round(W / p)), sh = Math.max(4, Math.round(H / p));
    off.width = sw; off.height = sh;
    octx.imageSmoothingEnabled = true; try { octx.imageSmoothingQuality = "high"; } catch (e) {}
    octx.drawImage(pimg, 0, 0, sw, sh);
    pctx.imageSmoothingEnabled = false;
    pctx.drawImage(off, 0, 0, sw, sh, 0, 0, W, H);
    pixDrawn = p;
  }
  function pixReady() { try { drawPix(pixCur); } catch (e) {} }
  pimg.addEventListener("load", pixReady);
  pimg.src = photoEl.getAttribute("src");
  if (pimg.complete && pimg.naturalWidth) pixReady();
  var frameEl = $("frame");
  frameEl.addEventListener("pointerenter", function () { pixTarget = 7; });
  frameEl.addEventListener("pointerleave", function () { pixTarget = 14; });

  /* gallery wall */
  var wallsec = $("wallsec"), stage = $("stage"), plane = $("plane"), hint = $("hint");
  (function () {
    var base = plane.querySelectorAll(".col");
    function mk(cls, srcCol, order, dur, dir) {
      if (!srcCol || !srcCol.children.length) return;
      var col = document.createElement("div"); col.className = "col " + cls; col.style.setProperty("--dur", dur);
      if (dir) col.style.setProperty("--dir", dir);
      order.forEach(function (i) {
        var orig = srcCol.children[i % srcCol.children.length];
        if (!orig) return;
        var k = orig.cloneNode(true);
        k.setAttribute("data-clone", "1"); k.setAttribute("aria-hidden", "true"); k.setAttribute("tabindex", "-1");
        Array.prototype.forEach.call(k.querySelectorAll("[id]"), function (n) { n.removeAttribute("id"); });
        col.appendChild(k);
      });
      plane.appendChild(col);
    }
    mk("c4", base[0], [2, 3, 0, 1], "102s", "reverse");
    mk("c5", base[1], [2, 0, 3, 1], "88s", "");
    mk("c6", base[2], [1, 3, 0, 2], "96s", "reverse");
  })();
  Array.prototype.forEach.call(plane.querySelectorAll(".col"), function (col) {
    Array.prototype.slice.call(col.children).forEach(function (k) {
      var cl = k.cloneNode(true); cl.setAttribute("aria-hidden", "true"); cl.setAttribute("tabindex", "-1");
      cl.setAttribute("data-clone", "1");
      Array.prototype.forEach.call(cl.querySelectorAll("[id]"), function (n) { n.removeAttribute("id"); });
      if (cl.id) cl.removeAttribute("id");
      col.appendChild(cl);
    });
  });
  var look = { tx: 0, ty: 0, x: 0, y: 0 };
  stage.addEventListener("pointermove", function (e) {
    var r = stage.getBoundingClientRect();
    if (e.pointerType === "mouse") {
      look.tx = -((e.clientX - r.left) / r.width - 0.5) * 90;
      look.ty = -((e.clientY - r.top) / r.height - 0.5) * 70;
    }
  });
  stage.addEventListener("pointerleave", function () { look.tx = 0; look.ty = 0; });
  var pauseBtn = $("pause");
  if (reduced) { stage.classList.add("paused"); pauseBtn.textContent = "Play motion"; plane.style.setProperty("--f", "0.6"); }
  pauseBtn.addEventListener("click", function () {
    var p = stage.classList.toggle("paused");
    pauseBtn.textContent = p ? "Play motion" : "Pause motion";
    sfx.chirp();
  });

  /* lightbox */
  var lb = $("lb"), lbImg = $("lbImg"), lbTitle = $("lbTitle"), lbSub = $("lbSub"), lbLink = $("lbLink"), lbCount = $("lbCount");
  var lbPrev = $("lbPrev"), lbNext = $("lbNext"), lbClose = $("lbClose");
  var set = [], idx = 0, lastFocus = null;
  function setFor(name) {
    var seen = {}, arr = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-lb="' + name + '"]:not([data-clone])'), function (b) {
      var id = b.getAttribute("data-id"); if (seen[id]) return; seen[id] = 1;
      var im = b.querySelector("img"); if (!im) return;
      arr.push({ id: id, i: parseInt(b.getAttribute("data-i"), 10) || 0, src: im.src, alt: im.alt, cap: b.getAttribute("data-cap") || "", sub: b.getAttribute("data-sub") || "", link: b.getAttribute("data-link") || "" });
    });
    arr.sort(function (a, b) { return a.i - b.i; });
    return arr;
  }
  function showLb() {
    var it = set[idx];
    lbImg.src = it.src; lbImg.alt = it.alt;
    lbTitle.textContent = it.cap; lbSub.innerHTML = it.sub;
    if (it.link) { lbLink.href = it.link; lbLink.hidden = false; } else { lbLink.hidden = true; }
    lbCount.textContent = (idx + 1) + " / " + set.length;
    lbPrev.hidden = lbNext.hidden = set.length < 2;
  }
  function openLb(name, id, trigger) {
    set = setFor(name); idx = 0;
    for (var i = 0; i < set.length; i++) if (set[i].id === id) idx = i;
    lastFocus = trigger; showLb(); lb.hidden = false; lbClose.focus();
    sfx.lbOpen();
  }
  function closeLb() {
    lb.hidden = true; lbImg.removeAttribute("src");
    sfx.lbClose();
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }
  function step(d) { if (set.length < 2) return; idx = (idx + d + set.length) % set.length; showLb(); sfx.lbStep(); }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-lb]");
    if (b && !lb.contains(b)) openLb(b.getAttribute("data-lb"), b.getAttribute("data-id"), b);
  });
  lbClose.addEventListener("click", closeLb);
  lbPrev.addEventListener("click", function () { step(-1); });
  lbNext.addEventListener("click", function () { step(1); });
  lb.addEventListener("click", function (e) { if (e.target === lb) closeLb(); });
  document.addEventListener("keydown", function (e) {
    if (lb.hidden) return;
    if (e.key === "Escape") closeLb();
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
    else if (e.key === "Tab") {
      var f = [lbClose, lbPrev, lbNext, lbLink].filter(function (n) { return n && !n.hidden; });
      var i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });
  var tx0 = null;
  lb.addEventListener("touchstart", function (e) { tx0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", function (e) {
    if (tx0 === null) return;
    var dx = e.changedTouches[0].clientX - tx0; tx0 = null;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
  }, { passive: true });

  /* smooth scrolling (mouse wheel) */
  var sm = { on: false, target: window.scrollY, cur: window.scrollY, moving: false };
  function smTick() {
    var diff = sm.target - sm.cur;
    if (Math.abs(diff) < 0.4) { sm.cur = sm.target; window.scrollTo(0, sm.cur); sm.moving = false; return; }
    sm.cur += diff * 0.11;
    window.scrollTo(0, sm.cur);
    requestAnimationFrame(smTick);
  }
  function smGo(y) {
    sm.target = clamp(y, 0, maxScroll());
    if (!sm.moving) { sm.moving = true; sm.cur = window.scrollY; requestAnimationFrame(smTick); }
  }
  if (fine && !reduced) {
    sm.on = true;
    window.addEventListener("wheel", function (e) {
      if (e.ctrlKey || e.defaultPrevented || loaderActive || !lb.hidden) return;
      e.preventDefault();
      var d = e.deltaMode === 1 ? e.deltaY * 34 : (e.deltaMode === 2 ? e.deltaY * vh() : e.deltaY);
      if (!sm.moving) sm.target = window.scrollY;
      smGo(sm.target + d);
    }, { passive: false });
    window.addEventListener("scroll", function () { if (!sm.moving) { sm.target = sm.cur = window.scrollY; } }, { passive: true });
  }
  Array.prototype.forEach.call(document.querySelectorAll('a[href^="#"]'), function (a) {
    a.addEventListener("click", function (e) {
      var id = a.getAttribute("href").slice(1), el = id ? $(id) : null;
      if (!el && id !== "top") return;
      e.preventDefault();
      var y = id === "top" ? 0 : el.getBoundingClientRect().top + window.scrollY - 24;
      if (id === "gallery") y = wallsec.getBoundingClientRect().top + window.scrollY - 1;
      if (sm.on) smGo(y); else window.scrollTo({ top: y, behavior: reduced ? "auto" : "smooth" });
    });
  });

  /* scroll-linked */
  var progress = $("progress"), timeline = $("timeline"), tlFill = $("tlFill"), heroIn = $("heroIn"), heroCv = $("heroCanvas");
  var tlItems = Array.prototype.slice.call(document.querySelectorAll(".tl-item"));
  function onScroll() {
    var y = window.scrollY, max = maxScroll();
    progress.style.transform = "scaleX(" + (max > 0 ? clamp(y / max, 0, 1) : 0) + ")";
    if (reduced) return;
    if (y < vh() * 1.3) {
      heroIn.style.transform = "translate3d(0," + (y * 0.12).toFixed(1) + "px,0)";
      heroCv.style.transform = "translate3d(0," + (y * 0.24).toFixed(1) + "px,0)";
      if (himg) himg.style.transform = "translate3d(0," + (y * 0.18).toFixed(1) + "px,0)";
    }
    var sr = scrub.getBoundingClientRect();
    var sp = clamp((vh() * 0.85 - sr.top) / (sr.height + vh() * 0.3), 0, 1), lit = Math.round(sp * words.length);
    for (var i = 0; i < words.length; i++) {
      var on = i < lit;
      if (on !== words[i].classList.contains("on")) words[i].classList.toggle("on", on);
    }
    var jr = timeline.getBoundingClientRect(), trig = vh() * 0.62;
    tlFill.style.height = clamp(trig - jr.top, 0, jr.height) + "px";
    tlItems.forEach(function (it) { it.classList.toggle("on", it.getBoundingClientRect().top < trig - 20); });
    var wr = wallsec.getBoundingClientRect(), span = Math.max(1, wr.height - vh());
    var wp = clamp(-wr.top / span, 0, 1), f = 1 - smooth(0.04, 0.72, wp);
    plane.style.setProperty("--f", f.toFixed(3));
    var wantHint = f > 0.12 ? "Scroll to open" : "Select a photo to enlarge";
    if (hint.textContent !== wantHint) hint.textContent = wantHint;
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  var toTop = $("toTop");
  if (toTop) toTop.addEventListener("click", function () {
    if (typeof smGo === "function") smGo(0);
    else window.scrollTo({ top: 0, behavior: "smooth" });
  });

  /* main animation loop */
  var frames = 0, t0 = performance.now();
  function loop(now) {
    frames++;
    var t = (now - t0) / 1000, y = window.scrollY, d = y - lastY; lastY = y;
    vel += (d - vel) * 0.12;
    look.x += (look.tx - look.x) * 0.06; look.y += (look.ty - look.y) * 0.06;
    plane.style.setProperty("--mx", look.x.toFixed(1) + "px");
    plane.style.setProperty("--my", look.y.toFixed(1) + "px");
    if (curState.on && cRing) {
      curState.rx += (curState.x - curState.rx) * 0.18;
      curState.ry += (curState.y - curState.ry) * 0.18;
      cRing.style.transform = "translate3d(" + curState.rx.toFixed(1) + "px," + curState.ry.toFixed(1) + "px,0)";
    }
    cv.forEach(function (c) {
      if (c.vis && c.w && !c.stat && (c.kind === "hero" || frames % 2 === 0)) drawCanvas(c, t);
    });
    if (Math.abs(pixTarget - pixCur) > 0.15) {
      pixCur += (pixTarget - pixCur) * 0.1;
      if (Math.abs(pixCur - pixDrawn) > 0.3 && pimg.naturalWidth) { try { drawPix(pixCur); } catch (e) {} }
    }
    requestAnimationFrame(loop);
  }
  if (!reduced) requestAnimationFrame(loop);

  applyTheme(savedMode);

  /* preloader (minimal luminous AI thinking orb) -> hands off to Agentic Swarm Build */
  (function () {
    if (reduced) { loaderActive = false; if (window.__done) window.__done(); return; }
    var lc = $("loadCanvas"), lCount = $("lCount"), lNote = $("lNote");
    if (!lc) { loaderActive = false; if (window.__done) window.__done(); return; }

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = 260, H = 260;

    /* WebGL shader for luminous glass-orb caustics; 2D Canvas fallback if unavailable */
    var wgl = null;
    try { wgl = lc.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: false }); } catch (e) {}

    var prog = null, uTimeLoc = null, uProgLoc = null, ctx2d = null;

    if (wgl) {
      var vsSrc =
        "attribute vec2 aPos;" +
        "varying vec2 vUv;" +
        "void main(){" +
          "vUv = aPos;" +
          "gl_Position = vec4(aPos, 0.0, 1.0);" +
        "}";

      var fsSrc =
        "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n" +
        "varying vec2 vUv;" +
        "uniform float uTime;" +
        "uniform float uProg;" +
        "void main(){" +
          "float breath = 1.0 + 0.022 * sin(uTime * 2.2);" +
          "vec2 p = vUv * (1.26 / breath);" +
          "float r = length(p);" +
          "float a = atan(p.y, p.x);" +

          "float halo = exp(-max(r - 0.94, 0.0) * 9.5) * 0.24;" +
          "float mask = 1.0 - smoothstep(0.965, 1.005, r);" +
          "float z = sqrt(max(0.0, 1.0 - min(r * r, 1.0)));" +

          "float rimSharp = pow(1.0 - z, 4.2);" +
          "float rimSoft  = pow(1.0 - z, 1.85);" +

          "float t = uTime * 0.95;" +
          "float swirl = a + 0.55 * sin(r * 3.4 - t * 1.15);" +
          "float lobeA = pow(max(0.0, sin(swirl * 2.0 + t * 0.8 + 0.9)), 2.6) * exp(-r * 1.85);" +
          "float lobeB = pow(max(0.0, cos(swirl * 3.0 - t * 1.15 - r * 1.4)), 3.2) * exp(-r * 2.2);" +
          "float lobeC = pow(max(0.0, sin(a * 2.0 - t * 0.65 + 2.3 + cos(r * 4.0 - t))), 2.2) * exp(-r * 1.65);" +

          "float corePinch = exp(-r * 5.2) * (0.55 + 0.45 * sin(a * 3.0 + t * 1.6));" +
          "vec2 drift = vec2(cos(t * 0.55) * 0.22, sin(t * 0.72) * 0.22);" +
          "float mist = smoothstep(0.95, 0.05, length(p - drift)) * 0.34;" +

          "vec3 colGold  = vec3(1.00, 0.76, 0.10);" +
          "vec3 colIce   = vec3(0.42, 0.76, 1.00);" +
          "vec3 colPearl = vec3(0.97, 0.97, 0.96);" +
          "vec3 colDusk  = vec3(0.46, 0.42, 0.68);" +
          "vec3 colBase  = vec3(0.04, 0.045, 0.065);" +

          "float rimWave = 0.5 + 0.5 * sin(a - t * 0.75 + 0.6);" +
          "vec3 rimCol = mix(colIce, colGold, smoothstep(0.18, 0.85, rimWave));" +
          "rimCol = mix(rimCol, colPearl, 0.28 * (0.5 + 0.5 * sin(a * 2.0 + t * 0.5)));" +

          "vec3 inner = colBase;" +
          "inner += colPearl * (lobeA * 1.15 + mist * 0.75);" +
          "inner += colGold  * (lobeB * 1.25 + corePinch * 0.95);" +
          "inner += colIce   * (lobeC * 1.05 + rimSoft * 0.38);" +
          "inner += colDusk  * (rimSoft * 0.28 * (1.0 - rimWave));" +

          "float spec = smoothstep(0.72, 0.0, length(p - vec2(-0.34, 0.36))) * 0.24;" +
          "inner += colPearl * spec;" +
          "inner += rimCol * (rimSharp * 1.25 + rimSoft * 0.22);" +

          "float finishGlow = smoothstep(0.82, 1.0, uProg) * 0.16;" +
          "inner += mix(colGold, colPearl, 0.5) * finishGlow;" +

          "vec3 finalCol = inner * mask + rimCol * halo * (1.0 - mask * 0.85);" +
          "finalCol = finalCol / (1.0 + finalCol * 0.28);" +
          "float alpha = clamp(mask + halo * 1.25, 0.0, 1.0);" +
          "gl_FragColor = vec4(finalCol, alpha);" +
        "}";

      function makeShader(type, src) {
        var s = wgl.createShader(type);
        wgl.shaderSource(s, src);
        wgl.compileShader(s);
        if (!wgl.getShaderParameter(s, wgl.COMPILE_STATUS)) return null;
        return s;
      }

      var vs = makeShader(wgl.VERTEX_SHADER, vsSrc);
      var fs = makeShader(wgl.FRAGMENT_SHADER, fsSrc);
      if (vs && fs) {
        prog = wgl.createProgram();
        wgl.attachShader(prog, vs);
        wgl.attachShader(prog, fs);
        wgl.linkProgram(prog);
        if (wgl.getProgramParameter(prog, wgl.LINK_STATUS)) {
          wgl.useProgram(prog);
          var buf = wgl.createBuffer();
          wgl.bindBuffer(wgl.ARRAY_BUFFER, buf);
          wgl.bufferData(wgl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), wgl.STATIC_DRAW);
          var loc = wgl.getAttribLocation(prog, "aPos");
          wgl.enableVertexAttribArray(loc);
          wgl.vertexAttribPointer(loc, 2, wgl.FLOAT, false, 0, 0);
          uTimeLoc = wgl.getUniformLocation(prog, "uTime");
          uProgLoc = wgl.getUniformLocation(prog, "uProg");
        } else {
          wgl = null;
        }
      } else {
        wgl = null;
      }
    }

    if (!wgl) ctx2d = lc.getContext("2d");

    function sizeL() {
      var r = lc.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      lc.width = Math.round(W * dpr); lc.height = Math.round(H * dpr);
      if (wgl) wgl.viewport(0, 0, lc.width, lc.height);
      else if (ctx2d) ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    sizeL();
    window.addEventListener("resize", sizeL);

    function drawFallback2D(p, t) {
      if (!ctx2d) return;
      ctx2d.clearRect(0, 0, W, H);
      var cx = W * 0.5, cy = H * 0.5, R = Math.min(W, H) * 0.39 * (1 + 0.02 * Math.sin(t * 2.2));

      var aura = ctx2d.createRadialGradient(cx, cy, R * 0.85, cx, cy, R * 1.25);
      aura.addColorStop(0, "rgba(255, 194, 26, 0.22)");
      aura.addColorStop(0.5, "rgba(107, 194, 255, 0.14)");
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx2d.fillStyle = aura;
      ctx2d.beginPath(); ctx2d.arc(cx, cy, R * 1.25, 0, Math.PI * 2); ctx2d.fill();

      ctx2d.save();
      ctx2d.beginPath(); ctx2d.arc(cx, cy, R, 0, Math.PI * 2); ctx2d.clip();

      var base = ctx2d.createRadialGradient(cx - R * 0.2, cy - R * 0.2, R * 0.05, cx, cy, R);
      base.addColorStop(0, "#1c1f2b");
      base.addColorStop(0.75, "#090a0f");
      base.addColorStop(1, "#26364d");
      ctx2d.fillStyle = base;
      ctx2d.fillRect(0, 0, W, H);

      ctx2d.globalCompositeOperation = "screen";
      var blobs = [
        { a: t * 0.9,       d: R * 0.22, r: R * 0.65, c: "rgba(244, 244, 242, 0.72)" },
        { a: -t * 1.15 + 2, d: R * 0.26, r: R * 0.62, c: "rgba(255, 194, 26, 0.75)" },
        { a: t * 0.7 + 4.1, d: R * 0.24, r: R * 0.68, c: "rgba(107, 194, 255, 0.68)" }
      ];
      blobs.forEach(function (b) {
        var bx = cx + Math.cos(b.a) * b.d, by = cy + Math.sin(b.a) * b.d;
        var g = ctx2d.createRadialGradient(bx, by, 2, bx, by, b.r);
        g.addColorStop(0, b.c);
        g.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx2d.fillStyle = g;
        ctx2d.beginPath(); ctx2d.arc(bx, by, b.r, 0, Math.PI * 2); ctx2d.fill();
      });
      ctx2d.restore();

      var rim = ctx2d.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      rim.addColorStop(0, "rgba(128, 206, 255, 0.9)");
      rim.addColorStop(0.5, "rgba(244, 244, 242, 0.75)");
      rim.addColorStop(1, "rgba(255, 194, 26, 0.92)");
      ctx2d.strokeStyle = rim;
      ctx2d.lineWidth = 2.2;
      ctx2d.beginPath(); ctx2d.arc(cx, cy, R - 1, 0, Math.PI * 2); ctx2d.stroke();
    }

    var notes = ["Thinking", "Preparing", "Assembling", "Ready"];
    var begin = performance.now(), minMs = 2150, ready = false, finished = false, alive = true;
    function mark() { ready = true; }
    var fontsP = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    Promise.race([fontsP, new Promise(function (r) { setTimeout(r, 2400); })]).then(function () {
      if (document.readyState === "complete") mark(); else window.addEventListener("load", mark);
    });

    function completeLoader() {
      loaderActive = false;
      if (window.__done) window.__done();
      setTimeout(function () { alive = false; }, 980);
      setTimeout(function () {
        if (window.scrollY < vh() * 0.5) swarm.run(false);
      }, 360);
    }

    function lstep(now) {
      if (!alive) return;
      var el = now - begin, t = el / 1000;
      var p = ease(clamp(el / minMs, 0, 1));
      if (!ready && p > 0.9) p = 0.9 + (p - 0.9) * 0.1;

      var pct = Math.round(p * 100);
      if (lCount) lCount.textContent = (pct < 10 ? "0" + pct : String(pct)) + "%";
      if (lNote) lNote.textContent = notes[Math.min(notes.length - 1, Math.floor(p * notes.length * 0.999))];

      if (wgl && prog) {
        wgl.clearColor(0, 0, 0, 0);
        wgl.clear(wgl.COLOR_BUFFER_BIT);
        wgl.uniform1f(uTimeLoc, t);
        wgl.uniform1f(uProgLoc, p);
        wgl.drawArrays(wgl.TRIANGLE_STRIP, 0, 4);
      } else {
        drawFallback2D(p, t);
      }

      if (p >= 0.999 && !finished) {
        finished = true;
        if (lCount) lCount.textContent = "100%";
        if (lNote) lNote.textContent = "Ready";
        setTimeout(completeLoader, 320);
      } else if (el > 5800 && !finished) {
        finished = true;
        completeLoader();
      }
      requestAnimationFrame(lstep);
    }
    requestAnimationFrame(lstep);
  })();

  /* copy email */
  var btn = $("copy"), mail = $("email");
  function selectMail() {
    try {
      var r = document.createRange(); r.selectNodeContents(mail);
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    } catch (e) {}
  }
  if (btn && mail) {
    btn.addEventListener("click", function () {
      var done = function (t) { btn.textContent = t; sfx.copyOk(); setTimeout(function () { btn.textContent = "Copy email"; }, 1800); };
      try {
        navigator.clipboard.writeText(mail.textContent.trim()).then(
          function () { done("Copied"); },
          function () { selectMail(); done("Selected"); }
        );
      } catch (e) { selectMail(); done("Selected"); }
    });
  }
})();