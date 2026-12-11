const EXTERNAL_API_URL = 'http://localhost:8000';

async function loadCount(path, elementId, singular, plural, phrase) {
  const countElement = document.querySelector(`#${elementId}`);
  try {
    const response = await fetch(new URL(path, EXTERNAL_API_URL));
    if (!response.ok) {
      throw new Error(`Count request failed (HTTP ${response.status}).`);
    }

    const payload = await response.json();
    if (!Number.isInteger(payload.detail) || payload.detail < 0) {
      throw new Error('The server returned an invalid count.');
    }

    const formattedCount = new Intl.NumberFormat().format(payload.detail);
    const noun = payload.detail === 1 ? singular : plural;
    countElement.textContent = phrase
      ? `${formattedCount} ${noun} ${phrase}`
      : `${formattedCount} ${noun}`;
  } catch (error) {
    countElement.textContent = `Unable to load ${plural} count.`;
    console.error(`Unable to load ${plural} count.`, error);
  }
}

loadCount('/collections/all/count', 'collection-count', 'collection', 'collections', 'to explore');
loadCount('/items/all/count', 'item-count', 'jewelry item', 'jewelry items', 'in the archive');
loadCount('/users/all/count', 'user-count', 'collector', 'collectors');
