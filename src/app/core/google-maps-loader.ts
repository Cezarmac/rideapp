/// <reference types="google.maps" />

// Loads the Google Maps JavaScript API script once, even if multiple
// pages/components call loadGoogleMaps().
//
// Note: script.onerror only fires if the JS FILE itself fails to load
// (no internet, domain blocked by an extension/ad-blocker, CSP, etc). If the
// key is invalid, unauthorized, billing isn't set up, or the API isn't
// enabled in the Google Cloud Console, the file still loads fine (onload
// fires) and Google Maps itself reports the error via window.gm_authFailure
// and in the browser console (look for "InvalidKeyMapError",
// "ApiNotActivatedMapError", "RefererNotAllowedMapError", etc).
//
// &language=en forces addresses/results to come back in English regardless
// of the browser's locale (otherwise Google infers it from the region, which
// can return Portuguese results for users in Brazil).
let loadPromise: Promise<void> | null = null;

declare global {
  interface Window {
    gm_authFailure?: () => void;
  }
}

export function loadGoogleMaps(apiKey: string): Promise<void> {
  if (typeof google !== 'undefined' && google.maps) {
    return Promise.resolve();
  }

  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = new Promise<void>((resolve, reject) => {
    let settled = false;

    window.gm_authFailure = () => {
      if (settled) {
        return;
      }
      settled = true;
      loadPromise = null;
      reject(
        new Error(
          'Google rejected the API key (auth failure). Check: the key in maps.config.ts is correct, ' +
            '"Maps JavaScript API" is enabled, billing is active on the Google Cloud project, and the ' +
            "key's HTTP referrer restrictions allow this domain/localhost."
        )
      );
    };

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&language=en`;
    script.async = true;
    script.defer = true;

    script.onload = () => {
      if (settled) {
        return;
      }
      settled = true;
      resolve();
    };

    script.onerror = (event) => {
      if (settled) {
        return;
      }
      settled = true;
      loadPromise = null;
      console.error('Error loading the Google Maps script:', event);
      reject(
        new Error(
          'The Google Maps script failed to load (no internet, domain blocked by ' +
            'an ad-blocker/extension, or CSP). Check the browser console for details.'
        )
      );
    };

    document.head.appendChild(script);
  });

  return loadPromise;
}