const EXTERNAL_API_URL = 'http://localhost:8000';
const loginForm = document.querySelector('#login-form');
const loginButton = document.querySelector('#login-button');
const loginError = document.querySelector('#login-error');

function getLoginDestination() {
  const requestedDestination = new URLSearchParams(window.location.search).get('next');
  if (!requestedDestination) {
    return '../pages/account.html';
  }

  const destination = new URL(requestedDestination, window.location.href);
  if (destination.origin === window.location.origin
      && ['/pages/account.html', '/pages/add-item.html'].includes(destination.pathname)) {
    return `${destination.pathname}${destination.search}`;
  }
  return '../pages/account.html';
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginError.hidden = true;
  loginButton.disabled = true;
  loginButton.textContent = 'Signing in…';

  const formData = new FormData(loginForm);
  try {
    const response = await fetch(`${EXTERNAL_API_URL}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: formData.get('email'),
        password: formData.get('password'),
      }),
    });

    const payload = await response.json();
    if (!response.ok) {
      const detail = payload.detail;
      const message = typeof detail === 'string'
        ? detail
        : 'Please check your email and password and try again.';
      throw new Error(message);
    }

    window.location.replace(getLoginDestination());
  } catch (error) {
    loginError.textContent = error.message || 'Unable to sign in. Please try again.';
    loginError.hidden = false;
  } finally {
    loginButton.disabled = false;
    loginButton.textContent = 'Sign in';
  }
});
