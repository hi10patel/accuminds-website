// MIS template page: once the download starts, point to the done-for-you offer further down.
// The download itself is counted by analytics.js; nothing is sent from here.
const note = document.getElementById('download-note');
if (note) {
  document.querySelectorAll('main a[download]').forEach((link) => {
    link.addEventListener('click', () => { note.hidden = false; });
  });
}
