const EXTERNAL_API_URL = 'http://localhost:8000';
const COLLECTIONS_PAGE_SIZE = 10;

const searchForm = document.querySelector('#collection-search-form');
const searchInput = document.querySelector('#collection-search');
const searchButton = document.querySelector('#collection-search-button');
const filtersButton = document.querySelector('#collection-filters-button');
const filtersPanel = document.querySelector('#collection-filters');
const usernameFilterEnabled = document.querySelector('#username-filter-enabled');
const usernameInput = document.querySelector('#collection-username');
const collectionsStatus = document.querySelector('#collections-status');
const collectionsList = document.querySelector('#collections-list');
const collectionsPagination = document.querySelector('#collections-pagination');
const previousButton = document.querySelector('#collections-previous');
const nextButton = document.querySelector('#collections-next');
const pageLabel = document.querySelector('#collections-page');

let pages = [];
let currentPageIndex = 0;
let currentSearch = '';
let currentUsername = '';
let isLoading = false;

function createCollectionCard(record) {
  const collection = record.collection_info;
  if (!collection || !Number.isInteger(collection.collection_id)
      || typeof collection.name !== 'string') {
    throw new Error('The server returned invalid collection information.');
  }

  const card = document.createElement('li');
  card.className = 'collection-card';

  const link = document.createElement('a');
  link.className = 'collection-card-link';
  link.href = `../pages/collection.html?id=${encodeURIComponent(collection.collection_id)}`;

  const title = document.createElement('h3');
  title.textContent = collection.name;
  link.append(title);

  const description = document.createElement('p');
  description.className = 'collection-description';
  description.textContent = collection.description || 'No description provided.';
  link.append(description);

  const itemCount = collection.n_unique_items ?? 0;
  const likeCount = collection.n_collection_likes ?? 0;
  const itemLabel = itemCount === 1 ? 'item' : 'items';
  const owner = record.owner_info?.username || 'Unknown member';
  const metadata = document.createElement('p');
  metadata.className = 'collection-metadata';
  metadata.textContent = `By ${owner} · ${itemCount} ${itemLabel} · ${likeCount} likes`;
  link.append(metadata);

  card.append(link);
  return card;
}

async function fetchCollectionPage(search, username, cursor) {
  const url = new URL('/collections/all', EXTERNAL_API_URL);
  url.searchParams.set('name', search);
  url.searchParams.set('username', username || '');
  if (cursor !== null) {
    url.searchParams.set('last_collection_id', String(cursor));
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load collections (HTTP ${response.status}).`);
  }

  const payload = await response.json();
  if (!Array.isArray(payload.detail)) {
    throw new Error('The server returned an invalid collections response.');
  }

  const records = payload.detail;
  if (records.some((record) => !record.collection_info
      || !Number.isInteger(record.collection_info.collection_id)
      || typeof record.collection_info.name !== 'string')) {
    throw new Error('The server returned invalid collection information.');
  }
  if (records.length > 0) {
    const nextCursor = records[records.length - 1].collection_info.collection_id;
    if (cursor !== null && nextCursor <= Number(cursor)) {
      throw new Error('The server returned an invalid collections page cursor.');
    }
  }

  return {
    records,
    hasNext: records.length === COLLECTIONS_PAGE_SIZE,
  };
}

function renderPage(statusOverride = null) {
  const page = pages[currentPageIndex];
  if (!page) {
    return;
  }

  if (page.records.length === 0) {
    collectionsStatus.textContent = currentSearch || currentUsername
      ? 'No collections match your filters.'
      : 'No collections are available.';
    collectionsList.hidden = true;
    collectionsPagination.hidden = true;
    return;
  }

  collectionsList.replaceChildren(...page.records.map(createCollectionCard));
  collectionsList.hidden = false;
  const label = page.records.length === 1 ? 'collection' : 'collections';
  collectionsStatus.textContent = statusOverride
    || `Page ${currentPageIndex + 1} · ${page.records.length} ${label}`;
  pageLabel.textContent = `Page ${currentPageIndex + 1}`;
  collectionsPagination.hidden = false;
  previousButton.disabled = isLoading || currentPageIndex === 0;
  nextButton.disabled = isLoading
    || (currentPageIndex === pages.length - 1 && !page.hasNext);
}

async function loadFirstPage(search, username) {
  if (isLoading) {
    return;
  }

  currentSearch = search;
  currentUsername = username;
  pages = [];
  currentPageIndex = 0;
  isLoading = true;
  collectionsList.hidden = true;
  collectionsPagination.hidden = true;
  collectionsStatus.textContent = 'Loading collections…';
  searchInput.disabled = true;
  searchButton.disabled = true;
  filtersButton.disabled = true;
  usernameFilterEnabled.disabled = true;
  usernameInput.disabled = true;

  try {
    pages.push(await fetchCollectionPage(currentSearch, currentUsername, null));
    renderPage();
  } catch (error) {
    collectionsStatus.textContent = error.message || 'Unable to load collections.';
  } finally {
    isLoading = false;
    searchInput.disabled = false;
    searchButton.disabled = false;
    filtersButton.disabled = false;
    usernameFilterEnabled.disabled = false;
    usernameInput.disabled = !usernameFilterEnabled.checked;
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
    const lastRecord = currentPage.records[currentPage.records.length - 1];
    const nextPage = await fetchCollectionPage(
      currentSearch,
      currentUsername,
      lastRecord.collection_info.collection_id,
    );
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
  loadFirstPage(
    searchInput.value.trim(),
    usernameFilterEnabled.checked ? usernameInput.value.trim() : '',
  );
});
filtersButton.addEventListener('click', () => {
  const isExpanded = filtersButton.getAttribute('aria-expanded') === 'true';
  filtersButton.setAttribute('aria-expanded', String(!isExpanded));
  filtersPanel.hidden = isExpanded;
});
usernameFilterEnabled.addEventListener('change', () => {
  usernameInput.disabled = !usernameFilterEnabled.checked || isLoading;
  if (!usernameFilterEnabled.checked) {
    usernameInput.value = '';
  }
});
previousButton.addEventListener('click', goToPreviousPage);
nextButton.addEventListener('click', goToNextPage);

loadFirstPage('', '');
