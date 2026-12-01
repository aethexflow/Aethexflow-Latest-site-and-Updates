const root = document.querySelector('#root');
const launchTemplate = document.querySelector('#launch-kit-entry');
const downloadTemplate = document.querySelector('#aethi-download-entry');
let card;
let download;
let openedTool = false;

if (root && launchTemplate && downloadTemplate) {
  const placeEntries = () => {
    const path = window.location.pathname.replace(/\/$/, '') || '/';
    if (!openedTool && path === '/tools' && new URLSearchParams(location.search).get('open') === 'background-remover') {
      const button = [...root.querySelectorAll('main button')].find(item => item.textContent.trim() === 'Remove a background');
      if (button) { openedTool = true; button.click(); }
    }
    const heading = path === '/' && root.querySelector('main h1');
    if (!heading || !/^peace be upon you(?:[ ,]|$)/i.test(heading.textContent.trim())) {
      card?.remove();
      download?.remove();
      return;
    }
    const introduction = heading.closest('section');
    if (!introduction?.parentElement) return;
    download ??= downloadTemplate.content.firstElementChild.cloneNode(true);
    card ??= launchTemplate.content.firstElementChild.cloneNode(true);
    if (download.parentElement !== introduction) introduction.append(download);
    if (card.previousElementSibling !== introduction) introduction.after(card);
  };
  new MutationObserver(placeEntries).observe(root, { childList: true, subtree: true });
  window.addEventListener('popstate', placeEntries);
  placeEntries();
}
