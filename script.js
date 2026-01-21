(function(){
  const form = document.getElementById('sendForm');
  const statusEl = document.getElementById('status');
  const backendUrlEl = document.getElementById('backendUrl');

  function setStatus(msg, cls) {
    statusEl.className = 'status ' + (cls || '');
    statusEl.textContent = msg;
  }

  function sanitizeRecipient(input) {
    // Keep digits only; assume country code included
    return String(input || '').replace(/\D/g, '');
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    setStatus('Sending...');

    const backend = (backendUrlEl.value || '').replace(/\/$/, '');
    const recipient = sanitizeRecipient(document.getElementById('recipient').value);
    const fileInput = document.getElementById('file');
    const caption = document.getElementById('caption').value || '';

    if (!backend) return setStatus('Backend URL is required', 'error');
    if (!recipient) return setStatus('Recipient is required', 'error');

    const file = fileInput.files && fileInput.files[0];
    if (!file) return setStatus('Please choose a PDF file', 'error');
    if (file.type !== 'application/pdf') {
      return setStatus('Selected file must be a PDF (application/pdf)', 'error');
    }

    const body = new FormData();
    body.append('recipient', recipient);
    body.append('caption', caption);
    body.append('file', file, file.name || 'document.pdf');

    try {
      const res = await fetch(backend + '/send-pdf', {
        method: 'POST',
        body
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus('Failed: ' + (data.error || res.status + ' ' + res.statusText), 'error');
        return;
      }
      setStatus('Success: Message ID ' + (data.messageId || 'N/A'), 'success');
    } catch (err) {
      setStatus('Request error: ' + (err && err.message ? err.message : String(err)), 'error');
    }
  });
})();
