/* Travel Scanner: the first thing to run. On iPhone, iPad and Mac, an icon added from Safari should open the address on show,
   because that address carries the staff link. A manifest would make it open the plain page instead. With Firebase there is no such link. */
(function () {
  var n = navigator, apple = /iPhone|iPad|iPod/.test(n.userAgent) || /^Mac/.test(n.platform || '') && /^((?!chrome|chromium|crios|edg|firefox|fxios).)*safari/i.test(n.userAgent);
  var m = document.querySelector('link[rel="manifest"]'); if (apple && m && !window.TRAVEL_SCAN_CLOUD) m.parentNode.removeChild(m);
  /* phones that cannot read the newer colour rules get the same styles written the older way */
  var s = document.querySelector('link[rel="stylesheet"]'); if (s && !(window.CSS && CSS.supports && CSS.supports('color', 'light-dark(#000, #fff)'))) s.href = s.getAttribute('href').replace('app.css', 'old.css');
})();
