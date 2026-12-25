/* Travel Scanner: start the page, then load the zip library, which is only needed for Excel files. */
if (TS.cloud.on) TS.cloud.begin(); else TS.solo.begin();
(function () { var z = document.createElement('script'); z.src = 'js/jszip.min.js?v=3495b1ab18'; z.onerror = function () { TS.noZip = true; }; document.head.appendChild(z); })();
