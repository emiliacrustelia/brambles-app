/* global SLEEP_MS */
// Waits SLEEP_MS real milliseconds (Maestro has no plain wait command). Busy loop on purpose;
// inside a function because Maestro scripts share one context within a flow.
(function () {
  const end = Date.now() + parseInt(SLEEP_MS, 10);
  while (Date.now() < end) {
    // wait
  }
})();
