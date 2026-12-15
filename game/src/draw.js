// Canvas painter for the primitive list frame.js builds. Text is stretched
// to the same advance width the offline screenshot rasterizer uses, so the
// browser frame and the screenshots lay out identically.
import { textWidth } from './frame.js';

function roundedPath(ctx, p) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(p.x, p.y, p.w, p.h, p.r);
  else ctx.rect(p.x, p.y, p.w, p.h);
}

export function paintPrims(ctx, prims) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const p of prims) {
    ctx.globalAlpha = p.a === undefined ? 1 : Math.max(0, Math.min(1, p.a));
    if (p.t === 'rect') {
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x, p.y, p.w, p.h);
    } else if (p.t === 'rrect') {
      ctx.fillStyle = p.c;
      roundedPath(ctx, p);
      ctx.fill();
    } else if (p.t === 'rrectStroke') {
      ctx.strokeStyle = p.c;
      ctx.lineWidth = p.w2;
      roundedPath(ctx, p);
      ctx.stroke();
    } else if (p.t === 'grad') {
      const grad = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
      grad.addColorStop(0, p.c1);
      grad.addColorStop(1, p.c2);
      ctx.fillStyle = grad;
      ctx.fillRect(p.x, p.y, p.w, p.h);
    } else if (p.t === 'circ') {
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.t === 'ellipse') {
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.t === 'poly') {
      ctx.fillStyle = p.c;
      ctx.beginPath();
      p.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.fill();
    } else if (p.t === 'line') {
      ctx.strokeStyle = p.c;
      ctx.lineWidth = p.w;
      ctx.beginPath();
      ctx.moveTo(p.x1, p.y1);
      ctx.lineTo(p.x2, p.y2);
      ctx.stroke();
    } else if (p.t === 'ring') {
      ctx.strokeStyle = p.c;
      ctx.lineWidth = p.w;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.t === 'text') {
      const target = textWidth(p.s, p.size);
      let startX = p.x;
      if (p.align === 'center') startX = p.x - target / 2;
      if (p.align === 'right') startX = p.x - target;
      ctx.fillStyle = p.c;
      ctx.font = '700 ' + p.size + 'px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const natural = ctx.measureText(p.s).width || target;
      ctx.save();
      ctx.translate(startX, p.y);
      ctx.scale(target / natural, 1);
      ctx.fillText(p.s, 0, 0);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}
