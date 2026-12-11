const EXTERNAL_API_URL = 'http://localhost:8000';
const ITEMS_PAGE_SIZE = 10;

const searchForm = document.querySelector('#item-search-form');
const searchInput = document.querySelector('#item-search');
const searchButton = document.querySelector('#item-search-button');
const itemsStatus = document.querySelector('#items-status');
const itemsList = document.querySelector('#items-list');
const itemsPagination = document.querySelector('#items-pagination');
const previousButton = document.querySelector('#items-previous');
const nextButton = document.querySelector('#items-next');
const pageLabel = document.querySelector('#items-page');

let pages = [];
let currentPageIndex = 0;
let currentSearch = '';
let isLoading = false;

function formatDate(value) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.valueOf())) {
    return 'Unknown date';
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(date);
}

function createItemCard(item) {
  const card = document.createElement('li');
  card.className = 'collection-item-card';

  const title = document.createElement('h3');
  title.textContent = item.official_name;
  card.append(title);

  const image = document.createElement('img');
  image.className = 'collection-item-image';
  image.src = item.img_url;
  image.alt = item.official_name;
  image.loading = 'lazy';
  image.addEventListener('error', function () {
    this.src = '../images/placeholder.jpg';
  }, {once: true});
  card.append(image);

  const details = document.createElement('dl');
  details.className = 'item-details';
  const fields = [
    ['Released', formatDate(item.item_release_date)],
    ['Metal', item.metal_type],
    ['Jewelry type', item.jewelry_type],
  ];

  for (const [label, value] of fields) {
    const row = document.createElement('div');
    const term = document.createElement('dt');
    term.textContent = label;
    const description = document.createElement('dd');
    description.textContent = String(value ?? 'Not available');
    row.append(term, description);
    details.append(row);
  }

  card.append(details);

  const addButton = document.createElement('button');
  addButton.className = 'button button-secondary add-item-button';
  addButton.type = 'button';
  addButton.textContent = 'Add to a collection';
  addButton.addEventListener('click', () => {
    const query = new URLSearchParams({
      item_id: String(item.item_id),
      name: item.official_name,
    });
    window.location.assign(`../pages/add-item.html?${query}`);
  });
  card.append(addButton);

  return card;
}

async function fetchItemPage(search, cursor) {
  const url = new URL('/items/all', EXTERNAL_API_URL);
  url.searchParams.set('official_name', search);
  if (cursor !== null) {
    url.searchParams.set('last_item_id', String(cursor));
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load items (HTTP ${response.status}).`);
  }

  const payload = await response.json();
  if (!Array.isArray(payload.detail)) {
    throw new Error('The server returned an invalid items response.');
  }

  const records = payload.detail;
  if (records.some((item) => !Number.isInteger(item.item_id)
      || typeof item.official_name !== 'string')) {
    throw new Error('The server returned invalid item information.');
  }
  if (records.length > 0) {
    const nextCursor = records[records.length - 1].item_id;
    if (cursor !== null && nextCursor <= Number(cursor)) {
      throw new Error('The server returned an invalid items page cursor.');
    }
  }

  return {
    records,
    hasNext: records.length === ITEMS_PAGE_SIZE,
  };
}

function renderPage(statusOverride = null) {
  const page = pages[currentPageIndex];
  if (!page) {
    return;
  }

  if (page.records.length === 0) {
    itemsStatus.textContent = currentSearch
      ? 'No items match your search.'
      : 'No items are available.';
    itemsList.hidden = true;
    itemsPagination.hidden = true;
    return;
  }

  itemsList.replaceChildren(...page.records.map(createItemCard));
  itemsList.hidden = false;
  const itemLabel = page.records.length === 1 ? 'item' : 'items';
  itemsStatus.textContent = statusOverride
    || `Page ${currentPageIndex + 1} · ${page.records.length} ${itemLabel}`;
  pageLabel.textContent = `Page ${currentPageIndex + 1}`;
  itemsPagination.hidden = false;
  previousButton.disabled = isLoading || currentPageIndex === 0;
  nextButton.disabled = isLoading
    || (currentPageIndex === pages.length - 1 && !page.hasNext);
}

async function loadFirstPage(search) {
  if (isLoading) {
    return;
  }

  currentSearch = search;
  pages = [];
  currentPageIndex = 0;
  isLoading = true;
  itemsList.hidden = true;
  itemsPagination.hidden = true;
  itemsStatus.textContent = 'Loading items…';
  searchInput.disabled = true;
  searchButton.disabled = true;

  try {
    pages.push(await fetchItemPage(currentSearch, null));
    renderPage();
  } catch (error) {
    itemsStatus.textContent = error.message || 'Unable to load items.';
  } finally {
    isLoading = false;
    searchInput.disabled = false;
    searchButton.disabled = false;
    if (pages.length > 0) {
      renderPage();
    }
  }
}

async function goToNextPage() {
  if (isLoading) {
    return;
  }
  if (currentPageIndex < pages.length - 1) {
    currentPageIndex += 1;
    renderPage();
    return;
  }

  const currentPage = pages[currentPageIndex];
  if (!currentPage?.hasNext) {
    return;
  }

  isLoading = true;
  renderPage('Loading next page…');
  let errorMessage = null;
  try {
    const lastItem = currentPage.records[currentPage.records.length - 1];
    const nextPage = await fetchItemPage(currentSearch, lastItem.item_id);
    if (nextPage.records.length === 0) {
      currentPage.hasNext = false;
    } else {
      pages.push(nextPage);
      currentPageIndex += 1;
    }
  } catch (error) {
    errorMessage = error.message || 'Unable to load the next page.';
  } finally {
    isLoading = false;
    renderPage(errorMessage);
  }
}

function goToPreviousPage() {
  if (isLoading || currentPageIndex === 0) {
    return;
  }
  currentPageIndex -= 1;
  renderPage();
}

searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  loadFirstPage(searchInput.value.trim());
});
previousButton.addEventListener('click', goToPreviousPage);
nextButton.addEventListener('click', goToNextPage);

loadFirstPage('');
