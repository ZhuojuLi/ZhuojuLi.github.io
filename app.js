(() => {
  'use strict';

  // --- 1. Interactive 3D CAD Viewport 01 (Procedural Flange + Involute Gear + Bolt Ring) ---
  const canvas = document.getElementById('vp-canvas');
  const tabs = [...document.querySelectorAll('.vp-tab')];
  const metricKey = document.getElementById('vp-metric-key');
  const metricVal = document.getElementById('vp-metric-val');
  const vpNote = document.getElementById('vp-note');
  const vpBadge = document.getElementById('vp-badge');

  const MODES = {
    mesh: {
      key: 'LIVE EXHIBITS',
      val: '<span class="num-accent">5</span> LIVE DEMOS · 42+32 CAD PARTS',
      note: 'Blender bpy / Three.js / CadQuery 纯代码生成交互世界',
      badge: 'ISO 35.26° · WIREFRAME',
      orange: true,
    },
    verify: {
      key: 'OCCT VERIFIER',
      val: '<span class="num-accent">0.0 mm³</span> INTERFERENCE · PASS',
      note: '逐零件几何选中与运动学干涉验收，先过确定性门禁再交付',
      badge: 'GEOMETRY PASS ✓',
      orange: false,
    },
    replay: {
      key: 'HARNESS TRACE',
      val: 'STEP <span class="num-accent" id="vp-step-num">064</span> / 128 · REPLAYABLE',
      note: '工具调用与装配过程全轨迹可回放，失败用例自动沉淀回归集',
      badge: 'TRACE REPLAY',
      orange: true,
    },
    ablate: {
      key: '9B +10% ANCHOR',
      val: 'PARALLEL <span class="num-accent">2/20 → 5/20</span> · STOP 3/3',
      note: 'Base 与 SFT 行为叠影对照，量化工具并行与停机保留',
      badge: 'SFT vs BASE',
      orange: true,
    },
  };

  let currentMode = 'mesh';
  let modeStart = performance.now();
  let paused = false;
  let angle = 0.55;
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function setMode(mode) {
    currentMode = mode;
    modeStart = performance.now();
    tabs.forEach((t) => t.setAttribute('aria-selected', t.dataset.mode === mode ? 'true' : 'false'));
    const cfg = MODES[mode];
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

  // Geometry builders in local 3D (x, y, z) where z is vertical axis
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

    // Subtle ground datum rings
    drawEdges(ctx, makeCircleEdges(88, -46, 40), angle * 0.25, cx, cy, scale, 0, 'rgba(147,164,184,0.16)', 1, [3, 4], 0);

    // Axis triad (bottom-left)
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
      // Checklist overlay on right edge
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
      // Timeline bar at bottom-right
      const bx = w - 156, by = h - 22, bw = 140;
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(bx, by, bw, 4);
      ctx.fillStyle = '#F25F0C';
      ctx.fillRect(bx, by, bw * tRaw, 4);
      ctx.restore();
    } else if (currentMode === 'ablate') {
      // Base ghost (misaligned dashed)
      PARTS.forEach((p, idx) => {
        const offset = idx === 1 ? 14 : idx === 2 ? -10 : 0;
        drawEdges(ctx, p.edges, angle + 0.16, cx + 12, cy - 4, scale, offset, 'rgba(148, 163, 184, 0.35)', 1.0, [4, 4], 0.06);
      });
      // SFT aligned geometry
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

  // --- 2. Interactive 4-Step Engineering Loop Drawer ---
  const LOOP_DATA = [
    {
      title: '01 · 控变量归因（Serving & Quantization）',
      pill: 'VERIFIED',
      pillClass: 'pill-ok',
      copy: '在 20G 显存预算下用单变量对照把模型收益、工程渲染收益、kernel 效率与缓存污染彻底拆开：同 AWQ 权重下 marlin 比 naive 快 9.3×，并定位固定 seed 下 prefix cache 导致的 11× 基准污染。',
      href: '#case-01',
      linkText: '查看菜单翻译与量化案例 ↓',
    },
    {
      title: '02 · 轨迹级回测（Dual-Layer Agent Harness）',
      pill: 'BASELINE · PPT-RSI',
      pillClass: 'pill-base',
      copy: '面对长程多工具 PPT 生成与局部编辑，把每次渲染越界与格式失误变成固定题集的并发 A/B 回归门禁（516 项离线单测 + 195 项字节校验），并搭出 PPT-RSI 三组件实验基线（199 项测试）。',
      href: '#case-02',
      linkText: '查看 PPT Harness 案例 ↓',
    },
    {
      title: '03 · 确定性验收（OCCT / WebGL / Playwright）',
      pill: '5 LIVE EXHIBITS',
      pillClass: 'pill-ok',
      copy: '切入 Blender / Three.js / CadQuery / Canvas 视觉代码领域，用 OCCT 几何与运动学检查、无头浏览器零报错渲染审计和 256K 四方盲测，把“看起来不错”变成确定性可复核指标。',
      href: '#exhibits',
      linkText: '直接体验 5 套在线展品 ↓',
    },
    {
      title: '04 · 权重级后训练（SFT · Anti-Forgetting · Repair-RL）',
      pill: 'IN PROGRESS · RL/RFT',
      pillClass: 'pill-wip',
      copy: '从外层 Harness 进一步干预模型权重：在 9B 256K 全参 SFT 消融中定位通用 NLL 持平但行为遗忘现象，10% 通用锚点将 20 题回放并行工具调用从 2/20 提升至 5/20、空队列停机 0/3→3/3；Verifier 驱动的 Repair-RL / RFT 持续推进中。',
      href: '#case-03',
      linkText: '查看 3D/CAD 后训练案例 ↓',
    },
  ];

  const loopNodes = [...document.querySelectorAll('.loop-node')];
  const dTitle = document.getElementById('loop-detail-title');
  const dPill = document.getElementById('loop-detail-pill');
  const dCopy = document.getElementById('loop-detail-copy');
  const dLink = document.getElementById('loop-detail-link');

  function selectLoop(idx) {
    const item = LOOP_DATA[idx];
    if (!item) return;
    loopNodes.forEach((n, i) => n.setAttribute('aria-selected', i === idx ? 'true' : 'false'));
    dTitle.textContent = item.title;
    dPill.textContent = item.pill;
    dPill.className = 'pill ' + item.pillClass;
    dCopy.textContent = item.copy;
    dLink.setAttribute('href', item.href);
    dLink.textContent = item.linkText;
  }

  loopNodes.forEach((node, idx) => {
    node.addEventListener('click', () => selectLoop(idx));
  });
  selectLoop(3);
})();
