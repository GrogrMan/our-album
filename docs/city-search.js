'use strict';

function createCitySearch(rows, regions, input, list, onChange) {
  function normalize(value) {
    return value.trim().toLowerCase().replace(/ё/g, 'е').replace(/ß/g, 'ss')
      .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u')
      .replace(/[\s./()–—-]+/g, ' ').trim();
  }
  const places = rows.map(([de, ru, region, lon, lat, ...aliases]) => {
    const ascii = de.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue');
    const keys = [de, ascii, ru, ...aliases].filter(Boolean).map(normalize);
    return { de, ru, region: regions[region], lon, lat, keys };
  });
  const duplicates = new Set();
  const names = new Set();
  for (const {de, ru} of places) {
    for (const name of [de, ru].filter(Boolean)) {
      if (names.has(name)) duplicates.add(name);
      names.add(name);
    }
  }

  function search(selection = null) {
    const query = normalize(input.value);
    const russian = /[а-я]/.test(query);
    const exact = [];
    const partial = [];
    if (!selection && query) {
      for (const place of places) {
        if (place.keys.includes(query)) exact.push(place);
        else if (place.keys.some(key => key.startsWith(query))) partial.push(place);
      }
    }
    function result(place) {
      const label = russian && place.ru ? place.ru : place.de;
      const showGerman = duplicates.has(label) && label !== place.de && !duplicates.has(place.de);
      const detail = showGerman ? place.de : place.region;
      const name = duplicates.has(label) ? label + ' (' + detail + ')' : label;
      return { ...place, name, label, showGerman };
    }
    if (exact.length === 1) selection = result(exact[0]);
    const choices = selection ? [] : exact.length ? exact : partial.slice(0, 8);
    list.replaceChildren();
    list.hidden = !choices.length;
    for (const place of choices) {
      const item = result(place);
      const button = document.createElement('button');
      const detail = document.createElement('span');
      button.textContent = item.showGerman ? item.name : item.label;
      detail.textContent = item.region;
      button.append(detail);
      button.onclick = () => {
        input.value = item.label;
        search(item);
        document.querySelector('#choose').focus({ preventScroll: true });
      };
      list.append(button);
    }
    input.setAttribute('aria-invalid', String(!!input.value.trim() && !selection && !choices.length));
    onChange(selection);
  }

  input.oninput = () => search();
  input.onkeydown = event => {
    if (event.isComposing || list.hidden) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      list.firstElementChild.focus();
    } else if (event.key === 'Enter' && list.childElementCount === 1) {
      event.preventDefault();
      list.firstElementChild.click();
    }
  };
  list.onkeydown = event => {
    if (!['ArrowDown','ArrowUp','Escape'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Escape') input.focus();
    if (event.key === 'ArrowDown') event.target.nextElementSibling?.focus();
    if (event.key === 'ArrowUp') (event.target.previousElementSibling || input).focus();
  };
  return search;
}
