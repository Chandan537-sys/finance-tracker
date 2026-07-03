import { clerkClient } from '@clerk/nextjs/server';

/**
 * Retrieves the user's Google OAuth access token via Clerk's backend SDK.
 *
 * Clerk automatically handles token refresh when the stored access token
 * has expired, so this always returns a valid (or freshly refreshed) token.
 *
 * @param {string} clerkUserId - The Clerk user ID (e.g. from auth())
 * @returns {{ accessToken: string|null, error: string|null }}
 */
export async function getGoogleAccessToken(clerkUserId) {
  try {
    const client = await clerkClient();

    const tokenResponse = await client.users.getUserOauthAccessToken(
      clerkUserId,
      'google', // provider
    );

    // Clerk returns an array — take the first (most recent) token
    const tokens = tokenResponse?.data ?? tokenResponse;
    if (!Array.isArray(tokens) || tokens.length === 0) {
      return { accessToken: null, error: 'No Google OAuth token found for user. User may not have connected Google.' };
    }

    const { token } = tokens[0];
    if (!token) {
      return { accessToken: null, error: 'Token object exists but access token string is empty.' };
    }

    return { accessToken: token, error: null };
  } catch (err) {
    console.error('[getGoogleAccessToken] Failed:', err?.message ?? err);
    return {
      accessToken: null,
      error: err?.message ?? 'Unknown error retrieving Google token',
    };
  }
}
