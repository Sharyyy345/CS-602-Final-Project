const EXTERNAL_API_URL = 'http://localhost:8000';
const COLLECTIONS_PAGE_SIZE = 10;

const collectionStatus = document.querySelector('#collection-status');
const collectionContent = document.querySelector('#collection-content');
const itemsStatus = document.querySelector('#items-status');
const searchItemsButton = document.querySelector('#search-items-button');
const itemsList = document.querySelector('#items-list');
const itemsPagination = document.querySelector('#items-pagination');
const previousButton = document.querySelector('#items-previous');
const nextButton = document.querySelector('#items-next');
const pageLabel = document.querySelector('#items-page');
const editCollectionButton = document.querySelector('#edit-collection-button');
const collectionEditForm = document.querySelector('#collection-edit-form');
const collectionNameInput = document.querySelector('#collection-name-input');
const collectionDescriptionInput = document.querySelector('#collection-description-input');
const collectionEditStatus = document.querySelector('#collection-edit-status');
const saveCollectionButton = document.querySelector('#save-collection-button');
const cancelCollectionEditButton = document.querySelector('#cancel-collection-edit');
const deleteCollectionButton = document.querySelector('#delete-collection-button');
const collectionLikeButton = document.querySelector('#collection-like-button');
const collectionLikeStatus = document.querySelector('#collection-like-status');
let currentUserId = null;
let currentCollection = null;
let isCollectionLiked = null;

function showLogin() {
  window.location.replace('login.html');
}

function formatDate(value) {
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(isDateOnly ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.valueOf())) {
    return 'Unknown date';
  }
  const options = isDateOnly
    ? { dateStyle: 'medium', timeZone: 'UTC' }
    : { dateStyle: 'medium' };
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

function displayCollection(collection) {
  currentCollection = collection;
  document.querySelector('#collection-name').textContent = collection.name;
  document.querySelector('#collection-description').textContent
    = collection.description || 'No description provided.';
  document.querySelector('#collection-likes').textContent
    = String(collection.n_collection_likes ?? 0);
  document.querySelector('#collection-items-count').textContent
    = String(collection.n_unique_items ?? 0);
  document.querySelector('#collection-total-quantity').textContent
    = String(collection.total_quantity ?? 0);
  document.querySelector('#collection-created').textContent
    = formatDate(collection.collection_created_at);
  document.querySelector('#collection-updated').textContent
    = formatDate(collection.collection_updated_at);
  document.title = `${collection.name} · Online Pandora Collectors`;
  collectionStatus.textContent = '';
  collectionContent.hidden = false;
  editCollectionButton.hidden = collection.owner_id !== currentUserId;
  deleteCollectionButton.hidden = collection.owner_id !== currentUserId;
}

function updateCollectionLikeButton() {
  collectionLikeButton.textContent = isCollectionLiked ? 'Unlike collection' : 'Like collection';
}

async function loadCollectionLikeStatus(collectionId, collection) {
  let cursor = null;
  let liked = false;
  collectionLikeButton.disabled = true;
  collectionLikeStatus.textContent = '';

  try {
    while (true) {
      const url = new URL('/collections/likes/me/all', EXTERNAL_API_URL);
      url.searchParams.set('collection_name', collection.name);
      if (cursor !== null) {
        url.searchParams.set('last_collection_like_id', cursor);
      }

      const response = await fetch(url, { credentials: 'include' });
      if (response.status === 401 || response.status === 403) {
        showLogin();
        return;
      }
      if (!response.ok) {
        throw new Error(`Could not check collection like status (HTTP ${response.status}).`);
      }

      const payload = await response.json();
      if (!Array.isArray(payload.detail)) {
        throw new Error('The server returned an invalid collection likes response.');
      }

      const matchingLike = payload.detail.find(
        (record) => String(record.collection_info?.collection_id) === String(collectionId),
      );
      if (matchingLike) {
        liked = true;
        break;
      }
      if (payload.detail.length < COLLECTIONS_PAGE_SIZE) {
        break;
      }

      const nextCursor = payload.detail[payload.detail.length - 1].like_info?.collection_like_id;
      if (!Number.isInteger(nextCursor) || (cursor !== null && nextCursor <= Number(cursor))) {
        throw new Error('The server returned an invalid collection likes cursor.');
      }
      cursor = String(nextCursor);
    }

    isCollectionLiked = liked;
    updateCollectionLikeButton();
    collectionLikeButton.disabled = false;
  } catch (error) {
    collectionLikeButton.textContent = 'Like status unavailable';
    collectionLikeStatus.textContent = error.message || 'Unable to check collection like status.';
  }
}

