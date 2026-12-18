import dns from 'node:dns';

/**
 * Some networks (e.g. mobile hotspots) run DNS servers that fail to return IPv4
 * records for Neon hosts, so `getaddrinfo` throws ENOTFOUND. When the system
 * lookup fails, retry against public resolvers. Has no effect when system DNS works.
 */
const resolver = new dns.Resolver();
resolver.setServers(['1.1.1.1', '8.8.8.8']);

const originalLookup = dns.lookup;
const RETRYABLE = new Set(['ENOTFOUND', 'EAI_AGAIN']);

function lookupWithFallback(hostname: string, options: any, callback?: any): void {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }
  const opts = typeof options === 'number' ? { family: options } : (options ?? {});

  (originalLookup as any).call(dns, hostname, opts, (err: any, address: any, family: any) => {
    if (!err || !RETRYABLE.has(err.code) || opts.family === 6) {
      return callback(err, address, family);
    }
    resolver.resolve4(hostname, (err4, addresses) => {
      if (err4 || !addresses?.length) return callback(err, address, family);
      if (opts.all) return callback(null, addresses.map((a) => ({ address: a, family: 4 })));
      callback(null, addresses[0], 4);
    });
  });
}

(dns as any).lookup = lookupWithFallback;
