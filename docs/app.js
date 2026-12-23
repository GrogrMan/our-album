'use strict';

const { text, cities, calendar } = invitation;
const $ = selector => document.querySelector(selector);
const main = $('main');
const audio = $('audio');
const state = { city: null, date: null };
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

// Keep the same media element throughout, including on the last page.
audio.src = invitation.audio;
function playerState(playing) {
  $('#player span').textContent = playing ? text.pause : text.play;
  $('#player use').setAttribute('href', playing ? '#pause' : '#wave');
}
function audioError() {
  playerState(false);
  $('#failure').hidden = false;
}
function play() {
  $('#failure').hidden = true;
  if (audio.error) audio.load();
  audio.play().catch(error => {
    if (error.name !== 'AbortError') audioError();
  });
}
audio.addEventListener('error', audioError);
audio.addEventListener('play', () => playerState(true));
audio.addEventListener('pause', () => playerState(false));
audio.addEventListener('playing', () => { $('#failure').hidden = true; });
$('#retry').onclick = play;
$('#player').onclick = () => audio.paused ? play() : audio.pause();

function note(open) {
  $('#secret').hidden = !open;
  $('#read').setAttribute('aria-expanded', String(open));
  $(open ? '#close' : '#read').focus({ preventScroll: true });
  if (open) $('#secret').scrollIntoView({ block: 'nearest' });
}
$('#read').setAttribute('aria-label', text.read);
$('#read').onclick = () => note($('#secret').hidden);
$('#close').onclick = () => note(false);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#secret').hidden) note(false);
});

function cityName() {
  return state.city?.custom ? $('#custom').value.trim() : state.city?.name;
}

function ticketField(field, value) {
  field.textContent = value || text.empty;
  field.classList.toggle('empty', !value);
}

function updateTicket() {
  ticketField($('#destination'), cityName());
  ticketField($('#date'), state.date ? formatDate(state.date) :
    main.dataset.screen === 'final' ? text.noDate : '');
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
$('#custom').oninput = updateTicket;
$('#custom').onkeydown = event => {
  if (event.key === 'Enter' && !event.isComposing) $('#choose').click();
};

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
  if (!$('#secret').hidden) note(false);
  const final = screen === 'final';
  const full = screen === 'cover' || final;
  main.dataset.screen = screen;
  if (screen !== 'cover') $('#' + screen + ' .step-actions').prepend($('#back'));
  $('.mount').classList.toggle('compact', !full);
  for (const section of main.querySelectorAll('section')) section.hidden = section.id !== screen;
  $('#memories').hidden = $('figure').hidden = !final;
  if (screen === 'dates') refreshCalendar(expired);
  else updateTicket();
  if (final) {
    editing = null;
    $('#plan').textContent = state.city.plan;
    $('#answer').textContent = text.reply(state.date && formatDate(state.date), cityName());
  }
  const heading = full ? $('h1') : $('#' + screen + ' h2');
  heading.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function editTicket(screen) {
  editing = { screen, city: state.city, date: state.date, custom: $('#custom').value };
  show(screen);
}

function goBack() {
  const screen = main.dataset.screen;
  // Returning from an unfinished edit restores the last complete ticket.
  if (editing?.screen === screen) {
    state.city = editing.city;
    state.date = editing.date;
    $('#custom').value = editing.custom;
    $('#customField').hidden = !state.city.custom;
    $('.options input[value="' + cities.indexOf(state.city) + '"]').checked = true;
    editing = null;
    if (!expiredTicket()) show('final');
    return;
  }
  const previous = { invite: 'cover', talk: 'invite', cities: 'invite', dates: 'cities', final: 'dates' };
  show(previous[screen]);
}

function openTicket() {
  if (document.startViewTransition && !reducedMotion.matches) {
    document.startViewTransition(() => show('invite'));
  } else {
    show('invite');
  }
}
$('#sound').onclick = () => { play(); openTicket(); };
$('#silent').onclick = () => { audio.pause(); openTicket(); };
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
