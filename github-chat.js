(() => {
  const ROOT_ID = 'github-stories-chat-root';
  const STORAGE_PREFIX = 'githubStoriesChat';
  const MAX_MESSAGES = 100;
  const MAX_MESSAGE_LENGTH = 2000;

  if (window.location.hostname !== 'github.com') {
    return;
  }

  if (document.getElementById(ROOT_ID)) {
    return;
  }

  const state = {
    context: getChatContext(),
    messages: [],
    isOpen: false,
    lastLocation: window.location.href,
  };

  const root = document.createElement('div');
  root.id = ROOT_ID;
  root.innerHTML = `
    <button class="ghs-chat-toggle" type="button" aria-expanded="false" aria-controls="ghs-chat-panel">
      <span class="ghs-chat-toggle-label">Chat</span>
      <span class="ghs-chat-count" aria-label="message count">0</span>
    </button>
    <section class="ghs-chat-panel ghs-chat-hidden" id="ghs-chat-panel" aria-label="GitHub chat panel">
      <header class="ghs-chat-header">
        <div>
          <strong>GitHub Chat</strong>
          <span class="ghs-chat-context"></span>
        </div>
        <div class="ghs-chat-actions">
          <button class="ghs-chat-clear" type="button">Clear</button>
          <button class="ghs-chat-close" type="button" aria-label="Close chat">x</button>
        </div>
      </header>
      <div class="ghs-chat-messages" role="log" aria-live="polite" aria-relevant="additions text"></div>
      <form class="ghs-chat-form">
        <textarea
          class="ghs-chat-input"
          maxlength="${MAX_MESSAGE_LENGTH}"
          rows="3"
          placeholder="Write a note for this GitHub page"
          aria-label="Chat message"
        ></textarea>
        <div class="ghs-chat-footer">
          <span class="ghs-chat-status">Stored locally in the extension.</span>
          <button class="ghs-chat-send" type="submit">Send</button>
        </div>
      </form>
    </section>
  `;

  document.body.appendChild(root);

  const elements = {
    toggle: root.querySelector('.ghs-chat-toggle'),
    panel: root.querySelector('.ghs-chat-panel'),
    count: root.querySelector('.ghs-chat-count'),
    context: root.querySelector('.ghs-chat-context'),
    messages: root.querySelector('.ghs-chat-messages'),
    form: root.querySelector('.ghs-chat-form'),
    input: root.querySelector('.ghs-chat-input'),
    status: root.querySelector('.ghs-chat-status'),
    send: root.querySelector('.ghs-chat-send'),
    clear: root.querySelector('.ghs-chat-clear'),
    close: root.querySelector('.ghs-chat-close'),
  };

  elements.toggle.addEventListener('click', () => setPanelOpen(!state.isOpen));
  elements.close.addEventListener('click', () => setPanelOpen(false));
  elements.clear.addEventListener('click', clearMessages);
  elements.form.addEventListener('submit', handleSubmit);
  elements.input.addEventListener('keydown', handleInputKeydown);

  document.addEventListener('turbo:load', syncLocationContext);
  document.addEventListener('pjax:end', syncLocationContext);
  window.addEventListener('popstate', syncLocationContext);
  window.addEventListener('hashchange', syncLocationContext);
  window.setInterval(syncLocationContext, 800);

  updateContextLabel();
  loadMessages();

  async function handleSubmit(event) {
    event.preventDefault();

    const text = elements.input.value.trim();
    if (!text) {
      setStatus('Write a message before sending.');
      return;
    }

    const message = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      text: text.slice(0, MAX_MESSAGE_LENGTH),
      createdAt: new Date().toISOString(),
    };

    state.messages = [...state.messages, message].slice(-MAX_MESSAGES);
    await saveMessages();
    elements.input.value = '';
    renderMessages();
    setStatus('Message saved locally.');
  }

  function handleInputKeydown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      elements.form.requestSubmit();
    }
  }

  async function clearMessages() {
    if (!state.messages.length) {
      setStatus('No messages to clear.');
      return;
    }

    if (!window.confirm('Clear this page chat history?')) {
      return;
    }

    state.messages = [];
    await removeMessages();
    renderMessages();
    setStatus('Chat history cleared.');
  }

  function setPanelOpen(isOpen) {
    state.isOpen = isOpen;
    elements.panel.classList.toggle('ghs-chat-hidden', !isOpen);
    elements.toggle.setAttribute('aria-expanded', String(isOpen));

    if (isOpen) {
      loadMessages().then(() => {
        elements.input.focus();
      });
    }
  }

  async function loadMessages() {
    const value = await storageGet(getStorageKey());
    state.messages = Array.isArray(value) ? value.slice(-MAX_MESSAGES) : [];
    renderMessages();
  }

  async function saveMessages() {
    await storageSet(getStorageKey(), state.messages);
  }

  async function removeMessages() {
    await storageRemove(getStorageKey());
  }

  function renderMessages() {
    elements.count.textContent = String(state.messages.length);
    elements.clear.disabled = state.messages.length === 0;
    elements.messages.replaceChildren();

    if (!state.messages.length) {
      const empty = document.createElement('p');
      empty.className = 'ghs-chat-empty';
      empty.textContent = 'No messages yet for this page.';
      elements.messages.appendChild(empty);
      return;
    }

    state.messages.forEach((message) => {
      const article = document.createElement('article');
      article.className = 'ghs-chat-message';

      const meta = document.createElement('div');
      meta.className = 'ghs-chat-message-meta';
      meta.textContent = `You - ${formatTimestamp(message.createdAt)}`;

      const body = document.createElement('div');
      body.className = 'ghs-chat-message-body';
      body.textContent = message.text;

      article.appendChild(meta);
      article.appendChild(body);
      elements.messages.appendChild(article);
    });

    elements.messages.scrollTop = elements.messages.scrollHeight;
  }

  function syncLocationContext() {
    if (state.lastLocation === window.location.href) {
      return;
    }

    state.lastLocation = window.location.href;
    state.context = getChatContext();
    updateContextLabel();
    loadMessages();
  }

  function updateContextLabel() {
    elements.context.textContent = state.context.label;
  }

  function getStorageKey() {
    return `${STORAGE_PREFIX}:${state.context.key}`;
  }

  function setStatus(message) {
    elements.status.textContent = message;
  }

  function getChatContext() {
    const parts = window.location.pathname.split('/').filter(Boolean);

    if (parts.length >= 2 && !isGitHubSystemPath(parts[0])) {
      const repoKey = `${parts[0]}/${parts[1]}`;
      return {
        key: `repo:${repoKey}`,
        label: repoKey,
      };
    }

    const page = window.location.pathname === '/' ? 'home' : window.location.pathname;
    return {
      key: `page:${page}`,
      label: page === 'home' ? 'github.com home' : page,
    };
  }

  function isGitHubSystemPath(segment) {
    return [
      'dashboard',
      'explore',
      'marketplace',
      'notifications',
      'organizations',
      'pulls',
      'settings',
      'topics',
      'trending',
    ].includes(segment);
  }

  function formatTimestamp(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return 'just now';
    }

    return date.toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function hasChromeStorage() {
    return (
      typeof chrome !== 'undefined' &&
      chrome.storage &&
      chrome.storage.local
    );
  }

  function storageGet(key) {
    if (!hasChromeStorage()) {
      return Promise.resolve(readLocalStorage(key));
    }

    return new Promise((resolve) => {
      chrome.storage.local.get([key], (result) => {
        if (chrome.runtime.lastError) {
          resolve(readLocalStorage(key));
          return;
        }

        resolve(result[key]);
      });
    });
  }

  function storageSet(key, value) {
    if (!hasChromeStorage()) {
      writeLocalStorage(key, value);
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      chrome.storage.local.set({ [key]: value }, () => {
        if (chrome.runtime.lastError) {
          writeLocalStorage(key, value);
        }

        resolve();
      });
    });
  }

  function storageRemove(key) {
    if (!hasChromeStorage()) {
      window.localStorage.removeItem(key);
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      chrome.storage.local.remove(key, () => {
        if (chrome.runtime.lastError) {
          window.localStorage.removeItem(key);
        }

        resolve();
      });
    });
  }

  function readLocalStorage(key) {
    try {
      return JSON.parse(window.localStorage.getItem(key) || '[]');
    } catch (error) {
      return [];
    }
  }

  function writeLocalStorage(key, value) {
    window.localStorage.setItem(key, JSON.stringify(value));
  }
})();
