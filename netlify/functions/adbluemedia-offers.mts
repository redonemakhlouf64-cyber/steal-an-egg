/**
 * Netlify Function — AdBlueMedia offers (server-side proxy)
 * POST /api/adbluemedia/offers
 *
 * Fetches real offers from the AdBlueMedia Offers API using the server-only
 * publisher ID and API key, creates an opaque visit session, and returns
 * normalized offers with signed verification tokens. The API key never
 * reaches the browser.
 */

import { handleAdBlueMediaOffersRequest } from '../lib/adbluemedia';

export const config = {
  path: '/api/adbluemedia/offers',
};

export default async function handler(request: Request): Promise<Response> {
  return handleAdBlueMediaOffersRequest(request);
}
