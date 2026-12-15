function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function circleRectDistanceSq(cx, cy, rect) {
  const dx = Math.max(rect.x - cx, 0, cx - (rect.x + rect.w));
  const dy = Math.max(rect.y - cy, 0, cy - (rect.y + rect.h));
  return dx * dx + dy * dy;
}

function computeSmartRects(boxes, viewport, scale, options = {}) {
  const vw = viewport.width;
  const vh = viewport.height;
  const basePad = options.basePad ?? Math.round(6 * scale);
  const minPad = options.minPad ?? Math.round(2 * scale);
  const minGap = options.minGap ?? Math.round(3 * scale);
  const strokeMargin = Math.max(4, Math.round(4 * scale));
  const minSize = Math.round(20 * scale);

  const rawBoxes = boxes.map((b) => ({
    x1: b.x,
    y1: b.y,
    x2: b.x + b.width,
    y2: b.y + b.height,
  }));

  const pads = boxes.map(() => ({
    top: basePad,
    right: basePad,
    bottom: basePad,
    left: basePad,
  }));

  for (let i = 0; i < rawBoxes.length; i++) {
    for (let j = i + 1; j < rawBoxes.length; j++) {
      const a = rawBoxes[i];
      const b = rawBoxes[j];
      const hOverlap = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) > -basePad * 2;
      const vOverlap = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1) > -basePad * 2;

      if (hOverlap) {
        if (b.y1 >= a.y2) {
          const gap = b.y1 - a.y2;
          const maxSidePad = gap <= minGap ? Math.max(0, Math.floor(gap / 2)) : Math.max(minPad, Math.floor((gap - minGap) / 2));
          pads[i].bottom = Math.min(pads[i].bottom, maxSidePad);
          pads[j].top = Math.min(pads[j].top, maxSidePad);
        } else if (a.y1 >= b.y2) {
          const gap = a.y1 - b.y2;
          const maxSidePad = gap <= minGap ? Math.max(0, Math.floor(gap / 2)) : Math.max(minPad, Math.floor((gap - minGap) / 2));
          pads[j].bottom = Math.min(pads[j].bottom, maxSidePad);
          pads[i].top = Math.min(pads[i].top, maxSidePad);
        }
      }

      if (vOverlap) {
        if (b.x1 >= a.x2) {
          const gap = b.x1 - a.x2;
          const maxSidePad = gap <= minGap ? Math.max(0, Math.floor(gap / 2)) : Math.max(minPad, Math.floor((gap - minGap) / 2));
          pads[i].right = Math.min(pads[i].right, maxSidePad);
          pads[j].left = Math.min(pads[j].left, maxSidePad);
        } else if (a.x1 >= b.x2) {
          const gap = a.x1 - b.x2;
          const maxSidePad = gap <= minGap ? Math.max(0, Math.floor(gap / 2)) : Math.max(minPad, Math.floor((gap - minGap) / 2));
          pads[j].right = Math.min(pads[j].right, maxSidePad);
          pads[i].left = Math.min(pads[i].left, maxSidePad);
        }
      }
    }
  }

  return rawBoxes.map((r, idx) => {
    const p = pads[idx];
    const maxX = Math.max(strokeMargin, vw - strokeMargin - minSize);
    const maxY = Math.max(strokeMargin, vh - strokeMargin - minSize);
    const x = clamp(Math.round(r.x1 - p.left), strokeMargin, maxX);
    const y = clamp(Math.round(r.y1 - p.top), strokeMargin, maxY);
    const desiredW = Math.round(r.x2 + p.right - x);
    const desiredH = Math.round(r.y2 + p.bottom - y);
    const w = clamp(desiredW, minSize, Math.max(minSize, vw - strokeMargin - x));
    const h = clamp(desiredH, minSize, Math.max(minSize, vh - strokeMargin - y));
    return { x, y, w, h, pad: p };
  });
}