async function toggleCollectionLike(collectionId) {
  if (isCollectionLiked === null || collectionLikeButton.disabled) {
    return;
  }

  collectionLikeButton.disabled = true;
  collectionLikeStatus.textContent = isCollectionLiked ? 'Removing your like…' : 'Liking collection…';
  try {
    const response = await fetch(`${EXTERNAL_API_URL}/collections/likes/me/${collectionId}`, {
      method: 'POST',
      credentials: 'include',
    });
    const payload = await response.json();
    if (response.status === 401 || response.status === 403) {
      showLogin();
      return;
    }
    if (!response.ok) {
      const detail = typeof payload.detail === 'string' ? payload.detail : null;
      throw new Error(detail || `Could not update collection like (HTTP ${response.status}).`);
    }
    if (payload.detail !== 'Liked' && payload.detail !== 'Unliked') {
      throw new Error('The server returned an invalid collection like response.');
    }

    isCollectionLiked = payload.detail === 'Liked';
    const likeCount = Number(currentCollection?.n_collection_likes ?? 0);
    currentCollection = {
      ...currentCollection,
      n_collection_likes: Math.max(0, likeCount + (isCollectionLiked ? 1 : -1)),
    };
    document.querySelector('#collection-likes').textContent
      = String(currentCollection.n_collection_likes);
    updateCollectionLikeButton();
    collectionLikeStatus.textContent = isCollectionLiked
      ? 'Collection liked.'
      : 'Collection unliked.';
  } catch (error) {
    collectionLikeStatus.textContent = error.message || 'Unable to update collection like.';
  } finally {
    collectionLikeButton.disabled = false;
  }
}

async function deleteCollection(collectionId) {
  if (!currentCollection) {
    return;
  }

  const confirmed = window.confirm(
    `Permanently delete "${currentCollection.name}" and all items it contains? This action cannot be undone.`,
  );
  if (!confirmed) {
    return;
  }

  deleteCollectionButton.disabled = true;
  collectionStatus.textContent = 'Deleting collection…';
  try {
    const response = await fetch(`${EXTERNAL_API_URL}/collections/me/${collectionId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const payload = await response.json();
    if (response.status === 401 || payload.detail === 'Must be logged in') {
      showLogin();
      return;
    }
    if (!response.ok) {
      const detail = typeof payload.detail === 'string' ? payload.detail : null;
      throw new Error(detail || `Could not delete collection (HTTP ${response.status}).`);
    }

    window.location.replace('./account.html');
  } catch (error) {
    collectionStatus.textContent = error.message || 'Unable to delete this collection.';
  } finally {
    deleteCollectionButton.disabled = false;
  }
}

function startCollectionEdit() {
  if (!currentCollection) {
    return;
  }
  collectionNameInput.value = currentCollection.name;
  collectionDescriptionInput.value = currentCollection.description || '';
  collectionEditStatus.textContent = '';
  collectionStatus.textContent = '';
  editCollectionButton.hidden = true;
  collectionEditForm.hidden = false;
  collectionNameInput.focus();
}

function cancelCollectionEdit() {
  collectionEditForm.hidden = true;
  editCollectionButton.hidden = false;
  collectionEditStatus.textContent = '';
}

async function saveCollectionEdit(event, collectionId) {
  event.preventDefault();
  const name = collectionNameInput.value.trim();
  if (!name) {
    collectionEditStatus.textContent = 'Collection name cannot be empty.';
    collectionNameInput.focus();
    return;
  }

  saveCollectionButton.disabled = true;
  cancelCollectionEditButton.disabled = true;
  collectionEditStatus.textContent = 'Saving changes…';
  try {
    const response = await fetch(`${EXTERNAL_API_URL}/collections/me/${collectionId}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        description: collectionDescriptionInput.value.trim(),
      }),
    });

    const payload = await response.json();
    if (response.status === 401 || payload.detail === 'Must be logged in') {
      showLogin();
      return;
    }
    if (!response.ok) {
      const detail = typeof payload.detail === 'string' ? payload.detail : null;
      throw new Error(detail || `Could not save collection details (HTTP ${response.status}).`);
    }

    const updatedCollection = Array.isArray(payload.detail) ? payload.detail[0] : null;
    if (typeof updatedCollection?.name !== 'string'
        || typeof updatedCollection.description !== 'string') {
      throw new Error('The server returned an invalid collection update response.');
    }
    displayCollection(updatedCollection);
    collectionEditForm.hidden = true;
    collectionStatus.textContent = 'Changes saved.';
  } catch (error) {
    collectionEditStatus.textContent = error.message || 'Unable to save collection details.';
  } finally {
    saveCollectionButton.disabled = false;
    cancelCollectionEditButton.disabled = false;
  }
}

