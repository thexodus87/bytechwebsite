(() => {
  const form = document.querySelector('#contact-form');
  if (!form) return;

  const statusEl = document.querySelector('#contact-status');

  function setStatus(message, type = 'info') {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.style.opacity = '1';
    statusEl.style.color =
      type === 'error' ? '#d32f2f' : type === 'success' ? '#2e7d32' : '';
  }

  function validate({ name, email, message }) {
    const errors = [];
    if (!name || name.trim().length < 2) errors.push('İsim en az 2 karakter olmalı.');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Geçerli bir e-posta girin.');
    if (!message || message.trim().length < 10) errors.push('Mesaj en az 10 karakter olmalı.');
    if (name && name.length > 80) errors.push('İsim çok uzun.');
    if (email && email.length > 120) errors.push('Email çok uzun.');
    if (message && message.length > 4000) errors.push('Mesaj çok uzun.');
    return errors;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const submitBtn = form.querySelector('input[type="submit"]');
    const endpoint = form.dataset.endpoint || '/api/contact';

    const fd = new FormData(form);
    const payload = {
      name: (fd.get('name') || '').toString(),
      email: (fd.get('email') || '').toString(),
      message: (fd.get('message') || '').toString(),
      website: (fd.get('website') || '').toString(), // honeypot
    };

    const errors = validate(payload);
    if (errors.length) {
      setStatus(errors[0], 'error');
      return;
    }

    try {
      if (submitBtn) submitBtn.disabled = true;
      setStatus('Gönderiliyor...');

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data?.error || 'Mesaj gönderilemedi. Lütfen tekrar deneyin.');

      setStatus('Mesajınız gönderildi. Teşekkürler!', 'success');
      form.reset();
    } catch (err) {
      setStatus(err.message || 'Bir hata oluştu.', 'error');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
})();
