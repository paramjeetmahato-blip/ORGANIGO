// =====================================
// ORGANIGO - ACCURATE GPS LOCATION
// =====================================

function getAccurateLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(
        new Error(
          "Your browser does not support GPS. Please select your delivery location manually."
        )
      );
      return;
    }

    let bestPosition = null;
    let watchId = null;
    let finished = false;
    let timer = null;

    const cleanup = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }

      if (timer !== null) {
        clearTimeout(timer);
      }
    };

    const finish = (position) => {
      if (finished) return;

      finished = true;
      cleanup();

      if (!position) {
        reject(
          new Error(
            "Unable to detect your location. Please turn ON your device location services or select your address manually."
          )
        );
        return;
      }

      resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
      });
    };

    const fail = (message) => {
      if (finished) return;

      finished = true;
      cleanup();
      reject(new Error(message));
    };

    watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (
          !bestPosition ||
          position.coords.accuracy < bestPosition.coords.accuracy
        ) {
          bestPosition = position;
        }

        if (position.coords.accuracy <= 30) {
          finish(position);
        }
      },

      (error) => {
        if (finished) return;

        if (error.code === 1) {
          fail(
            "Location permission is blocked. Allow location access in your browser settings, or select your delivery address manually."
          );
          return;
        }

        if (error.code === 2) {
          if (bestPosition) {
            finish(bestPosition);
          } else {
            fail(
              "Your device location is turned OFF or unavailable. Turn ON Location Services and try again, or select your address manually."
            );
          }
          return;
        }

        if (error.code === 3) {
          if (bestPosition) {
            finish(bestPosition);
          } else {
            fail(
              "GPS is taking too long to respond. Check your device location settings and try again, or select your address manually."
            );
          }
        }
      },

      {
        enableHighAccuracy: true,
        maximumAge: 10000,
        timeout: 25000,
      }
    );

    timer = setTimeout(() => {
      finish(bestPosition);
    }, 20000);
  });
}

export default getAccurateLocation;

let pending;
export function startGps(){pending=getAccurateLocation();pending.catch(()=>{});const request=pending;setTimeout(()=>{if(pending===request)pending=null},30000)}
export function takeGps(){const value=pending;pending=null;return value||getAccurateLocation()}
