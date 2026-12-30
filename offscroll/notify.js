/**
 * "Tell me when it's out": the links open a window that asks for a name and an email and sends
 * them to our Google Form. Without this script the same links write an email to us. Nothing is sent before
 * the visitor presses the button, and nothing but these two.
 */
(() => {
  const ask = document.querySelector('.ask');
  if (!ask || !ask.showModal) return;
  const form = ask.querySelector('form');
  const button = form.querySelector('.pill');
  const failed = ask.querySelector('.failed');
  const done = ask.querySelector('.done');

  for (const link of document.querySelectorAll('[data-ask]')) {
    link.setAttribute('role', 'button');
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', (e) => {
      e.preventDefault();
      failed.hidden = true;
      ask.showModal();
    });
    link.addEventListener('keydown', (e) => {
      if (e.key !== ' ') return;
      e.preventDefault();
      link.click();
    });
  }
  ask.querySelector('.shut').addEventListener('click', () => ask.close());
  // The dark around the window closes it; the window itself has no padding of its own.
  ask.addEventListener('mousedown', (e) => {
    if (e.target === ask) ask.close();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    const email = form.elements.email.value.trim();
    const name = form.elements.name.value.trim();
    button.disabled = true;
    failed.hidden = true;
    try {
      const { to } = form.dataset;
      if (!to) throw new Error('no form');
      // Google does not let another site read its answer: only a lost connection is seen here.
      await fetch(to, {
        method: 'POST',
        mode: 'no-cors',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        body: new URLSearchParams({ [form.dataset.name]: name, [form.dataset.email]: email }),
        signal: AbortSignal.timeout(15000),
      });
      done.querySelector('b').textContent = email;
      form.hidden = true;
      done.hidden = false;
      done.focus();
    } catch {
      failed.hidden = false;
    }
    button.disabled = false;
  });
})();