async function saveItemQuantity(event, collectionId, item, input, button, status, onUpdated) {
  event.preventDefault();
  const quantity = Number(input.value);
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    status.textContent = 'Enter a whole number greater than zero.';
    input.focus();
    return;
  }

  button.disabled = true;
  input.disabled = true;
  status.textContent = 'Saving quantity…';
  try {
    const response = await fetch(
      `${EXTERNAL_API_URL}/collections/me/${collectionId}/items/${item.item_id}`,
      {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity }),
      },
    );
    const payload = await response.json();
    if (response.status === 401) {
      showLogin();
      return;
    }
    if (!response.ok) {
      const detail = typeof payload.detail === 'string' ? payload.detail : null;
      throw new Error(detail || `Could not update item quantity (HTTP ${response.status}).`);
    }

    const updatedCollection = payload.detail?.collection_info;
    const updatedItem = payload.detail?.item_info?.find(
      (record) => record.item_id === item.item_id,
    );
    if (!updatedCollection || !updatedItem || !Number.isInteger(updatedItem.quantity)) {
      throw new Error('The server returned an invalid item update response.');
    }
    onUpdated(updatedCollection, updatedItem);
    input.value = String(updatedItem.quantity);
    status.textContent = 'Quantity saved.';
  } catch (error) {
    status.textContent = error.message || 'Unable to update item quantity.';
  } finally {
    button.disabled = false;
    input.disabled = false;
  }
}

async function deleteCollectionItem(collectionId, item, button, status, onDeleted) {
  const confirmed = window.confirm(
    `Permanently remove "${item.official_name}" from this collection? This action cannot be undone.`,
  );
  if (!confirmed) {
    return;
  }

  button.disabled = true;
  status.textContent = 'Deleting item…';
  try {
    const response = await fetch(
      `${EXTERNAL_API_URL}/collections/me/${collectionId}/items/${item.item_id}`,
      {
        method: 'DELETE',
        credentials: 'include',
      },
    );
    const payload = await response.json();
    if (response.status === 401) {
      showLogin();
      return;
    }
    if (!response.ok) {
      const detail = typeof payload.detail === 'string' ? payload.detail : null;
      throw new Error(detail || `Could not delete item (HTTP ${response.status}).`);
    }

    onDeleted(item);
  } catch (error) {
    status.textContent = error.message || 'Unable to delete this item.';
  } finally {
    button.disabled = false;
  }
}

