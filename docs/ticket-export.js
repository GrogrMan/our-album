'use strict';

// Measure the four fields first so even an unbroken city name fits the paper.
function wrapField(context, value, width) {
  const lines = [];
  let line = '';
  for (const word of value.split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (context.measureText(next).width <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const character of word) {
      if (context.measureText(line + character).width > width) {
        lines.push(line);
        line = '';
      }
      line += character;
    }
  }
  return [...lines, line];
}

async function drawTicket(text, ticket) {
  const train = new Image(800, 434);
  train.src = './assets/art/railway.svg';
  await Promise.all([document.fonts.ready, train.decode()]);

  const canvas = document.createElement('canvas');
  canvas.width = 2000;
  const ctx = canvas.getContext('2d');
  const font = getComputedStyle(document.body).fontFamily;
  const ink = '#782e39';
  const edge = '#b37259';
  ctx.font = '39px ' + font;
  const fields = [
    [80, 350, text.passengers, text.names],
    [486, 323, text.destination, ticket.city],
    [865, 425, text.date, ticket.date],
    [1346, 300, text.cost, text.price]
  ].map(([x, width, title, value]) => ({ x, title, lines: wrapField(ctx, value, width) }));
  const rows = Math.max(...fields.map(field => field.lines.length));
  const height = canvas.height = 620 + 54 * rows;
  const paper = ctx.createLinearGradient(0, 0, 1550, height);
  paper.addColorStop(0, '#f5ddbb');
  paper.addColorStop(.46, '#fff3da');
  paper.addColorStop(1, '#f6dfc0');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 2000, height);
  ctx.fillStyle = '#f2d1af';
  ctx.fillRect(1700, 0, 300, height);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 30, 1936, height - 60);
  ctx.setLineDash([9, 8]);
  ctx.strokeRect(42, 40, 1916, height - 80);
  ctx.setLineDash([14, 11]);
  ctx.beginPath();
  ctx.moveTo(1700, 0);
  ctx.lineTo(1700, height);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(32, 490);
  ctx.lineTo(1700, 490);
  for (const {x} of fields.slice(1)) {
    ctx.moveTo(x - 28, 520);
    ctx.lineTo(x - 28, height - 65);
  }
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.font = 'bold 29px ' + font;
  ctx.fillText(text.type.toUpperCase(), 84, 132);
  ctx.fillRect(84, 155, 116, 3);
  const title = text.ticket.split(' ');
  ctx.font = '600 87px ' + font;
  ctx.fillText(title.slice(0, 2).join(' '), 78, 279, 760);
  ctx.fillText(title.slice(2).join(' '), 78, 389, 760);
  ctx.drawImage(train, 863, 52, 800, 433);
  for (const {x, title, lines} of fields) {
    ctx.fillStyle = ink;
    ctx.font = 'bold 24px ' + font;
    ctx.fillText(title.toUpperCase(), x, 552);
    ctx.font = '39px ' + font;
    ctx.fillStyle = '#40291f';
    lines.forEach((line, i) => ctx.fillText(line, x, 610 + 54 * i));
  }

  // Tear-off stub with the same heart stamp as the screen ticket.
  ctx.fillStyle = ctx.strokeStyle = ink;
  ctx.save();
  ctx.translate(1850, 178);
  ctx.rotate(-.16);
  ctx.lineWidth = 4;
  for (let i = 0; i < 16; i++) {
    ctx.rotate(Math.PI / 8);
    ctx.beginPath();
    ctx.moveTo(0, 78);
    ctx.lineTo(0, i % 2 ? 103 : 91);
    ctx.stroke();
  }
  ctx.scale(5.5, 5.5);
  ctx.translate(-12, -12);
  ctx.fill(new Path2D(document.querySelector('#heart path').getAttribute('d')));
  ctx.restore();
  const bars = [5, 9, 3, 5, 2, 11, 6, 4, 8, 3, 7];
  for (let y = 321, i = 0; y < height - 157; i++) {
    const size = bars[i % bars.length];
    ctx.fillRect(1768, y, 164, size);
    y += size + (i % 3 ? 5 : 10);
  }
  ctx.textAlign = 'center';
  ctx.font = '32px ' + font;
  ctx.fillText(text.serial, 1850, height - 90, 200);
  ctx.globalCompositeOperation = 'destination-out';
  function notch(x, y, radius) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
  }
  for (const y of [0, height]) notch(1700, y, 23);
  for (let y = 12; y < height; y += 26) {
    notch(0, y, 8);
    notch(2000, y, 8);
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG')), 'image/png');
  });
}

function setupTicketExport($, text, ticketData, expiredTicket) {
  const save = $('#saveTicket');
  const label = save.querySelector('span');
  const preview = $('#ticketPreview');
  const image = $('#ticketImage');
  const show = $('#showImage');
  const status = $('#saveStatus');
  let url;
  let generation = 0;

  function reset() {
    generation++;
    if (preview.open) preview.close();
    image.removeAttribute('src');
    if (url) URL.revokeObjectURL(url);
    url = null;
    show.hidden = true;
    save.disabled = false;
    label.textContent = text.saveTicket;
    status.textContent = '';
  }
  function openPreview() {
    if (!url || expiredTicket()) return;
    image.src = url;
    preview.showModal();
  }
  show.onclick = openPreview;
  $('#closeImage').onclick = () => preview.close();
  preview.onclose = () => {
    if (!image.hasAttribute('src')) return;
    reset();
    save.focus({ preventScroll: true });
  };
  save.onclick = async () => {
    if (expiredTicket()) return;
    reset();
    const id = generation;
    const ticket = ticketData();
    save.disabled = true;
    label.textContent = text.saving;
    try {
      const blob = await drawTicket(text, ticket);
      if (generation !== id || expiredTicket()) return;
      url = URL.createObjectURL(blob);
      show.hidden = false;
      const link = document.createElement('a');
      // iOS may expose download but open the file in another viewer instead.
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (!('download' in link) || ios) {
        openPreview();
      } else {
        link.href = url;
        link.download = 'our-ticket' + (ticket.iso ? '-' + ticket.iso : '') + '.png';
        document.body.append(link);
        try { link.click(); } catch { openPreview(); } finally { link.remove(); }
      }
    } catch {
      if (generation === id) status.textContent = text.saveError;
    } finally {
      if (generation === id) {
        save.disabled = false;
        label.textContent = text.saveTicket;
        if (!preview.open && document.activeElement === document.body) save.focus({ preventScroll: true });
      }
    }
  };
  return reset;
}
