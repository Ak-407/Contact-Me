'use strict';

const element = (id) => document.getElementById(id);
const prefix = 'amaan.addressbook.v1.';
const contacts = new Map();
let editing = null;
let onlyFavorites = false;
let unavailable = false;
const contactFields = ['name', 'email', 'phone', 'organization', 'notes'];
function directoryStatus(text) {
  element('directory-status').textContent = text;
}
function parseEntry(text) {
  try {
    const item = JSON.parse(text);
    if (
      !item ||
      typeof item.id !== 'string' ||
      !contactFields.every((f) => typeof item[f] === 'string') ||
      !item.name.trim()
    )
      return null;
    return item;
  } catch {
    return null;
  }
}
try {
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) {
      const item = parseEntry(localStorage.getItem(key));
      if (item && key === prefix + item.id) contacts.set(item.id, item);
    }
  }
} catch {
  unavailable = true;
}
function persist(item) {
  try {
    localStorage.setItem(prefix + item.id, JSON.stringify(item));
    unavailable = false;
  } catch {
    unavailable = true;
  }
  contacts.set(item.id, item);
}
function node(tag, cls, value) {
  const item = document.createElement(tag);
  if (cls) item.className = cls;
  if (value) item.textContent = value;
  return item;
}
function action(label, callback, options = {}) {
  const b = node('button', '', label);
  b.type = 'button';
  if (options.name) b.setAttribute('aria-label', options.name);
  if (options.pressed !== undefined) b.setAttribute('aria-pressed', String(options.pressed));
  b.addEventListener('click', callback);
  return b;
}
function openEditor(c = null) {
  editing = c?.id || null;
  element('contact-form').reset();
  element('editor-error').textContent = '';
  for (const key of contactFields) element(key).value = c?.[key] || '';
  element('editor-title').textContent = c ? 'Edit contact' : 'Add contact';
  element('editor').showModal();
  element('name').focus();
}
function foldVCardLine(line) {
  // vCard continuation lines start with a space and may occupy up to 75 bytes.
  const encoder = new TextEncoder();
  let result = '',
    bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      result += '\r\n ';
      bytes = 1;
    }
    result += char;
    bytes += size;
  }
  return result;
}
function vcard(c) {
  const esc = (s) =>
    s
      .replace(/\\/g, '\\\\')
      .replace(/\r\n|\r|\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + esc(c.name), 'N:;' + esc(c.name) + ';;;'];
  for (const [field, property] of [
    ['email', 'EMAIL'],
    ['phone', 'TEL'],
    ['organization', 'ORG'],
    ['notes', 'NOTE'],
  ])
    if (c[field]) lines.push(property + ':' + esc(c[field]));
  lines.push('END:VCARD', '');
  const url = URL.createObjectURL(
    new Blob([lines.map(foldVCardLine).join('\r\n')], { type: 'text/vcard;charset=utf-8' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = (c.name.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'contact') + '.vcf';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function removeContact(c) {
  if (!window.confirm('Delete ' + c.name + ' from this device?')) return;
  try {
    localStorage.removeItem(prefix + c.id);
  } catch {
    if (!unavailable) {
      directoryStatus('Could not delete the saved contact.');
      return;
    }
  }
  contacts.delete(c.id);
  render();
  directoryStatus('Contact deleted.');
  element('add-contact').focus();
}
function render(focusId) {
  const q = element('search').value.trim().toLocaleLowerCase();
  const entries = Array.from(contacts.values())
    .filter(
      (c) =>
        (!onlyFavorites || c.favorite) &&
        contactFields.some((k) => c[k].toLocaleLowerCase().includes(q)),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  element('favorites').setAttribute('aria-pressed', String(onlyFavorites));
  element('contacts-count').textContent =
    contacts.size + ' contact' + (contacts.size === 1 ? '' : 's');
  const list = element('directory-list');
  list.replaceChildren();
  for (const c of entries) {
    const row = node('article', 'contact-row');
    const info = node('div', 'contact-info');
    const initials = c.name
      .trim()
      .split(/\s+/u)
      .slice(0, 2)
      .map((w) => Array.from(w)[0])
      .join('')
      .toLocaleUpperCase();
    const avatar = node('span', 'avatar', initials);
    avatar.setAttribute('aria-hidden', 'true');
    info.append(node('strong', '', c.name));
    if (c.organization) info.append(node('small', '', c.organization));
    if (c.email) {
      const email = node('a', '', c.email);
      email.href = 'mailto:' + encodeURIComponent(c.email);
      info.append(email);
    }
    if (c.phone) {
      const tel = node('a', '', c.phone);
      tel.href = 'tel:' + c.phone.replace(/[^\d+*#,;]/g, '');
      info.append(tel);
    }
    const buttons = node('div', 'contact-actions');
    const star = action(
      c.favorite ? '★' : '☆',
      () => {
        persist({ ...c, favorite: !c.favorite });
        render(c.id);
        directoryStatus(unavailable ? 'Favorite updated for this session.' : 'Favorite updated.');
      },
      { name: 'Favorite ' + c.name, pressed: !!c.favorite },
    );
    buttons.append(
      star,
      action('Edit', () => openEditor(c), { name: 'Edit ' + c.name }),
      action('vCard', () => vcard(c), { name: 'Download vCard for ' + c.name }),
      action('Delete', () => removeContact(c), { name: 'Delete ' + c.name }),
    );
    row.append(avatar, info, buttons);
    list.append(row);
    if (focusId === c.id) star.focus();
  }
  if (focusId && !list.contains(document.activeElement)) element('favorites').focus();
  element('empty').hidden = entries.length > 0;
  element('empty').textContent = contacts.size
    ? 'No contacts match these filters.'
    : 'Your directory is empty. Add a contact to get started.';
}
element('add-contact').onclick = () => openEditor();
element('cancel-contact').onclick = () => element('editor').close();
element('search').addEventListener('input', () => render());
element('favorites').onclick = () => {
  onlyFavorites = !onlyFavorites;
  render();
};
element('contact-form').onsubmit = (e) => {
  e.preventDefault();
  const c = Object.fromEntries(contactFields.map((key) => [key, element(key).value.trim()]));
  if (!c.name || (!c.email && !c.phone)) {
    element('editor-error').textContent = 'Enter a name and an email address or phone number.';
    return;
  }
  if (c.phone && !/[0-9]/.test(c.phone)) {
    element('editor-error').textContent = 'Enter a phone number with at least one digit.';
    return;
  }
  if (editing && !contacts.has(editing)) {
    element('editor-error').textContent = 'This contact was deleted in another tab.';
    return;
  }
  c.id = editing || crypto.randomUUID();
  c.favorite = contacts.get(c.id)?.favorite || false;
  persist(c);
  element('editor').close();
  render();
  directoryStatus(
    unavailable
      ? 'Saved for this session. Download a vCard to keep a copy.'
      : 'Contact saved on this device.',
  );
};
window.addEventListener('storage', (e) => {
  if (e.key === null) {
    contacts.clear();
    render();
    return;
  }
  if (!e.key.startsWith(prefix)) return;
  const key = e.key.slice(prefix.length),
    c = parseEntry(e.newValue);
  if (c && c.id === key) contacts.set(key, c);
  else contacts.delete(key);
  render();
});
render();
if (unavailable) directoryStatus('Storage is unavailable. Contacts can be exported as vCards.');

const serverMode = document.documentElement.dataset.delivery === 'server';
element('delivery-hint').textContent = serverMode
  ? 'Send a message directly to Amaan.'
  : 'Prepare an email to Amaan. You can review and send it in your email app.';
element('send-message').textContent = serverMode ? 'Send message' : 'Prepare email';
function emailDraft(data, lead) {
  const status = element('message-status');
  const body = data.messege + '\n\n' + data.name + '\n' + data.email;
  const a = node('a', '', 'Open email draft');
  a.href =
    'mailto:amaaniqbal3k@gmail.com?subject=' +
    encodeURIComponent('Portfolio message from ' + data.name) +
    '&body=' +
    encodeURIComponent(body);
  const copy = action('Copy message', async () => {
    try {
      await navigator.clipboard.writeText(body);
      status.firstChild.textContent = 'Message copied. ';
    } catch {
      status.firstChild.textContent = 'Copy from the message field or use the email draft. ';
    }
  });
  status.replaceChildren(
    document.createTextNode(lead + ' '),
    a,
    document.createTextNode(' · '),
    copy,
  );
}
element('message-form').onsubmit = async (e) => {
  e.preventDefault();
  const form = e.currentTarget,
    button = element('send-message');
  const data = Object.fromEntries(
    Array.from(new FormData(form), ([k, v]) => [k, String(v).trim()]),
  );
  if (!data.name || !data.messege) {
    element('message-status').textContent = 'Enter your name and a message.';
    return;
  }
  if (!serverMode) {
    emailDraft(data, 'Your email draft is ready.');
    return;
  }
  button.disabled = true;
  element('message-status').textContent = 'Sending…';
  try {
    const response = await fetch('./api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw Error();
    const result = await response.json();
    if (!result.saved) throw Error();
    if (
      form.elements.messege.value.trim() === data.messege &&
      form.elements.email.value.trim() === data.email &&
      form.elements.name.value.trim() === data.name
    )
      form.reset();
    element('message-status').textContent = 'Your message was delivered.';
  } catch {
    emailDraft(data, 'Delivery could not be confirmed. You can send an email instead.');
  } finally {
    button.disabled = false;
  }
};
