const EXTERNAL_API_URL = 'http://localhost:8000';
const COLLECTIONS_PAGE_SIZE = 10;
const statusMessage = document.querySelector('#account-status');
const userDetails = document.querySelector('#user-details');
const logoutButton = document.querySelector('#logout-button');
const collectionsSection = document.querySelector('#collections-section');

function showLogin() {
  window.location.replace('./login.html?next=account.html');
}

async function loadUser() {
  try {
    const response = await fetch(`${EXTERNAL_API_URL}/users/me`, {
      credentials: 'include',
    });

    if (response.status === 401 || response.status === 403) {
      showLogin();
      return;
    }

    if (!response.ok) {
      throw new Error(`Could not load your account (HTTP ${response.status}).`);
    }

    const payload = await response.json();
    const user = payload.detail;
    if (!user) {
      throw new Error('Your account information was not returned by the server.');
    }

    document.querySelector('#username').textContent = user.username;
    document.querySelector('#user-id').textContent = user.user_id;
    document.querySelector('#created-at').textContent = new Intl.DateTimeFormat(
      undefined,
      { dateStyle: 'long' },
    ).format(new Date(user.user_created_at));

    statusMessage.textContent = '';
    userDetails.hidden = false;
    logoutButton.hidden = false;
    collectionsSection.hidden = false;
    loadCollections();
  } catch (error) {
    statusMessage.textContent = error.message || 'Unable to load your account.';
  }
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) {
    return 'Unknown date';
  }
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

function createCollectionCard(record, isLiked) {
  const collection = record.collection_info;
  if (!collection) {
    throw new Error('The server returned a collection without collection information.');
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

  const metadata = document.createElement('p');
  metadata.className = 'collection-metadata';
  if (isLiked) {
    const owner = record.owner_info?.username || 'Unknown member';
    const likedAt = record.like_info?.collection_liked_at;
    metadata.textContent = `By ${owner}${likedAt ? ` · Liked ${formatDate(likedAt)}` : ''}`;
  } else {
    const itemCount = collection.n_unique_items ?? 0;
    const likeCount = collection.n_collection_likes ?? 0;
    const itemLabel = itemCount === 1 ? 'item' : 'items';
    metadata.textContent = `${itemCount} unique ${itemLabel} · ${likeCount} likes`;
  }
  link.append(metadata);
  card.append(link);

  return card;
}

function createCollectionPaginator({
  path,
  cursorParameter,
  cursorForRecord,
  listId,
  statusId,
  paginationId,
  previousButtonId,
  nextButtonId,
  pageLabelId,
  isLiked,
}) {
  const list = document.querySelector(listId);
  const status = document.querySelector(statusId);
  const pagination = document.querySelector(paginationId);
  const previousButton = document.querySelector(previousButtonId);
  const nextButton = document.querySelector(nextButtonId);
  const pageLabel = document.querySelector(pageLabelId);
  const pages = [];
  let currentPageIndex = 0;
  let isLoading = false;

  async function fetchPage(cursor) {
    const url = new URL(path, EXTERNAL_API_URL);
    if (cursor !== null) {
      url.searchParams.set(cursorParameter, cursor);
    }

    const response = await fetch(url, { credentials: 'include' });
    if (response.status === 401 || response.status === 403) {
      showLogin();
      throw new Error('Your session has expired. Please sign in again.');
    }
    if (!response.ok) {
      throw new Error(`Could not load collections (HTTP ${response.status}).`);
    }

    const payload = await response.json();
    if (!Array.isArray(payload.detail)) {
      throw new Error('The server returned an invalid collections response.');
    }

    const records = payload.detail;
    if (records.length > 0) {
      const nextCursor = cursorForRecord(records[records.length - 1]);
      if (!Number.isInteger(nextCursor) || (cursor !== null && nextCursor <= Number(cursor))) {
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
      status.textContent = isLiked
        ? 'You haven\'t liked any collections yet.'
        : 'You haven\'t created any collections yet.';
      list.hidden = true;
      pagination.hidden = true;
      return;
    }

    list.replaceChildren(...page.records.map((record) => createCollectionCard(record, isLiked)));
    list.hidden = false;
    const singularLabel = isLiked ? 'liked collection' : 'collection';
    const label = page.records.length === 1 ? singularLabel : `${singularLabel}s`;
    status.textContent = statusOverride
      || `Page ${currentPageIndex + 1} · ${page.records.length} ${label}`;
    pageLabel.textContent = `Page ${currentPageIndex + 1}`;
    pagination.hidden = false;
    previousButton.disabled = isLoading || currentPageIndex === 0;
    nextButton.disabled = isLoading
      || (currentPageIndex === pages.length - 1 && !page.hasNext);
  }

  async function loadFirstPage() {
    status.textContent = isLiked ? 'Loading liked collections…' : 'Loading your collections…';
    try {
      pages.push(await fetchPage(null));
      renderPage();
    } catch (error) {
      status.textContent = error.message || 'Unable to load collections.';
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
      const cursor = String(cursorForRecord(lastRecord));
      const nextPage = await fetchPage(cursor);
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

  previousButton.addEventListener('click', goToPreviousPage);
  nextButton.addEventListener('click', goToNextPage);
  loadFirstPage();
}

function loadCollections() {
  createCollectionPaginator({
    path: '/collections/me/all',
    cursorParameter: 'last_collection_id',
    cursorForRecord: (record) => record.collection_info?.collection_id,
    listId: '#owned-list',
    statusId: '#owned-status',
    paginationId: '#owned-pagination',
    previousButtonId: '#owned-previous',
    nextButtonId: '#owned-next',
    pageLabelId: '#owned-page',
    isLiked: false,
  });
  createCollectionPaginator({
    path: '/collections/likes/me/all',
    cursorParameter: 'last_collection_like_id',
    cursorForRecord: (record) => record.like_info?.collection_like_id,
    listId: '#liked-list',
    statusId: '#liked-status',
    paginationId: '#liked-pagination',
    previousButtonId: '#liked-previous',
    nextButtonId: '#liked-next',
    pageLabelId: '#liked-page',
    isLiked: true,
  });
}

logoutButton.addEventListener('click', async () => {
  logoutButton.disabled = true;
  try {
    const response = await fetch(`${EXTERNAL_API_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });

    if (!response.ok) {
      throw new Error(`Could not sign out (HTTP ${response.status}).`);
    }

    showLogin();
  } catch (error) {
    statusMessage.textContent = error.message || 'Unable to sign out.';
    logoutButton.disabled = false;
  }
});

loadUser();
