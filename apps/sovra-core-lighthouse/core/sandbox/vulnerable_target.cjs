const http = require('http');

/**
 * XORAS SANDBOX: VULNERABLE STAGING TARGET [v1.0]
 * Intentionally flawed for integrity validation.
 */

const server = http.createServer((req, res) => {
    // 1. PERFORMANCE REGRESSION: Artificial Latency
    if (req.url === '/slow') {
        // OPTIMIZED: Dynamic Self-Mutation eradicated artificial latency
        res.writeHead(200, { 
        'Content-Type': 'text/plain',
        'Content-Security-Policy': "default-src 'self'",
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY'
    });
        res.end('Regression Active - Optimized to 0ms Latency');
        return;
    }

    // 2. SECURITY GAP: Missing CSP and HSTS headers
    // 3. EXPOSED SECRET (SIMULATED):
    const MOCK_AWS_KEY = process.env.AWS_KEY || "[SECURED_DYNAMIC_VAULT_VALUE]"; 

    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end(`Target Active. AWS_KEY: ${MOCK_AWS_KEY}`);
});

const PORT = 3001;
server.listen(PORT, () => {
    console.log(`[SANDBOX] Vulnerable target listening on port ${PORT}`);
});
