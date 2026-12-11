const EXTERNAL_API_URL = 'http://localhost:8000';
const newCollectionForm = document.querySelector('#new-collection-form');
const collectionNameInput = document.querySelector('#collection-name');
const collectionDescriptionInput = document.querySelector('#collection-description');
const createStatus = document.querySelector('#create-status');
const saveCollectionButton = document.querySelector('#save-collection-button');

function showLogin() {
  window.location.replace('login.html');
}

newCollectionForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = collectionNameInput.value.trim();
  if (!name) {
    createStatus.textContent = 'Collection name cannot be empty.';
    collectionNameInput.focus();
    return;
  }

  saveCollectionButton.disabled = true;
  createStatus.textContent = 'Saving your collection…';
  try {
    const response = await fetch(`${EXTERNAL_API_URL}/collections/me/new`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        description: collectionDescriptionInput.value.trim(),
      }),
    });

    const payload = await response.json();
    if (response.status === 401 || response.status === 403
        || payload.detail === 'Must be logged in') {
      showLogin();
      return;
    }
    if (!response.ok) {
      const detail = typeof payload.detail === 'string' ? payload.detail : null;
      throw new Error(detail || `Could not create collection (HTTP ${response.status}).`);
    }

    const collectionId = payload.detail?.[0]?.collection_info?.collection_id;
    if (!Number.isSafeInteger(collectionId) || collectionId < 1) {
      throw new Error('The server did not return the new collection ID.');
    }

    window.location.replace(`../pages/collection.html?id=${encodeURIComponent(collectionId)}`);
  } catch (error) {
    createStatus.textContent = error.message || 'Unable to create your collection.';
  } finally {
    saveCollectionButton.disabled = false;
  }
});
