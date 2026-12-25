/**
 * Netlify Function — AdBlueMedia offer artwork proxy
 * GET /api/adbluemedia/icon?t=<signed-token>
 *
 * Streams the provider-supplied `network_icon` through our own origin so the
 * browser never hotlinks a third-party host and the strict CSP stays intact.
 */

import { handleAdBlueMediaIconRequest } from '../lib/adbluemedia';

export const config = {
  path: '/api/adbluemedia/icon',
};

export default async function handler(request: Request): Promise<Response> {
  return handleAdBlueMediaIconRequest(request);
}
