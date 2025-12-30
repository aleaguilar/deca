/**
 * Security Headers Audit Rules
 * 
 * Detects missing or misconfigured security headers in web applications.
 * Checks for:
 * - Missing helmet.js or equivalent security middleware
 * - CORS wildcard origins
 * - Missing CSP headers
 * - Insecure cookie settings
 */

import { AuditRule } from '../types';

const WEB_APP_FILES = ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'];
const EXCLUDE_PATTERNS = [
  '**/*.test.*', 
  '**/*.spec.*', 
  '**/__tests__/**', 
  '**/node_modules/**',
  '**/audit/rules/**',  // Audit rules contain documentation examples
  '**/cli.ts'           // CLI generates secure templates (includes helmet)
];

export const securityHeaderRules: AuditRule[] = [
  {
    id: 'SEC-HDR-001',
    name: 'security/missing-helmet',
    severity: 'warning',
    category: 'security',
    description: 'Express app without helmet.js security middleware',
    include: WEB_APP_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns: [
      {
        // Detects Express app creation without helmet
        pattern: /const\s+app\s*=\s*express\(\)/gi,
        message: 'Express app created - ensure helmet.js is configured for security headers',
        fix: {
          description: 'Add helmet.js for security headers',
          suggestion: `// Install: npm install helmet
import helmet from 'helmet';

const app = express();
app.use(helmet()); // Adds security headers automatically`
        }
      }
    ]
  },
  {
    id: 'SEC-HDR-002',
    name: 'security/cors-wildcard',
    severity: 'critical',
    category: 'security',
    description: 'CORS configured with wildcard origin (*) - allows any domain',
    include: WEB_APP_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns: [
      {
        pattern: /cors\(\s*\{\s*origin\s*:\s*['"`]\*['"`]/gi,
        message: 'CORS wildcard origin (*) allows any domain to access your API',
        fix: {
          description: 'Restrict CORS to specific allowed origins',
          suggestion: `// Instead of wildcard:
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['https://yourdomain.com'],
  credentials: true
}));`
        }
      },
      {
        pattern: /Access-Control-Allow-Origin['"]\s*:\s*['"]\*/gi,
        message: 'Manual CORS header with wildcard allows any domain',
        fix: {
          description: 'Use specific origins instead of wildcard',
          suggestion: `// Set specific origin from allowlist
const allowedOrigins = ['https://yourdomain.com'];
const origin = req.headers.origin;
if (allowedOrigins.includes(origin)) {
  res.setHeader('Access-Control-Allow-Origin', origin);
}`
        }
      }
    ]
  },
  {
    id: 'SEC-HDR-003',
    name: 'security/missing-csp',
    severity: 'warning',
    category: 'security',
    description: 'No Content-Security-Policy header detected',
    include: WEB_APP_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns: [
      {
        // Next.js without CSP in next.config
        pattern: /module\.exports\s*=\s*\{[^}]*\}/gi,
        message: 'Next.js config found - consider adding Content-Security-Policy headers',
        fix: {
          description: 'Add CSP headers to Next.js config',
          suggestion: `// next.config.js
const securityHeaders = [
  {
    key: 'Content-Security-Policy',
    value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline';"
  }
];

module.exports = {
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  }
};`
        }
      }
    ]
  },
  {
    id: 'SEC-HDR-004',
    name: 'security/insecure-cookies',
    severity: 'warning',
    category: 'security',
    description: 'Cookie set without secure flags',
    include: WEB_APP_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns: [
      {
        pattern: /\.cookie\s*\([^,]+,[^,]+\s*\)/gi,
        message: 'Cookie set without explicit security options',
        fix: {
          description: 'Add secure cookie options',
          suggestion: `res.cookie('name', 'value', {
  httpOnly: true,    // Prevents XSS access to cookie
  secure: true,      // HTTPS only
  sameSite: 'strict' // Prevents CSRF
});`
        }
      },
      {
        pattern: /httpOnly\s*:\s*false/gi,
        message: 'Cookie with httpOnly:false is accessible via JavaScript (XSS risk)',
        fix: {
          description: 'Set httpOnly: true to prevent XSS access',
          suggestion: `httpOnly: true // Prevents JavaScript access to cookie`
        }
      },
      {
        pattern: /secure\s*:\s*false/gi,
        message: 'Cookie with secure:false can be sent over HTTP (interceptable)',
        fix: {
          description: 'Set secure: true in production',
          suggestion: `secure: process.env.NODE_ENV === 'production' // HTTPS only in production`
        }
      }
    ]
  },
  {
    id: 'SEC-HDR-005',
    name: 'security/clickjacking-vulnerable',
    severity: 'warning',
    category: 'security',
    description: 'No X-Frame-Options or frame-ancestors CSP directive',
    include: WEB_APP_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns: [
      {
        // Detect manual frame options set to ALLOW
        pattern: /X-Frame-Options['"]\s*:\s*['"]ALLOW/gi,
        message: 'X-Frame-Options set to ALLOW makes site vulnerable to clickjacking',
        fix: {
          description: 'Use DENY or SAMEORIGIN',
          suggestion: `res.setHeader('X-Frame-Options', 'DENY');
// Or use helmet.js which sets this automatically`
        }
      }
    ]
  },
  {
    id: 'SEC-HDR-006',
    name: 'security/missing-rate-limiting',
    severity: 'info',
    category: 'security',
    description: 'API endpoint without rate limiting',
    include: WEB_APP_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns: [
      {
        pattern: /app\.(post|put|patch|delete)\s*\(\s*['"`]\/api\//gi,
        message: 'API mutation endpoint - consider adding rate limiting',
        fix: {
          description: 'Add rate limiting to prevent abuse',
          suggestion: `// Install: npm install express-rate-limit
import rateLimit from 'express-rate-limit';

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per window
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/', apiLimiter);`
        }
      }
    ]
  },
  {
    id: 'SEC-HDR-007',
    name: 'security/exposed-server-info',
    severity: 'info',
    category: 'security',
    description: 'Server information may be exposed in headers',
    include: WEB_APP_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns: [
      {
        pattern: /x-powered-by/gi,
        message: 'X-Powered-By header exposes server technology',
        fix: {
          description: 'Remove X-Powered-By header',
          suggestion: `// Express: disable X-Powered-By
app.disable('x-powered-by');

// Or use helmet.js which does this automatically
app.use(helmet());`
        }
      }
    ]
  }
];

export default securityHeaderRules;

