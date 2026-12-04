// =====================================
// ORGANIGO - IMPROVED GPS LOCATION
// =====================================

function getAccurateLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(
        new Error("Your browser does not support GPS location.")
      );
      return;
    }

    let bestPosition = null;
    let watchId = null;
    let finished = false;
    let timer = null;

    // =====================================
    // FINISH GPS
    // =====================================

    const finish = (position) => {
      if (finished) return;

      finished = true;

      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }

      if (timer !== null) {
        clearTimeout(timer);
      }

      if (!position) {
        reject(
          new Error(
            "Location unavailable. Please select your location manually on the map."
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

    // =====================================
    // WATCH GPS LOCATION
    // =====================================

    watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (
          !bestPosition ||
          position.coords.accuracy <
            bestPosition.coords.accuracy
        ) {
          bestPosition = position;
        }

        // Excellent accuracy
        if (position.coords.accuracy <= 30) {
          finish(position);
        }
      },

      (error) => {
        if (finished) return;

        if (error.code === 1) {
          finished = true;

          if (watchId !== null) {
            navigator.geolocation.clearWatch(watchId);
          }

          if (timer !== null) {
            clearTimeout(timer);
          }

          reject(
            new Error(
              "Location permission denied. Please allow location access."
            )
          );

          return;
        }

        // If a reading already exists, use it.
        if (bestPosition) {
          finish(bestPosition);
        }
      },

      {
        enableHighAccuracy: true,
        maximumAge: 10000,
        timeout: 25000,
      }
    );

    // =====================================
    // WAIT FOR BEST AVAILABLE LOCATION
    // =====================================

    timer = setTimeout(() => {
      finish(bestPosition);
    }, 20000);
  });
}

export default getAccurateLocation;