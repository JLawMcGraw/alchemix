/**
 * CORS (Cross-Origin Resource Sharing) Configuration
 *
 * CORS is a security feature that controls which websites can access this API.
 * Without proper CORS configuration, browsers would block all requests from
 * the Next.js frontend (different port = different origin).
 *
 * How CORS Works:
 * 1. Browser makes request to API from frontend (port 3001)
 * 2. Browser checks if API allows requests from that origin
 * 3. If allowed: Request proceeds normally
 * 4. If blocked: Browser throws CORS error
 *
 * Security Benefits:
 * - Prevents unauthorized websites from using our API
 * - Protects users from CSRF (Cross-Site Request Forgery) attacks
 * - Ensures only our frontend can access user data
 *
 * Development vs Production:
 * - Dev: Allow localhost:3001 (Next.js dev server)
 * - Prod: Allow only deployed frontend URL (e.g., https://alchemix.com)
 */

import { CorsOptions, CorsOptionsDelegate } from 'cors';
import { Request } from 'express';
import { logger } from './logger';

/**
 * Allowed Origins List
 *
 * These are the only websites allowed to make requests to this API.
 * Any request from a different origin will be rejected.
 *
 * Origins included:
 * - http://localhost:3001: Local Next.js dev server (default port)
 * - http://localhost:3000: Alternative local port (if needed)
 * - process.env.FRONTEND_URL: Production frontend URL (set in .env)
 *
 * The filter(Boolean) removes undefined values (e.g., if FRONTEND_URL not set)
 */
const allowedOrigins = [
  'http://localhost:3001',   // Local Next.js development server
  'http://localhost:3000',   // Alternative local port
  process.env.FRONTEND_URL,  // Production frontend URL from environment
].filter(Boolean) as string[];

/**
 * Known development tools User-Agent patterns
 * These are allowed to make requests without Origin header in development mode
 */
const DEV_TOOL_PATTERNS = [
  /Postman/i,
  /Insomnia/i,
  /curl/i,
  /httpie/i,
  /Thunder Client/i,
  /REST Client/i,
];

/**
 * Check if request is from a known development tool
 */
function isDevToolRequest(userAgent: string | undefined): boolean {
  if (!userAgent) return false;
  return DEV_TOOL_PATTERNS.some(pattern => pattern.test(userAgent));
}

/**
 * CORS Options Configuration
 *
 * Defines the CORS policy for the API.
 */
export const corsOptions: CorsOptions = {
  /**
   * Origin Validation Function
   *
   * Called for every incoming request to determine if it should be allowed.
   *
   * @param origin - The origin of the incoming request (e.g., "http://localhost:3001")
   * @param callback - Function to call with decision: callback(error, allow)
   */
  origin: function (origin, callback) {
    /**
     * No Origin header: health checks, images, page navigation and other
     * servers. Let these through without CORS headers, so another site still
     * can't read the response. Cookies and CSRF tokens protect the data.
     * A file:// page sends the text "null", which is refused below.
     */
    if (!origin) {
      return callback(null, false);
    }

    /**
     * Check if Origin is in Allowed List
     *
     * Compare the request origin against our whitelist.
     */
    if (allowedOrigins.indexOf(origin) !== -1) {
      // Origin is allowed - proceed with request (debug level to reduce noise)
      logger.debug('CORS: Allowed request', { origin });
      callback(null, true);
    } else {
      // Origin is not allowed - block request
      logger.warn('CORS: Blocked request from unauthorized origin', {
        origin,
        allowedOrigins
      });
      callback(new Error('Not allowed by CORS'));
    }
  },

  /**
   * Credentials Support
   *
   * Allow cookies and authorization headers to be sent with requests.
   *
   * When true:
   * - Frontend can send Authorization: Bearer <token> headers
   * - Cookies are included in cross-origin requests
   * - Required for JWT authentication
   *
   * Security Note:
   * - Must be combined with specific origin (can't use wildcard *)
   * - Our config correctly specifies exact origins
   */
  credentials: true,

  /**
   * Allowed HTTP Methods
   *
   * Specifies which HTTP verbs can be used in cross-origin requests.
   *
   * - GET: Read data (list bottles, recipes, etc.)
   * - POST: Create data (add bottle, signup, login)
   * - PUT: Update data (edit bottle)
   * - DELETE: Remove data (delete bottle, remove favorite)
   * - OPTIONS: Preflight check (browser automatically sends before actual request)
   */
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

  /**
   * Allowed Request Headers
   *
   * Specifies which headers the frontend can include in requests.
   *
   * - Content-Type: Indicates request body format (application/json)
   * - Authorization: Contains JWT token (Bearer eyJhbGci...) - for backward compat
   * - X-CSRF-Token: CSRF protection token (required for cookie auth)
   *
   * Browsers will reject requests with headers not in this list.
   */
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],

  /**
   * Exposed Headers
   *
   * Headers that the browser is allowed to read from the response.
   * Required for the frontend to access Set-Cookie headers.
   */
  exposedHeaders: ['Set-Cookie']
};
