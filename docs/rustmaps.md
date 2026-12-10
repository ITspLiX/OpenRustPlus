# RustMaps dashboard map

## Farming heatmap

The heatmap now shows only farming resource and animal spawn suitability from the server's parsed `.map` data. Live player, death, event and shop heat layers and their recording controls have been removed from the interface; runtime recording is disabled. Existing historical files are retained. Vehicle spawn categories are excluded from farming controls. Ore spawn areas are selected initially. These rasters show possible spawn areas rather than currently spawned entities. A rendered RustMaps image alone does not provide this spawn raster; an appropriate `.map` file is still required.

Configure the RustMaps API key in Admin and pair a real Rust server. For procedural maps, the dashboard looks up the active server's seed and world size using RustMaps API v4 and loads its raw render. The API key stays on the server. Lookups are cached for five minutes; failures back off for thirty seconds. Staging, custom, mismatched and untrusted image results are rejected.

For Docker, set `RUSTMAPS_API_KEY` in `.env` and recreate the container. An environment key takes precedence over the saved Admin key for both renders and resource downloads. Admin shows that the key is managed by the environment without revealing it.

The direct Rust+ image remains available while the render loads, or if the lookup fails. RustMaps image bytes are served by the authenticated `/api/map-render/image` endpoint, so the browser's existing same-origin image policy remains intact. The proxy accepts only validated RustMaps targets, follows no redirects, sends no API key to the image host, limits images to 16 MB, and checks PNG/JPEG/WebP signatures. Image requests share a bounded cache; changes to the paired map discard late responses. Demo mode retains its explicitly simulated map. Custom maps retain their direct server image. The resource heatmap download is a separate feature: a render can be available even when downloading a vanilla `.map` file is not supported by RustMaps.

The map toolbar identifies the displayed source as RustMaps, Rust+, or demo. Render and heat overlays share the same display dimensions. Switching maps clears the previous image while the new one loads.

For manual uploads, standard `proceduralmap.<size>.<seed>.<version>.map` filenames are checked against the connected server. Renaming a file cannot establish its contents; custom filenames have no seed proof. Newly uploaded resource rasters are bound to the active server seed and hidden after a seed change. Legacy uploads without stored seed metadata can only be checked by size and should be reuploaded when the server wipes.

Image dimensions are scaled to the existing Rust+ map coordinate frame. Live monument/player alignment against a real RustMaps render has not yet been verified; it requires a paired procedural server and a configured API key. Seed and size alone do not establish compatibility across Rust map-generation versions.
