const EXTERNAL_API_URL = 'http://localhost:8000';
const registerForm = document.querySelector('#register-form');
const registerButton = document.querySelector('#register-button');
const registerError = document.querySelector('#register-error');

function getErrorMessage(detail) {
  if (typeof detail === 'string') {
    return detail;
  }

  if (Array.isArray(detail)) {
    const messages = detail
      .map((error) => (typeof error?.msg === 'string' ? error.msg : null))
      .filter(Boolean);
    if (messages.length) {
      return [...new Set(messages)].join(' ');
    }
  }

  return 'Unable to create your account. Please check your information and try again.';
}

registerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  registerError.hidden = true;
  registerButton.disabled = true;
  registerButton.textContent = 'Creating account…';

  const formData = new FormData(registerForm);
  try {
    const response = await fetch(`${EXTERNAL_API_URL}/auth/register`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: formData.get('username'),
        email: formData.get('email'),
        password: formData.get('password'),
      }),
    });

    if (!response.ok) {
      const payload = await response.json();
      throw new Error(getErrorMessage(payload.detail));
    }

    window.location.replace('login.html');
  } catch (error) {
    registerError.textContent = error.message || 'Unable to create your account. Please try again.';
    registerError.hidden = false;
  } finally {
    registerButton.disabled = false;
    registerButton.textContent = 'Create account';
  }
});
