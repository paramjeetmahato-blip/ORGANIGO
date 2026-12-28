# Customer map configuration

The customer site uses existing providers by default. No credential is required for that mode.

1. Create a server credential in the [Ola Maps developer portal](https://maps.olakrutrim.com/docs/auth). Enable Places autocomplete and reverse geocoding. Configure usage limits and review service terms before enabling customer traffic.
2. Set OLA_MAPS_API_KEY on the backend only. Do not add the key to Git or VITE variables. Restart the backend.
3. Set VITE_OLA_MAPS_ENABLED=true for the frontend build. Rebuild and check /shop with manual search, GPS, saved addresses and denied permission. The app sends search terms and optional reference coordinates or GPS coordinates to POST /api/ola-maps/places. Existing lookup providers can receive requests on fallback.
4. Optional map layer requires a compatible XYZ raster endpoint from Ola. Set OLA_MAPS_RASTER_PATH to the provider path beginning with /tiles/ and containing {z}, {x}, {y}. Exclude the hostname, query and key. Only PNG, WebP and JPEG tiles are supported. Verify entitlement, attribution, path and quota before setting VITE_OLA_RASTER_ENABLED=true. Vector styles are not supported. Without this option Leaflet keeps the existing street and satellite layers.
5. Verify real coordinates, address components, serviceability and quota in testing before moving to production. This integration does not change checkout validation or rider navigation.

To disable, remove both frontend flags and rebuild. Remove backend credentials once older clients have been retired. No database change is required.
