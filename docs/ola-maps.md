# Ola Maps for ORGANIGO

Customer, rider, store admin and super admin views use the same Ola vector style rendered by MapLibre GL JS. WebGL is required. The map library loads when a map opens.

Keep OLA_MAPS_API_KEY on the backend only. Verify access to Places, vector maps and Directions in the Ola console. Deploy the backend before the frontend. Previous VITE map flags have no effect. The old optional raster endpoint remains for older clients.

- POST /api/ola-maps/places handles search and reverse lookup.
- GET /api/ola-maps/vector accepts an Ola vector asset path. Check style, glyph, sprite and tile requests in staging.
- POST /api/ola-maps/directions receives origin and destination coordinates. Opening rider directions asks for browser GPS and shows a single route estimate. It does not continuously track location.
- /map uses a fragment for coordinates. Treat links as private. Previously stored order links are unchanged.

Before releasing, check Chaibasa search, GPS denial, entrance confirmation, store pickup pins, rider routes and dispatch previews. Verify quota and attribution. Roll back frontend first, then backend. No schema migration is required.
