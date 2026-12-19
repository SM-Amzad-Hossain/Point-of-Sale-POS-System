import type { CapacitorConfig } from '@capacitor/cli';

/**
 * সেবা বাজার (allsheba.com) — Android app.
 *
 * The app loads the live WordPress site directly in the WebView. `server.url`
 * is intentionally NOT set and `allowNavigation` is intentionally empty:
 *
 *  - `server.url` + `allowNavigation` makes Capacitor proxy every HTML response
 *    through Java's HttpURLConnection, which can corrupt gzip-compressed pages
 *    and bypasses Chromium's cookie/cache handling.
 *  - Instead, the bundled loading page (www/index.html) hands over to
 *    https://allsheba.com/ and MainActivity's WebView client keeps allsheba.com
 *    navigation inside the app while letting Chromium fetch it natively.
 *
 * `webDir` holds the branded loading page and the offline page (www/offline.html).
 */
const config: CapacitorConfig = {
  appId: 'com.allsheba.app',
  appName: 'সেবা বাজার',
  webDir: 'www',
  // Lets the site owner recognise app traffic in analytics / server logs.
  appendUserAgent: ' AllShebaApp/1.0',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#ffffff',
  },
  plugins: {
    SystemBars: {
      style: 'LIGHT',
      insetsHandling: 'css',
    },
  },
};

export default config;
