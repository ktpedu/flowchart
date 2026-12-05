/**
 * Live Turtle Graphics SVG Renderer
 * Renders real-time Turtle strokes, coordinate axes, and directional turtle cursor.
 */

export class TurtleRenderer {
  constructor(svgElement) {
    this.svg = svgElement;
    this.lastState = { x: 0, y: 0, angle: -90, penDown: true, color: '#2563eb', segments: [] };
  }

  render(state) {
    if (!this.svg) return;
    this.lastState = state || this.lastState;
    const { x, y, angle, penDown, segments } = this.lastState;

    // Auto-compute bounding box so drawing always fits cleanly inside viewport
    let minX = -160, maxX = 160, minY = -160, maxY = 160;
    const consider = (px, py) => {
      if (px - 36 < minX) minX = px - 36;
      if (px + 36 > maxX) maxX = px + 36;
      if (py - 36 < minY) minY = py - 36;
      if (py + 36 > maxY) maxY = py + 36;
    };
    consider(x, y);
    for (const seg of segments) {
      consider(seg.x1, seg.y1);
      consider(seg.x2, seg.y2);
    }
    // Keep square aspect ratio
    const w = maxX - minX;
    const h = maxY - minY;
    const size = Math.max(w, h, 320);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const vx = cx - size / 2;
    const vy = cy - size / 2;

    this.svg.setAttribute('viewBox', `${vx} ${vy} ${size} ${size}`);

    // Subtle origin axes
    let html = `
      <line x1="${vx}" y1="0" x2="${vx + size}" y2="0" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="4,4" />
      <line x1="0" y1="${vy}" x2="0" y2="${vy + size}" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="4,4" />
      <circle cx="0" cy="0" r="3" fill="#94a3b8" />
    `;

    // Drawn segments
    for (const seg of segments) {
      html += `<line x1="${seg.x1.toFixed(2)}" y1="${seg.y1.toFixed(2)}" x2="${seg.x2.toFixed(2)}" y2="${seg.y2.toFixed(2)}" stroke="${seg.color || '#2563eb'}" stroke-width="2.4" stroke-linecap="round" />`;
    }

    // Directional Turtle cursor (rotated by angle degrees; 0 = right, -90 = up)
    const cursorFill = penDown ? '#10b981' : '#f59e0b';
    const cursorStroke = penDown ? '#047857' : '#b45309';
    html += `
      <g transform="translate(${x.toFixed(2)}, ${y.toFixed(2)}) rotate(${angle.toFixed(2)})">
        <polygon points="11,0 -7,-7 -3,0 -7,7" fill="${cursorFill}" stroke="${cursorStroke}" stroke-width="1.6" stroke-linejoin="round" />
      </g>
    `;

    this.svg.innerHTML = html;
  }
}
