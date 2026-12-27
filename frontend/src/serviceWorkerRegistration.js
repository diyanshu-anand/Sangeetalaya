
const serviceWorkerRegistration = {
  register() {
    if (!("serviceWorker" in navigator)) {
      console.warn("Service workers are not supported by this browser.");
      return;
    }

    const isDevelopment = process.env.NODE_ENV === "development";

    window.addEventListener("load", async () => {
      if (isDevelopment) {
        try {
          const registrations =
            await navigator.serviceWorker.getRegistrations();

          await Promise.all(
            registrations.map((registration) =>
              registration.unregister()
            )
          );

          console.log(
            "Sangeetalaya service worker disabled in development."
          );
        } catch (error) {
          console.error(
            "Unable to unregister development service worker:",
            error
          );
        }

        return;
      }

      const swUrl = `${process.env.PUBLIC_URL}/service-worker.js`;

      navigator.serviceWorker
        .register(swUrl)
        .then((registration) => {
          console.log("Sangeetalaya production service worker registered.");

          registration.onupdatefound = () => {
            const installingWorker = registration.installing;

            if (!installingWorker) return;

            installingWorker.onstatechange = () => {
              if (
                installingWorker.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                console.log("New Sangeetalaya version available.");
              }
            };
          };
        })
        .catch((error) => {
          console.error("Service worker registration failed:", error);
        });
    });
  },
};

export default serviceWorkerRegistration;
