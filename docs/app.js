'use strict';

const { text, cities, calendar } = invitation;
const $ = selector => document.querySelector(selector);
const main = $('main');
const state = { city: null, date: null, place: null };
let editing = null;
let copyAttempt = 0;

for (const el of document.querySelectorAll('[data-text]')) {
  el.textContent = text[el.dataset.text];
}

if (invitation.telegramUsername) {
  $('#write').href = 'https://t.me/' + invitation.telegramUsername;
  $('#write').hidden = false;
}

// Measure before the click handler hides the current screen.
const tapHeart = $('#tapHeart');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
document.addEventListener('click', event => {
  const control = event.target.closest('button:enabled, #write, .options input');
  if (!control || reducedMotion.matches || !tapHeart.animate) return;
  const box = control.getBoundingClientRect();
  const x = event.detail ? event.clientX : box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const direction = y < 85 ? 1 : -1;
  tapHeart.style.left = Math.max(0, Math.min(x - 26, innerWidth - 52)) + 'px';
  tapHeart.style.top = (y - 22) + 'px';
  tapHeart.getAnimations().forEach(animation => animation.cancel());
  tapHeart.animate([
    { opacity: 0, transform: 'scale(.35) rotate(-12deg)' },
    { opacity: 1, transform: `translateY(${direction * 36}px) scale(1.1) rotate(8deg)`, offset: .45 },
    { opacity: 0, transform: `translateY(${direction * 66}px) scale(.8) rotate(-6deg)` }
  ], { duration: 400, easing: 'ease-out' });
}, true);

const media = setupMedia(invitation, $);
const renderRoute = createRoute($('.atlas'), cities, text, invitation.routeDuration, reducedMotion);

function addParagraphs(container, paragraphs) {
  for (const paragraph of paragraphs) {
    const p = document.createElement('p');
    p.textContent = paragraph;
    container.append(p);
  }
}
addParagraphs($('#letterSheet'), invitation.letter);
addParagraphs($('#photoBack'), invitation.photoNotes);

function setLetter(open, animate = false) {
  const post = $('.post');
  post.classList.toggle('opened', open);
  post.classList.toggle('opening', animate && !reducedMotion.matches);
  $('#envelope').disabled = open;
  $('#letterSheet').hidden = !open;
  $('#ask').hidden = !open;
  $('#letter h2').classList.toggle('sr-only', !open);
}
$('#envelope').onclick = () => {
  setLetter(true, true);
  $('#letter h2').focus({ preventScroll: true });
  $('.post').scrollIntoView({ block: 'nearest' });
};
$('#ask').onclick = () => show('invite');

function flipPhoto(back) {
  $('figure').classList.toggle('flipped', back);
  $('#photoFront').setAttribute('aria-hidden', String(back));
  $('#photoBack').setAttribute('aria-hidden', String(!back));
  $('#flipPhoto').setAttribute('aria-label', back ? text.returnPhoto : text.readPhoto);
  $('#flipPhoto').setAttribute('aria-describedby', back ? 'photoBack' : 'photoFront');
}
$('#flipPhoto').onclick = () => flipPhoto(!$('figure').classList.contains('flipped'));
flipPhoto(false);

let notes = [];
let lastNote;
function nextNote() {
  if (!notes.length) {
    const groups = [...invitation.bunnyNotes];
    for (let i = groups.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [groups[i], groups[j]] = [groups[j], groups[i]];
    }
    if (groups[0][0] === lastNote) groups.push(groups.shift());
    notes = groups.flat();
  }
  lastNote = notes.shift();
  $('#bunnyText').textContent = lastNote;
}
const secrets = [
  { trigger: $('#read'), panel: $('#secret'), focus: $('#close'), label: text.read },
  { trigger: $('#bunny'), panel: $('#bunnyNote'), focus: $('#another'), label: text.bunny }
];
function closeNotes(restoreFocus = false) {
  for (const {trigger, panel} of secrets) {
    if (panel.hidden) continue;
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }
}
for (const { trigger, panel, focus, label } of secrets) {
  trigger.setAttribute('aria-label', label);
  trigger.onclick = () => {
    const open = panel.hidden;
    closeNotes(!open);
    if (!open) return;
    if (trigger === $('#bunny')) nextNote();
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    focus.focus({ preventScroll: true });
    panel.scrollIntoView({ block: 'nearest' });
  };
}
$('#another').onclick = nextNote;
$('#close').onclick = $('#closeBunny').onclick = () => closeNotes(true);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#ticketPreview').open) closeNotes(true);
});

function cityName() {
  return state.city?.custom ? state.place?.name : state.city?.name;
}

function ticketField(field, value) {
  field.textContent = value || text.empty;
  field.classList.toggle('empty', !value);
}

