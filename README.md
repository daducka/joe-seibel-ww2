# Joseph R. Seibel WWII Flight Log

A family archive exploring Joe Seibel’s flight records through a map, timeline, paired source scans, and sourced regional context.

## Run locally

From the repository root, run:

```sh
python3 -m http.server --bind 127.0.0.1 8000
```

Open [the local site](http://127.0.0.1:8000/). The site runs as static HTML, CSS, and JavaScript. The local server lets the browser load the JSON and images.

Data lives in `src/data/`. See [the data model](docs/data-model.md) for review states, citations, and scan references. The offline basemap uses public-domain [Natural Earth](https://www.naturalearthdata.com/downloads/) v5.1.2 data. Land, international borders, lakes, and rivers use 1:50m sources. Administrative borders and populated places use 1:10m sources. Country and subdivision labels use 1:50m sources. These are modern geographic references for the historical logbook.

## Source scan handling

Keep original scans and archive bundles outside the public website repository. Browser-ready derivatives belong in `src/assets/logbook-scans/book-01/`, `book-02/`, and `book-03/`.

The scan manifest maps stable asset IDs to local image paths and original filenames. Use the asset ID for derivative filenames and retain the original scan filename in the manifest.
