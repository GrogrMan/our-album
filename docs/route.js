'use strict';

// Project the official city centres onto the same grid as assets/art/germany.svg.
function createRoute(panel, cities, text, duration, motion) {
  const svg = panel.querySelector('#map');
  const rails = svg.querySelector('#rails');
  const stations = svg.querySelector('#stations');
  const travelers = svg.querySelector('#travelers');
  const input = panel.querySelector('#custom');
  const matches = panel.querySelector('#cityMatches');
  const map = panel.querySelector('#route');
  const names = Object.fromEntries(cities.map(city => [city.station, city.name]));
  function project(lon, lat) {
    return [225 + 26 * (lon - 10.5), 142 - 32 * (lat - 51.2)];
  }
  const points = {};
  for (const [station, city] of Object.entries({ west: 'Bielefeld', central: 'Leipzig', east: 'Görlitz' })) {
    const [, , , lon, lat] = germanCities.find(([de]) => de === city);
    points[station] = project(lon, lat);
  }

  let frame;
  let active;
  function add(parent, tag, attributes) {
    const node = document.createElementNS(svg.namespaceURI, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    parent.append(node);
    return node;
  }

  return function render(city, place) {
    const custom = !!city?.custom;
    const key = custom ? (place && 'custom') : city?.station;
    const pending = custom && !place;
    const caption = panel.querySelector('#routeCaption');
    if (pending) {
      caption.textContent = !input.value.trim() ? text.cityHint :
        matches.hidden ? text.cityUnknown : text.cityPick;
    } else {
      caption.textContent = city ? city.routeCaption : text.routeHint;
    }
    panel.querySelector('#routePreview').hidden = !!key || (custom && !matches.hidden);
    const routeId = custom && place ? place.name : key;
    if (active === routeId) return;
    active = routeId;
    cancelAnimationFrame(frame);
    map.hidden = !key;
    rails.replaceChildren();
    stations.replaceChildren();
    travelers.replaceChildren();
    if (!key) return;

    const layout = custom
      ? { west: points.west, east: points.east, custom: project(place.lon, place.lat) }
      : points;
    const [x,y] = layout[key];
    const starts = ['west','east'].filter(id => {
      const [sx,sy] = points[id];
      return Math.hypot(sx-x, sy-y) > .01;
    });
    // Reserve room for the hearts and destination before placing the two departure names.
    const reserved = [{ x: x - 25, y: y - 31, width: 50, height: 39 }];
    if (custom) {
      const tx = Math.min(325, Math.max(125, x));
      const ty = y < 66 || (y > 140 && y < 246) ? y + 29 : y - 36;
      const label = add(stations, 'text', { id: 'customStation', x: tx, y: ty });
      label.textContent = place.label;
      if (label.getComputedTextLength() > 234) {
        label.setAttribute('textLength', 234);
        label.setAttribute('lengthAdjust', 'spacingAndGlyphs');
      }
      reserved.push(label.getBBox());
    }
    for (const [id, [cx,cy]] of Object.entries(layout)) {
      if (custom && id !== key && !starts.includes(id)) continue;
      add(stations, 'circle', { cx, cy, r: 5 });
      if (id === 'custom') continue;
      const tx = {west: 94, central: 255, east: 378}[id];
      const label = add(stations, 'text', { x: tx, y: cy + 30 });
      label.textContent = names[id];
      if (!custom) continue;
      for (const offset of [30, -16, 57, -45, 84, -72]) {
        label.setAttribute('y', cy + offset);
        const box = label.getBBox();
        if (reserved.every(r => box.x > r.x + r.width + 5 || box.x + box.width + 5 < r.x ||
          box.y > r.y + r.height + 5 || box.y + box.height + 5 < r.y)) break;
      }
    }
    const trains = starts.map(id => {
      const [sx,sy] = points[id];
      const bend = Math.min(64, Math.hypot(sx-x,sy-y) * .46);
      const d = `M${sx} ${sy} Q${(sx+x)/2} ${Math.max(14,(sy+y)/2-bend)} ${x} ${y}`;
      const path = add(rails, 'path', { d });
      const length = path.getTotalLength();
      const direction = path.getPointAtLength(0).x < x ? 1 : -1;
      const icon = add(travelers, 'use', { href: '#engine' });
      return { path, icon, direction, length };
    });
    const hearts = [-1, 1].map(() => add(travelers, 'use', {
      href: '#heart', width: 26, height: 26, x: -13, y: -13, class: 'meeting-heart'
    }));
    const start = performance.now();
    function draw(now) {
      const progress = motion.matches ? 1 : Math.max(0, Math.min(1, (now - start) / duration));
      const ride = Math.min(1, progress / .84);
      const join = Math.max(0, (progress - .78) / .22);
      for (const { path, icon, direction, length } of trains) {
        const pos = path.getPointAtLength(ride * length);
        const scale = Math.min(1, (1 - ride) * 8) * .85;
        icon.setAttribute('transform', `translate(${pos.x} ${pos.y}) scale(${direction * scale} ${scale})`);
      }
      hearts.forEach((heart, i) => {
        const side = i ? 1 : -1;
        const waiting = trains.length === 1 && side === trains[0].direction;
        const scale = waiting ? 1 : Math.min(1, join * 2);
        const dx = side * (9 + (waiting ? 0 : 20 * (1 - join)));
        heart.setAttribute('transform', `translate(${x + dx} ${y - 14}) rotate(${side * 14}) scale(${scale})`);
      });
      if (progress < 1) frame = requestAnimationFrame(draw);
    }
    draw(start);
  };
}
