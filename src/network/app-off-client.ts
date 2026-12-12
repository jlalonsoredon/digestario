import Constants from 'expo-constants';

import { createOffClient } from './off-client';

/** The app's Open Food Facts client: the device `fetch` and the app version from app.json. */
export const appOffClient = createOffClient({
  fetch: (url, init) => fetch(url, init),
  appVersion: Constants.expoConfig?.version ?? '0.0.0',
});
