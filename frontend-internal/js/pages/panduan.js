// Halaman panduan portal internal: guard + sidebar
(async function () {
  const user = await Auth.guard();
  if (!user) return;
  UI.renderSidebar('panduan');
  UI.refreshIcons();
})();
