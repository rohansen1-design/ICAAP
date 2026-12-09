# ICAAP Studio 1.1

Internal capital adequacy assessment demonstration and editable source. This repository includes a prebuilt local runtime, synthetic data, Excel templates and user guides. It contains no assessment history or account credentials.

## Run the local demo

Use Node.js 22.13 or later. On Windows, double-click `START-WINDOWS.cmd`. Alternatively run `npm ci` and `npm start` from the repository root, then open http://127.0.0.1:8787/. First setup downloads runtime dependencies. The server listens locally and the demo uses simulated roles. See START-HERE.txt.

## Work on the source

The editable application is in `source/`. See its README and technical guide for development, migrations and tests. The root launcher runs the prebuilt files in `dist/`. Rebuild and refresh those files to include future source changes.

## Hosting

GitHub stores this code. Running the full application requires server routes and a database. This local package does not supply production bank authentication. Deploy the shared version in IT-approved hosting with the organisation's identity provider.
