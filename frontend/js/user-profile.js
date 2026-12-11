const EXTERNAL_API_URL = 'http://localhost:8000';
const COLLECTIONS_PAGE_SIZE = 10;

const profileStatus = document.querySelector('#profile-status');
const profileDetails = document.querySelector('#profile-details');
const profileUsername = document.querySelector('#profile-username');
const collectionsSection = document.querySelector('#profile-collections');
const collectionsStatus = document.querySelector('#collections-status');
const collectionsList = document.querySelector('#collections-list');
const collectionsPagination = document.querySelector('#collections-pagination');
const previousButton = document.querySelector('#collections-previous');
const nextButton = document.querySelector('#collections-next');
const pageLabel = document.querySelector('#collections-page');

const params = new URLSearchParams(window.location.search);
const userId = Number(params.get('user_id'));
let pages = [];
let currentPageIndex = 0;
let isLoading = false;

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) {
    return 'Unknown date';
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(date);
}

function createCollectionCard(record) {
  const collection = record.collection_info;
  if (!collection || !Number.isInteger(collection.collection_id)
      || collection.owner_id !== userId
      || typeof collection.name !== 'string') {
    throw new Error('The server returned invalid collection information.');
  }

  const card = document.createElement('li');
  card.className = 'collection-card';

  const link = document.createElement('a');
  link.className = 'collection-card-link';
  link.href = `./collection.html?id=${encodeURIComponent(collection.collection_id)}`;

  const title = document.createElement('h3');
  title.textContent = collection.name;
  link.append(title);

  const description = document.createElement('p');
  description.className = 'collection-description';
  description.textContent = collection.description || 'No description provided.';
  link.append(description);

  const itemCount = collection.n_unique_items ?? 0;
  const itemLabel = itemCount === 1 ? 'item' : 'items';
  const likeCount = collection.n_collection_likes ?? 0;
  const metadata = document.createElement('p');
  metadata.className = 'collection-metadata';
  metadata.textContent = `${itemCount} unique ${itemLabel} · ${likeCount} likes`;
  link.append(metadata);
  card.append(link);

  return card;
}

async function fetchUser() {
  const response = await fetch(new URL(`/users/${userId}`, EXTERNAL_API_URL));
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('This collector could not be found.');
    }
    throw new Error(`Could not load this collector (HTTP ${response.status}).`);
  }

  const payload = await response.json();
  const user = payload.detail;
  if (!user || user.user_id !== userId
      || typeof user.username !== 'string'
      || typeof user.user_created_at !== 'string'
      || Number.isNaN(new Date(user.user_created_at).valueOf())) {
    throw new Error('The server returned invalid collector information.');
  }

  return user;
}

async function fetchCollectionPage(cursor) {
  const url = new URL(`/collections/user/${userId}/all`, EXTERNAL_API_URL);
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
  if (records.length > COLLECTIONS_PAGE_SIZE) {
    throw new Error('The server returned an invalid collections page.');
  }
  if (records.length > 0) {
    const lastCollectionId = records[records.length - 1].collection_info?.collection_id;
    if (!Number.isInteger(lastCollectionId)
        || (cursor !== null && lastCollectionId <= cursor)) {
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
    collectionsStatus.textContent = 'This collector has not created any collections yet.';
    collectionsList.hidden = true;
    collectionsPagination.hidden = true;
    return;
  }

  collectionsList.replaceChildren(...page.records.map(createCollectionCard));
  collectionsList.hidden = false;
  collectionsStatus.textContent = statusOverride
    || `Page ${currentPageIndex + 1} · ${page.records.length} ${page.records.length === 1 ? 'collection' : 'collections'}`;
  pageLabel.textContent = `Page ${currentPageIndex + 1}`;
  collectionsPagination.hidden = false;
  previousButton.disabled = isLoading || currentPageIndex === 0;
  nextButton.disabled = isLoading
    || (currentPageIndex === pages.length - 1 && !page.hasNext);
}

async function loadFirstPage() {
  collectionsStatus.textContent = 'Loading collections…';
  try {
    pages.push(await fetchCollectionPage(null));
    renderPage();
  } catch (error) {
    collectionsStatus.textContent = error.message || 'Unable to load collections.';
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
    const lastCollection = currentPage.records[currentPage.records.length - 1];
    const cursor = lastCollection.collection_info.collection_id;
    const nextPage = await fetchCollectionPage(cursor);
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

async function loadProfile() {
  if (!Number.isSafeInteger(userId) || userId < 1) {
    profileStatus.textContent = 'This profile link is invalid. Find the collector again to open their profile.';
    return;
  }

  profileStatus.textContent = 'Loading profile…';
  try {
    const user = await fetchUser();
    profileUsername.textContent = user.username;
    document.querySelector('#profile-username-detail').textContent = user.username;
    document.querySelector('#profile-user-id').textContent = String(user.user_id);
    document.querySelector('#profile-created-at').textContent = formatDate(user.user_created_at);
    profileStatus.textContent = '';
    profileDetails.hidden = false;
    collectionsSection.hidden = false;
    await loadFirstPage();
  } catch (error) {
    profileStatus.textContent = error.message || 'Unable to load this collector.';
  }
}

previousButton.addEventListener('click', goToPreviousPage);
nextButton.addEventListener('click', goToNextPage);

loadProfile();