function createItemCard(item, collectionId, onUpdated, onDeleted) {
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
  let lastUpdatedDescription = null;

  const isOwner = currentCollection?.owner_id === currentUserId;
  if (isOwner) {
    const quantityForm = document.createElement('form');
    quantityForm.className = 'item-quantity-form';

    const quantityLabel = document.createElement('label');
    quantityLabel.className = 'item-quantity-field';
    quantityLabel.textContent = 'Quantity';
    const quantityInput = document.createElement('input');
    quantityInput.type = 'number';
    quantityInput.name = 'quantity';
    quantityInput.min = '1';
    quantityInput.step = '1';
    quantityInput.required = true;
    quantityInput.value = String(item.quantity);
    quantityInput.setAttribute('aria-label', `Quantity for ${item.official_name}`);
    quantityLabel.append(quantityInput);

    const saveButton = document.createElement('button');
    saveButton.className = 'button button-secondary';
    saveButton.type = 'submit';
    saveButton.textContent = 'Save quantity';

    const quantityStatus = document.createElement('span');
    quantityStatus.className = 'item-quantity-status';
    quantityStatus.setAttribute('role', 'status');
    quantityStatus.setAttribute('aria-live', 'polite');
    quantityForm.append(quantityLabel, saveButton, quantityStatus);
    quantityForm.addEventListener('submit', (event) => {
      saveItemQuantity(
        event,
        collectionId,
        item,
        quantityInput,
        saveButton,
        quantityStatus,
        (updatedCollection, updatedItem) => {
          onUpdated(updatedCollection, updatedItem);
          if (lastUpdatedDescription) {
            lastUpdatedDescription.textContent = formatDate(updatedItem.updated_in_collection_at);
          }
        },
      );
    });
    card.append(quantityForm);

    const deleteActions = document.createElement('div');
    deleteActions.className = 'item-delete-actions';
    const deleteButton = document.createElement('button');
    deleteButton.className = 'button button-danger';
    deleteButton.type = 'button';
    deleteButton.textContent = 'Delete item';
    const deleteStatus = document.createElement('span');
    deleteStatus.className = 'item-delete-status';
    deleteStatus.setAttribute('role', 'status');
    deleteStatus.setAttribute('aria-live', 'polite');
    deleteButton.addEventListener('click', () => {
      deleteCollectionItem(
        collectionId,
        item,
        deleteButton,
        deleteStatus,
        onDeleted,
      );
    });
    deleteActions.append(deleteButton, deleteStatus);
    card.append(deleteActions);
  }

  const fields = [
    ...(!isOwner ? [['Quantity', item.quantity]] : []),
    ['Added', formatDate(item.added_to_collection_at)],
    ['Last updated', formatDate(item.updated_in_collection_at)],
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
    if (label === 'Last updated') {
      lastUpdatedDescription = description;
    }
    row.append(term, description);
    details.append(row);
  }

  card.append(details);
  return card;
}

async function fetchItemPage(collectionId, cursor) {
  const url = new URL(`/collections/${collectionId}/items/all`, EXTERNAL_API_URL);
  if (cursor !== null) {
    url.searchParams.set('last_item_id', cursor);
  }

  const response = await fetch(url, { credentials: 'include' });
  if (response.status === 401 || response.status === 403) {
    showLogin();
    throw new Error('Your session has expired. Please sign in again.');
  }
  if (response.status === 404) {
    throw new Error('This collection could not be found.');
  }
  if (!response.ok) {
    throw new Error(`Could not load collection items (HTTP ${response.status}).`);
  }

  const payload = await response.json();
  const detail = payload.detail;
  if (!detail?.collection_info || !Array.isArray(detail.item_info)) {
    throw new Error('The server returned an invalid collection response.');
  }

  const records = detail.item_info;
  if (records.length > 0) {
    const nextCursor = records[records.length - 1].item_id;
    if (!Number.isInteger(nextCursor) || (cursor !== null && nextCursor <= Number(cursor))) {
      throw new Error('The server returned an invalid collection items cursor.');
    }
  }

  return {
    collection: detail.collection_info,
    records,
    hasNext: records.length === COLLECTIONS_PAGE_SIZE,
  };
}

