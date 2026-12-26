# Company logo sources

The company directory and Pipeline cards use Icon Horse to retrieve the site icon for each public website. If the first lookup fails or the image cannot be decoded, the app tries Google's favicon service. Only the normalized hostname is shared with either provider. Requests omit credentials, referrers and any path or query supplied by the user. The app displays the icon on a white tile and falls back to the company initial if the website is missing, invalid, or the lookup fails.

The browser shares one in-flight request per hostname and reuses the result for seven days in Cache Storage, including across page reloads. A different hostname gets its own lookup. If both sources return HTTP 404 for a new website, the browser retries after 15 minutes. If a refresh fails temporarily, the previous image remains available. Clearing site data clears this cache.

In production, Vercel Image Optimization shares public 128-pixel icons across visitors with a minimum cache lifetime of seven days. The browser can receive an older cached version when a site changes its icon without changing its domain. The optimizer allows only the configured icon endpoints. Development builds and unsupported formats use the providers directly.

## Historical asset sources

The following files in `public/company-logos` are no longer used for company records. The public sponsor artwork is also separate from the directory and Pipeline.

| Website | Source for the packaged image |
| --- | --- |
| [boschrexroth.com](https://www.boschrexroth.com/) | [Site icon](https://dc-mkt-prod.cloud.bosch.tech/xrm/media/tech/img/favicons/apple-touch-icon.png) |
| [buschvacuum.com](https://www.buschvacuum.com/) | [Site icon](https://www.buschvacuum.com/no/technical/layout/images/favicon/logo_busch_positive_180x180px_rgb_72dpi.ico) |
| [dnb.no](https://www.dnb.no/) | [Site icon](https://www.dnb.no/webframe/static/dnb/favicon-180x180.png) |
| [equinor.com](https://www.equinor.com/) | [Site icon](https://www.equinor.com/favicon.ico) |
| [garrettmotion.com](https://www.garrettmotion.com/) | [Site icon](https://www.garrettmotion.com/wp-content/uploads/2026/04/cropped-favicon-64x64-1-192x192.png) |
| [gjensidigestiftelsen.no](https://www.gjensidigestiftelsen.no/) | [Site icon](https://www.gjensidigestiftelsen.no/content/uploads/2022/04/favicon.png) |
| [nammo.com](https://www.nammo.com/) | [Site icon](https://www.nammo.com/wp-content/uploads/2026/06/favicon-256x256-1.png) |
| [nordiccrane.com](https://nordiccrane.com/) | [Site icon](https://nordiccrane.com/wp-content/uploads/2024/02/cropped-favicon-192x192.png) |
| [obos.no](https://www.obos.no/) | [Site icon](https://www.obos.no/apple-touch-icon.png) |
| [offshorenorge.no](https://www.offshorenorge.no/) | [Site icon](https://www.offshorenorge.no/favicon.svg) |
| [optituning.no](https://www.optituning.no/) | [Site icon](https://www.optituning.no/icon-4usi79.png?icon.2ocnm693pksk7.png) |
| [studentdemokratiet.no](https://www.studentdemokratiet.no/) | [Site icon](https://static.wixstatic.com/media/f670bf_5ac814efd68b4e91a348933fb7eb0815%7Emv2.png/v1/fill/w_192%2Ch_192%2Clg_1%2Cusm_0.66_1.00_0.01/f670bf_5ac814efd68b4e91a348933fb7eb0815%7Emv2.png) |
| [yko.no](https://yko.no/) | [Header logo](https://www.kursagenten.no/logo/6243_YKO_YKO-logo.png) |
