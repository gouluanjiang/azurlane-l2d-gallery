// Keep the file:// gallery independent of Electron. The dev server and both
// desktop packages use the same extra stylesheet and script.
function desktopHtml(html) {
  return html
    .replace('</head>', '<link rel="stylesheet" href="desktop/desktop.css">\n</head>')
    .replace('</body>', '<script src="desktop/renderer.js"></script>\n</body>');
}
module.exports = { desktopHtml };
