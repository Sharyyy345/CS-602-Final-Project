const EXTERNAL_API_URL = 'http://localhost:8000';
const COLLECTIONS_PAGE_SIZE = 10;

const addItemForm = document.querySelector('#add-item-form');
const collectionSelect = document.querySelector('#collection-select');
const quantityInput = document.querySelector('#item-quantity');
const addItemName = document.querySelector('#add-item-name');
const addItemStatus = document.querySelector('#add-item-status');
const addItemLoading = document.querySelector('#add-item-loading');
const createCollectionLink = document.querySelector('#create-collection-link');
const saveItemButton = document.querySelector('#save-item-button');

const query = new URLSearchParams(window.location.search);
const itemId = Number(query.get('item_id'));
const itemName = query.get('name')?.trim() || 'this item';

function showLogin() {
  const next = `${window.location.pathname}${window.location.search}`;
  window.location.replace(`login.html?next=${encodeURIComponent(next)}`);
}

async function fetchCollections() {
  const collections = [];
  let cursor = null;

  while (true) {
    const url = new URL('/collections/me/all', EXTERNAL_API_URL);
    if (cursor !== null) {
      url.searchParams.set('last_collection_id', String(cursor));
    }

    const response = await fetch(url, { credentials: 'include' });
    if (response.status === 401 || response.status === 403) {
      showLogin();
      throw new Error('Please sign in to add items to a collection.');
    }
    if (!response.ok) {
      throw new Error(`Could not load your collections (HTTP ${response.status}).`);
    }

    const payload = await response.json();
    if (!Array.isArray(payload.detail)) {
      throw new Error('The server returned an invalid collections response.');
    }

    const records = payload.detail;
    for (const record of records) {
      const collection = record.collection_info;
      if (!Number.isSafeInteger(collection?.collection_id)
          || typeof collection.name !== 'string'
          || (cursor !== null && collection.collection_id <= cursor)) {
        throw new Error('The server returned invalid collection information.');
      }
      collections.push(collection);
    }

    if (records.length < COLLECTIONS_PAGE_SIZE) {
      return collections;
    }
    cursor = collections[collections.length - 1].collection_id;
  }
}

async function loadAddItemPage() {
  if (!Number.isSafeInteger(itemId) || itemId < 1) {
    addItemLoading.textContent = 'The item link is invalid.';
    return;
  }

  addItemName.textContent = `Add ${itemName} to one of your collections.`;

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

    const collections = await fetchCollections();
    if (collections.length === 0) {
      addItemLoading.textContent = 'You do not have any collections yet.';
      createCollectionLink.hidden = false;
      return;
    }

    collectionSelect.replaceChildren(...collections.map((collection) => {
      const option = document.createElement('option');
      option.value = String(collection.collection_id);
      option.textContent = collection.name;
      return option;
    }));
    addItemLoading.hidden = true;
    addItemForm.hidden = false;
  } catch (error) {
    addItemLoading.textContent = error.message || 'Unable to load your collections.';
  }
}

addItemForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const collectionId = Number(collectionSelect.value);
  const quantity = Number(quantityInput.value);
  if (!Number.isSafeInteger(collectionId) || collectionId < 1) {
    addItemStatus.textContent = 'Select a collection.';
    collectionSelect.focus();
    return;
  }
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    addItemStatus.textContent = 'Enter a whole number greater than zero.';
    quantityInput.focus();
    return;
  }

  saveItemButton.disabled = true;
  collectionSelect.disabled = true;
  quantityInput.disabled = true;
  addItemStatus.textContent = 'Adding item…';
  try {
    const response = await fetch(
      `${EXTERNAL_API_URL}/collections/me/${collectionId}/items/new`,
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: itemId, quantity }),
      },
    );
    const payload = await response.json();
    if (response.status === 401 || response.status === 403
        || payload.detail === 'Must be logged in') {
      showLogin();
      return;
    }
    if (!response.ok) {
      const detail = typeof payload.detail === 'string' ? payload.detail : null;
      throw new Error(detail || `Could not add item (HTTP ${response.status}).`);
    }
    if (!payload.detail?.collection_info
        || payload.detail.collection_info.collection_id !== collectionId) {
      throw new Error('The server returned an invalid item creation response.');
    }

    window.location.replace(`../pages/collection.html?id=${encodeURIComponent(collectionId)}`);
  } catch (error) {
    addItemStatus.textContent = error.message || 'Unable to add this item.';
  } finally {
    saveItemButton.disabled = false;
    collectionSelect.disabled = false;
    quantityInput.disabled = false;
  }
});

loadAddItemPage();
