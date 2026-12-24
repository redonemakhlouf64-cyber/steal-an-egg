/**
 * Netlify Function — AdBlueMedia lead verification
 * POST /api/adbluemedia/verify
 *
 * Validates the signed visit session and selected offer, checks the official
 * AdBlueMedia check2.php lead feed, and reports completion only when a real
 * lead matches this session, reward and offer using confirmed fields.
 */

import { handleAdBlueMediaVerifyRequest } from '../lib/adbluemedia';

export const config = {
  path: '/api/adbluemedia/verify',
};

export default async function handler(request: Request): Promise<Response> {
  return handleAdBlueMediaVerifyRequest(request);
}