function ticketData() {
  return {
    city: cityName() || '',
    iso: state.date,
    date: state.date ? formatDate(state.date) : main.dataset.screen === 'final' ? text.noDate : ''
  };
}

function updateTicket() {
  const ticket = ticketData();
  ticketField($('#destination'), ticket.city);
  ticketField($('#date'), ticket.date);
  if (main.dataset.screen === 'cities') renderRoute(state.city, state.place);
  $('#choose').disabled = !cityName();
  $('#status').textContent = '';
  copyAttempt++;
}

for (const [index, city] of cities.entries()) {
  const option = document.createElement('label');
  const radio = document.createElement('input');
  radio.type = 'radio';
  radio.autocomplete = 'off';
  radio.name = 'city';
  radio.value = String(index);
  const title = document.createElement('strong');
  const caption = document.createElement('span');
  title.textContent = city.name;
  caption.textContent = city.caption;
  option.append(radio, title, caption);
  $('.options').append(option);
  radio.onchange = () => {
    state.city = city;
    $('#customField').hidden = !city.custom;
    updateTicket();
  };
}
const custom = $('#custom');
custom.placeholder = text.cityExample;
const searchCity = createCitySearch(germanCities, invitation.regions, custom, $('#cityMatches'), place => {
  state.place = place;
  updateTicket();
});
custom.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.isComposing && !event.defaultPrevented) $('#choose').click();
});

// Compare ISO calendar days. UTC is used only to lay out and label the fixed month.
const berlin = new Intl.DateTimeFormat('sv-SE', {
  timeZone: calendar.timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
});
const today = () => berlin.format(new Date());
const asUTC = iso => new Date(iso + 'T00:00:00Z');
const ru = options => new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', ...options });
const dayLabel = ru({ day: 'numeric', month: 'long' });
const formatDate = iso => text.fullDate(dayLabel.format(asUTC(iso)), iso.slice(0, 4));
const start = asUTC(calendar.month + '-01');
const count = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
const days = Array.from({ length: count }, (_, i) =>
  calendar.month + '-' + String(i + 1).padStart(2, '0'));
const available = (iso, now) => days.includes(iso) && iso >= now && !calendar.excluded.includes(iso);

const monthName = ru({ month: 'long' }).format(start);
$('#month').textContent = monthName[0].toUpperCase() + monthName.slice(1) + ' ' + start.getUTCFullYear();
for (const weekday of calendar.weekdays) {
  const label = document.createElement('span');
  label.textContent = weekday;
  $('#days').append(label);
}
const dayButtons = days.map((iso, i) => {
  const button = document.createElement('button');
  button.textContent = String(i + 1);
  if (!i) button.style.gridColumnStart = (start.getUTCDay() + 6) % 7 + 1;
  button.onclick = () => {
    if (!available(iso, today())) return refreshCalendar(true);
    state.date = iso;
    refreshCalendar();
  };
  $('#days').append(button);
  return button;
});

function refreshCalendar(expired = false) {
  const now = today();
  if (state.date && !available(state.date, now)) {
    state.date = null;
    expired = true;
  }
  const hasDays = days.some(iso => available(iso, now));
  dayButtons.forEach((button, i) => {
    const iso = days[i];
    button.disabled = !available(iso, now);
    button.setAttribute('aria-pressed', String(iso === state.date));
    button.setAttribute('aria-label', dayLabel.format(asUTC(iso)) +
      (button.disabled ? ', ' + text.unavailable : ''));
  });
  $('#warning').textContent = expired && hasDays ? text.expired : '';
  $('#finish').disabled = hasDays && !state.date;
  $('#finish').textContent = hasDays ? text.finish : text.together;
  updateTicket();
}