function createItemPaginator(collectionId) {
  const pages = [];
  let currentPageIndex = 0;
  let isLoading = false;

  function updateItem(updatedCollection, updatedItem) {
    for (const page of pages) {
      const record = page.records.find((item) => item.item_id === updatedItem.item_id);
      if (record) {
        Object.assign(record, updatedItem);
      }
    }
    displayCollection(updatedCollection);
  }

  function removeItem(deletedItem) {
    let wasPresent = false;
    for (const page of pages) {
      const remainingRecords = page.records.filter(
        (item) => item.item_id !== deletedItem.item_id,
      );
      wasPresent ||= remainingRecords.length !== page.records.length;
      page.records = remainingRecords;
    }
    if (!wasPresent || !currentCollection) {
      return;
    }

    const updatedCollection = {
      ...currentCollection,
      n_unique_items: Math.max(0, Number(currentCollection.n_unique_items ?? 0) - 1),
      total_quantity: Math.max(
        0,
        Number(currentCollection.total_quantity ?? 0) - Number(deletedItem.quantity ?? 0),
      ),
      collection_updated_at: new Date().toISOString(),
    };
    if (pages[currentPageIndex].records.length === 0 && currentPageIndex > 0) {
      currentPageIndex -= 1;
    }
    displayCollection(updatedCollection);
    renderPage('Item removed from collection.');
  }

  function renderPage(statusOverride = null) {
    const page = pages[currentPageIndex];
    if (!page) {
      return;
    }

    if (page.records.length === 0) {
      itemsStatus.textContent = 'There are no items in this collection yet.';
      searchItemsButton.hidden = Number(currentCollection?.n_unique_items ?? 0) !== 0;
      itemsList.hidden = true;
      itemsPagination.hidden = true;
      return;
    }

    searchItemsButton.hidden = true;
    itemsList.replaceChildren(...page.records.map(
      (item) => createItemCard(item, collectionId, updateItem, removeItem),
    ));
    itemsList.hidden = false;
    itemsStatus.textContent = statusOverride
      || `Page ${currentPageIndex + 1} · ${page.records.length} items`;
    pageLabel.textContent = `Page ${currentPageIndex + 1}`;
    itemsPagination.hidden = false;
    previousButton.disabled = isLoading || currentPageIndex === 0;
    nextButton.disabled = isLoading
      || (currentPageIndex === pages.length - 1 && !page.hasNext);
  }

  async function loadFirstPage() {
    try {
      const page = await fetchItemPage(collectionId, null);
      displayCollection(page.collection);
      loadCollectionLikeStatus(collectionId, page.collection);
      pages.push(page);
      renderPage();
    } catch (error) {
      itemsStatus.textContent = error.message || 'Unable to load collection items.';
      collectionStatus.textContent = error.message || 'Unable to load this collection.';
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
      const nextPage = await fetchItemPage(collectionId, String(lastItem.item_id));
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

async function loadCollection() {
  const collectionId = new URLSearchParams(window.location.search).get('id');
  if (!collectionId || !/^[1-9]\d*$/.test(collectionId)) {
    collectionStatus.textContent = 'The collection link is invalid.';
    itemsStatus.textContent = '';
    return;
  }

  try {
    const response = await fetch(`${EXTERNAL_API_URL}/users/me`, {
      credentials: 'include',
    });
    if (response.status === 401 || response.status === 403) {
      showLogin();
      return;
    }
    if (!response.ok) {
      throw new Error(`Could not verify your account (HTTP ${response.status}).`);
    }

    const payload = await response.json();
    currentUserId = payload.detail?.user_id;
    if (!Number.isInteger(currentUserId)) {
      throw new Error('Your account information was not returned by the server.');
    }

    collectionEditForm.addEventListener('submit', (event) => {
      saveCollectionEdit(event, collectionId);
    });
    editCollectionButton.addEventListener('click', startCollectionEdit);
    cancelCollectionEditButton.addEventListener('click', cancelCollectionEdit);
    deleteCollectionButton.addEventListener('click', () => deleteCollection(collectionId));
    collectionLikeButton.addEventListener('click', () => toggleCollectionLike(collectionId));
    createItemPaginator(collectionId);
  } catch (error) {
    collectionStatus.textContent = error.message || 'Unable to load this collection.';
    itemsStatus.textContent = '';
  }
}

loadCollection();
