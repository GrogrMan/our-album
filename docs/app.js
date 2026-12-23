'use strict';

const { text, cities, calendar, story } = invitation;
const $ = selector => document.querySelector(selector);
const main = $('main');
const audio = $('audio');
const state = { city: null, date: null, greeting: null };
let copyAttempt = 0;

for (const el of document.querySelectorAll('[data-text]')) {
  el.textContent = text[el.dataset.text];
}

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

// The postcards are optional. Only the chosen greeting carries into the plan.
const scenes = [...document.querySelectorAll('.scene img')];
$('#storyTitle').textContent = story.title;
$('#previous').setAttribute('aria-label', story.previous);
$('#message span').textContent = story.next;
$('#hug').textContent = story.greetings.hug.label;
$('#waveHello').textContent = story.greetings.wave.label;
$('#draw span').textContent = story.draw;
$('#replay').textContent = story.replay;

function postcard(index, drawn = false) {
  const greeting = state.greeting;
  const captions = [story.journey, story.message, drawn ? story.drawn : greeting?.ending];
  $('#chapter').textContent = [story.train, story.station, story.cafe][index];
  $('#counter').textContent = `0${index + 1} / 03`;
  $('#narration').textContent = captions[index];
  scenes.forEach((image, i) => { image.hidden = i !== index; });
  $('#monogram').toggleAttribute('hidden', !drawn);
  $('#previous').hidden = index === 0;
  $('#message').hidden = index !== 0;
  $('#hug').hidden = $('#waveHello').hidden = index !== 1;
  $('#draw').hidden = index !== 2 || drawn;
  $('#replay').hidden = !drawn;
  if (!$('#invite').hidden) {
    const target = drawn ? '#replay' : ['#message', '#hug', '#draw'][index];
    $(target).focus({ preventScroll: true });
  }
}
$('#message').onclick = () => postcard(1);
$('#hug').onclick = () => { state.greeting = story.greetings.hug; postcard(2); };
$('#waveHello').onclick = () => { state.greeting = story.greetings.wave; postcard(2); };
$('#draw').onclick = () => postcard(2, true);
$('#previous').onclick = () => {
  const fromCafe = !!state.greeting;
  state.greeting = null;
  postcard(fromCafe ? 1 : 0);
};
$('#replay').onclick = () => { state.greeting = null; postcard(0); };
postcard(0);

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
  $('.mount').classList.toggle('compact', !full);
  for (const section of main.querySelectorAll('section')) section.hidden = section.id !== screen;
  $('#memories').hidden = $('figure').hidden = !final;
  if (screen === 'dates') refreshCalendar(expired);
  else updateTicket();
  if (final) {
    $('#plan').textContent = [state.greeting?.plan, state.city.plan].filter(Boolean).join(' ');
    $('#answer').textContent = text.reply(state.date && formatDate(state.date), cityName());
  }
  const heading = full ? $('h1') : $('#' + screen + ' h2');
  heading.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function openTicket() {
  if (document.startViewTransition && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
    document.startViewTransition(() => show('invite'));
  } else {
    show('invite');
  }
}
$('#sound').onclick = () => { play(); openTicket(); };
$('#silent').onclick = () => { audio.pause(); openTicket(); };
$('#yes').onclick = () => show('cities');
$('#discuss').onclick = () => show('talk');
$('#back').onclick = () => show('invite');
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
$('#changeCity').onclick = () => show('cities');
$('#changeDate').onclick = () => show('dates');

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
