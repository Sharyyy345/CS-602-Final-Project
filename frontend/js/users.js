const EXTERNAL_API_URL = 'http://localhost:8000';
const USERS_PAGE_SIZE = 10;

const searchForm = document.querySelector('#user-search-form');
const searchInput = document.querySelector('#user-search');
const searchButton = document.querySelector('#user-search-button');
const usersStatus = document.querySelector('#users-status');
const usersList = document.querySelector('#users-list');
const usersPagination = document.querySelector('#users-pagination');
const previousButton = document.querySelector('#users-previous');
const nextButton = document.querySelector('#users-next');
const pageLabel = document.querySelector('#users-page');

let pages = [];
let currentPageIndex = 0;
let currentSearch = '';
let isLoading = false;

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) {
    return 'Unknown date';
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(date);
}

function createUserCard(user) {
  const card = document.createElement('li');
  card.className = 'user-card';

  const link = document.createElement('a');
  link.className = 'user-card-link';
  const profileUrl = new URL('./user-profile.html', window.location.href);
  profileUrl.searchParams.set('user_id', String(user.user_id));
  link.href = profileUrl;

  const username = document.createElement('h2');
  username.textContent = user.username;
  link.append(username);

  const joined = document.createElement('p');
  joined.textContent = `Member since ${formatDate(user.user_created_at)}`;
  link.append(joined);
  card.append(link);

  return card;
}

async function fetchUserPage(search, cursor) {
  const url = new URL('/users/all', EXTERNAL_API_URL);
  url.searchParams.set('username', search);
  if (cursor !== null) {
    url.searchParams.set('last_user_id', String(cursor));
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load collectors (HTTP ${response.status}).`);
  }

  const payload = await response.json();
  if (!Array.isArray(payload.detail)) {
    throw new Error('The server returned an invalid collectors response.');
  }

  const records = payload.detail;
  if (records.some((user) => !Number.isInteger(user.user_id)
      || typeof user.username !== 'string'
      || typeof user.user_created_at !== 'string')) {
    throw new Error('The server returned invalid collector information.');
  }
  if (records.length > 0) {
    const nextCursor = records[records.length - 1].user_id;
    if (cursor !== null && nextCursor <= Number(cursor)) {
      throw new Error('The server returned an invalid collectors page cursor.');
    }
  }

  return {
    records,
    hasNext: records.length === USERS_PAGE_SIZE,
  };
}

function renderPage(statusOverride = null) {
  const page = pages[currentPageIndex];
  if (!page) {
    return;
  }

  if (page.records.length === 0) {
    usersStatus.textContent = currentSearch
      ? 'No collectors match your search.'
      : 'No collectors are available.';
    usersList.hidden = true;
    usersPagination.hidden = true;
    return;
  }

  usersList.replaceChildren(...page.records.map(createUserCard));
  usersList.hidden = false;
  const label = page.records.length === 1 ? 'collector' : 'collectors';
  usersStatus.textContent = statusOverride
    || `Page ${currentPageIndex + 1} · ${page.records.length} ${label}`;
  pageLabel.textContent = `Page ${currentPageIndex + 1}`;
  usersPagination.hidden = false;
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
  usersList.hidden = true;
  usersPagination.hidden = true;
  usersStatus.textContent = 'Loading collectors…';
  searchInput.disabled = true;
  searchButton.disabled = true;

  try {
    pages.push(await fetchUserPage(currentSearch, null));
    renderPage();
  } catch (error) {
    usersStatus.textContent = error.message || 'Unable to load collectors.';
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
    const lastUser = currentPage.records[currentPage.records.length - 1];
    const nextPage = await fetchUserPage(currentSearch, lastUser.user_id);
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
