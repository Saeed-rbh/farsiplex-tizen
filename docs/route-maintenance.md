# Maintaining catalog routes

The installed app reads `config/routes.json` from this repository’s `main` branch over HTTPS. The first catalog request starts immediately. If the known routes fail, the app checks the result of the background configuration request before looking for navigation links. Valid configuration is cached locally. Invalid JSON, unsupported versions, oversized content and network failures leave the previous configuration intact.

To repair a moved catalog without reinstalling:

1. Open the provider’s website and inspect its Home, Movies and TV Shows navigation links.
2. Confirm the replacement page returns usable catalog cards, not a login page or an error page.
3. Update the matching provider and category in `config/routes.json`. Put the verified replacement path first and retain known working alternatives. Keep schema version `1`.
4. Commit and push the change. Reopen the app to let its background check fetch the new configuration, then choose Refresh. Configuration delivery depends on GitHub caching and network availability.

Only the existing `https://farsiplex.com` and `https://farsiland.com` origins are allowed. Values must be same-origin catalog paths without queries, fragments, credentials or executable content. Keep each list to five paths or fewer. Pagination links remain provider-controlled and are not rewritten to a catalog’s first page.

Navigation discovery is a second recovery path when configuration is unavailable or outdated. The app reads the provider’s navigation and recognizes the explicit “Go to Homepage” button on the FarsiPlex landing page. It parses the markup without executing website scripts. A page must return usable titles from the correct origin and category before the app remembers the route for the session.

When no live source works, the app shows a saved browsing snapshot or the bundled index with an availability message. Playback still needs an operational provider. An empty installation with no usable source or bundled titles shows a retryable error rather than claiming to have refreshed successfully.
