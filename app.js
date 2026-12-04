(() => {
  'use strict';

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- 1. Mobile Navigation Toggle ---
  const navToggle = document.querySelector('[data-nav-toggle]');
  const navMenu = document.querySelector('[data-nav]');
  if (navToggle && navMenu) {
    const closeNav = () => {
      navToggle.setAttribute('aria-expanded', 'false');
      navMenu.classList.remove('is-open');
    };
    navToggle.addEventListener('click', () => {
      const expanded = navToggle.getAttribute('aria-expanded') === 'true';
      navToggle.setAttribute('aria-expanded', expanded ? 'false' : 'true');
      navMenu.classList.toggle('is-open', !expanded);
    });
    navMenu.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeNav));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeNav();
    });
  }

  const openCase = (hash) => {
    if (!/^#case-\d+$/.test(hash)) return;
    const details = document.querySelector(hash);
    if (details instanceof HTMLDetailsElement) details.open = true;
  };
  document.querySelectorAll('a[href^="#case-"]').forEach((link) => {
    link.addEventListener('click', () => openCase(link.getAttribute('href')));
  });
  window.addEventListener('hashchange', () => openCase(window.location.hash));
  openCase(window.location.hash);

  // --- 2. Scroll Reveal (with fail-safe) ---
  const reveals = [...document.querySelectorAll('.reveal')];
  if (reducedMotion || !('IntersectionObserver' in window)) {
    reveals.forEach((el) => el.classList.add('is-visible'));
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -36px 0px', threshold: 0.05 }
    );
    reveals.forEach((el) => {
      if (!el.classList.contains('is-visible')) io.observe(el);
    });
  }

  // --- 3. Interactive 3D CAD Viewport 01 ---
  const canvas = document.getElementById('vp-canvas');
  const tabs = [...document.querySelectorAll('.vp-tab')];
  const metricKey = document.getElementById('vp-metric-key');
  const metricVal = document.getElementById('vp-metric-val');
  const vpNote = document.getElementById('vp-note');
  const vpBadge = document.getElementById('vp-badge');

  const MODES = {
    mesh: {
      key: 'TRAINING ROUTE',
      val: '<span class="num-accent">256K + HCPF-Lite</span> · FULL SFT',
      note: 'Blender / Three.js / 2D / CAD · 长程轨迹与确定性验证',
      badge: 'ISO 35.26° · WIREFRAME',
      orange: true,
    },
    verify: {
      key: 'OCCT VERIFIER',
      val: '<span class="num-accent">0.0 mm³</span> INTERFERENCE · PASS',
      note: '逐零件几何干涉与运动学验收，先过确定性门禁再放行',
      badge: 'GEOMETRY PASS ✓',
      orange: false,
    },
    replay: {
      key: 'HARNESS TRACE',
      val: 'STEP <span class="num-accent" id="vp-step-num">064</span> / 128 · REPLAYABLE',
      note: '长程工具调用全轨迹回放，把失败案例沉淀为回归门禁',
      badge: 'TRACE REPLAY',
      orange: true,
    },
    ablate: {
      key: '9B +10% ANCHOR',
      val: 'AGENT <span class="num-accent">0/8 → 8/8</span> · LIVE 77.5%',
      note: '40 题通用 Live 反超基线，空输出工具行为得到恢复',
      badge: 'CONTROLLED ABLATION',
      orange: true,
    },
  };

  let currentMode = 'mesh';
  let modeStart = performance.now();
  let paused = false;
  let angle = 0.55;

  function setMode(mode) {
    currentMode = mode;
    modeStart = performance.now();
    tabs.forEach((t) => t.setAttribute('aria-selected', t.dataset.mode === mode ? 'true' : 'false'));
    const cfg = MODES[mode];
    if (!cfg) return;
    metricKey.textContent = cfg.key;
    metricVal.innerHTML = cfg.val;
    vpNote.textContent = cfg.note;
    vpBadge.textContent = cfg.badge;
    vpBadge.classList.toggle('is-orange', cfg.orange);
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      paused = true;
      setMode(tab.dataset.mode);
    });
  });

  const vpCard = document.querySelector('.viewport-card');
  if (vpCard) {
    vpCard.addEventListener('mouseenter', () => { paused = true; });
    vpCard.addEventListener('mouseleave', () => { paused = false; });
  }

  function makeCircleEdges(r, z, segs) {
    const edges = [];
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      edges.push([[r * Math.cos(a0), r * Math.sin(a0), z], [r * Math.cos(a1), r * Math.sin(a1), z]]);
    }
    return edges;
  }

  function makeCylinderEdges(r, z0, z1, segs, spokes) {
    const edges = [...makeCircleEdges(r, z0, segs), ...makeCircleEdges(r, z1, segs)];
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      edges.push([[r * Math.cos(a), r * Math.sin(a), z0], [r * Math.cos(a), r * Math.sin(a), z1]]);
    }
    return edges;
  }

  function makeGearEdges(rRoot, rTip, z0, z1, teeth) {
    const pts = [];
    for (let i = 0; i < teeth; i++) {
      const base = (i / teeth) * Math.PI * 2;
      const step = (Math.PI * 2) / teeth;
      pts.push([rRoot * Math.cos(base), rRoot * Math.sin(base)]);
      pts.push([rTip * Math.cos(base + step * 0.22), rTip * Math.sin(base + step * 0.22)]);
      pts.push([rTip * Math.cos(base + step * 0.50), rTip * Math.sin(base + step * 0.50)]);
      pts.push([rRoot * Math.cos(base + step * 0.72), rRoot * Math.sin(base + step * 0.72)]);
    }
    const edges = [];
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % pts.length];
      edges.push([[p0[0], p0[1], z0], [p1[0], p1[1], z0]]);
      edges.push([[p0[0], p0[1], z1], [p1[0], p1[1], z1]]);
      if (i % 2 === 1) {
        edges.push([[p0[0], p0[1], z0], [p0[0], p0[1], z1]]);
      }
    }
    return edges;
  }

  function makeBoltRingEdges(ringR, boltR, z0, z1, count) {
    const edges = [];
    for (let b = 0; b < count; b++) {
      const a = (b / count) * Math.PI * 2 + Math.PI / 6;
      const cx = ringR * Math.cos(a);
      const cy = ringR * Math.sin(a);
      for (let i = 0; i < 6; i++) {
        const h0 = (i / 6) * Math.PI * 2;
        const h1 = ((i + 1) / 6) * Math.PI * 2;
        const x0 = cx + boltR * Math.cos(h0), y0 = cy + boltR * Math.sin(h0);
        const x1 = cx + boltR * Math.cos(h1), y1 = cy + boltR * Math.sin(h1);
        edges.push([[x0, y0, z0], [x1, y1, z0]]);
        edges.push([[x0, y0, z1], [x1, y1, z1]]);
        edges.push([[x0, y0, z0], [x0, y0, z1]]);
      }
    }
    return edges;
  }

  const PARTS = [
    { name: 'BASE_FLANGE', zBase: -34, zExplode: -56, edges: [...makeCylinderEdges(74, -42, -26, 32, 8), ...makeCircleEdges(32, -26, 20)] },
    { name: 'SPUR_GEAR', zBase: 0, zExplode: 4, edges: [...makeGearEdges(46, 58, -12, 12, 14), ...makeCylinderEdges(24, -12, 12, 20, 6)] },
    { name: 'LOCK_HUB', zBase: 26, zExplode: 54, edges: [...makeCylinderEdges(30, 14, 34, 24, 6), ...makeCircleEdges(14, 34, 16)] },
    { name: 'HEX_BOLTS', zBase: -18, zExplode: -80, edges: makeBoltRingEdges(56, 5.5, -26, -15, 6) },
  ];

  function project(pt, rotZ, cx, cy, scale, zShift, tiltBias) {
    const x = pt[0], y = pt[1], z = pt[2] + zShift;
    const c = Math.cos(rotZ), s = Math.sin(rotZ);
    const xr = x * c - y * s;
    const yr = x * s + y * c;
    const pitch = 0.58 + (tiltBias || 0);
    const sx = cx + xr * scale;
    const sy = cy + (yr * Math.sin(pitch) - z * Math.cos(pitch)) * scale;
    return [sx, sy];
  }

  function drawEdges(ctx, edges, rotZ, cx, cy, scale, zShift, stroke, lineWidth, dash, tiltBias) {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    for (let i = 0; i < edges.length; i++) {
      const p0 = project(edges[i][0], rotZ, cx, cy, scale, zShift, tiltBias);
      const p1 = project(edges[i][1], rotZ, cx, cy, scale, zShift, tiltBias);
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
    }
    ctx.stroke();
    ctx.restore();
  }

  function renderViewport(now) {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      requestAnimationFrame(renderViewport);
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const w = rect.width;
    const h = rect.height;
    const cx = w * 0.5;
    const cy = h * 0.52;
    const scale = Math.min(w, h) / 215;
    const elapsed = (now - modeStart) / 1000;

    if (!paused && !reducedMotion && elapsed > 4.6) {
      const order = ['mesh', 'verify', 'replay', 'ablate'];
      setMode(order[(order.indexOf(currentMode) + 1) % order.length]);
    }
    if (!reducedMotion) {
      angle += currentMode === 'mesh' ? 0.0045 : 0.0022;
    }

    drawEdges(ctx, makeCircleEdges(88, -46, 40), angle * 0.25, cx, cy, scale, 0, 'rgba(147,164,184,0.16)', 1, [3, 4], 0);

    const ox = 30, oy = h - 26;
    ctx.save();
    ctx.lineWidth = 1.4;
    ctx.font = '600 9.5px ui-monospace, monospace';
    ctx.strokeStyle = '#F25F0C'; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + 20, oy + 7); ctx.stroke();
    ctx.fillStyle = '#F25F0C'; ctx.fillText('X', ox + 23, oy + 10);
    ctx.strokeStyle = '#16A36A'; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox - 16, oy + 9); ctx.stroke();
    ctx.fillStyle = '#16A36A'; ctx.fillText('Y', ox - 24, oy + 12);
    ctx.strokeStyle = '#60A5FA'; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox, oy - 20); ctx.stroke();
    ctx.fillStyle = '#60A5FA'; ctx.fillText('Z', ox - 3, oy - 24);
    ctx.restore();

    if (currentMode === 'mesh') {
      PARTS.forEach((p, idx) => {
        const isGear = idx === 1;
        drawEdges(
          ctx, p.edges, isGear ? angle * 1.4 : angle, cx, cy, scale, 0,
          isGear ? '#F25F0C' : 'rgba(226, 232, 240, 0.72)',
          isGear ? 1.45 : 1.05, null, 0
        );
      });
    } else if (currentMode === 'verify') {
      const stage = reducedMotion ? 4 : Math.min(4, Math.floor(elapsed * 1.25) + 1);
      PARTS.forEach((p, idx) => {
        let color = 'rgba(148, 163, 184, 0.35)';
        let width = 1.0;
        if (idx < stage - 1 || stage >= 4) {
          color = 'rgba(22, 163, 106, 0.88)';
          width = 1.25;
        } else if (idx === stage - 1) {
          color = '#F25F0C';
          width = 1.65;
        }
        drawEdges(ctx, p.edges, angle, cx, cy, scale, 0, color, width, null, 0);
      });
      ctx.save();
      ctx.font = '600 10.5px ui-monospace, monospace';
      PARTS.forEach((p, idx) => {
        const yPos = h - 78 + idx * 17;
        const done = idx < stage - 1 || stage >= 4;
        const active = idx === stage - 1 && stage < 4;
        ctx.fillStyle = done ? '#4ADE80' : active ? '#FF8C42' : '#64748B';
        ctx.textAlign = 'right';
        ctx.fillText(`${done ? '✓' : active ? '●' : '○'} ${p.name}`, w - 16, yPos);
      });
      ctx.restore();
    } else if (currentMode === 'replay') {
      const tRaw = reducedMotion ? 0.55 : (Math.sin(elapsed * 1.35 - Math.PI / 2) + 1) / 2;
      const explodeFactor = 1 - tRaw;
      const stepNum = Math.max(1, Math.min(128, Math.round(tRaw * 128)));
      const stepEl = document.getElementById('vp-step-num');
      if (stepEl) stepEl.textContent = String(stepNum).padStart(3, '0');
      PARTS.forEach((p, idx) => {
        const shift = (p.zExplode - p.zBase) * explodeFactor;
        const highlight = idx === 1 || idx === 2;
        drawEdges(
          ctx, p.edges, angle, cx, cy, scale, shift,
          highlight ? '#FF8C42' : 'rgba(226, 232, 240, 0.72)',
          highlight ? 1.35 : 1.05, null, 0
        );
      });
      const bx = w - 156, by = h - 22, bw = 140;
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(bx, by, bw, 4);
      ctx.fillStyle = '#F25F0C';
      ctx.fillRect(bx, by, bw * tRaw, 4);
      ctx.restore();
    } else if (currentMode === 'ablate') {
      PARTS.forEach((p, idx) => {
        const offset = idx === 1 ? 14 : idx === 2 ? -10 : 0;
        drawEdges(ctx, p.edges, angle + 0.16, cx + 12, cy - 4, scale, offset, 'rgba(148, 163, 184, 0.35)', 1.0, [4, 4], 0.06);
      });
      PARTS.forEach((p, idx) => {
        const isDelta = idx === 1 || idx === 2;
        drawEdges(
          ctx, p.edges, angle, cx, cy, scale, 0,
          isDelta ? '#F25F0C' : 'rgba(226, 232, 240, 0.82)',
          isDelta ? 1.55 : 1.1, null, 0
        );
      });
      ctx.save();
      ctx.font = '600 10.5px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#94A3B8'; ctx.fillText('--- BASE (DRIFT)', w - 16, h - 34);
      ctx.fillStyle = '#FF8C42'; ctx.fillText('━━━ SFT + 10% ANCHOR', w - 16, h - 18);
      ctx.restore();
    }

    requestAnimationFrame(renderViewport);
  }

  setMode('mesh');
  requestAnimationFrame(renderViewport);

  // --- 4. Dark Steel Story Band 5-Step Pipeline ---
  const stepButtons = [...document.querySelectorAll('.pipeline-step')];
  const readout = document.getElementById('pipeline-readout');
  const progressBar = document.getElementById('pipeline-progress-bar');
  const pipelinePanel = document.querySelector('.pipeline-panel');

  if (stepButtons.length) {
    let activeStep = 0;
    let stepPaused = false;

    const selectStep = (idx) => {
      activeStep = idx;
      stepButtons.forEach((btn, i) => {
        btn.setAttribute('aria-selected', i === idx ? 'true' : 'false');
      });
      const current = stepButtons[idx];
      if (readout && current.dataset.code) {
        readout.textContent = current.dataset.code;
      }
      if (progressBar) {
        progressBar.style.width = `${((idx + 1) / stepButtons.length) * 100}%`;
      }
    };

    stepButtons.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        stepPaused = true;
        selectStep(idx);
      });
    });

    if (pipelinePanel) {
      pipelinePanel.addEventListener('mouseenter', () => { stepPaused = true; });
      pipelinePanel.addEventListener('mouseleave', () => { stepPaused = false; });
    }

    selectStep(0);
    if (!reducedMotion) {
      window.setInterval(() => {
        if (!stepPaused) {
          selectStep((activeStep + 1) % stepButtons.length);
        }
      }, 3600);
    }
  }

  // --- 5. Evidence Lab Controlled-Experiment Tabs ---
  const evidenceTabs = [...document.querySelectorAll('[data-evidence-target]')];
  const evidencePanels = [...document.querySelectorAll('[data-evidence-panel]')];
  evidenceTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.evidenceTarget;
      evidenceTabs.forEach((item) => {
        item.setAttribute('aria-selected', item === tab ? 'true' : 'false');
      });
      evidencePanels.forEach((panel) => {
        const active = panel.dataset.evidencePanel === target;
        panel.hidden = !active;
        panel.classList.remove('is-active');
        if (active) requestAnimationFrame(() => panel.classList.add('is-active'));
      });
    });
  });
  document.querySelectorAll('[data-evidence-link]').forEach((link) => {
    link.addEventListener('click', () => {
      const tab = document.querySelector(`[data-evidence-target="${link.dataset.evidenceLink}"]`);
      if (tab) tab.click();
    });
  });

  // --- 6. PPTD Proof Multi-Group Tabs ---
  const proofTabs = [...document.querySelectorAll('[data-tab-group]')];
  proofTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const group = tab.dataset.tabGroup;
      const target = tab.dataset.tabTarget;
      document.querySelectorAll(`[data-tab-group="${group}"]`).forEach((t) => {
        t.setAttribute('aria-selected', t.dataset.tabTarget === target ? 'true' : 'false');
      });
      document.querySelectorAll(`[data-panel-group="${group}"]`).forEach((p) => {
        const active = p.dataset.panelId === target;
        p.hidden = !active;
        p.classList.toggle('is-active', active);
      });
      const heading = document.getElementById(`proof-${group}-heading`);
      if (heading && tab.dataset.heading) {
        heading.textContent = tab.dataset.heading;
      }
    });
  });

  // --- 7. Click-to-Zoom Lightbox ---
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCaption = document.getElementById('lightbox-caption');
  const lightboxClose = document.getElementById('lightbox-close');
  const zoomTriggers = [...document.querySelectorAll('[data-zoom-src]')];

  if (lightbox && lightboxImg && lightboxCaption) {
    const closeLightbox = () => {
      lightbox.hidden = true;
      lightboxImg.src = '';
      document.body.style.overflow = '';
    };
    zoomTriggers.forEach((btn) => {
      btn.addEventListener('click', () => {
        lightboxImg.src = btn.dataset.zoomSrc;
        lightboxImg.alt = btn.dataset.zoomCaption || '';
        lightboxCaption.textContent = btn.dataset.zoomCaption || '';
        lightbox.hidden = false;
        document.body.style.overflow = 'hidden';
      });
    });
    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) closeLightbox();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !lightbox.hidden) closeLightbox();
    });
  }
})();
