// Runs before Next.js client chunks and devtools initialize so ResizeObserver
// callbacks defer layout mutations to the next animation frame and benign
// ResizeObserver loop notifications do not surface as uncaught runtime errors.
export const RESIZE_OBSERVER_GUARD_SCRIPT = `(function () {
  if (typeof window === "undefined" || window.__nrGearRoGuarded) return;
  window.__nrGearRoGuarded = true;

  var LOOP_MESSAGES = [
    "ResizeObserver loop completed with undelivered notifications.",
    "ResizeObserver loop limit exceeded"
  ];

  window.addEventListener(
    "error",
    function (event) {
      var message = event && typeof event.message === "string" ? event.message : "";
      if (LOOP_MESSAGES.indexOf(message) !== -1) {
        event.stopImmediatePropagation();
        event.preventDefault();
      }
    },
    true
  );

  var NativeResizeObserver = window.ResizeObserver;
  if (typeof NativeResizeObserver !== "function") return;

  class SafeResizeObserver extends NativeResizeObserver {
    constructor(callback) {
      var frameId = 0;
      var pending = new Map();
      super(function (entries, observer) {
        for (var i = 0; i < entries.length; i++) {
          pending.set(entries[i].target, entries[i]);
        }
        if (frameId) return;
        frameId = window.requestAnimationFrame(function () {
          frameId = 0;
          if (pending.size === 0) return;
          var batch = Array.from(pending.values());
          pending.clear();
          callback(batch, observer);
        });
      });
      this._roPending = pending;
      this._roCancel = function () {
        if (frameId) {
          window.cancelAnimationFrame(frameId);
          frameId = 0;
        }
      };
    }

    unobserve(target) {
      this._roPending.delete(target);
      if (this._roPending.size === 0) this._roCancel();
      super.unobserve(target);
    }

    disconnect() {
      this._roPending.clear();
      this._roCancel();
      super.disconnect();
    }
  }

  try {
    window.ResizeObserver = SafeResizeObserver;
  } catch (e) {
    // Fallback to the error event guard above if ResizeObserver is non-writable
  }
})();`;
