initGithubChat();

function initGithubChat() {
  if (window.location.hostname !== 'github.com') return;
  if (document.getElementById('github-stories-chat-root')) return;

  const root = document.createElement('div');
  root.id = 'github-stories-chat-root';
  root.innerHTML = `
    <button class="github-chat-toggle" type="button" aria-expanded="false" aria-controls="github-stories-chat-panel">
      Chat
    </button>
    <section id="github-stories-chat-panel" class="github-chat-panel github-chat-hidden" aria-label="GitHub chat">
      <header class="github-chat-header">
        <div>
          <strong>GitHub Chat</strong>
          <span class="github-chat-context"></span>
        </div>
        <button class="github-chat-close" type="button" aria-label="Hide chat">x</button>
      </header>
      <div class="github-chat-messages" role="log" aria-live="polite"></div>
      <form class="github-chat-form">
        <textarea class="github-chat-input" rows="3" placeholder="Write a message for this GitHub page"></textarea>
        <button class="github-chat-send" type="submit">Send</button>
      </form>
    </section>
  `;

  document.body.appendChild(root);

  const toggle = root.querySelector('.github-chat-toggle');
  const panel = root.querySelector('.github-chat-panel');
  const close = root.querySelector('.github-chat-close');
  const form = root.querySelector('.github-chat-form');
  const input = root.querySelector('.github-chat-input');
  const messages = root.querySelector('.github-chat-messages');
  const context = root.querySelector('.github-chat-context');
  const chatContext = getGithubChatContext();
  const storageKey = `github-stories-chat:${chatContext.key}`;

  context.innerText = chatContext.label;

  function renderMessages() {
    const savedMessages = getSavedChatMessages(storageKey);
    messages.innerHTML = '';

    if (savedMessages.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'github-chat-empty';
      empty.innerText = 'No messages yet.';
      messages.appendChild(empty);
      return;
    }

    savedMessages.forEach((message) => {
      const item = document.createElement('article');
      item.className = 'github-chat-message';

      const meta = document.createElement('div');
      meta.className = 'github-chat-message-meta';
      meta.innerText = message.createdAt;

      const body = document.createElement('div');
      body.className = 'github-chat-message-body';
      body.innerText = message.text;

      item.appendChild(meta);
      item.appendChild(body);
      messages.appendChild(item);
    });

    messages.scrollTop = messages.scrollHeight;
  }

  function setPanelOpen(isOpen) {
    panel.classList.toggle('github-chat-hidden', !isOpen);
    toggle.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) {
      renderMessages();
      input.focus();
    }
  }

  toggle.addEventListener('click', () => {
    setPanelOpen(panel.classList.contains('github-chat-hidden'));
  });

  close.addEventListener('click', () => setPanelOpen(false));

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;

    const savedMessages = getSavedChatMessages(storageKey);
    savedMessages.push({
      text,
      createdAt: new Date().toLocaleString(),
    });
    localStorage.setItem(storageKey, JSON.stringify(savedMessages));
    input.value = '';
    renderMessages();
  });
}

function getGithubChatContext() {
  const [, owner, repo] = window.location.pathname.split('/');
  if (owner && repo) {
    return {
      key: `${owner}/${repo}`,
      label: `${owner}/${repo}`,
    };
  }

  return {
    key: window.location.pathname || '/',
    label: 'github.com',
  };
}

function getSavedChatMessages(storageKey) {
  try {
    const messages = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(messages) ? messages : [];
  } catch (error) {
    return [];
  }
}