function show(screen, expired = false) {
  closeNotes();
  if (main.dataset.screen === 'cities') renderRoute(null);
  if (main.dataset.screen === 'final') {
    media.leaveFinal();
    resetExport();
  }
  if (screen === 'letter') setLetter(main.dataset.screen === 'invite');
  const final = screen === 'final';
  const full = screen === 'cover' || final;
  main.dataset.screen = screen;
  if (screen !== 'cover') $('#' + screen + ' .step-actions').prepend($('#back'));
  $('.mount').classList.toggle('compact', !full);
  for (const section of main.querySelectorAll('section')) section.hidden = section.id !== screen;
  $('#memories').hidden = $('#souvenir').hidden = !final;
  if (screen === 'dates') refreshCalendar(expired);
  else updateTicket();
  if (final) {
    editing = null;
    flipPhoto(false);
    $('#plan').textContent = state.city.plan;
    $('#answer').textContent = text.reply(state.date && formatDate(state.date), cityName());
    renderDelivery();
  }
  const heading = full ? $('h1') : $('#' + screen + ' h2');
  heading.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function editTicket(screen) {
  editing = { screen, city: state.city, date: state.date, custom: custom.value, place: state.place };
  show(screen);
}

function goBack() {
  const screen = main.dataset.screen;
  // Returning from an unfinished edit restores the last complete ticket.
  if (editing?.screen === screen) {
    state.city = editing.city;
    state.date = editing.date;
    custom.value = editing.custom;
    searchCity(editing.place);
    $('#customField').hidden = !state.city.custom;
    $('.options input[value="' + cities.indexOf(state.city) + '"]').checked = true;
    editing = null;
    if (!expiredTicket()) show('final');
    return;
  }
  const previous = { letter: 'cover', invite: 'letter', talk: 'invite', cities: 'invite', dates: 'cities', final: 'dates' };
  show(previous[screen]);
}

function openTicket() {
  if (document.startViewTransition && !reducedMotion.matches) {
    document.startViewTransition(() => show('letter'));
  } else {
    show('letter');
  }
}
$('#start').onclick = () => {
  media.play();
  $('#player').hidden = false;
  openTicket();
};
$('#yes').onclick = () => show('cities');
$('#discuss').onclick = () => show('talk');
$('#back').onclick = goBack;
$('#choose').onclick = () => {
  if (cityName()) show('dates');
};
$('#finish').onclick = () => {
  const now = today();
  if (state.date ? !available(state.date, now) : days.some(iso => available(iso, now))) {
    return refreshCalendar(true);
  }
  show('final');
};
$('#changeCity').onclick = () => editTicket('cities');
$('#changeDate').onclick = () => editTicket('dates');

function expiredTicket() {
  if (state.date && !available(state.date, today())) {
    show('dates', true);
    return true;
  }
  return false;
}
// A retry uses the same receipt ID. Editing the ticket creates a new reply.
const deliveries = new Map();
const send = $('#sendAnswer');
const deliveryKey = () => JSON.stringify([cityName(), state.date]);
function renderDelivery() {
  const delivery = deliveries.get(deliveryKey());
  const sent = delivery?.status === 'sent';
  const sending = delivery?.status === 'sending';
  send.disabled = sent || sending;
  send.classList.toggle('sent', sent);
  send.querySelector('span').textContent = sent ? text.sent : sending ? text.sending :
    delivery?.error ? text.sendRetry : text.send;
  $('#sendHint').hidden = sent;
  $('#sendStatus').textContent = sent ? text.delivered : delivery?.error || '';
  $('#copyAnswer').hidden = !delivery?.error;
}

send.onclick = async () => {
  if (send.disabled || main.dataset.screen !== 'final' || expiredTicket()) return;
  const key = deliveryKey();
  const delivery = deliveries.get(key) || { id: crypto.randomUUID() };
  deliveries.set(key, delivery);
  delivery.status = 'sending';
  delivery.error = '';
  copyAttempt++;
  $('#status').textContent = '';
  renderDelivery();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(invitation.replyEndpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
      signal: controller.signal,
      body: JSON.stringify({ id: delivery.id, city: cityName(), date: state.date })
    });
    if (response.status === 429) delivery.error = text.slowDown;
    if (!response.ok || (await response.json()).ok !== true) throw new Error('Unconfirmed reply');
    delivery.status = 'sent';
  } catch {
    delivery.status = 'failed';
    delivery.error ||= text.sendFailure;
  } finally {
    clearTimeout(timer);
    if (main.dataset.screen === 'final' && deliveryKey() === key) {
      renderDelivery();
      $('#sendStatus').scrollIntoView({ block: 'nearest' });
    }
  }
};

$('#copyAnswer').onclick = async () => {
  if (expiredTicket()) return;
  const attempt = ++copyAttempt;
  try {
    await navigator.clipboard.writeText($('#answer').textContent);
    if (attempt !== copyAttempt) return;
    $('#status').textContent = text.copied;
  } catch {
    if (attempt !== copyAttempt) return;
    $('#status').textContent = text.manual;
    $('#answer').focus();
    window.getSelection().selectAllChildren($('#answer'));
  }
  $('#status').scrollIntoView({ block: 'nearest' });
};

const resetExport = setupTicketExport($, text, ticketData, expiredTicket);

let lastDay = today();
function checkDay() {
  const now = today();
  if (lastDay === now) return;
  lastDay = now;
  if (main.dataset.screen === 'dates') refreshCalendar();
  else if (main.dataset.screen === 'final') expiredTicket();
}
document.addEventListener('visibilitychange', checkDay);
setInterval(checkDay, 30000);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
updateTicket();