function buildBadgeCandidates(rect, scale, badgeR) {
  const cornerInset = Math.round(2 * scale);
  const outerOffset = badgeR + Math.round(3 * scale);
  const midX = Math.round(rect.x + rect.w / 2);
  const topY = rect.y - cornerInset;
  const bottomY = rect.y + rect.h + cornerInset;
  const rightX = rect.x + rect.w - cornerInset;
  const leftX = rect.x + cornerInset;

  return [
    // Primary 4 corners (top-right -> top-left -> bottom-right -> bottom-left)
    { cx: rightX, cy: topY },
    { cx: leftX, cy: topY },
    { cx: rightX, cy: bottomY },
    { cx: leftX, cy: bottomY },
    // Outer edge fallbacks when all 4 corners collide with sibling boxes or badges
    { cx: rect.x + rect.w + outerOffset, cy: rect.y + badgeR },
    { cx: rect.x - outerOffset, cy: rect.y + badgeR },
    { cx: midX, cy: rect.y - outerOffset },
    { cx: midX, cy: rect.y + rect.h + outerOffset },
    { cx: rect.x + rect.w + outerOffset, cy: rect.y + rect.h - badgeR },
    { cx: rect.x - outerOffset, cy: rect.y + rect.h - badgeR },
  ];
}

function scoreBadgePosition(cand, candIdx, boxIdx, rects, placedBadges, metrics) {
  const { vw, vh, badgeR, edgeMargin, minBadgeDist, boxClearance } = metrics;
  const cx = clamp(Math.round(cand.cx), edgeMargin, vw - edgeMargin);
  const cy = clamp(Math.round(cand.cy), edgeMargin, vh - edgeMargin);
  const clampDist = Math.hypot(cx - cand.cx, cy - cand.cy);

  let penalty = candIdx * 2 + clampDist * 4;
  let badgeCollisions = 0;

  for (const prev of placedBadges) {
    const dist = Math.hypot(cx - prev.cx, cy - prev.cy);
    if (dist < minBadgeDist) {
      badgeCollisions++;
      penalty += 2000 + (minBadgeDist - dist) * 20;
    }
  }

  const minRectDist = badgeR + boxClearance;
  const minRectDistSq = minRectDist * minRectDist;
  for (let j = 0; j < rects.length; j++) {
    if (j === boxIdx) continue;
    const distSq = circleRectDistanceSq(cx, cy, rects[j]);
    if (distSq < minRectDistSq) {
      const penetration = minRectDist - Math.sqrt(distSq);
      penalty += 600 + penetration * 15;
    }
  }

  return { cx, cy, penalty, badgeCollisions };
}

/**
 * Computes smart per-side padded rectangles and collision-free 4-corner badge
 * coordinates for a screen's annotation boxes.
 */
export function computeAnnotationLayout(boxes = [], viewport = { width: 390, height: 844 }, options = {}) {
  if (!Array.isArray(boxes) || boxes.length === 0) return [];

  const scale = options.scale ?? 1;
  const badgeR = options.badgeR ?? Math.round(14 * scale);
  const edgeMargin = options.edgeMargin ?? Math.max(badgeR + Math.round(4 * scale), Math.round(18 * scale));
  const minBadgeDist = options.minBadgeDist ?? Math.round(badgeR * 2 + 4 * scale);
  const boxClearance = Math.round(2 * scale);

  const rects = computeSmartRects(boxes, viewport, scale, options);
  const metrics = {
    vw: viewport.width,
    vh: viewport.height,
    badgeR,
    edgeMargin,
    minBadgeDist,
    boxClearance,
  };

  const placedBadges = [];
  return rects.map((rect, idx) => {
    const candidates = buildBadgeCandidates(rect, scale, badgeR);
    let best = null;
    for (let cIdx = 0; cIdx < candidates.length; cIdx++) {
      const scored = scoreBadgePosition(candidates[cIdx], cIdx, idx, rects, placedBadges, metrics);
      if (!best || scored.penalty < best.penalty) {
        best = scored;
      }
    }

    // If extreme density still leaves a badge-to-badge collision, search nudged offsets around the best corner.
    if (best && best.badgeCollisions > 0) {
      const step = Math.round(badgeR * 1.15);
      const deltas = [
        [0, step], [0, -step], [step, 0], [-step, 0],
        [0, step * 2], [0, -step * 2], [step, step], [-step, step],
        [step, -step], [-step, -step],
      ];
      for (let dIdx = 0; dIdx < deltas.length; dIdx++) {
        const [dx, dy] = deltas[dIdx];
        const nudged = scoreBadgePosition(
          { cx: best.cx + dx, cy: best.cy + dy },
          candidates.length + dIdx,
          idx,
          rects,
          placedBadges,
          metrics
        );
        if (nudged.penalty < best.penalty) {
          best = nudged;
        }
      }
    }

    placedBadges.push({ cx: best.cx, cy: best.cy });
    return {
      step: idx + 1,
      label: boxes[idx].label,
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      pad: rect.pad,
      cx: best.cx,
      cy: best.cy,
      badgeR,
    };
  });
}
