import fullyKiosk from "./fullykiosk";
import immichFrame from "./immichframe";
import { triggerNewAsset } from "./polling";

let isSleeping = false;

// Tap-to-wake (sleep_tap_wake): while Date.now() < wokenUntil the screen stays awake inside the sleep window
let tapWakeMs = 0;
let wokenUntil = 0;
let lastTouchWake = 0;
let lastScreensaver = false;
let lastRunningInImmichFrame = false;

/**
 * Enables or disables UI sleep mode and optionally controls the device screensaver state. Triggers a new asset when waking up from sleep.
 *
 * When sleep mode is enabled, the "sleep" CSS class is added to the document body; when disabled, it is removed.
 * If {@link screensaver} is true, the device screensaver state is set to match {@link turnOn} using the Fully Kiosk API.
 * If {@link runningInImmichFrame} is true, the Immich Frame screensaver state is also updated.
 * While a tap has woken the screen (see {@link initTapWake}), a request to sleep is ignored.
 *
 * @param turnOn - Whether to enable (true) or disable (false) sleep mode.
 * @param screensaver - Whether to also control the device screensaver state.
 * @param runningInImmichFrame - Whether the app is running inside Immich Frame and should update its screensaver state.
 */
function sleepMode(
    turnOn: boolean,
    screensaver: boolean,
    runningInImmichFrame: boolean,
): void {
    lastScreensaver = screensaver;
    lastRunningInImmichFrame = runningInImmichFrame;

    // a /sleep reply sent before the tap reached the server must not put the screen straight back to sleep
    if (turnOn && isTapWoken()) return;

    if (turnOn) {
        document.body.classList.add("sleep");
        isSleeping = true;
    } else {
        document.body.classList.remove("sleep");
        if (isSleeping) {
            triggerNewAsset();
        }
        isSleeping = false;
    }

    if (screensaver) {
        fullyKiosk.setScreensaverState(turnOn);
        if (runningInImmichFrame) immichFrame.setScreensaverState(turnOn);
    }
}

/**
 * Whether a tap has woken the screen and its wake time has not run out.
 * While true, {@link clientData} sends `sleep_woken` so the server serves assets inside the sleep window.
 */
function isTapWoken(): boolean {
    return tapWakeMs > 0 && Date.now() < wokenUntil;
}

/**
 * Wakes the screen for the configured minutes. The tap that wakes it is swallowed, so it does not
 * also pause the slideshow, open the menu or change the asset. When the wake time runs out the
 * next /sleep poll (every 15 s) puts the screen back to sleep if the sleep window is still on.
 */
function wake(e: Event): void {
    e.preventDefault();
    e.stopPropagation();
    wokenUntil = Date.now() + tapWakeMs;
    sleepMode(false, lastScreensaver, lastRunningInImmichFrame);
}

/**
 * Sets up tap-to-wake. Does nothing when {@link minutes} is 0 (the default): a tap during sleep then does nothing, as before.
 *
 * Listens in the capture phase on the document, so it runs before the navigation layer's own handlers.
 * `touchend` is used for touch screens because iOS only sends `click` to elements it considers clickable;
 * `click` covers mice. A click that follows a waking touch is swallowed too.
 *
 * @param minutes - How many minutes a tap keeps the screen awake during sleep mode.
 */
function initTapWake(minutes: number): void {
    if (!minutes || minutes <= 0) return;
    tapWakeMs = minutes * 60 * 1000;

    document.addEventListener(
        "touchend",
        (e) => {
            if (!isSleeping) return;
            lastTouchWake = Date.now();
            wake(e);
        },
        { capture: true, passive: false },
    );

    document.addEventListener(
        "click",
        (e) => {
            if (isSleeping) {
                wake(e);
                return;
            }
            // the click iOS may still synthesize from the waking touch
            if (Date.now() - lastTouchWake < 800) {
                e.preventDefault();
                e.stopPropagation();
            }
        },
        true,
    );
}

export { initTapWake, isTapWoken, sleepMode };
